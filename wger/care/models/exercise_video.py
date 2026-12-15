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
import pathlib
import uuid

# Django
from django.contrib.auth.models import User
from django.db import models
from django.dispatch import receiver
from django.utils import timezone

# wger
from wger.care.models.organization import Organization
from wger.care.storage import private_storage


def exercise_video_upload_dir(instance, filename):
    ext = pathlib.Path(filename).suffix.lower()
    return f'care/exercise-videos/{instance.organization_id}/{uuid.uuid4()}{ext}'


class TeamExerciseVideo(models.Model):
    """
    A demonstration video an organization recorded for an exercise of the
    library, shown to its professionals and to the patients they follow
    """

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['organization', 'exercise'],
                name='unique_team_video_per_exercise',
            ),
        ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4)

    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name='exercise_videos',
    )

    exercise = models.ForeignKey(
        'exercises.Exercise',
        on_delete=models.CASCADE,
        related_name='+',
    )

    file = models.FileField(
        storage=private_storage,
        upload_to=exercise_video_upload_dir,
        max_length=200,
    )

    note = models.CharField(max_length=300, blank=True)
    """Short cue shown with the video, e.g. 'keep the knees over the feet'"""

    uploaded_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        related_name='+',
    )

    updated = models.DateTimeField(default=timezone.now)

    def __str__(self):
        return f'{self.organization_id} {self.exercise_id}'

    def get_owner_object(self):
        return None


@receiver(models.signals.post_delete, sender=TeamExerciseVideo)
def delete_video_file(sender, instance: TeamExerciseVideo, **kwargs):
    if instance.file:
        instance.file.delete(save=False)
