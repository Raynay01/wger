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
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

# Third Party
from drf_spectacular.utils import extend_schema
from rest_framework import (
    exceptions,
    mixins,
    serializers,
    viewsets,
)
from rest_framework.decorators import action
from rest_framework.parsers import (
    JSONParser,
    MultiPartParser,
)
from rest_framework.permissions import IsAuthenticated

# wger
from wger.care import (
    exercise_videos,
    messages,
    policy,
)
from wger.care.models import TeamExerciseVideo


class TeamExerciseVideoSerializer(serializers.ModelSerializer):
    """
    A team's demonstration video of an exercise. Sending one for an exercise
    that already has a video of the organization replaces it.
    """

    file = serializers.FileField(write_only=True)
    uploaded_by_name = serializers.SerializerMethodField()

    class Meta:
        model = TeamExerciseVideo
        fields = ['id', 'organization', 'exercise', 'file', 'note', 'uploaded_by_name', 'updated']
        read_only_fields = ['id', 'uploaded_by_name', 'updated']
        validators = []

    def get_uploaded_by_name(self, obj) -> str:
        user = obj.uploaded_by
        return (user.get_full_name() or user.username) if user else ''

    def validate_organization(self, value):
        if not policy.is_caring_member(self.context['request'].user, value):
            raise serializers.ValidationError(_('You are not a professional of this organization.'))
        return value

    def validate_file(self, value):
        try:
            messages.validate_video(value, max_mb=exercise_videos.MAX_VIDEO_MB)
        except DjangoValidationError as error:
            raise serializers.ValidationError(error.messages)
        return value

    def create(self, validated_data):
        with transaction.atomic():
            video, created = TeamExerciseVideo.objects.select_for_update().get_or_create(
                organization=validated_data['organization'],
                exercise=validated_data['exercise'],
                defaults={'file': validated_data['file']},
            )
            old = None if created else video.file.name
            if not created:
                video.file = validated_data['file']
            video.note = validated_data.get('note', '')
            video.uploaded_by = self.context['request'].user
            video.updated = timezone.now()
            video.save()
        if old:
            transaction.on_commit(lambda: video.file.storage.delete(old))
        return video


class TeamExerciseVideoViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """
    Demonstration videos the teams record for the exercises of the library

    Professionals see and send the videos of their organizations; patients
    see those of the organizations that follow them. Up to 100 MB (mp4, mov,
    webm), checked by the antivirus. The file is served by the `file`
    endpoint only, with support for range requests.
    """

    serializer_class = TeamExerciseVideoSerializer
    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser, MultiPartParser]
    filterset_fields = {'exercise': ['exact', 'in'], 'organization': ['exact']}

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return TeamExerciseVideo.objects.none()
        return exercise_videos.visible(self.request.user).select_related('uploaded_by')

    def perform_destroy(self, instance):
        if not policy.is_caring_member(self.request.user, instance.organization):
            raise exceptions.PermissionDenied()
        instance.delete()

    @extend_schema(responses={(200, 'application/octet-stream'): bytes})
    @action(detail=True, methods=['get'])
    def file(self, request, pk):
        """The video, with support for range requests"""
        return messages.attachment_response(request, self.get_object().file)
