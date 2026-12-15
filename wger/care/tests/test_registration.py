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

# Django
from django.urls import reverse

# Third Party
from rest_framework import status
from rest_framework.test import APITestCase

# wger
from wger.care.disciplines import Discipline
from wger.care.models import (
    Membership,
    MembershipRole,
    Organization,
    ProfessionalRegistration,
)
from wger.care.tests.helpers import CareScenarioMixin
from wger.core.tests.base_testcase import BaseTestCase


class RegistrationNumberTestCase(CareScenarioMixin, BaseTestCase, APITestCase):
    """
    The council number is optional in training and nutrition, required in physiotherapy
    """

    def setUp(self):
        super().setUp()
        self.user = self.make_user('rp_coach')
        organization = Organization.objects.create(name='rp_coach org')
        Membership.objects.create(
            organization=organization,
            user=self.user,
            role=MembershipRole.OWNER,
        )
        self.client.force_authenticate(self.user)
        self.url = reverse('professional-registration-list')

    def register(self, discipline, **fields):
        return self.client.post(self.url, {'discipline': discipline, **fields})

    def test_training_and_nutrition_without_number(self):
        """Training and nutrition registrations need neither number nor state"""
        for discipline, council in ((Discipline.TRAINING, 'CREF'), (Discipline.NUTRITION, 'CRN')):
            response = self.register(discipline)
            self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
            self.assertEqual(response.data['council'], council)
            self.assertEqual(response.data['number'], '')

    def test_physio_needs_number(self):
        """A physiotherapy registration without a CREFITO number is refused"""
        response = self.register(Discipline.PHYSIO, region='SP')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('number', response.data)
        self.assertFalse(ProfessionalRegistration.objects.exists())

        response = self.register(Discipline.PHYSIO, number='12345-F', region='SP')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    def test_number_needs_state(self):
        """A number given without its state is refused"""
        response = self.register(Discipline.TRAINING, number='012345-G')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('region', response.data)

    def test_follow_patients_without_number(self):
        """A trainer registered without a number can invite patients in training"""
        self.register(Discipline.TRAINING)
        response = self.client.post(
            reverse('care-relationship-list'),
            {
                'organization': Membership.objects.get(user=self.user).organization_id,
                'discipline': Discipline.TRAINING,
                'invited_email': 'rp_patient@example.com',
            },
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
