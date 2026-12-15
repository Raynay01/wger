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
from django.contrib.auth.models import User
from django.core.management.base import (
    BaseCommand,
    CommandError,
)

# wger
from wger.care import subscription
from wger.care.models import ProfessionalAccess


class Command(BaseCommand):
    """
    The professionals' subscription: exempt an account (owners, partners),
    end an exemption, add paid days, or list the accounts
    """

    help = 'Exempt professionals from the subscription, add days or list the accounts'

    def add_arguments(self, parser):
        actions = parser.add_subparsers(dest='action', required=True)
        exempt = actions.add_parser('exempt', help='The account never pays')
        exempt.add_argument('email')
        exempt.add_argument('--note', default='')
        unexempt = actions.add_parser('unexempt', help='The account pays again')
        unexempt.add_argument('email')
        extend = actions.add_parser('extend', help='Adds paid days')
        extend.add_argument('email')
        extend.add_argument('--days', type=int, default=30)
        actions.add_parser('list', help='Lists the accounts and their state')

    def handle(self, *args, **options):
        action = options['action']
        if action != 'list':
            user = self._user(options['email'])
            access = subscription.access(user)
            if action == 'exempt':
                access.exempt = True
                access.note = options['note'][:200]
                access.save(update_fields=['exempt', 'note'])
            elif action == 'unexempt':
                access.exempt = False
                access.save(update_fields=['exempt'])
            elif action == 'extend':
                if options['days'] < 1:
                    raise CommandError('--days must be at least 1')
                subscription.extend(user, options['days'])
        self._list()

    def _user(self, email: str) -> User:
        users = list(User.objects.filter(email__iexact=email.strip()))
        if len(users) != 1:
            raise CommandError(f'No single account with the e-mail {email}')
        return users[0]

    def _list(self):
        for access in ProfessionalAccess.objects.select_related('user').order_by('user__email'):
            state = subscription.status(access.user)['state']
            paid = f'{access.paid_until:%d/%m/%Y}' if access.paid_until else '-'
            note = f' ({access.note})' if access.note else ''
            self.stdout.write(
                f'{access.user.email}: {state}, trial until {access.trial_ends:%d/%m/%Y}, '
                f'paid until {paid}{note}'
            )
