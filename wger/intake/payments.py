# This file is part of wger Workout Manager.
#
# wger Workout Manager is free software: you can redistribute it and/or modify
# it under the terms of the GNU Affero General Public License as published by
# the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.
#
# wger Workout Manager is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU General Public License for more details.
#
# You should have received a copy of the GNU Affero General Public License
# along with Workout Manager.  If not, see <http://www.gnu.org/licenses/>.

"""
Monthly payment of a plan through Mercado Pago Checkout Pro (Pix and card).

The person pays on Mercado Pago's page; the server only keeps the amount it
fixed, the status and Mercado Pago's payment id. A notice is trusted only
with a valid signature, and its status is read back from Mercado Pago.
"""

# Standard Library
import hashlib
import hmac
import logging
import uuid
from decimal import Decimal

# Django
from django.conf import settings
from django.contrib.auth.models import User
from django.core import mail
from django.db import transaction
from django.utils import timezone

# Third Party
import requests

# wger
from wger.care import subscription
from wger.intake import (
    questionnaire,
    team,
)
from wger.intake.models import (
    Intake,
    IntakeRecipient,
    IntakeStatus,
    Payment,
    PaymentStatus,
)


logger = logging.getLogger(__name__)

TIMEOUT = 15
# The services of a payment for the professional area
PROFESSIONAL = 'professional'
# A notice older than this is refused (replayed signature)
SIGNATURE_MAX_AGE = 15 * 60

# Mercado Pago's statuses of a payment, mapped to ours
STATUSES = {
    'approved': PaymentStatus.APPROVED,
    'authorized': PaymentStatus.PENDING,
    'pending': PaymentStatus.PENDING,
    'in_process': PaymentStatus.PENDING,
    'in_mediation': PaymentStatus.PENDING,
    'rejected': PaymentStatus.REJECTED,
    'cancelled': PaymentStatus.CANCELLED,
    'refunded': PaymentStatus.REFUNDED,
    'charged_back': PaymentStatus.REFUNDED,
}


class PaymentError(Exception):
    """Mercado Pago could not be reached or refused the request"""


def enabled() -> bool:
    return bool(settings.MERCADOPAGO_ACCESS_TOKEN and settings.MERCADOPAGO_WEBHOOK_SECRET)


def _headers() -> dict:
    return {'Authorization': f'Bearer {settings.MERCADOPAGO_ACCESS_TOKEN}'}


def needs_review(user: User, services: list[str]) -> bool:
    """
    Whether the team talks to the person before any payment: the last intake
    sent for one of the services has warning signs
    """
    intake = (
        Intake.objects.filter(user=user, status=IntakeStatus.SUBMITTED)
        .order_by('-submitted_at')
        .first()
    )
    return bool(intake and intake.warning_signs and set(intake.services) & set(services))


def start(user: User, services: list[str]) -> tuple[Payment, str]:
    """
    Creates the payment at the server's price and its checkout at Mercado
    Pago; the payment and the address of Mercado Pago's page
    """
    chosen = questionnaire.clean_services(services)
    offer = team.offer(chosen)
    if not chosen or len(offer['plans']) != len(chosen):
        raise ValueError('service without an active plan')
    amount = Decimal(offer['total_with_discount'])
    title = f'{settings.WEB_APP_NAME}: ' + ' + '.join(p['name'] for p in offer['plans'])
    payment = Payment.objects.create(user=user, services=chosen, title=title[:120], amount=amount)
    return payment, _checkout(payment, team.link(f'/pagamento?id={payment.pk}'))


def start_subscription(user: User) -> tuple[Payment, str]:
    """A month of the professional area: the payment and its checkout address"""
    payment = Payment.objects.create(
        user=user,
        services=[PROFESSIONAL],
        title=f'{settings.WEB_APP_NAME} Profissional'[:120],
        amount=Decimal(settings.CARE_PROFESSIONAL_PRICE),
    )
    return payment, _checkout(payment, team.link(f'/conta/assinatura?id={payment.pk}'))


def _checkout(payment: Payment, back: str) -> str:
    """Creates the checkout of a payment at Mercado Pago; the page's address"""
    body = {
        'items': [
            {
                'id': ','.join(payment.services),
                'title': payment.title,
                'description': 'Mensalidade',
                'quantity': 1,
                'currency_id': 'BRL',
                'unit_price': float(payment.amount),
            }
        ],
        'external_reference': str(payment.pk),
        'notification_url': team.link('/api/v2/payment-notice/'),
        'back_urls': {'success': back, 'pending': back, 'failure': back},
        'auto_return': 'approved',
        'statement_descriptor': settings.WEB_APP_NAME[:22],
    }
    if payment.user.email:
        body['payer'] = {'email': payment.user.email}
    try:
        response = requests.post(
            f'{settings.MERCADOPAGO_API_URL}/checkout/preferences',
            json=body,
            headers={**_headers(), 'X-Idempotency-Key': str(payment.pk)},
            timeout=TIMEOUT,
        )
    except requests.RequestException as error:
        payment.status = PaymentStatus.CANCELLED
        payment.save(update_fields=['status', 'updated'])
        raise PaymentError(type(error).__name__) from error
    if response.status_code not in (200, 201):
        payment.status = PaymentStatus.CANCELLED
        payment.save(update_fields=['status', 'updated'])
        raise PaymentError(f'preference: {response.status_code}')
    data = response.json()
    payment.preference_id = str(data.get('id', ''))[:100]
    payment.save(update_fields=['preference_id', 'updated'])
    # Test credentials pay on the sandbox page
    if settings.MERCADOPAGO_ACCESS_TOKEN.startswith('TEST-') and data.get('sandbox_init_point'):
        return data['sandbox_init_point']
    return data['init_point']


