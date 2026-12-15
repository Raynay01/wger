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
Demonstration videos the teams record for the exercises of the library
"""

# Django
from django.contrib.auth.models import User
from django.db.models import Q

# wger
from wger.care.models import (
    CARING_ROLES,
    OPEN_STATUSES,
    TeamExerciseVideo,
)


MAX_VIDEO_MB = 100
"""Phones record about a minute in this size; the antivirus scans up to 100 MB"""


def visible(user: User):
    """
    The videos of the organizations the user works in, and of those that
    follow the user as a patient
    """
    return TeamExerciseVideo.objects.filter(
        Q(
            organization__memberships__user=user,
            organization__memberships__is_active=True,
            organization__memberships__role__in=CARING_ROLES,
        )
        | Q(
            organization__relationships__patient=user,
            organization__relationships__status__in=OPEN_STATUSES,
        )
    ).distinct()
