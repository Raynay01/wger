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

# Standard Library
import hashlib
import hmac
import importlib
import time
from decimal import Decimal
from unittest import mock

# Django
from django.apps import apps
from django.contrib.auth.models import User
from django.core import mail
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone

# Third Party
from rest_framework import status
from rest_framework.test import APITestCase

# wger
from wger.care.export import export_user_data
from wger.core.tests.base_testcase import BaseTestCase
from wger.intake.models import (
    Intake,
    IntakeRecipient,
    IntakeStatus,
    Payment,
    PaymentStatus,
)


SECRET = 'webhook-secret'
ENABLED = {
    'MERCADOPAGO_ACCESS_TOKEN': 'APP_USR-token',
    'MERCADOPAGO_WEBHOOK_SECRET': SECRET,
    'WEB_APP_URL': 'https://almova.example',
}


def reply(status_code: int, data: dict) -> mock.Mock:
    return mock.Mock(status_code=status_code, json=mock.Mock(return_value=data))


def signature(data_id: str, request_id: str = 'req-1', ts: int | None = None) -> str:
    ts = ts if ts is not None else int(time.time() * 1000)
    manifest = f'id:{data_id};request-id:{request_id};ts:{ts};'
    v1 = hmac.new(SECRET.encode(), manifest.encode(), hashlib.sha256).hexdigest()
    return f'ts={ts},v1={v1}'


