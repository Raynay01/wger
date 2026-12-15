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

"""On-demand search of branded products and ready meals at Open Food Facts (Brazil)"""

# Standard Library
import hashlib
import logging

# Django
from django.core.cache import cache

# Third Party
import requests

# wger
from wger.utils.requests import wger_headers


logger = logging.getLogger(__name__)

SEARCH_URL = 'https://br.openfoodfacts.org/cgi/search.pl'
FIELDS = 'code,product_name,product_name_pt,brands,quantity,nutriments'
PAGE_SIZE = 24
CACHE_SECONDS = 24 * 60 * 60
MIN_TERM = 3


class SearchUnavailable(Exception):
    """Open Food Facts did not answer"""


def _number(nutriments: dict, key: str) -> float | None:
    value = nutriments.get(f'{key}_100g')
    try:
        return round(float(value), 1) if value is not None else None
    except (TypeError, ValueError):
        return None


def _product(raw: dict) -> dict | None:
    code = str(raw.get('code') or '').strip()
    name = (raw.get('product_name_pt') or raw.get('product_name') or '').strip()
    nutriments = raw.get('nutriments') or {}
    energy = _number(nutriments, 'energy-kcal')
    # Products without a barcode or calories can't be imported as ingredients
    if not code.isdigit() or not name or energy is None:
        return None
    return {
        'code': code,
        'name': name[:200],
        'brand': (raw.get('brands') or '').split(',')[0].strip()[:200],
        'quantity': (raw.get('quantity') or '')[:50],
        'energy': energy,
        'protein': _number(nutriments, 'proteins'),
        'carbohydrates': _number(nutriments, 'carbohydrates'),
        'fat': _number(nutriments, 'fat'),
    }


def search(term: str) -> list[dict]:
    """Products sold in Brazil that match the term, with nutrients per 100 g"""
    term = ' '.join(term.split())[:100]
    if len(term) < MIN_TERM:
        return []

    key = 'off-search:' + hashlib.sha256(term.lower().encode()).hexdigest()
    cached = cache.get(key)
    if cached is not None:
        return cached

    try:
        response = requests.get(
            SEARCH_URL,
            params={
                'search_terms': term,
                'search_simple': 1,
                'action': 'process',
                'json': 1,
                'page_size': PAGE_SIZE,
                'fields': FIELDS,
            },
            headers=wger_headers(),
            timeout=(5, 10),
        )
        response.raise_for_status()
        raw_products = response.json().get('products') or []
    except (requests.RequestException, ValueError) as e:
        logger.info(f'Open Food Facts search failed: {e.__class__.__name__}')
        raise SearchUnavailable from e

    seen = set()
    products = []
    for raw in raw_products:
        product = _product(raw) if isinstance(raw, dict) else None
        if product and product['code'] not in seen:
            seen.add(product['code'])
            products.append(product)

    cache.set(key, products, CACHE_SECONDS)
    return products
