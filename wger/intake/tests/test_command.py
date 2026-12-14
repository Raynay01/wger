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
from decimal import Decimal
from io import StringIO

# Django
from django.core.management import (
    CommandError,
    call_command,
)
from django.test import TestCase

# wger
from wger.intake.models import (
    IntakeRecipient,
    ServicePlan,
)


class IntakeTeamCommandTestCase(TestCase):
    """The team and the prices set from the server's shell"""

    def run_command(self, *args) -> str:
        out = StringIO()
        call_command('intake-team', *args, stdout=out)
        return out.getvalue()

    def test_add_update_and_remove_a_recipient(self):
        self.run_command(
            'add', 'Equipe@Example.com', '--name', 'Ana', '--whatsapp', '(14) 99999-0000'
        )
        recipient = IntakeRecipient.objects.get()
        self.assertEqual(
            (recipient.email, recipient.name, recipient.whatsapp),
            ('equipe@example.com', 'Ana', '5514999990000'),
        )

        # The same address again updates it, also after it was turned off
        self.run_command('remove', 'EQUIPE@example.com')
        self.assertFalse(IntakeRecipient.objects.get().active)
        out = self.run_command('add', 'equipe@example.com', '--name', 'Ana Paula')
        recipient = IntakeRecipient.objects.get()
        self.assertTrue(recipient.active)
        self.assertEqual((recipient.name, recipient.whatsapp), ('Ana Paula', ''))
        self.assertIn('Ana Paula <equipe@example.com>', out)

    def test_invalid_input_is_refused(self):
        with self.assertRaises(CommandError):
            self.run_command('add', 'not-an-email', '--name', 'X')
        with self.assertRaises(CommandError):
            self.run_command('add', 'a@example.com', '--name', 'X', '--whatsapp', '99999')
        with self.assertRaises(CommandError):
            self.run_command('remove', 'nobody@example.com')
        self.assertFalse(IntakeRecipient.objects.exists())

    def test_price(self):
        ServicePlan.objects.create(
            service='physio', name='Fisio', monthly_price='180.00', scope='-'
        )
        self.run_command('price', 'physio', '199,90')
        self.assertEqual(ServicePlan.objects.get().monthly_price, Decimal('199.90'))
        for bad in ('0', 'muito'):
            with self.assertRaises(CommandError):
                self.run_command('price', 'physio', bad)
        with self.assertRaises(CommandError):
            self.run_command('price', 'nutrition', '150')
        self.assertEqual(ServicePlan.objects.get().monthly_price, Decimal('199.90'))
