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
from unittest.mock import (
    MagicMock,
    patch,
)

# Django
from django.contrib.auth.models import User
from django.core.cache import cache
from django.urls import reverse

# Third Party
import requests
from rest_framework import status

# wger
from wger.core.tests.api_base_test import ApiBaseTestCase
from wger.core.tests.base_testcase import BaseTestCase


def off_response(products):
    response = MagicMock()
    response.json.return_value = {'products': products}
    return response


WHEY = {
    'code': '7891000000011',
    'product_name': 'Whey protein baunilha',
    'brands': 'Marca X, Outra',
    'quantity': '900 g',
    'nutriments': {
        'energy-kcal_100g': 390.44,
        'proteins_100g': 75,
        'carbohydrates_100g': '8.5',
        'fat_100g': 6,
    },
}


class OffSearchApiTestCase(BaseTestCase, ApiBaseTestCase):
    def setUp(self):
        super().setUp()
        cache.clear()
        self.search_url = reverse('api-ingredient-off-search-list')
        self.client.force_authenticate(User.objects.get(username='test'))

    @patch('wger.nutrition.off_search.requests.get')
    def test_results_per_100g(self, get):
        """Products are mapped per 100 g; ones without barcode, name or calories are dropped"""
        get.return_value = off_response(
            [
                WHEY,
                WHEY,
                {'code': '', 'product_name': 'Sem código', 'nutriments': {'energy-kcal_100g': 1}},
                {'code': '789', 'product_name': 'Sem calorias', 'nutriments': {}},
                {'code': '790', 'product_name': '', 'nutriments': {'energy-kcal_100g': 1}},
            ]
        )

        response = self.client.get(self.search_url, {'q': 'whey'})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response.data,
            [
                {
                    'code': '7891000000011',
                    'name': 'Whey protein baunilha',
                    'brand': 'Marca X',
                    'quantity': '900 g',
                    'energy': 390.4,
                    'protein': 75.0,
                    'carbohydrates': 8.5,
                    'fat': 6.0,
                }
            ],
        )
        self.assertEqual(get.call_args.kwargs['params']['search_terms'], 'whey')
        self.assertIn('br.openfoodfacts.org', get.call_args.args[0])

    @patch('wger.nutrition.off_search.requests.get')
    def test_cached(self, get):
        """The same term (any case or spacing) asks Open Food Facts only once"""
        get.return_value = off_response([WHEY])

        self.client.get(self.search_url, {'q': 'Whey  Protein'})
        response = self.client.get(self.search_url, {'q': 'whey protein'})

        self.assertEqual(len(response.data), 1)
        self.assertEqual(get.call_count, 1)

    @patch('wger.nutrition.off_search.requests.get')
    def test_short_term(self, get):
        """Terms under 3 letters return nothing without asking Open Food Facts"""
        response = self.client.get(self.search_url, {'q': 'wh'})

        self.assertEqual(response.data, [])
        get.assert_not_called()

    @patch('wger.nutrition.off_search.requests.get')
    def test_unavailable(self, get):
        """A timeout at Open Food Facts answers 503 and is not cached"""
        get.side_effect = requests.Timeout()

        response = self.client.get(self.search_url, {'q': 'whey'})
        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)

        get.side_effect = None
        get.return_value = off_response([WHEY])
        self.assertEqual(len(self.client.get(self.search_url, {'q': 'whey'}).data), 1)

    @patch('wger.nutrition.off_search.requests.get')
    def test_logged_out(self, get):
        """Only logged-in users can search"""
        self.client.force_authenticate(None)

        response = self.client.get(self.search_url, {'q': 'whey'})

        self.assertIn(response.status_code, (401, 403))
        get.assert_not_called()
