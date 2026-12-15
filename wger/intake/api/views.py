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
import datetime
import pathlib

# Django
from django.core.exceptions import ValidationError
from django.db import transaction
from django.http import FileResponse
from django.utils import timezone

# Third Party
from drf_spectacular.utils import (
    OpenApiParameter,
    extend_schema,
)
from PIL import Image
from rest_framework import (
    exceptions,
    status,
    viewsets,
)
from rest_framework.decorators import action
from rest_framework.parsers import (
    JSONParser,
    MultiPartParser,
)
from rest_framework.permissions import (
    AllowAny,
    IsAuthenticated,
)
from rest_framework.response import Response
from rest_framework.views import APIView

# wger
from wger.care.models import (
    ConsentKind,
    ConsentRecord,
)
from wger.intake import (
    payments,
    questionnaire,
    team,
)
from wger.intake.models import (
    DocumentKind,
    Intake,
    IntakeDocument,
    IntakeStatus,
)
from wger.utils.antivirus import scan_upload
from wger.utils.images import validate_image_static_no_animation


MAX_DOCUMENTS = 10
MAX_DOCUMENT_MB = 20

SERVICES_PARAMETER = OpenApiParameter(
    'services',
    str,
    description='Comma-separated: nutrition, training, physio',
)


def _services(request) -> list[str]:
    return questionnaire.clean_services(request.query_params.get('services', '').split(','))


class FormView(APIView):
    """The questionnaire for the chosen services, public so it can be previewed"""

    permission_classes = [AllowAny]

    @extend_schema(parameters=[SERVICES_PARAMETER], responses={200: dict})
    def get(self, request):
        services = _services(request)
        return Response(
            {
                'services': services,
                'labels': questionnaire.SERVICE_LABELS,
                'sections': questionnaire.form_json(services),
                'body_regions': questionnaire.BODY_REGIONS,
            }
        )


class OfferView(APIView):
    """The plans and prices for the chosen services, public"""

    permission_classes = [AllowAny]

    @extend_schema(parameters=[SERVICES_PARAMETER], responses={200: dict})
    def get(self, request):
        return Response({**team.offer(_services(request)), 'payments': payments.enabled()})


class PlanOptionsView(APIView):
    """The cards of the plan choice (texts, services and price), public"""

    permission_classes = [AllowAny]

    @extend_schema(responses={200: dict})
    def get(self, request):
        return Response({'options': team.plan_options()})


def _profile_answers(user) -> dict:
    """Answers kept in the profile, so personal data is not stored twice"""
    birthdate = user.userprofile.birthdate if hasattr(user, 'userprofile') else None
    return {'data_nascimento': birthdate.isoformat()} if birthdate else {}


def _document_json(document: IntakeDocument) -> dict:
    return {
        'id': str(document.pk),
        'name': document.name,
        'kind': document.kind,
        'created': document.created.isoformat(),
    }


def _intake_json(intake: Intake) -> dict:
    answers = {**intake.answers, **_profile_answers(intake.user)}
    return {
        'id': str(intake.pk),
        'services': intake.services,
        'answers': answers,
        'status': intake.status,
        'missing': questionnaire.missing(answers, intake.services),
        'warning_signs': questionnaire.warning_signs(answers, intake.services),
        'documents': [_document_json(d) for d in intake.documents.all()],
        'created': intake.created.isoformat(),
        'submitted_at': intake.submitted_at.isoformat() if intake.submitted_at else None,
    }


def _check_document(upload) -> str:
    """Validates an exam or report and returns its kind; images and PDFs only"""
    if upload.size > 1024 * 1024 * MAX_DOCUMENT_MB:
        raise ValidationError(f'O arquivo passa de {MAX_DOCUMENT_MB} MB.')
    upload.seek(0)
    if upload.read(5) == b'%PDF-':
        upload.seek(0)
        scan_upload(upload)
        upload.name = 'documento.pdf'
        return DocumentKind.PDF
    upload.seek(0)
    validate_image_static_no_animation(upload)
    upload.seek(0)
    image_format = Image.open(upload).format.lower()
    upload.seek(0)
    upload.name = f'documento.{image_format}'
    return DocumentKind.IMAGE


