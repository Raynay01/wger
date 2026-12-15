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
import logging

# Django
from django.utils.translation import gettext as _

# Third Party
from drf_spectacular.utils import (
    extend_schema,
    inline_serializer,
)
from rest_framework import (
    serializers,
    status,
)
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

# wger
from wger.care import subscription
from wger.intake import payments


logger = logging.getLogger(__name__)


class SubscriptionStatusSerializer(serializers.Serializer):
    state = serializers.ChoiceField(
        choices=['not_required', 'exempt', 'trial', 'active', 'expired']
    )
    trial_ends = serializers.DateTimeField(allow_null=True)
    paid_until = serializers.DateTimeField(allow_null=True)
    price = serializers.DecimalField(max_digits=8, decimal_places=2)
    payments = serializers.BooleanField()


class ProfessionalSubscriptionView(APIView):
    """
    The professional's monthly subscription: its state (GET) and a checkout
    of one more month at Mercado Pago (POST)
    """

    permission_classes = [IsAuthenticated]
    throttle_scope = 'payment_start'

    def get_throttles(self):
        return [ScopedRateThrottle()] if self.request.method == 'POST' else []

    @extend_schema(responses={200: SubscriptionStatusSerializer})
    def get(self, request):
        data = {**subscription.status(request.user), 'payments': payments.enabled()}
        return Response(SubscriptionStatusSerializer(data).data)

    @extend_schema(
        request=None,
        responses={
            201: inline_serializer(
                'SubscriptionCheckout',
                {'id': serializers.UUIDField(), 'checkout_url': serializers.URLField()},
            )
        },
    )
    def post(self, request):
        if not subscription.required(request.user):
            return Response(
                {'detail': _('This account has no professional subscription.')},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not payments.enabled():
            return Response(
                {'code': 'payments_disabled'}, status=status.HTTP_503_SERVICE_UNAVAILABLE
            )
        try:
            payment, url = payments.start_subscription(request.user)
        except payments.PaymentError as error:
            logger.warning('Subscription checkout could not be created: %s', error)
            return Response({'code': 'provider_error'}, status=status.HTTP_502_BAD_GATEWAY)
        return Response({'id': payment.pk, 'checkout_url': url}, status=status.HTTP_201_CREATED)
