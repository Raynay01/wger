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
import json
from urllib.parse import (
    parse_qs,
    unquote,
    urlsplit,
)

# Django
from django.conf import settings
from django.contrib.sessions.models import Session
from django.core.cache import cache
from django.test import (
    Client,
    override_settings,
)
from django.urls import reverse

# Third Party
from rest_framework import status
from rest_framework.test import APITestCase

# wger
from wger.care.tests.helpers import CareScenarioMixin
from wger.care.tests.test_login_age import days_later
from wger.core.models import LongLivedSession
from wger.core.tests.base_testcase import BaseTestCase


class AppHandoffTestCase(CareScenarioMixin, BaseTestCase, APITestCase):
    """
    The web app hands its login over to the mobile app: an account without a
    password (Google) can log in to the app, a professional's 30 days still
    count from the web login
    """

    def setUp(self):
        super().setUp()
        cache.clear()
        self.build_team()

    def login(self, user) -> dict:
        user.set_password('senha-teste-123')
        user.save()
        response = Client().post(
            reverse('headless:app:account:login'),
            data=json.dumps({'username': user.username, 'password': 'senha-teste-123'}),
            content_type='application/json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.content)
        return response.json()['meta']

    def handoff(self, access_token: str, state: str = 'abc_DEF-123'):
        return Client().post(
            reverse('care-app-handoff'),
            data=json.dumps({'state': state}),
            content_type='application/json',
            HTTP_AUTHORIZATION=f'Bearer {access_token}',
        )

    def app_token(self, return_uri: str) -> tuple[str, dict]:
        parts = urlsplit(return_uri)
        self.assertEqual(
            f'{parts.scheme}://{parts.netloc}', f'{settings.APP_AUTH_SCHEME}://app-auth'
        )
        fragment = parse_qs(parts.fragment)
        return unquote(fragment['token'][0]), fragment

    def refresh(self, refresh_token: str):
        return Client().post(
            reverse('headless:app:tokens:refresh'),
            data=json.dumps({'refresh_token': refresh_token}),
            content_type='application/json',
        )

    def test_the_app_gets_a_login_of_its_own(self):
        web = self.login(self.patient)
        response = self.handoff(web['access_token'])
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.content)

        token, fragment = self.app_token(response.json()['return_uri'])
        self.assertEqual(fragment['state'], ['abc_DEF-123'])
        self.assertNotEqual(token, web['refresh_token'])
        self.assertEqual(self.refresh(token).status_code, status.HTTP_200_OK)
        # The web login keeps working next to it
        self.assertEqual(self.refresh(web['refresh_token']).status_code, status.HTTP_200_OK)

    def test_a_state_that_is_not_a_nonce_is_not_echoed(self):
        web = self.login(self.patient)
        response = self.handoff(web['access_token'], state='"><script>')
        _token, fragment = self.app_token(response.json()['return_uri'])
        self.assertNotIn('state', fragment)

    def test_only_with_the_login_token_of_the_web_app(self):
        self.assertIn(
            self.handoff('').status_code,
            (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN),
        )
        # A browser session of the server's own pages does not mint app logins here
        self.client.force_login(self.patient)
        response = self.client.post(reverse('care-app-handoff'), {}, format='json')
        self.assertIn(
            response.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN)
        )

    def test_not_after_the_web_logout(self):
        """An access token that is still unexpired does not outlive its session here"""
        web = self.login(self.patient)
        Session.objects.all().delete()
        response = self.handoff(web['access_token'])
        self.assertNotEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(LongLivedSession.objects.exists())

    @override_settings(CARE_PROFESSIONAL_LOGIN_DAYS=30)
    def test_a_professional_keeps_the_limit_of_the_web_login(self):
        web = self.login(self.trainer)
        clock = days_later(29)
        response = self.handoff(web['access_token'])
        clock.stop()
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.content)
        token, _fragment = self.app_token(response.json()['return_uri'])

        # Day 31 counted from the web login, not two days after the handover
        clock = days_later(31)
        response = self.refresh(token)
        clock.stop()
        self.assertNotEqual(response.status_code, status.HTTP_200_OK)

    def test_limited_per_user(self):
        web = self.login(self.patient)
        for _ in range(10):
            self.assertEqual(self.handoff(web['access_token']).status_code, status.HTTP_200_OK)
        self.assertEqual(
            self.handoff(web['access_token']).status_code,
            status.HTTP_429_TOO_MANY_REQUESTS,
        )
