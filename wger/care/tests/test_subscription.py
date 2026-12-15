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
import datetime
from io import StringIO
from unittest import mock

# Django
from django.core.management import call_command
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone

# Third Party
from rest_framework import status
from rest_framework.test import APITestCase

# wger
from wger.care import subscription
from wger.care.models import ProfessionalAccess
from wger.care.tests.helpers import CareScenarioMixin
from wger.core.tests.base_testcase import BaseTestCase
from wger.intake.models import (
    IntakeRecipient,
    Payment,
    PaymentStatus,
)
from wger.intake.tests.test_payments import (
    ENABLED,
    reply,
    signature,
)


@override_settings(
    CARE_PROFESSIONAL_SUBSCRIPTION=True,
    CARE_PROFESSIONAL_TRIAL_DAYS=14,
    CARE_PROFESSIONAL_PRICE='20.00',
    **ENABLED,
)
class ProfessionalSubscriptionTestCase(CareScenarioMixin, BaseTestCase, APITestCase):
    """
    Professionals use the professional area free for a trial, then only with a
    paid month or an exemption; patients never pay
    """

    def setUp(self):
        super().setUp()
        self.build_team()
        IntakeRecipient.objects.create(name='Equipe', email='team@example.com')

    def get(self, user, name: str):
        self.client.force_authenticate(user)
        return self.client.get(reverse(name))

    def expire(self, user):
        access = subscription.access(user)
        access.trial_ends = timezone.now() - datetime.timedelta(minutes=1)
        access.save()

    def pay(self, user) -> Payment:
        self.client.force_authenticate(user)
        with mock.patch(
            'wger.intake.payments.requests.post',
            return_value=reply(201, {'id': 'pref-1', 'init_point': 'https://mp.example/pay'}),
        ) as post:
            response = self.client.post(reverse('professional-subscription'))
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(post.call_args.kwargs['json']['items'][0]['unit_price'], 20.0)
        payment = Payment.objects.get(pk=response.data['id'])
        self.client.force_authenticate(None)
        data = {
            'status': 'approved',
            'external_reference': str(payment.pk),
            'transaction_amount': 20.0,
            'currency_id': 'BRL',
            'payment_type_id': 'pix',
        }
        with mock.patch('wger.intake.payments.requests.get', return_value=reply(200, data)):
            notice = self.client.post(
                f'{reverse("payment-notice")}?data.id=777&type=payment',
                {'type': 'payment', 'data': {'id': '777'}},
                format='json',
                HTTP_X_SIGNATURE=signature('777'),
                HTTP_X_REQUEST_ID='req-1',
            )
        self.assertEqual(notice.status_code, status.HTTP_200_OK)
        payment.refresh_from_db()
        return payment

    def test_trial_starts_on_first_use(self):
        response = self.get(self.trainer, 'professional-subscription')
        self.assertEqual(response.data['state'], 'trial')
        self.assertEqual(response.data['price'], '20.00')
        trial_ends = ProfessionalAccess.objects.get(user=self.trainer).trial_ends
        self.assertAlmostEqual(
            trial_ends,
            timezone.now() + datetime.timedelta(days=14),
            delta=datetime.timedelta(minutes=1),
        )
        self.assertEqual(self.get(self.trainer, 'care-relationship-list').status_code, 200)

    def test_patient_never_pays(self):
        self.assertEqual(
            self.get(self.patient, 'professional-subscription').data['state'], 'not_required'
        )
        self.assertEqual(self.get(self.patient, 'care-relationship-list').status_code, 200)
        self.assertFalse(ProfessionalAccess.objects.filter(user=self.patient).exists())

    def test_expired_trial_blocks_the_api(self):
        self.expire(self.trainer)
        response = self.get(self.trainer, 'care-relationship-list')
        self.assertEqual(response.status_code, status.HTTP_402_PAYMENT_REQUIRED)
        self.assertEqual(response.json()['code'], 'subscription_required')
        for name in ('professional-subscription', 'payment-list', 'userprofile', 'membership-list'):
            self.assertEqual(self.get(self.trainer, name).status_code, 200, name)
        # The other professionals and the patients go on
        self.assertEqual(self.get(self.physio, 'care-relationship-list').status_code, 200)
        self.assertEqual(self.get(self.patient, 'care-relationship-list').status_code, 200)

    @override_settings(CARE_PROFESSIONAL_SUBSCRIPTION=False)
    def test_off(self):
        self.expire(self.trainer)
        self.assertEqual(self.get(self.trainer, 'care-relationship-list').status_code, 200)

    def test_payment_opens_a_month(self):
        self.expire(self.trainer)
        payment = self.pay(self.trainer)
        self.assertEqual(payment.status, PaymentStatus.APPROVED)
        self.assertEqual(payment.services, ['professional'])
        access = ProfessionalAccess.objects.get(user=self.trainer)
        self.assertAlmostEqual(
            access.paid_until,
            timezone.now() + datetime.timedelta(days=30),
            delta=datetime.timedelta(minutes=1),
        )
        self.assertEqual(self.get(self.trainer, 'care-relationship-list').status_code, 200)
        self.assertEqual(
            self.get(self.trainer, 'professional-subscription').data['state'], 'active'
        )

    def test_payment_in_the_trial_adds_after_it(self):
        """Paying early does not lose the free days"""
        trial_ends = subscription.access(self.trainer).trial_ends
        self.pay(self.trainer)
        access = ProfessionalAccess.objects.get(user=self.trainer)
        self.assertEqual(access.paid_until, trial_ends + datetime.timedelta(days=30))

    def test_patient_cannot_buy_it(self):
        self.client.force_authenticate(self.patient)
        response = self.client.post(reverse('professional-subscription'))
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(Payment.objects.exists())

    def test_plan_checkout_cannot_buy_it(self):
        """The plans' checkout does not take the professional service"""
        self.client.force_authenticate(self.trainer)
        response = self.client.post(
            reverse('payment-list'), {'services': ['professional']}, format='json'
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_exempt_by_command(self):
        self.expire(self.trainer)
        out = StringIO()
        call_command('pro-access', 'exempt', self.trainer.email, '--note', 'sócio', stdout=out)
        self.assertIn('exempt', out.getvalue())
        self.assertEqual(self.get(self.trainer, 'care-relationship-list').status_code, 200)
        call_command('pro-access', 'unexempt', self.trainer.email, stdout=StringIO())
        self.assertEqual(self.get(self.trainer, 'care-relationship-list').status_code, 402)
        call_command('pro-access', 'extend', self.trainer.email, '--days', '7', stdout=StringIO())
        self.assertEqual(self.get(self.trainer, 'care-relationship-list').status_code, 200)
