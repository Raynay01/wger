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
import hashlib
import json
from unittest.mock import (
    MagicMock,
    patch,
)

# wger
from wger.core.models import Language
from wger.core.tests.base_testcase import WgerTestCase
from wger.exercises import free_exercise_db
from wger.exercises.free_exercise_db import (
    AUTHOR,
    exercise_uuid,
    import_exercises,
)
from wger.exercises.models import (
    Equipment,
    Exercise,
    ExerciseCategory,
    Muscle,
    Translation,
)


def entry(source_id: str, name: str, **fields) -> dict:
    return {
        'id': source_id,
        'name': name,
        'category': 'strength',
        'equipment': 'dumbbell',
        'primaryMuscles': ['biceps'],
        'secondaryMuscles': ['forearms'],
        'instructions': ['Stand up straight holding the dumbbells.', 'Curl the weights up.'],
        'images': [f'{source_id}/0.jpg'],
        **fields,
    }


class FreeExerciseDbTestCase(WgerTestCase):
    """
    Exercises of free-exercise-db the library does not have
    """

    def setUp(self):
        super().setUp()
        self.english = Language.objects.get(short_name='en')
        self.known = Translation.objects.filter(language=self.english).first()
        for name in ('Arms', 'Abs'):
            ExerciseCategory.objects.create(name=name)
        Muscle.objects.create(name='Biceps brachii', is_front=True)
        Equipment.objects.get_or_create(name='Dumbbell')

    def test_new_exercise(self):
        """A missing exercise is created with its category, muscles, equipment and steps"""
        result = import_exercises([entry('Hammer_Curl_X', 'Hammer Curl X')])
        self.assertEqual(result.created, 1)

        exercise = Exercise.objects.get(uuid=exercise_uuid('Hammer_Curl_X'))
        self.assertEqual(exercise.category.name, 'Arms')
        self.assertEqual(exercise.license.short_name, 'CC0')
        self.assertEqual(exercise.license_author, AUTHOR)
        self.assertEqual([m.name for m in exercise.muscles.all()], ['Biceps brachii'])
        self.assertEqual([e.name for e in exercise.equipment.all()], ['Dumbbell'])
        translation = exercise.translations.get(language=self.english)
        self.assertEqual(translation.name, 'Hammer Curl X')
        self.assertIn('Curl the weights up.', translation.description)

    def test_known_exercises_are_skipped(self):
        """An English name the library already has (any case or punctuation) is not added"""
        name = self.known.name.upper() + '!'
        result = import_exercises([entry('Known', name)])
        self.assertEqual(result.skipped_known, 1)
        self.assertFalse(Exercise.objects.filter(uuid=exercise_uuid('Known')).exists())

    def test_new_run_updates(self):
        """A second run updates the same exercise instead of adding another"""
        import_exercises([entry('Plank_X', 'Plank X', primaryMuscles=['abdominals'])])
        count = Exercise.objects.count()
        result = import_exercises([entry('Plank_X', 'Plank X', primaryMuscles=['abdominals'])])
        self.assertEqual((result.created, result.updated), (0, 1))
        self.assertEqual(Exercise.objects.count(), count)
        self.assertEqual(
            Exercise.objects.get(uuid=exercise_uuid('Plank_X')).category.name,
            'Abs',
        )

    def test_download_checks_the_content(self):
        """A file other than the pinned release is refused"""
        content = json.dumps([entry('A', 'A')]).encode()
        response = MagicMock(content=content)
        with patch('wger.exercises.free_exercise_db.requests.get', return_value=response):
            with patch.object(free_exercise_db, 'DATA_SHA256', 'other'):
                with self.assertRaises(ValueError):
                    free_exercise_db.download()
            with patch.object(free_exercise_db, 'DATA_SHA256', hashlib.sha256(content).hexdigest()):
                self.assertEqual(free_exercise_db.download()[0]['id'], 'A')

    def test_portuguese_name_for_stretching(self):
        """Stretching and mobility exercises get their Portuguese name, the steps stay in English"""
        portuguese, _ = Language.objects.get_or_create(
            short_name='pt', defaults={'full_name': 'Português'}
        )
        import_exercises(
            [
                entry('Hamstring_Stretch', 'Hamstring Stretch', category='stretching'),
                entry('Hammer_Curl_X', 'Hammer Curl X'),
            ]
        )

        stretch = Exercise.objects.get(uuid=exercise_uuid('Hamstring_Stretch'))
        translation = stretch.translations.get(language=portuguese)
        self.assertEqual(translation.name, 'Alongamento de posteriores da coxa')
        self.assertEqual(translation.description, '')
        self.assertTrue(stretch.translations.get(language=self.english).description)
        curl = Exercise.objects.get(uuid=exercise_uuid('Hammer_Curl_X'))
        self.assertFalse(curl.translations.filter(language=portuguese).exists())