class IntakeViewSet(viewsets.GenericViewSet):
    """
    The person's own intake: started with the chosen services, saved while
    they answer (only answers of the questionnaire are kept), sent at the end
    """

    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser, MultiPartParser]
    # Only the uploads are limited (their action sets the scope)
    throttle_scope = None

    def get_queryset(self):
        return Intake.objects.filter(user=self.request.user).prefetch_related('documents')

    def _draft(self) -> Intake:
        intake = self.get_object()
        if intake.status != IntakeStatus.DRAFT:
            raise exceptions.ValidationError({'status': 'Esta anamnese já foi enviada.'})
        return intake

    @extend_schema(request=None, responses={200: dict})
    def list(self, request):
        return Response([_intake_json(i) for i in self.get_queryset()])

    @extend_schema(request=None, responses={200: dict})
    def retrieve(self, request, pk=None):
        return Response(_intake_json(self.get_object()))

    @extend_schema(request=dict, responses={201: dict})
    def create(self, request):
        """Starts an intake for the services, or continues the one in progress"""
        services = questionnaire.clean_services(request.data.get('services') or [])
        if not services:
            raise exceptions.ValidationError({'services': 'Escolha pelo menos um serviço.'})
        intake = self.get_queryset().filter(status=IntakeStatus.DRAFT).first()
        if intake is None:
            intake = Intake.objects.create(user=request.user, services=services)
        elif intake.services != services:
            intake.services = services
            intake.save(update_fields=['services', 'updated'])
        return Response(_intake_json(intake), status=status.HTTP_201_CREATED)

    @extend_schema(request=dict, responses={200: dict})
    def partial_update(self, request, pk=None):
        """
        Saves answers while the person goes along: the valid ones are kept,
        the others come back in "errors" without stopping the rest
        """
        intake = self._draft()
        if 'services' in request.data:
            services = questionnaire.clean_services(request.data.get('services') or [])
            if not services:
                raise exceptions.ValidationError({'services': 'Escolha pelo menos um serviço.'})
            intake.services = services
        incoming = request.data.get('answers') or {}
        if not isinstance(incoming, dict):
            raise exceptions.ValidationError({'answers': 'Respostas inválidas.'})
        cleaned, errors = questionnaire.clean_answers(incoming, intake.services)
        answers = {**intake.answers, **cleaned}
        # A question emptied by the person is removed
        for key, value in incoming.items():
            if value in (None, '', []) and key in answers:
                del answers[key]
        birthdate = answers.pop('data_nascimento', None)
        if birthdate:
            profile = request.user.userprofile
            profile.birthdate = datetime.date.fromisoformat(birthdate)
            profile.save(update_fields=['birthdate'])
        intake.answers = answers
        intake.save()
        return Response({**_intake_json(intake), 'errors': errors})

    @extend_schema(request=None, responses={200: dict})
    @action(detail=True, methods=['post'])
    def submit(self, request, pk=None):
        """Sends the intake to the team; the plans of its services come back"""
        with transaction.atomic():
            intake = self._draft()
            answers = {**intake.answers, **_profile_answers(request.user)}
            missing = questionnaire.missing(answers, intake.services)
            if missing:
                raise exceptions.ValidationError({'missing': missing})
            intake.status = IntakeStatus.SUBMITTED
            intake.submitted_at = timezone.now()
            intake.warning_signs = questionnaire.warning_signs(answers, intake.services)
            intake.save()
            ConsentRecord.objects.create(
                user=request.user,
                kind=ConsentKind.HEALTH_DATA,
                version=f'intake-{questionnaire.CONSENT_VERSION}',
                reference=str(intake.pk),
            )
            transaction.on_commit(lambda: team.notify_team(intake))
        return Response({**_intake_json(intake), 'offer': team.offer(intake.services)})

    @extend_schema(request={'multipart/form-data': dict}, responses={201: dict})
    @action(
        detail=True,
        methods=['post'],
        url_path='documents',
        throttle_scope='intake_upload',
    )
    def add_document(self, request, pk=None):
        """Attaches an exam, report or referral (image or PDF)"""
        intake = self._draft()
        upload = request.FILES.get('file')
        if upload is None:
            raise exceptions.ValidationError({'file': 'Escolha um arquivo.'})
        if intake.documents.count() >= MAX_DOCUMENTS:
            raise exceptions.ValidationError({'file': f'No máximo {MAX_DOCUMENTS} arquivos.'})
        name = pathlib.Path(upload.name).name[:200]
        try:
            kind = _check_document(upload)
        except ValidationError as error:
            raise exceptions.ValidationError({'file': error.messages}) from error
        document = IntakeDocument.objects.create(intake=intake, file=upload, name=name, kind=kind)
        return Response(_document_json(document), status=status.HTTP_201_CREATED)

    @extend_schema(request=None, responses={204: None})
    @action(detail=True, methods=['delete'], url_path=r'documents/(?P<document>[0-9a-f-]{36})')
    def remove_document(self, request, pk=None, document=None):
        intake = self._draft()
        deleted, _rows = intake.documents.filter(pk=document).delete()
        if not deleted:
            raise exceptions.NotFound()
        return Response(status=status.HTTP_204_NO_CONTENT)


