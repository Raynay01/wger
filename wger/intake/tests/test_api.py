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
import importlib
import io
import shutil
import tempfile
from decimal import Decimal

# Django
from django.apps import apps
from django.contrib.auth.models import User
from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse

# Third Party
from allauth.account.models import EmailAddress
from allauth.mfa.totp.internal.auth import (
    TOTP,
    generate_totp_secret,
)
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase

# wger
from wger.care.export import export_user_data
from wger.care.models import (
    ConsentKind,
    ConsentRecord,
)
from wger.core.tests.base_testcase import BaseTestCase
from wger.intake.models import (
    ComboDiscount,
    Intake,
    IntakeDocument,
    IntakeRecipient,
    IntakeStatus,
    ServicePlan,
)


PDF = b'%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n'

# The answers that complete an intake of physiotherapy
PHYSIO_ANSWERS = {
    'data_nascimento': '1990-05-20',
    'sexo': 'feminino',
    'whatsapp': '14 99999-0000',
    'altura': 165,
    'peso': 62,
    'motivo_procura': 'dor',
    'queixa_principal': 'Dor no joelho direito ao subir escadas',
    'inicio': '6_semanas_3_meses',
    'tem_dor': 'sim',
    'regioes_dor': ['joelho_d'],
    'dor_agora': 6,
    'historico_lesoes': ['entorse'],
    'condicoes': ['hipertensao'],
    'usa_medicamentos': 'nao',
    'sinais_alerta': ['perda_peso'],
    'parq_dor_peito': 'nao',
    'objetivos_reabilitacao': ['reduzir_dor', 'esporte'],
    'consentimento': True,
}


def png() -> SimpleUploadedFile:
    buffer = io.BytesIO()
    Image.new('RGB', (20, 20), 'white').save(buffer, format='PNG')
    return SimpleUploadedFile('exame do joelho.png', buffer.getvalue(), content_type='image/png')


