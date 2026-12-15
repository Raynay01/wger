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
import unicodedata

# Django
from django.db import transaction
from django.utils.translation import gettext_lazy as _

# Third Party
from rest_framework import (
    mixins,
    serializers,
    viewsets,
)
from rest_framework.permissions import IsAuthenticated

# wger
from wger.care import policy
from wger.care.models import Organization
from wger.core.models import (
    Language,
    License,
)
from wger.exercises.api.serializers import get_default_license
from wger.exercises.models import (
    Exercise,
    ExerciseCategory,
    Translation,
)


def _plain(name: str) -> str:
    """Name without accents, case or repeated spaces, to find duplicates"""
    text = unicodedata.normalize('NFD', name)
    text = ''.join(c for c in text if not unicodedata.combining(c))
    return ' '.join(text.lower().split())


class TeamExerciseSerializer(serializers.Serializer):
    """
    An exercise a team adds to the library because it's missing there, named in
    Portuguese. It joins the shared library; videos stay with the team.
    """

    id = serializers.IntegerField(read_only=True)
    organization = serializers.PrimaryKeyRelatedField(
        queryset=Organization.objects.all(), write_only=True
    )
    name = serializers.CharField(min_length=3, max_length=200)
    category = serializers.PrimaryKeyRelatedField(queryset=ExerciseCategory.objects.all())
    description = serializers.CharField(
        max_length=1500, required=False, allow_blank=True, write_only=True
    )

    def validate_organization(self, value):
        if not policy.is_caring_member(self.context['request'].user, value):
            raise serializers.ValidationError(_('You are not a professional of this organization.'))
        return value

    def validate_name(self, value):
        value = ' '.join(value.split())
        plain = _plain(value)
        for exercise_id, name in Translation.objects.filter(
            language__short_name__in=('pt', 'en')
        ).values_list('exercise_id', 'name'):
            if _plain(name) == plain:
                raise serializers.ValidationError(
                    _('This exercise already exists in the library (number %(id)s).')
                    % {'id': exercise_id}
                )
        return value

    def create(self, validated_data):
        user = self.context['request'].user
        license = License.objects.filter(pk=get_default_license().pk).first()
        author = user.get_full_name() or user.username
        with transaction.atomic():
            exercise = Exercise.objects.create(
                category=validated_data['category'],
                license=license,
                license_author=author,
            )
            Translation.objects.create(
                exercise=exercise,
                language=Language.objects.get(short_name='pt'),
                name=validated_data['name'],
                description_source=validated_data.get('description', ''),
                license=license,
                license_author=author,
            )
        return {'id': exercise.id, 'name': validated_data['name'], 'category': exercise.category}


class TeamExerciseViewSet(mixins.CreateModelMixin, viewsets.GenericViewSet):
    """
    Adds a missing exercise to the library, for professionals of an organization
    """

    serializer_class = TeamExerciseSerializer
    permission_classes = (IsAuthenticated,)
    throttle_scope = 'exercise_create'
