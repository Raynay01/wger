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
from django.core.management.base import BaseCommand

# wger
from wger.exercises.powerlifting import import_variations


class Command(BaseCommand):
    """
    Adds the powerlifting variations missing from the library, with names in
    Portuguese and English; running it again only updates them
    """

    help = 'Adds powerlifting variations (pause, tempo, bar positions, partial pulls)'

    def handle(self, **options):
        result = import_variations()
        self.stdout.write(
            self.style.SUCCESS(
                f'Created {result.created}, updated {result.updated}, '
                f'skipped {result.skipped_known} already in the library'
            )
        )