@override_settings(**ENABLED)
class PaymentTestCase(BaseTestCase, APITestCase):
    """Checkout of a plan at Mercado Pago and its notices"""

    def setUp(self):
        super().setUp()
        importlib.import_module('wger.intake.migrations.0002_plans').add_plans(apps, None)
        self.user = User.objects.create_user('pat', 'pat@example.com', 'secret-pass')
        IntakeRecipient.objects.create(name='Equipe', email='team@example.com')
        self.client.force_authenticate(self.user)
        self.url = reverse('payment-list')
        self.notice_url = reverse('payment-notice')

    def start(self, services, **extra):
        with mock.patch(
            'wger.intake.payments.requests.post',
            return_value=reply(201, {'id': 'pref-1', 'init_point': 'https://mp.example/pay'}),
        ) as post:
            response = self.client.post(self.url, {'services': services, **extra}, format='json')
        return response, post

    def notice(self, data_id: str, mp_payment: dict | None, sig: str | None = None):
        self.client.force_authenticate(None)
        with mock.patch(
            'wger.intake.payments.requests.get',
            return_value=reply(200, mp_payment or {}),
        ) as get:
            response = self.client.post(
                f'{self.notice_url}?data.id={data_id}&type=payment',
                {'type': 'payment', 'data': {'id': data_id}},
                format='json',
                HTTP_X_SIGNATURE=sig if sig is not None else signature(data_id),
                HTTP_X_REQUEST_ID='req-1',
            )
        return response, get

    def mp_payment(self, payment: Payment, state='approved', amount=None, kind='pix') -> dict:
        return {
            'status': state,
            'external_reference': str(payment.pk),
            'transaction_amount': float(amount if amount is not None else payment.amount),
            'currency_id': 'BRL',
            'payment_type_id': kind,
        }

    def test_price_is_the_servers(self):
        """The amount is the combo price of the server; an amount sent by the client is ignored"""
        response, post = self.start(['nutrition', 'training'], amount='1.00')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['checkout_url'], 'https://mp.example/pay')

        payment = Payment.objects.get()
        self.assertEqual(payment.amount, Decimal('313.20'))
        self.assertEqual(payment.status, PaymentStatus.PENDING)
        self.assertEqual(payment.preference_id, 'pref-1')
        body = post.call_args.kwargs['json']
        self.assertEqual(body['items'][0]['unit_price'], 313.2)
        self.assertEqual(body['items'][0]['currency_id'], 'BRL')
        self.assertEqual(body['external_reference'], str(payment.pk))
        self.assertEqual(body['notification_url'], 'https://almova.example/api/v2/payment-notice/')
        self.assertEqual(body['payer'], {'email': 'pat@example.com'})
        self.assertEqual(
            post.call_args.kwargs['headers']['Authorization'],
            'Bearer APP_USR-token',
        )

    @override_settings(MERCADOPAGO_ACCESS_TOKEN='')
    def test_off_without_credentials(self):
        """Without the access token there is no checkout, and the offer says so"""
        response, post = self.start(['physio'])
        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        post.assert_not_called()
        offer = self.client.get(reverse('intake-offer'), {'services': 'physio'})
        self.assertFalse(offer.data['payments'])

    def test_login_required(self):
        self.client.force_authenticate(None)
        response, post = self.start(['physio'])
        self.assertIn(response.status_code, (401, 403))
        post.assert_not_called()

    def test_warning_signs_go_to_the_team_first(self):
        """With warning signs in the intake of the service, the team talks to the person before"""
        Intake.objects.create(
            user=self.user,
            services=['physio'],
            status=IntakeStatus.SUBMITTED,
            submitted_at=timezone.now(),
            warning_signs=['night_pain'],
        )
        response, post = self.start(['physio'])
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        post.assert_not_called()
        # Another service is not held back
        response, _ = self.start(['nutrition'])
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_provider_error(self):
        with mock.patch('wger.intake.payments.requests.post', return_value=reply(500, {})):
            response = self.client.post(self.url, {'services': ['physio']}, format='json')
        self.assertEqual(response.status_code, status.HTTP_502_BAD_GATEWAY)
        self.assertEqual(Payment.objects.get().status, PaymentStatus.CANCELLED)

    def test_approved_notice(self):
        """A signed notice is read back from Mercado Pago; the team is told once"""
        self.start(['physio'])
        payment = Payment.objects.get()
        response, get = self.notice('123', self.mp_payment(payment))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(get.call_args.args[0], 'https://api.mercadopago.com/v1/payments/123')

        payment.refresh_from_db()
        self.assertEqual(payment.status, PaymentStatus.APPROVED)
        self.assertEqual(payment.provider_payment_id, '123')
        self.assertEqual(payment.method, 'pix')
        self.assertIsNotNone(payment.paid_at)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ['team@example.com'])
        self.assertIn('180', mail.outbox[0].body)

        # The same notice again changes nothing and sends nothing
        self.notice('123', self.mp_payment(payment))
        self.assertEqual(len(mail.outbox), 1)

    def test_bad_signature(self):
        """Without a valid, recent signature the notice is refused and nothing is read"""
        self.start(['physio'])
        payment = Payment.objects.get()
        old = int((time.time() - 3600) * 1000)
        for sig in ['', 'ts=1,v1=abc', signature('999'), signature('123', ts=old)]:
            response, get = self.notice('123', self.mp_payment(payment), sig=sig)
            self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED, sig)
            get.assert_not_called()
        self.assertEqual(Payment.objects.get().status, PaymentStatus.PENDING)

    def test_other_amount(self):
        """A payment with another amount than the one fixed is not taken as paid"""
        self.start(['physio'])
        payment = Payment.objects.get()
        self.notice('123', self.mp_payment(payment, amount='1.00'))
        payment.refresh_from_db()
        self.assertEqual(payment.status, PaymentStatus.PENDING)
        self.assertEqual(mail.outbox, [])

    def test_later_attempts(self):
        """A refused second attempt does not undo the paid one; a refund of it does"""
        self.start(['physio'])
        payment = Payment.objects.get()
        self.notice('123', self.mp_payment(payment))
        self.notice('456', self.mp_payment(payment, state='rejected'))
        payment.refresh_from_db()
        self.assertEqual(payment.status, PaymentStatus.APPROVED)
        self.assertEqual(payment.provider_payment_id, '123')

        self.notice('123', self.mp_payment(payment, state='refunded'))
        payment.refresh_from_db()
        self.assertEqual(payment.status, PaymentStatus.REFUNDED)

    def test_only_own_payments(self):
        self.start(['physio'])
        other = User.objects.create_user('other', 'other@example.com', 'secret-pass')
        self.client.force_authenticate(other)
        self.assertEqual(self.client.get(self.url).data['results'], [])
        payment = Payment.objects.get()
        detail = self.client.get(reverse('payment-detail', kwargs={'pk': payment.pk}))
        self.assertEqual(detail.status_code, status.HTTP_404_NOT_FOUND)

    def test_check_on_return(self):
        """Back from Mercado Pago, the status is read for the person's own payment only"""
        self.start(['physio'])
        payment = Payment.objects.get()
        url = reverse('payment-check', kwargs={'pk': payment.pk})
        with mock.patch(
            'wger.intake.payments.requests.get',
            return_value=reply(200, self.mp_payment(payment)),
        ):
            response = self.client.post(url, {'payment_id': '123'}, format='json')
        self.assertEqual(response.data['status'], PaymentStatus.APPROVED)

        # A Mercado Pago payment of another checkout does not touch this one
        self.start(['nutrition'])
        mine = Payment.objects.get(services=['nutrition'])
        url = reverse('payment-check', kwargs={'pk': mine.pk})
        with mock.patch(
            'wger.intake.payments.requests.get',
            return_value=reply(200, self.mp_payment(payment, state='refunded')),
        ):
            response = self.client.post(url, {'payment_id': '123'}, format='json')
        self.assertEqual(response.data['status'], PaymentStatus.PENDING)
        payment.refresh_from_db()
        self.assertEqual(payment.status, PaymentStatus.APPROVED)

    def test_in_the_data_export(self):
        """The person's payments are part of the data export, without Mercado Pago's ids"""
        self.start(['physio'])
        exported = export_user_data(self.user)['payments']
        self.assertEqual(len(exported), 1)
        self.assertEqual(exported[0]['amount'], Decimal('180.00'))
        self.assertNotIn('provider_payment_id', exported[0])
