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

# wger
from wger.core.models import Language
from wger.core.tests.base_testcase import WgerTestCase
from wger.exercises.models import (
    Exercise,
    Translation,
)
from wger.exercises.powerlifting import (
    VARIATIONS,
    exercise_uuid,
    import_variations,
)


class PowerliftingImportTestCase(WgerTestCase):
    """The powerlifting variations are added once, in Portuguese and English"""

    def setUp(self):
        super().setUp()
        Language.objects.get_or_create(short_name='pt', defaults={'full_name': 'Português'})

    def test_adds_the_variations(self):
        result = import_variations()
        self.assertEqual(result.created, len(VARIATIONS))
        exercise = Exercise.objects.get(uuid=exercise_uuid('pause-squat'))
        self.assertEqual(
            set(exercise.translations.values_list('language__short_name', 'name')),
            {('en', 'Pause Squat'), ('pt', 'Agachamento com pausa')},
        )

    def test_runs_again_without_duplicates(self):
        import_variations()
        again = import_variations()
        self.assertEqual((again.created, again.updated), (0, len(VARIATIONS)))
        self.assertEqual(Translation.objects.filter(name='Spoto Press').count(), 1)

    def test_skips_a_name_already_in_the_library(self):
        Translation.objects.filter(pk=Translation.objects.first().pk).update(name='block pull')
        result = import_variations()
        self.assertEqual(result.skipped_known, 1)
        self.assertFalse(Exercise.objects.filter(uuid=exercise_uuid('block-pull')).exists())
