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
The team that receives the intakes, the notice sent to it and the prices
shown at the end
"""

# Standard Library
import logging
from decimal import (
    ROUND_HALF_UP,
    Decimal,
)

# Django
from django.conf import settings
from django.contrib.auth.models import User
from django.core import mail
from django.db.models.functions import Lower
from django.utils import timezone

# Third Party
from allauth.account.models import EmailAddress

# wger
from wger.care import mfa
from wger.intake import questionnaire
from wger.intake.models import (
    ComboDiscount,
    Intake,
    IntakeRecipient,
    PlanOption,
    ServicePlan,
)


logger = logging.getLogger(__name__)


def is_team(user: User) -> bool:
    """
    Whether the user reads the intakes: an active recipient, recognised by an
    e-mail address the user verified (the Google login verifies it)
    """
    if not user.is_authenticated:
        return False
    emails = [
        email.lower()
        for email in EmailAddress.objects.filter(user=user, verified=True).values_list(
            'email', flat=True
        )
    ]
    return (
        IntakeRecipient.objects.filter(active=True)
        .annotate(lowered=Lower('email'))
        .filter(lowered__in=emails)
        .exists()
    )


def needs_mfa(user: User) -> bool:
    """A team member still without two-step verification (CARE_PROFESSIONAL_MFA)"""
    return settings.CARE_PROFESSIONAL_MFA and not mfa.mfa_enabled(user)


def link(path: str) -> str:
    return f'{settings.WEB_APP_URL.rstrip("/")}{path}' if settings.WEB_APP_URL else path


def notice_text(intake: Intake) -> str:
    """The e-mail to the team: who, which services, the main points and the link"""
    services = ', '.join(questionnaire.SERVICE_LABELS[s] for s in intake.services)
    name = intake.user.get_full_name() or intake.user.username
    lines = [
        f'Nova anamnese no {settings.WEB_APP_NAME}: {name}',
        f'Serviços: {services}',
        f'Contato: {intake.user.email} / WhatsApp {intake.answers.get("whatsapp", "-")}',
        '',
    ]
    if intake.warning_signs:
        lines.append('SINAIS DE ALERTA:')
        lines += [f'- {sign["text"]}' for sign in intake.warning_signs]
        lines.append('')
    lines.append('Principais pontos:')
    lines += [
        f'- {question}: {answer}'
        for question, answer in questionnaire.summary(intake.answers, intake.services)
    ]
    documents = intake.documents.count()
    if documents:
        lines.append(f'- Documentos anexados: {documents}')
    lines += [
        '',
        'Todas as respostas e os documentos, com login:',
        link(f'/pro/triagem/{intake.pk}'),
    ]
    return '\n'.join(lines)


def notify_team(intake: Intake) -> int:
    """Sends the notice to every active recipient; the number of e-mails sent"""
    recipients = list(IntakeRecipient.objects.filter(active=True).values_list('email', flat=True))
    if not recipients:
        logger.warning('Intake %s finished, but no recipient is configured', intake.pk)
        return 0
    services = ' + '.join(questionnaire.SERVICE_LABELS[s] for s in intake.services)
    subject = f'{settings.WEB_APP_NAME}: nova anamnese ({services})'
    if intake.warning_signs:
        subject += ' - com sinais de alerta'
    sent = 0
    body = notice_text(intake)
    for email in recipients:
        try:
            mail.send_mail(subject, body, settings.WGER_SETTINGS['EMAIL_FROM'], [email])
            sent += 1
        except Exception as error:
            logger.warning('Could not send the intake notice: %s', type(error).__name__)
    if sent:
        Intake.objects.filter(pk=intake.pk).update(notified_at=timezone.now())
    return sent


def _money(value: Decimal) -> Decimal:
    return value.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)


def offer(services) -> dict:
    """The plans of the chosen services and the price together, with the combo discount"""
    chosen = questionnaire.clean_services(services)
    plans = list(ServicePlan.objects.filter(active=True, service__in=chosen))
    total = sum((p.monthly_price for p in plans), Decimal('0'))
    discount = ComboDiscount.objects.filter(services=len(plans)).first() if len(plans) > 1 else None
    percent = discount.percent if discount else Decimal('0')
    return {
        'plans': [
            {
                'service': p.service,
                'name': p.name,
                'monthly_price': str(p.monthly_price),
                'scope': p.scope,
            }
            for p in plans
        ],
        'total': str(_money(total)),
        'discount_percent': str(percent),
        'total_with_discount': str(_money(total * (100 - percent) / 100)),
        'contacts': [
            {'name': r.name, 'whatsapp': r.whatsapp}
            for r in IntakeRecipient.objects.filter(active=True).exclude(whatsapp='')
        ],
    }


def plan_options() -> list[dict]:
    """
    The active cards of the plan choice with their price; a card whose
    services are not all offered (plan switched off) is left out
    """
    active_plans = set(ServicePlan.objects.filter(active=True).values_list('service', flat=True))
    result = []
    for option in PlanOption.objects.filter(active=True):
        services = option.service_list()
        if not services or not set(services) <= active_plans:
            continue
        price = offer(services)
        result.append(
            {
                'key': option.key,
                'services': services,
                'title': option.title,
                'tagline': option.tagline,
                'description': option.description,
                'benefits': option.benefit_list(),
                'conditions': option.conditions,
                'highlight': option.highlight,
                'monthly_price': price['total'],
                'discount_percent': price['discount_percent'],
                'monthly_price_with_discount': price['total_with_discount'],
            }
        )
    return result
