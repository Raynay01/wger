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
import uuid

# Django
from django.contrib.auth.models import User
from django.db import models
from django.db.models.signals import post_delete
from django.dispatch import receiver
from django.utils.translation import gettext_lazy as _

# wger
from wger.care.storage import private_storage
from wger.intake.questionnaire import (
    NUTRITION,
    PHYSIO,
    TRAINING,
    clean_services,
)
from wger.utils.uuid import uuid7


class Service(models.TextChoices):
    NUTRITION = NUTRITION, _('Nutrition')
    TRAINING = TRAINING, _('Training')
    PHYSIO = PHYSIO, _('Physiotherapy and rehabilitation')


class ServicePlan(models.Model):
    """
    The monthly follow-up offered for a service, with its price and scope,
    edited by the team in the admin. A plan does not promise unlimited
    sessions: the scope says what is included.
    """

    class Meta:
        ordering = ['order', 'name']

    service = models.CharField(max_length=20, choices=Service.choices, unique=True)
    name = models.CharField(max_length=100)
    monthly_price = models.DecimalField(max_digits=8, decimal_places=2)
    scope = models.TextField(help_text='What the plan includes, shown to the person')
    active = models.BooleanField(default=True)
    order = models.PositiveSmallIntegerField(default=0)

    def __str__(self):
        return f'{self.name} (R$ {self.monthly_price})'

    def get_owner_object(self):
        return None


class ComboDiscount(models.Model):
    """Discount on the sum of the plans when several services are chosen together"""

    class Meta:
        ordering = ['services']

    services = models.PositiveSmallIntegerField(unique=True, help_text='Number of services')
    percent = models.DecimalField(max_digits=5, decimal_places=2)

    def __str__(self):
        return f'{self.services} serviços: {self.percent}%'

    def get_owner_object(self):
        return None


class PlanOption(models.Model):
    """
    A card of the plan choice on the site and in the app (nutrition, training,
    both together, physiotherapy). The texts and the switch are edited by the
    team; the price comes from the plans of its services and the combo discount.
    """

    class Meta:
        ordering = ['order', 'key']

    key = models.SlugField(max_length=30, unique=True)
    services = models.CharField(
        max_length=60,
        help_text='Services of the card, comma separated (nutrition, training, physio)',
    )
    title = models.CharField(max_length=60)
    tagline = models.CharField(max_length=160, blank=True)
    description = models.TextField(blank=True, help_text='Short presentation of the service')
    benefits = models.TextField(blank=True, help_text='One benefit per line')
    conditions = models.CharField(
        max_length=200,
        blank=True,
        help_text='Period and conditions shown with the price',
    )
    highlight = models.BooleanField(default=False)
    active = models.BooleanField(default=True)
    order = models.PositiveSmallIntegerField(default=0)

    def __str__(self):
        return self.title

    def service_list(self) -> list[str]:
        return clean_services(self.services.split(','))

    def benefit_list(self) -> list[str]:
        return [line.strip() for line in self.benefits.splitlines() if line.strip()]

    def get_owner_object(self):
        return None


class IntakeRecipient(models.Model):
    """Who on the team is told about a finished intake and can read it"""

    class Meta:
        ordering = ['name']

    name = models.CharField(max_length=100)
    email = models.EmailField(unique=True)
    whatsapp = models.CharField(
        max_length=20,
        blank=True,
        help_text='With country code and area code, digits only (e.g. 5514999990000)',
    )
    active = models.BooleanField(default=True)

    def __str__(self):
        return f'{self.name} <{self.email}>'

    def get_owner_object(self):
        return None


class IntakeStatus(models.TextChoices):
    DRAFT = 'draft', _('Draft')
    SUBMITTED = 'submitted', _('Submitted')


class Intake(models.Model):
    """
    The intake questionnaire a person fills in for the chosen services, saved
    while they answer and sent to the team at the end
    """

    class Meta:
        ordering = ['-created']

    id = models.UUIDField(primary_key=True, default=uuid7)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='intakes')
    services = models.JSONField(default=list)
    answers = models.JSONField(default=dict, blank=True)
    status = models.CharField(
        max_length=10,
        choices=IntakeStatus.choices,
        default=IntakeStatus.DRAFT,
    )
    warning_signs = models.JSONField(default=list, blank=True)
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    notified_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f'{self.user} {self.status} {self.created:%Y-%m-%d}'

    def get_owner_object(self):
        return self


def intake_upload_dir(instance, filename):
    """Random names: the original name may say something about the person"""
    return f'intake/{instance.intake_id}/{uuid.uuid4()}{pathlib.Path(filename).suffix.lower()}'


class DocumentKind(models.TextChoices):
    IMAGE = 'image', _('Image')
    PDF = 'pdf', _('PDF')


class IntakeDocument(models.Model):
    """An exam, report or referral the person attached, in private storage"""

    class Meta:
        ordering = ['created']

    id = models.UUIDField(primary_key=True, default=uuid7)
    intake = models.ForeignKey(Intake, on_delete=models.CASCADE, related_name='documents')
    file = models.FileField(storage=private_storage, upload_to=intake_upload_dir, max_length=200)
    name = models.CharField(max_length=200)
    kind = models.CharField(max_length=5, choices=DocumentKind.choices)
    created = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name

    def get_owner_object(self):
        return self.intake


@receiver(post_delete, sender=IntakeDocument)
def delete_document_file(sender, instance: IntakeDocument, **kwargs):
    """The file goes with its row, also when the account is deleted"""
    if instance.file:
        instance.file.delete(save=False)


class PaymentStatus(models.TextChoices):
    PENDING = 'pending', _('Pending')
    APPROVED = 'approved', _('Approved')
    REJECTED = 'rejected', _('Rejected')
    CANCELLED = 'cancelled', _('Cancelled')
    REFUNDED = 'refunded', _('Refunded')


class Payment(models.Model):
    """
    A monthly payment of a plan through Mercado Pago. The amount is fixed by
    the server when the payment starts; the card or Pix data never reach it.
    """

    class Meta:
        ordering = ['-created']

    id = models.UUIDField(primary_key=True, default=uuid7)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='payments')
    services = models.JSONField(default=list)
    title = models.CharField(max_length=120)
    amount = models.DecimalField(max_digits=8, decimal_places=2)
    status = models.CharField(
        max_length=10,
        choices=PaymentStatus.choices,
        default=PaymentStatus.PENDING,
    )
    preference_id = models.CharField(max_length=100, blank=True)
    provider_payment_id = models.CharField(max_length=40, null=True, blank=True, unique=True)
    method = models.CharField(max_length=40, blank=True)
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    notified_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f'{self.user} {self.title} R$ {self.amount} {self.status}'

    def get_owner_object(self):
        return self
