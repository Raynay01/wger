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
from wger.care.tests.helpers import CareScenarioMixin
from wger.core.models import Language
from wger.core.tests.base_testcase import BaseTestCase
from wger.exercises.models import (
    ExerciseCategory,
    Translation,
)


class TeamExerciseTestCase(CareScenarioMixin, BaseTestCase, APITestCase):
    """
    Exercises a team adds to the library because they are missing there
    """

    def setUp(self):
        super().setUp()
        self.build_team()
        Language.objects.get_or_create(short_name='pt', defaults={'full_name': 'Português'})
        self.organization = self.physio.care_memberships.first().organization
        self.category = ExerciseCategory.objects.first()
        self.url = reverse('exercise-team-new-list')

    def add(self, user, **data):
        self.client.force_authenticate(user)
        payload = {
            'organization': str(self.organization.pk),
            'name': 'Ponte unilateral com elástico no joelho',
            'category': self.category.pk,
            'description': 'Deite de costas, elástico acima dos joelhos.',
        }
        return self.client.post(self.url, {**payload, **data}, format='json')

    def test_professional_adds_exercise(self):
        """The exercise joins the library with its Portuguese name, steps and author"""
        response = self.add(self.physio, name='  Ponte unilateral   com elástico no joelho ')

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        translation = Translation.objects.get(exercise_id=response.data['id'])
        self.assertEqual(translation.language.short_name, 'pt')
        self.assertEqual(translation.name, 'Ponte unilateral com elástico no joelho')
        self.assertIn('elástico acima dos joelhos', translation.description)
        self.assertEqual(translation.exercise.category, self.category)
        self.assertEqual(
            translation.exercise.license_author, self.physio.get_full_name() or 'rp_physio'
        )

    def test_existing_name(self):
        """A name the library already has (any case or accents) is refused with its number"""
        existing = Translation.objects.filter(language__short_name='en').first()

        response = self.add(self.physio, name=existing.name.upper())

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn(str(existing.exercise_id), str(response.data['name']))

    def test_only_professionals_of_the_organization(self):
        """A patient can't add exercises in the name of the organization"""
        before = Translation.objects.count()

        response = self.add(self.patient)

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('organization', response.data)
        self.assertEqual(Translation.objects.count(), before)