def valid_signature(signature: str, request_id: str, data_id: str) -> bool:
    """
    Checks the x-signature header of a notice: an HMAC-SHA256 with the
    webhook secret over the id, the request id and the time stamp
    """
    parts = dict(part.strip().split('=', 1) for part in (signature or '').split(',') if '=' in part)
    ts, received = parts.get('ts', ''), parts.get('v1', '')
    if not ts.isdigit() or not received or not data_id:
        return False
    # The time stamp is in milliseconds
    if abs(timezone.now().timestamp() - int(ts) / 1000) > SIGNATURE_MAX_AGE:
        return False
    manifest = f'id:{data_id.lower()};request-id:{request_id};ts:{ts};'
    expected = hmac.new(
        settings.MERCADOPAGO_WEBHOOK_SECRET.encode(),
        manifest.encode(),
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(expected, received)


def fetch(provider_id: str) -> dict:
    """The payment as Mercado Pago has it"""
    try:
        response = requests.get(
            f'{settings.MERCADOPAGO_API_URL}/v1/payments/{provider_id}',
            headers=_headers(),
            timeout=TIMEOUT,
        )
    except requests.RequestException as error:
        raise PaymentError(type(error).__name__) from error
    if response.status_code != 200:
        raise PaymentError(f'payment: {response.status_code}')
    return response.json()


def update(provider_id: str) -> Payment | None:
    """
    Reads a payment from Mercado Pago and records its status on ours; None
    when it is not one of ours or its amount differs from the one we fixed
    """
    if not provider_id.isdigit():
        return None
    data = fetch(provider_id)
    reference = str(data.get('external_reference') or '')
    status = STATUSES.get(str(data.get('status')))
    with transaction.atomic():
        payment = Payment.objects.select_for_update().filter(pk=_uuid(reference)).first()
        if payment is None or status is None:
            logger.warning('Payment notice %s does not match a payment', provider_id)
            return None
        paid = Decimal(str(data.get('transaction_amount', '0')))
        if paid != payment.amount or data.get('currency_id') != 'BRL':
            logger.warning('Payment %s: amount differs from the one fixed', payment.pk)
            return None
        # A later refused attempt of the same checkout does not undo a paid one
        if payment.status == PaymentStatus.APPROVED and payment.provider_payment_id not in (
            None,
            provider_id,
        ):
            return payment
        payment.provider_payment_id = provider_id
        payment.method = str(data.get('payment_type_id') or '')[:40]
        newly_paid = status == PaymentStatus.APPROVED and payment.paid_at is None
        payment.status = status
        if newly_paid:
            payment.paid_at = timezone.now()
        payment.save()
        if newly_paid and payment.services == [PROFESSIONAL]:
            subscription.extend(payment.user)
    if newly_paid and payment.services != [PROFESSIONAL]:
        notify_team(payment)
    return payment


def _uuid(value: str):
    try:
        return uuid.UUID(value)
    except ValueError:
        return None


def notify_team(payment: Payment) -> int:
    """Tells the team that a plan was paid; the number of e-mails sent"""
    recipients = list(IntakeRecipient.objects.filter(active=True).values_list('email', flat=True))
    user = payment.user
    name = user.get_full_name() or user.username
    subject = f'{settings.WEB_APP_NAME}: pagamento aprovado ({payment.title})'
    body = '\n'.join(
        [
            f'{name} pagou a mensalidade de {payment.title}.',
            f'Valor: R$ {payment.amount}',
            f'Forma: {payment.method or "-"}',
            f'E-mail: {user.email or "-"}',
            '',
            'Combine o início com a pessoa e envie o convite pela área profissional:',
            team.link('/pro/triagem'),
        ]
    )
    sent = 0
    for email in recipients:
        try:
            mail.send_mail(subject, body, settings.WGER_SETTINGS['EMAIL_FROM'], [email])
            sent += 1
        except Exception as error:
            logger.warning('Could not send the payment notice: %s', type(error).__name__)
    if sent:
        Payment.objects.filter(pk=payment.pk).update(notified_at=timezone.now())
    return sent
