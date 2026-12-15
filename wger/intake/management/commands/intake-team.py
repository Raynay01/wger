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
import re
from decimal import (
    Decimal,
    InvalidOperation,
)

# Django
from django.core.exceptions import ValidationError
from django.core.management.base import (
    BaseCommand,
    CommandError,
)
from django.core.validators import validate_email

# wger
from wger.intake.models import (
    ComboDiscount,
    IntakeRecipient,
    PlanOption,
    ServicePlan,
)


class Command(BaseCommand):
    """
    The team that receives the intakes and the plan prices, from the server's
    shell (the admin is not published on the internet)
    """

    help = 'Lists or changes the intake recipients and the plan prices'

    def add_arguments(self, parser):
        actions = parser.add_subparsers(dest='action')
        actions.add_parser('list', help='Recipients, plans and discounts')
        add = actions.add_parser('add', help='Adds or updates a recipient')
        add.add_argument('email')
        add.add_argument('--name', required=True)
        add.add_argument('--whatsapp', default='', help='With area code, e.g. 14999990000')
        remove = actions.add_parser('remove', help='Turns a recipient off')
        remove.add_argument('email')
        price = actions.add_parser('price', help='Sets the monthly price of a plan')
        price.add_argument('service', choices=['nutrition', 'physio', 'training'])
        price.add_argument('value', help='e.g. 180 or 179.90')
        option = actions.add_parser('option', help='Changes a card of the plan choice')
        option.add_argument('key', help='e.g. nutrition, training, nutrition-training, physio')
        switch = option.add_mutually_exclusive_group()
        switch.add_argument('--on', dest='active', action='store_true', default=None)
        switch.add_argument('--off', dest='active', action='store_false')
        for field in ('title', 'tagline', 'description', 'conditions'):
            option.add_argument(f'--{field}')
        option.add_argument('--benefits', help='Separated by ;')

    def handle(self, action=None, **options):
        if action == 'add':
            self._add(options['email'], options['name'], options['whatsapp'])
        elif action == 'remove':
            updated = IntakeRecipient.objects.filter(email__iexact=options['email']).update(
                active=False
            )
            if not updated:
                raise CommandError(f'No recipient with {options["email"]}')
        elif action == 'price':
            self._price(options['service'], options['value'])
        elif action == 'option':
            self._option(options)
        self._list()

    def _add(self, email: str, name: str, whatsapp: str):
        email = email.strip().lower()
        try:
            validate_email(email)
        except ValidationError as exc:
            raise CommandError(f'Invalid e-mail: {email}') from exc
        digits = re.sub(r'\D', '', whatsapp)
        if digits and not 10 <= len(digits) <= 13:
            raise CommandError('WhatsApp needs the area code, e.g. 14999990000')
        # Stored with the country code, as wa.me wants it
        if len(digits) in (10, 11):
            digits = f'55{digits}'
        existing = IntakeRecipient.objects.filter(email__iexact=email).first()
        if existing:
            existing.email, existing.name, existing.whatsapp = email, name, digits
            existing.active = True
            existing.save()
        else:
            IntakeRecipient.objects.create(email=email, name=name, whatsapp=digits)

    def _price(self, service: str, value: str):
        try:
            price = Decimal(value.replace(',', '.'))
        except InvalidOperation as exc:
            raise CommandError(f'Invalid price: {value}') from exc
        if price <= 0:
            raise CommandError('The price must be above zero')
        if not ServicePlan.objects.filter(service=service).update(
            monthly_price=price.quantize(Decimal('0.01'))
        ):
            raise CommandError(f'No plan for {service}')

    def _option(self, options: dict):
        option = PlanOption.objects.filter(key=options['key']).first()
        if option is None:
            keys = ', '.join(PlanOption.objects.values_list('key', flat=True))
            raise CommandError(f'No card {options["key"]} (cards: {keys})')
        if options['active'] is not None:
            option.active = options['active']
        for field in ('title', 'tagline', 'description', 'conditions'):
            if options[field] is not None:
                setattr(option, field, options[field].strip())
        if options['benefits'] is not None:
            option.benefits = '\n'.join(
                b.strip() for b in options['benefits'].split(';') if b.strip()
            )
        option.save()

    def _list(self):
        self.stdout.write('Recipients:')
        for recipient in IntakeRecipient.objects.all():
            state = '' if recipient.active else ' (off)'
            self.stdout.write(
                f'  {recipient.name} <{recipient.email}> {recipient.whatsapp or "-"}{state}'
            )
        self.stdout.write('Plans:')
        for plan in ServicePlan.objects.order_by('order'):
            self.stdout.write(f'  {plan.service}: {plan.name}, R$ {plan.monthly_price}')
        for discount in ComboDiscount.objects.order_by('services'):
            self.stdout.write(f'  {discount.services} services: {discount.percent}% off')
        self.stdout.write('Cards:')
        for option in PlanOption.objects.all():
            state = '' if option.active else ' (off)'
            self.stdout.write(f'  {option.key}: {option.title} [{option.services}]{state}')
