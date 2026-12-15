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
from django.contrib import admin

# wger
from wger.intake.models import (
    ComboDiscount,
    Intake,
    IntakeRecipient,
    Payment,
    PlanOption,
    ServicePlan,
)


@admin.register(ServicePlan)
class ServicePlanAdmin(admin.ModelAdmin):
    """Prices and scope of the plans shown at the end of the intake"""

    list_display = ['name', 'service', 'monthly_price', 'active', 'order']
    list_editable = ['monthly_price', 'active', 'order']


@admin.register(PlanOption)
class PlanOptionAdmin(admin.ModelAdmin):
    """The cards of the plan choice on the site and in the app"""

    list_display = ['title', 'key', 'services', 'highlight', 'active', 'order']
    list_editable = ['highlight', 'active', 'order']


@admin.register(ComboDiscount)
class ComboDiscountAdmin(admin.ModelAdmin):
    list_display = ['services', 'percent']
    list_editable = ['percent']


@admin.register(IntakeRecipient)
class IntakeRecipientAdmin(admin.ModelAdmin):
    """Who gets the notice of a finished intake and may read it on the site"""

    list_display = ['name', 'email', 'whatsapp', 'active']
    list_editable = ['active']


@admin.register(Intake)
class IntakeAdmin(admin.ModelAdmin):
    """Read only: the answers are the person's, the team reads them on the site"""

    list_display = ['user', 'services', 'status', 'submitted_at', 'notified_at']
    list_filter = ['status']
    fields = ['user', 'services', 'status', 'submitted_at', 'notified_at']
    readonly_fields = fields

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    """Read only: the status comes from Mercado Pago, refunds are made there"""

    list_display = ['user', 'title', 'amount', 'status', 'method', 'created', 'paid_at']
    list_filter = ['status']
    fields = [
        'user',
        'title',
        'services',
        'amount',
        'status',
        'method',
        'provider_payment_id',
        'created',
        'paid_at',
        'notified_at',
    ]
    readonly_fields = fields

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