def document_response(document: IntakeDocument) -> FileResponse:
    """The file, never run by the browser as anything but its own type"""
    suffix = pathlib.Path(document.file.name).suffix.lower().lstrip('.')
    content_type = 'application/pdf' if document.kind == DocumentKind.PDF else f'image/{suffix}'
    response = FileResponse(document.file.open('rb'), content_type=content_type)
    response['Content-Disposition'] = f'inline; filename="documento.{suffix}"'
    response['X-Content-Type-Options'] = 'nosniff'
    return response


class IntakeDocumentViewSet(viewsets.GenericViewSet):
    """The file of a document, for its owner and for the team"""

    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        documents = IntakeDocument.objects.select_related('intake')
        user = self.request.user
        if team.is_team(user) and not team.needs_mfa(user):
            return documents.filter(intake__status=IntakeStatus.SUBMITTED) | documents.filter(
                intake__user=self.request.user
            )
        return documents.filter(intake__user=self.request.user)

    @extend_schema(responses={(200, 'application/octet-stream'): bytes})
    @action(detail=True, methods=['get'])
    def file(self, request, pk=None):
        return document_response(self.get_object())


class TeamIntakeViewSet(viewsets.GenericViewSet):
    """The submitted intakes, only for the recipients configured in the admin"""

    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if not team.is_team(user):
            raise exceptions.PermissionDenied()
        # Health data: the same second step as the professional area
        if team.needs_mfa(user):
            raise exceptions.PermissionDenied(
                {
                    'detail': 'Ative a verificação em duas etapas para ler as anamneses.',
                    'code': 'mfa_required',
                }
            )
        return (
            Intake.objects.filter(status=IntakeStatus.SUBMITTED)
            .select_related('user')
            .prefetch_related('documents')
            .order_by('-submitted_at')
        )

    def _person(self, intake: Intake) -> dict:
        return {
            'name': intake.user.get_full_name() or intake.user.username,
            'email': intake.user.email,
            'whatsapp': intake.answers.get('whatsapp', ''),
        }

    @extend_schema(responses={200: dict})
    def list(self, request):
        return Response(
            [
                {
                    'id': str(i.pk),
                    'person': self._person(i),
                    'services': i.services,
                    'submitted_at': i.submitted_at.isoformat(),
                    'warning_signs': len(i.warning_signs),
                    'documents': i.documents.count(),
                }
                for i in self.get_queryset()
            ]
        )

    @extend_schema(responses={200: dict})
    def retrieve(self, request, pk=None):
        intake = self.get_object()
        answers = {**intake.answers, **_profile_answers(intake.user)}
        return Response(
            {
                'id': str(intake.pk),
                'person': self._person(intake),
                'services': intake.services,
                'submitted_at': intake.submitted_at.isoformat(),
                'warning_signs': intake.warning_signs,
                'summary': [
                    {'question': q, 'answer': a}
                    for q, a in questionnaire.summary(answers, intake.services)
                ],
                'report': questionnaire.report(answers, intake.services),
                'documents': [_document_json(d) for d in intake.documents.all()],
            }
        )