@override_settings(WEB_APP_URL='https://almova.test')
class IntakeApiTestCase(BaseTestCase, APITestCase):
    """
    The intake from the choice of services to the notice to the team: saved
    while answering, sent once, read only by its owner and the team
    """

    def setUp(self):
        super().setUp()
        # The plans of the data migration, which the test database skips
        for order, (service, price, scope) in enumerate(
            (
                ('nutrition', '199.00', 'Plano alimentar.'),
                ('training', '149.00', 'Treino no app.'),
                ('physio', '180.00', 'Sessões presenciais não estão incluídas sem limite.'),
            )
        ):
            ServicePlan.objects.create(
                service=service, name=service, monthly_price=price, scope=scope, order=order
            )
        ComboDiscount.objects.create(services=2, percent='10.00')
        ComboDiscount.objects.create(services=3, percent='15.00')

        self.media = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.media, ignore_errors=True)
        override = override_settings(PRIVATE_MEDIA_ROOT=self.media)
        override.enable()
        self.addCleanup(override.disable)

        self.patient = User.objects.create_user('paciente', 'paciente@example.com', 'x')
        self.other = User.objects.create_user('outra', 'outra@example.com', 'x')
        self.recipient = User.objects.create_user('fisio', 'equipe@example.com', 'x')
        EmailAddress.objects.create(
            user=self.recipient, email='Equipe@example.com', verified=True, primary=True
        )
        IntakeRecipient.objects.create(
            name='Equipe', email='equipe@example.com', whatsapp='5514999990000'
        )
        IntakeRecipient.objects.create(name='Sócia', email='socia@example.com')

    def start(self, services=('physio',)) -> dict:
        self.client.force_authenticate(self.patient)
        response = self.client.post(
            reverse('intake-list'), {'services': list(services)}, format='json'
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        return response.data

    def save(self, intake_id: str, answers: dict):
        return self.client.patch(
            reverse('intake-detail', kwargs={'pk': intake_id}),
            {'answers': answers},
            format='json',
        )

    def submit(self, intake_id: str):
        with self.captureOnCommitCallbacks(execute=True):
            return self.client.post(reverse('intake-submit', kwargs={'pk': intake_id}))

    def test_form_and_offer_are_public(self):
        response = self.client.get(reverse('intake-form'), {'services': 'physio,training'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['services'], ['training', 'physio'])
        self.assertIn('lombar', response.data['body_regions'])

        response = self.client.get(reverse('intake-offer'), {'services': 'nutrition,training'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['total'], '348.00')
        self.assertEqual(response.data['discount_percent'], '10.00')
        self.assertEqual(response.data['total_with_discount'], '313.20')
        self.assertEqual(
            response.data['contacts'], [{'name': 'Equipe', 'whatsapp': '5514999990000'}]
        )

    def test_physio_plan_states_its_scope(self):
        response = self.client.get(reverse('intake-offer'), {'services': 'physio'})
        plan = response.data['plans'][0]
        self.assertEqual(plan['monthly_price'], '180.00')
        self.assertIn('não estão incluídas sem limite', plan['scope'])
        self.assertEqual(response.data['total_with_discount'], '180.00')

    def test_the_data_migration_seeds_the_provisional_plans(self):
        ServicePlan.objects.all().delete()
        ComboDiscount.objects.all().delete()
        importlib.import_module('wger.intake.migrations.0002_plans').add_plans(apps, None)

        physio = ServicePlan.objects.get(service='physio')
        self.assertEqual(str(physio.monthly_price), '180.00')
        self.assertIn('não estão incluídas sem limite', physio.scope)
        self.assertEqual(ServicePlan.objects.count(), 3)
        self.assertEqual(
            list(ComboDiscount.objects.values_list('services', 'percent')),
            [(2, Decimal('10.00')), (3, Decimal('15.00'))],
        )

    def test_one_draft_at_a_time(self):
        first = self.start(['nutrition'])
        second = self.start(['nutrition', 'physio'])
        self.assertEqual(first['id'], second['id'])
        self.assertEqual(second['services'], ['nutrition', 'physio'])
        self.assertEqual(Intake.objects.count(), 1)

    def test_autosave_keeps_valid_answers_and_reports_the_others(self):
        intake = self.start()
        response = self.save(intake['id'], {'peso': 62, 'dor_agora': 15, 'inventada': 'x'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['answers'], {'peso': 62})
        self.assertEqual(list(response.data['errors']), ['dor_agora'])

        # An emptied answer goes away
        response = self.save(intake['id'], {'peso': None})
        self.assertEqual(response.data['answers'], {})

    def test_the_birthdate_lives_in_the_profile(self):
        intake = self.start()
        response = self.save(intake['id'], {'data_nascimento': '1990-05-20'})
        self.assertEqual(response.data['answers']['data_nascimento'], '1990-05-20')
        self.assertEqual(Intake.objects.get().answers, {})
        self.patient.userprofile.refresh_from_db()
        self.assertEqual(self.patient.userprofile.birthdate, datetime.date(1990, 5, 20))

    def test_submit_needs_the_visible_required_answers(self):
        intake = self.start()
        self.save(intake['id'], {**PHYSIO_ANSWERS, 'queixa_principal': None, 'consentimento': None})
        response = self.submit(intake['id'])
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(sorted(response.data['missing']), ['consentimento', 'queixa_principal'])
        self.assertEqual(len(mail.outbox), 0)

    def test_submit_records_consent_and_tells_the_team(self):
        intake = self.start()
        self.save(intake['id'], PHYSIO_ANSWERS)
        response = self.submit(intake['id'])
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data['status'], IntakeStatus.SUBMITTED)
        self.assertEqual(response.data['offer']['plans'][0]['service'], 'physio')
        self.assertEqual(
            [s['option'] for s in response.data['warning_signs']],
            ['perda_peso'],
        )
        consent = ConsentRecord.objects.get(user=self.patient)
        self.assertEqual(consent.kind, ConsentKind.HEALTH_DATA)
        self.assertEqual(consent.reference, intake['id'])

        self.assertEqual(
            sorted(m.to[0] for m in mail.outbox), ['equipe@example.com', 'socia@example.com']
        )
        notice = mail.outbox[0]
        self.assertIn('Fisioterapia e reabilitação', notice.subject)
        self.assertIn('sinais de alerta', notice.subject)
        self.assertIn('Dor no joelho direito ao subir escadas', notice.body)
        self.assertIn('Pressão alta', notice.body)
        self.assertIn(f'https://almova.test/pro/triagem/{intake["id"]}', notice.body)
        self.assertIsNotNone(Intake.objects.get().notified_at)

    def test_sent_once_and_not_changed_afterwards(self):
        intake = self.start()
        self.save(intake['id'], PHYSIO_ANSWERS)
        self.submit(intake['id'])
        self.assertEqual(self.submit(intake['id']).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            self.save(intake['id'], {'peso': 90}).status_code, status.HTTP_400_BAD_REQUEST
        )
        self.assertEqual(Intake.objects.get().answers['peso'], 62)

    def test_only_the_owner_reads_the_draft(self):
        intake = self.start()
        self.client.force_authenticate(self.other)
        response = self.client.get(reverse('intake-detail', kwargs={'pk': intake['id']}))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.save(intake['id'], {'peso': 50}).status_code, 404)

    def test_documents_images_and_pdfs_only(self):
        intake = self.start()
        url = reverse('intake-add-document', kwargs={'pk': intake['id']})
        pdf = SimpleUploadedFile('laudo.pdf', PDF, content_type='application/pdf')
        response = self.client.post(url, {'file': pdf}, format='multipart')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data['kind'], 'pdf')
        self.assertEqual(response.data['name'], 'laudo.pdf')
        response = self.client.post(url, {'file': png()}, format='multipart')
        self.assertEqual(response.data['kind'], 'image')

        text = SimpleUploadedFile('virus.pdf.exe', b'MZ not a document', content_type='text/plain')
        response = self.client.post(url, {'file': text}, format='multipart')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(IntakeDocument.objects.count(), 2)
        # The stored name says nothing about the person
        self.assertNotIn('joelho', IntakeDocument.objects.last().file.name)

    def test_documents_are_read_by_the_owner_and_the_team_only(self):
        intake = self.start()
        self.client.post(
            reverse('intake-add-document', kwargs={'pk': intake['id']}),
            {'file': SimpleUploadedFile('laudo.pdf', PDF)},
            format='multipart',
        )
        document = IntakeDocument.objects.get()
        url = reverse('intake-document-file', kwargs={'pk': document.pk})

        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response['Content-Type'], 'application/pdf')
        self.assertEqual(b''.join(response.streaming_content), PDF)

        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(url).status_code, status.HTTP_404_NOT_FOUND)
        # The team does not read drafts
        self.client.force_authenticate(self.recipient)
        self.assertEqual(self.client.get(url).status_code, status.HTTP_404_NOT_FOUND)

        self.client.force_authenticate(self.patient)
        self.save(intake['id'], PHYSIO_ANSWERS)
        self.submit(intake['id'])
        self.client.force_authenticate(self.recipient)
        self.assertEqual(self.client.get(url).status_code, status.HTTP_200_OK)

    def test_the_team_reads_submitted_intakes(self):
        intake = self.start()
        self.save(intake['id'], PHYSIO_ANSWERS)
        self.submit(intake['id'])
        self.start(['nutrition'])  # a new draft, not shown to the team

        self.client.force_authenticate(self.recipient)
        response = self.client.get(reverse('intake-team-list'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual([i['id'] for i in response.data], [intake['id']])
        self.assertEqual(response.data[0]['warning_signs'], 1)

        response = self.client.get(reverse('intake-team-detail', kwargs={'pk': intake['id']}))
        self.assertEqual(response.data['person']['whatsapp'], '14 99999-0000')
        items = {i['id']: i['answer'] for s in response.data['report'] for i in s['items']}
        self.assertEqual(items['regioes_dor'], 'Joelho direito')
        self.assertEqual(items['data_nascimento'], '20/05/1990')

    def test_not_for_people_outside_the_team(self):
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(reverse('intake-team-list')).status_code, 403)
        # A recipient's address that the user did not verify does not count
        EmailAddress.objects.create(user=self.other, email='socia@example.com', verified=False)
        self.assertEqual(self.client.get(reverse('intake-team-list')).status_code, 403)
        # Nor does a recipient that was turned off
        IntakeRecipient.objects.update(active=False)
        self.client.force_authenticate(self.recipient)
        self.assertEqual(self.client.get(reverse('intake-team-list')).status_code, 403)

    @override_settings(CARE_PROFESSIONAL_MFA=True)
    def test_the_team_needs_two_step_verification(self):
        intake = self.start()
        self.client.post(
            reverse('intake-add-document', kwargs={'pk': intake['id']}),
            {'file': SimpleUploadedFile('laudo.pdf', PDF)},
            format='multipart',
        )
        self.save(intake['id'], PHYSIO_ANSWERS)
        self.submit(intake['id'])
        file_url = reverse('intake-document-file', kwargs={'pk': IntakeDocument.objects.get().pk})

        self.client.force_authenticate(self.recipient)
        response = self.client.get(reverse('intake-team-list'))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response.data['code'], 'mfa_required')
        self.assertEqual(self.client.get(file_url).status_code, status.HTTP_404_NOT_FOUND)

        TOTP.activate(self.recipient, generate_totp_secret())
        self.assertEqual(self.client.get(reverse('intake-team-list')).status_code, 200)
        self.assertEqual(self.client.get(file_url).status_code, status.HTTP_200_OK)

    def test_without_recipients_nothing_is_sent_and_the_intake_still_goes_through(self):
        IntakeRecipient.objects.all().delete()
        intake = self.start()
        self.save(intake['id'], PHYSIO_ANSWERS)
        self.assertEqual(self.submit(intake['id']).status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 0)
        self.assertIsNone(Intake.objects.get().notified_at)

    def test_in_the_export_and_gone_with_the_account(self):
        intake = self.start()
        self.save(intake['id'], PHYSIO_ANSWERS)
        self.client.post(
            reverse('intake-add-document', kwargs={'pk': intake['id']}),
            {'file': SimpleUploadedFile('laudo.pdf', PDF)},
            format='multipart',
        )
        exported = export_user_data(self.patient)['intakes']
        self.assertEqual(
            exported[0]['answers']['queixa_principal'], PHYSIO_ANSWERS['queixa_principal']
        )
        self.assertEqual(exported[0]['documents'], ['laudo.pdf'])

        document = IntakeDocument.objects.get()
        storage, name = document.file.storage, document.file.name
        self.assertTrue(storage.exists(name))
        self.patient.delete()
        self.assertFalse(Intake.objects.exists())
        self.assertFalse(storage.exists(name))
