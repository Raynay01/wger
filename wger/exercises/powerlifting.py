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
Powerlifting variations missing from the public library (pause, tempo, bar
positions, partial pulls), added by name only: the team records the video
"""

# Standard Library
import uuid
from dataclasses import dataclass

# Django
from django.db import transaction

# wger
from wger.core.models import (
    Language,
    License,
)
from wger.exercises.free_exercise_db import (
    CC0,
    normalize,
)
from wger.exercises.models import (
    Exercise,
    ExerciseCategory,
    Translation,
)


AUTHOR = 'ALMOVA (variações de powerlifting)'
NAMESPACE = uuid.UUID('6f1d3c52-2b0e-4d8e-9a57-1f6a3b0c9d21')

# Key, Portuguese name, English name, category
VARIATIONS = [
    ('pause-squat', 'Agachamento com pausa', 'Pause Squat', 'Legs'),
    ('tempo-squat', 'Agachamento com cadência controlada (tempo)', 'Tempo Squat', 'Legs'),
    ('low-bar-squat', 'Agachamento com barra baixa (low bar)', 'Low Bar Squat', 'Legs'),
    ('high-bar-squat', 'Agachamento com barra alta (high bar)', 'High Bar Squat', 'Legs'),
    (
        'safety-bar-squat',
        'Agachamento com barra de segurança (safety bar)',
        'Safety Bar Squat',
        'Legs',
    ),
    ('spoto-press', 'Supino Spoto (pausa acima do peito)', 'Spoto Press', 'Chest'),
    (
        'touch-and-go-bench',
        'Supino toque e volta (touch and go)',
        'Touch and Go Bench Press',
        'Chest',
    ),
    ('feet-up-bench', 'Supino com pés elevados (feet up)', 'Feet-Up Bench Press', 'Chest'),
    ('tempo-bench', 'Supino com cadência controlada (tempo)', 'Tempo Bench Press', 'Chest'),
    ('paused-deadlift', 'Levantamento terra com pausa', 'Paused Deadlift', 'Back'),
    (
        'tempo-deadlift',
        'Levantamento terra com cadência controlada (tempo)',
        'Tempo Deadlift',
        'Back',
    ),
    ('halting-deadlift', 'Levantamento terra até o joelho (halting)', 'Halting Deadlift', 'Back'),
    ('block-pull', 'Levantamento terra do bloco (block pull)', 'Block Pull', 'Back'),
    ('paused-sumo-deadlift', 'Levantamento terra sumô com pausa', 'Paused Sumo Deadlift', 'Back'),
    (
        'deficit-sumo-deadlift',
        'Levantamento terra sumô com déficit',
        'Deficit Sumo Deadlift',
        'Back',
    ),
    ('sumo-block-pull', 'Levantamento terra sumô do bloco', 'Sumo Block Pull', 'Back'),
]


@dataclass
class ImportResult:
    created: int = 0
    updated: int = 0
    skipped_known: int = 0


def exercise_uuid(key: str) -> uuid.UUID:
    return uuid.uuid5(NAMESPACE, key)


@transaction.atomic
def import_variations() -> ImportResult:
    """Creates or updates the variations; one with a name already in the library is skipped"""
    result = ImportResult()
    english = Language.objects.get(short_name='en')
    portuguese = Language.objects.get(short_name='pt')
    license, _ = License.objects.get_or_create(
        short_name=CC0,
        defaults={
            'full_name': 'Creative Commons Public Domain 1.0',
            'url': 'https://creativecommons.org/publicdomain/zero/1.0/',
        },
    )
    ours = [exercise_uuid(key) for key, *_ in VARIATIONS]
    known = {
        normalize(name)
        for name in Translation.objects.exclude(exercise__uuid__in=ours).values_list(
            'name', flat=True
        )
    }
    for key, name_pt, name_en, category_name in VARIATIONS:
        if normalize(name_pt) in known or normalize(name_en) in known:
            result.skipped_known += 1
            continue
        category = (
            ExerciseCategory.objects.filter(name=category_name).first()
            or ExerciseCategory.objects.order_by('pk').first()
        )
        exercise, created = Exercise.objects.update_or_create(
            uuid=exercise_uuid(key),
            defaults={'category': category, 'license': license, 'license_author': AUTHOR},
        )
        for language, name in ((english, name_en), (portuguese, name_pt)):
            Translation.objects.update_or_create(
                exercise=exercise,
                language=language,
                defaults={
                    'name': name,
                    'description_source': '',
                    'license': license,
                    'license_author': AUTHOR,
                },
            )
        if created:
            result.created += 1
        else:
            result.updated += 1
    return result
