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
The monthly subscription of the professionals: a free trial when the account
first uses the professional area, then a month per payment. Exempt accounts
(set with the pro-access command) never pay. Data is never deleted: an
expired account only loses the API until it pays.
"""

# Standard Library
import datetime
from decimal import Decimal

# Django
from django.conf import settings
from django.contrib.auth.models import User
from django.db import transaction
from django.utils import timezone

# wger
from wger.care import mfa
from wger.care.models import ProfessionalAccess


def required(user) -> bool:
    """Whether the subscription applies to this account"""
    return bool(
        settings.CARE_PROFESSIONAL_SUBSCRIPTION
        and user is not None
        and user.is_authenticated
        and mfa.is_professional(user)
    )


def access(user: User) -> ProfessionalAccess:
    """The account's access, starting the free trial on first use"""
    found, _ = ProfessionalAccess.objects.get_or_create(
        user=user,
        defaults={
            'trial_ends': timezone.now()
            + datetime.timedelta(days=settings.CARE_PROFESSIONAL_TRIAL_DAYS)
        },
    )
    return found


def status(user) -> dict:
    """What the account has: state, dates and the monthly price"""
    price = str(Decimal(settings.CARE_PROFESSIONAL_PRICE))
    if not required(user):
        return {'state': 'not_required', 'trial_ends': None, 'paid_until': None, 'price': price}
    found = access(user)
    now = timezone.now()
    if found.exempt:
        state = 'exempt'
    elif found.paid_until and found.paid_until > now:
        state = 'active'
    elif found.trial_ends > now:
        state = 'trial'
    else:
        state = 'expired'
    return {
        'state': state,
        'trial_ends': found.trial_ends,
        'paid_until': found.paid_until,
        'price': price,
    }


def blocked(user) -> bool:
    """Whether the account has to pay before using the professional area"""
    return required(user) and status(user)['state'] == 'expired'


def extend(user: User, days: int = 30) -> ProfessionalAccess:
    """Adds paid days after today or after the paid time left"""
    access(user)
    with transaction.atomic():
        found = ProfessionalAccess.objects.select_for_update().get(user=user)
        start = max(timezone.now(), found.paid_until or found.trial_ends)
        found.paid_until = start + datetime.timedelta(days=days)
        found.save(update_fields=['paid_until'])
    return found
