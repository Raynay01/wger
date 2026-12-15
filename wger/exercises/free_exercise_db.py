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
Exercises of free-exercise-db (public domain, The Unlicense) that the
library of wger.de does not have

Only the data is imported (name, muscles, equipment, instructions): the
project's photos have no clear license for commercial use. The exercises get
UUIDs derived from their free-exercise-db ids, so a new run updates them, and
exercises whose English name the library already has are skipped.
"""

# Standard Library
import hashlib
import json
import re
import uuid
from dataclasses import dataclass

# Django
from django.db import transaction

# Third Party
import requests

# wger
from wger.core.models import (
    Language,
    License,
)
from wger.exercises.free_exercise_db_pt import NAMES as PORTUGUESE_NAMES
from wger.exercises.models import (
    Equipment,
    Exercise,
    ExerciseCategory,
    Muscle,
    Translation,
)
from wger.utils.requests import (
    wger_headers,
    wger_request_timeout,
)


DATA_COMMIT = '583f22e9361376e76762d4bb95129254717a6cb5'
"""Release v1.1.0"""

DATA_URL = (
    f'https://raw.githubusercontent.com/yuhonas/free-exercise-db/{DATA_COMMIT}/dist/exercises.json'
)

DATA_SHA256 = '11a126919fd0778c7fc9b696ecee9f003876bd854f830d9def5fe02727884755'

AUTHOR = 'free-exercise-db (github.com/yuhonas/free-exercise-db), The Unlicense'

NAMESPACE = uuid.UUID('0c7d4f6e-6a4b-4d0e-9c55-6f1f3e0b6a61')

CC0 = 'CC0'

MAX_DESCRIPTION = 1800
"""The rendered description holds 2000 characters"""

MUSCLES = {
    'abdominals': 'Rectus abdominis',
    'biceps': 'Biceps brachii',
    'calves': 'Gastrocnemius',
    'chest': 'Pectoralis major',
    'forearms': 'Brachialis',
    'glutes': 'Gluteus maximus',
    'hamstrings': 'Biceps femoris',
    'lats': 'Latissimus dorsi',
    'lower back': 'Erector spinae',
    'middle back': 'Trapezius',
    'quadriceps': 'Quadriceps femoris',
    'shoulders': 'Anterior deltoid',
    'traps': 'Trapezius',
    'triceps': 'Triceps brachii',
}

CATEGORIES = {
    'abdominals': 'Abs',
    'biceps': 'Arms',
    'triceps': 'Arms',
    'forearms': 'Arms',
    'calves': 'Calves',
    'chest': 'Chest',
    'lats': 'Back',
    'middle back': 'Back',
    'lower back': 'Back',
    'traps': 'Back',
    'neck': 'Shoulders',
    'shoulders': 'Shoulders',
}
"""Category by primary muscle; the other muscles are legs"""

EQUIPMENT = {
    'barbell': 'Barbell',
    'dumbbell': 'Dumbbell',
    'body only': 'none (bodyweight exercise)',
    'cable': 'Cable machine',
    'kettlebells': 'Kettlebell',
    'bands': 'Resistance band',
    'exercise ball': 'Swiss Ball',
    'e-z curl bar': 'SZ-Bar',
}


@dataclass
class ImportResult:
    created: int = 0
    updated: int = 0
    skipped_known: int = 0


def normalize(name: str) -> str:
    return re.sub(r'[^a-z0-9]', '', name.lower())


def exercise_uuid(source_id: str) -> uuid.UUID:
    return uuid.uuid5(NAMESPACE, f'free-exercise-db:{source_id}')


def download() -> list[dict]:
    response = requests.get(DATA_URL, headers=wger_headers(), timeout=wger_request_timeout())
    response.raise_for_status()
    if hashlib.sha256(response.content).hexdigest() != DATA_SHA256:
        raise ValueError('free-exercise-db: unexpected file content')
    return json.loads(response.content)


def description(entry: dict) -> str:
    steps = [step.strip() for step in entry.get('instructions', []) if step.strip()]
    text = '\n'.join(f'{number}. {step}' for number, step in enumerate(steps, 1))
    if len(text) > MAX_DESCRIPTION:
        text = text[:MAX_DESCRIPTION].rsplit(' ', 1)[0] + '…'
    # The translation needs at least 40 characters
    return text if len(text) >= 40 else f'{entry["name"]}: {text or "see the name"}.'.ljust(40, ' ')


def category(entry: dict) -> ExerciseCategory:
    if entry.get('category') == 'cardio':
        name = 'Cardio'
    else:
        primary = (entry.get('primaryMuscles') or [''])[0]
        name = CATEGORIES.get(primary, 'Legs')
    return (
        ExerciseCategory.objects.filter(name=name).first()
        or ExerciseCategory.objects.order_by('pk').first()
    )


@transaction.atomic
def import_exercises(entries: list[dict]) -> ImportResult:
    result = ImportResult()
    english = Language.objects.get(short_name='en')
    portuguese = Language.objects.filter(short_name='pt').first()
    license, _ = License.objects.get_or_create(
        short_name=CC0,
        defaults={
            'full_name': 'Creative Commons Public Domain 1.0',
            'url': 'https://creativecommons.org/publicdomain/zero/1.0/',
        },
    )
    muscles = {m.name: m for m in Muscle.objects.all()}
    equipment = {e.name: e for e in Equipment.objects.all()}
    ours = {exercise_uuid(entry['id']) for entry in entries}
    known = {
        normalize(name)
        for name in Translation.objects.filter(language=english)
        .exclude(exercise__uuid__in=ours)
        .values_list('name', flat=True)
    }

    for entry in entries:
        if normalize(entry['name']) in known:
            result.skipped_known += 1
            continue
        exercise, created = Exercise.objects.update_or_create(
            uuid=exercise_uuid(entry['id']),
            defaults={
                'category': category(entry),
                'license': license,
                'license_author': AUTHOR,
            },
        )
        exercise.muscles.set(
            {
                muscles[MUSCLES[m]]
                for m in entry.get('primaryMuscles', [])
                if MUSCLES.get(m) in muscles
            }
        )
        exercise.muscles_secondary.set(
            {
                muscles[MUSCLES[m]]
                for m in entry.get('secondaryMuscles', [])
                if MUSCLES.get(m) in muscles
            }
        )
        tool = equipment.get(EQUIPMENT.get(entry.get('equipment') or '', ''))
        exercise.equipment.set([tool] if tool else [])
        Translation.objects.update_or_create(
            exercise=exercise,
            language=english,
            defaults={
                'name': entry['name'][:200],
                'description_source': description(entry),
                'license': license,
                'license_author': AUTHOR,
            },
        )
        if portuguese and entry['id'] in PORTUGUESE_NAMES:
            Translation.objects.update_or_create(
                exercise=exercise,
                language=portuguese,
                defaults={
                    'name': PORTUGUESE_NAMES[entry['id']],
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
