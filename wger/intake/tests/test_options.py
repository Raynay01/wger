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
import importlib
from io import StringIO

# Django
from django.apps import apps
from django.core.management import (
    CommandError,
    call_command,
)
from django.urls import reverse

# Third Party
from rest_framework import status
from rest_framework.test import APITestCase

# wger
from wger.intake.models import (
    PlanOption,
    ServicePlan,
)


class PlanOptionsTestCase(APITestCase):
    """The four cards of the plan choice: texts, price and switches"""

    def setUp(self):
        # The plans and cards of the data migrations, which the test database skips
        importlib.import_module('wger.intake.migrations.0002_plans').add_plans(apps, None)
        importlib.import_module('wger.intake.migrations.0003_plan_options').add_options(apps, None)
        self.url = reverse('intake-options')

    def options(self) -> dict:
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        return {o['key']: o for o in response.data['options']}

    def test_four_cards_with_price(self):
        """Nutrition, training, both with the combo discount, and physiotherapy, without login"""
        options = self.options()
        self.assertEqual(list(options), ['nutrition', 'training', 'nutrition-training', 'physio'])

        both = options['nutrition-training']
        self.assertEqual(both['services'], ['nutrition', 'training'])
        self.assertTrue(both['highlight'])
        self.assertEqual(both['monthly_price'], '348.00')
        self.assertEqual(both['discount_percent'], '10.00')
        self.assertEqual(both['monthly_price_with_discount'], '313.20')

        physio = options['physio']
        self.assertEqual(physio['services'], ['physio'])
        self.assertEqual(physio['monthly_price_with_discount'], '180.00')
        self.assertIn('Registro de dor de 0 a 10', physio['benefits'])
        self.assertFalse(physio['highlight'])

    def test_switched_off_card_or_plan(self):
        """A card switched off is left out, and so are the cards of a plan switched off"""
        PlanOption.objects.filter(key='physio').update(active=False)
        self.assertNotIn('physio', self.options())

        ServicePlan.objects.filter(service='training').update(active=False)
        self.assertEqual(list(self.options()), ['nutrition'])

    def test_command_changes_a_card(self):
        """intake-team option switches a card and rewrites its texts"""
        out = StringIO()
        call_command(
            'intake-team',
            'option',
            'training',
            '--off',
            '--title',
            'Treino',
            '--benefits',
            'Um; Dois ;',
            stdout=out,
        )
        option = PlanOption.objects.get(key='training')
        self.assertFalse(option.active)
        self.assertEqual(option.title, 'Treino')
        self.assertEqual(option.benefit_list(), ['Um', 'Dois'])
        self.assertIn('training: Treino [training] (off)', out.getvalue())

        call_command('intake-team', 'option', 'training', '--on', stdout=StringIO())
        self.assertTrue(PlanOption.objects.get(key='training').active)

        with self.assertRaises(CommandError):
            call_command('intake-team', 'option', 'yoga', stdout=StringIO())
