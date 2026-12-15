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

# Third Party
from drf_spectacular.utils import (
    extend_schema,
    inline_serializer,
)
from rest_framework import (
    serializers,
    status,
    viewsets,
)
from rest_framework.decorators import action
from rest_framework.permissions import (
    AllowAny,
    IsAuthenticated,
)
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

# wger
from wger.intake import (
    payments,
    questionnaire,
)
from wger.intake.models import Payment


logger = logging.getLogger(__name__)


class PaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payment
        fields = ['id', 'services', 'title', 'amount', 'status', 'method', 'created', 'paid_at']
        read_only_fields = fields


class StartSerializer(serializers.Serializer):
    services = serializers.ListField(child=serializers.CharField(max_length=20), min_length=1)


class PaymentViewSet(viewsets.ReadOnlyModelViewSet):
    """
    The person's payments of the plans. Creating one starts a checkout at
    Mercado Pago at the server's price and answers the address to pay at.
    """

    permission_classes = [IsAuthenticated]
    serializer_class = PaymentSerializer

    def get_queryset(self):
        return Payment.objects.filter(user=self.request.user)

    def get_throttles(self):
        if self.action == 'create':
            self.throttle_scope = 'payment_start'
            return [ScopedRateThrottle()]
        return []

    @extend_schema(
        request=StartSerializer,
        responses={
            201: inline_serializer(
                'PaymentStart',
                {'id': serializers.UUIDField(), 'checkout_url': serializers.URLField()},
            )
        },
    )
    def create(self, request):
        if not payments.enabled():
            return Response(
                {'code': 'payments_disabled'}, status=status.HTTP_503_SERVICE_UNAVAILABLE
            )
        serializer = StartSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        services = questionnaire.clean_services(serializer.validated_data['services'])
        if not services:
            return Response({'services': ['Unknown service.']}, status=status.HTTP_400_BAD_REQUEST)
        if payments.needs_review(request.user, services):
            return Response({'code': 'team_review'}, status=status.HTTP_409_CONFLICT)
        try:
            payment, url = payments.start(request.user, services)
        except ValueError:
            return Response(
                {'services': ['Service without an active plan.']},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except payments.PaymentError as error:
            logger.warning('Checkout could not be created: %s', error)
            return Response({'code': 'provider_error'}, status=status.HTTP_502_BAD_GATEWAY)
        return Response({'id': payment.pk, 'checkout_url': url}, status=status.HTTP_201_CREATED)

    @extend_schema(
        request=inline_serializer('PaymentCheck', {'payment_id': serializers.CharField()}),
        responses={200: PaymentSerializer},
    )
    @action(detail=True, methods=['post'])
    def check(self, request, pk=None):
        """
        Reads the status from Mercado Pago when the person comes back from its
        page (its payment_id in the return address), before the notice arrives
        """
        payment = self.get_object()
        provider_id = str(request.data.get('payment_id', ''))
        if provider_id.isdigit() and payments.enabled():
            try:
                data = payments.fetch(provider_id)
                if str(data.get('external_reference')) == str(payment.pk):
                    payments.update(provider_id)
                    payment.refresh_from_db()
            except payments.PaymentError as error:
                logger.warning('Payment could not be checked: %s', error)
        return Response(PaymentSerializer(payment).data)


class PaymentNoticeView(APIView):
    """
    Mercado Pago's notice of a payment (webhook): trusted only with a valid
    signature, and the status is read back from Mercado Pago
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(exclude=True)
    def post(self, request):
        body = request.data if isinstance(request.data, dict) else {}
        kind = request.query_params.get('type') or body.get('type')
        data = body.get('data') if isinstance(body.get('data'), dict) else {}
        data_id = str(request.query_params.get('data.id') or data.get('id') or '')
        if kind != 'payment':
            return Response(status=status.HTTP_200_OK)
        if not payments.enabled():
            return Response(status=status.HTTP_503_SERVICE_UNAVAILABLE)
        if not payments.valid_signature(
            request.headers.get('x-signature', ''),
            request.headers.get('x-request-id', ''),
            data_id,
        ):
            return Response(status=status.HTTP_401_UNAUTHORIZED)
        try:
            payments.update(data_id)
        except payments.PaymentError as error:
            # Mercado Pago sends the notice again later
            logger.warning('Payment notice could not be checked: %s', error)
            return Response(status=status.HTTP_502_BAD_GATEWAY)
        return Response(status=status.HTTP_200_OK)
