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
from django.db import models


class ProfessionalAccess(models.Model):
    """
    A professional's access to the professional area: a free trial, then the
    monthly subscription. Exempt accounts (the owners, partners) never pay.
    """

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='professional_access')
    trial_ends = models.DateTimeField()
    paid_until = models.DateTimeField(null=True, blank=True)
    exempt = models.BooleanField(default=False)
    note = models.CharField(max_length=200, blank=True)
    created = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f'{self.user} trial {self.trial_ends:%Y-%m-%d} paid {self.paid_until}'

    def get_owner_object(self):
        return self
