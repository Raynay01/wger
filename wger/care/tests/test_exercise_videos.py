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
from unittest import mock

# Django
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse

# Third Party
from rest_framework import status
from rest_framework.test import APITestCase

# wger
from wger.care.models import (
    Membership,
    MembershipRole,
    RelationshipStatus,
    TeamExerciseVideo,
)
from wger.care.tests.test_messages import (
    VIDEO,
    MessageScenarioMixin,
)
from wger.core.tests.base_testcase import BaseTestCase
from wger.exercises.models import Exercise


def mp4(name: str = 'agachamento.mp4', content: bytes = VIDEO) -> SimpleUploadedFile:
    return SimpleUploadedFile(name, content, content_type='video/mp4')


class TeamExerciseVideoTestCase(MessageScenarioMixin, BaseTestCase, APITestCase):
    """
    Demonstration videos of an organization for the exercises of the library
    """

    def setUp(self):
        super().setUp()
        self.exercise = Exercise.objects.first()
        self.organization = self.trainer.care_memberships.first().organization
        self.list_url = reverse('exercise-team-video-list')

    def upload(self, user=None, organization=None, **data):
        self.client.force_authenticate(user or self.trainer)
        data.setdefault('file', mp4())
        data['organization'] = str((organization or self.organization).pk)
        data['exercise'] = self.exercise.pk
        return self.client.post(self.list_url, data, format='multipart')

    def visible(self, user):
        self.client.force_authenticate(user)
        return self.client.get(self.list_url, {'exercise': self.exercise.pk}).data['results']

    def file(self, user, video_id):
        self.client.force_authenticate(user)
        return self.client.get(reverse('exercise-team-video-file', kwargs={'pk': video_id}))

    def test_professional_records_and_patient_watches(self):
        """The team's video plays for its professionals and the patients they follow"""
        response = self.upload(note='Joelhos na direção dos pés')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        video_id = response.data['id']
        self.assertNotIn('file', response.data)

        for user in (self.trainer, self.patient):
            self.assertEqual(
                [v['note'] for v in self.visible(user)], ['Joelhos na direção dos pés']
            )
            served = self.file(user, video_id)
            self.assertEqual(served.status_code, 200)
            self.assertEqual(b''.join(served.streaming_content), VIDEO)

    def test_others_do_not_see_it(self):
        """Other organizations, patients of others and ended follow-ups see nothing"""
        video_id = self.upload().data['id']
        stranger = self.make_user('rp_stranger')
        self.training_rel.status = RelationshipStatus.ENDED
        self.training_rel.save()

        for user in (self.physio, stranger, self.patient):
            self.assertEqual(self.visible(user), [])
            self.assertEqual(self.file(user, video_id).status_code, 404)

    def test_colleague_of_the_organization(self):
        """Every professional of the organization sees and replaces the team's videos"""
        self.upload()
        colleague = self.make_user('rp_colleague')
        Membership.objects.create(
            organization=self.organization, user=colleague, role=MembershipRole.PROFESSIONAL
        )
        self.assertEqual(len(self.visible(colleague)), 1)
        self.assertEqual(self.upload(user=colleague).status_code, 201)

        reception = self.make_user('rp_reception')
        Membership.objects.create(
            organization=self.organization, user=reception, role=MembershipRole.RECEPTION
        )
        self.assertEqual(self.upload(user=reception).status_code, 400)

    def test_only_members_record(self):
        """A professional of another organization cannot record for this one"""
        response = self.upload(user=self.physio)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('organization', response.data)
        self.assertFalse(TeamExerciseVideo.objects.exists())

    def test_new_recording_replaces_the_old(self):
        """One video per exercise and organization: a new recording replaces the file"""
        first = self.upload().data['id']
        old_file = TeamExerciseVideo.objects.get().file.path
        self.assertTrue(pathlib.Path(old_file).exists())

        with self.captureOnCommitCallbacks(execute=True):
            second = self.upload(file=mp4('nova.mov'), note='Versão nova')
        self.assertEqual(second.data['id'], first)
        self.assertEqual(TeamExerciseVideo.objects.count(), 1)
        self.assertEqual(self.visible(self.patient)[0]['note'], 'Versão nova')
        self.assertFalse(pathlib.Path(old_file).exists())

    def test_delete(self):
        """Members delete the video and its file; patients cannot"""
        video_id = self.upload().data['id']
        path = pathlib.Path(TeamExerciseVideo.objects.get().file.path)
        url = reverse('exercise-team-video-detail', kwargs={'pk': video_id})

        self.client.force_authenticate(self.patient)
        self.assertEqual(self.client.delete(url).status_code, 403)
        self.client.force_authenticate(self.trainer)
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertFalse(path.exists())

    def test_only_videos(self):
        """Photos, fake videos and files over the size limit are refused"""
        self.assertEqual(self.upload(file=mp4('foto.jpg', b'\xff\xd8\xff')).status_code, 400)
        self.assertEqual(self.upload(file=mp4('falso.mp4', b'not a video')).status_code, 400)
        with mock.patch('wger.care.exercise_videos.MAX_VIDEO_MB', 0):
            response = self.upload()
        self.assertEqual(response.status_code, 400)
        self.assertFalse(TeamExerciseVideo.objects.exists())
