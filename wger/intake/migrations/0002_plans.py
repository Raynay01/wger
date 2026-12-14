# Provisional plans and combo discounts, edited later in the admin.
# Prices researched in December 2026 for online follow-up in Brazil:
# nutrition about R$ 200-400 a month, online training R$ 150-400, physiotherapy
# R$ 180 as asked by the team.

# Standard Library
from decimal import Decimal

# Django
from django.db import migrations


PLANS = (
    (
        'nutrition',
        'Acompanhamento de Nutrição',
        Decimal('199.00'),
        'Avaliação nutricional, plano alimentar personalizado com substituições, ajustes '
        'conforme a sua evolução e conversa com a nutricionista pelo app. A frequência dos '
        'retornos é combinada com a profissional.',
        1,
    ),
    (
        'training',
        'Acompanhamento de Treino',
        Decimal('149.00'),
        'Avaliação inicial, treino personalizado no app com cargas e progressão, ajustes '
        'conforme a sua evolução e conversa com o profissional pelo app. Não inclui aulas '
        'presenciais.',
        2,
    ),
    (
        'physio',
        'Fisioterapia e Reabilitação',
        Decimal('180.00'),
        'Avaliação fisioterapêutica, plano de exercícios de reabilitação no app, '
        'acompanhamento da dor e da evolução e conversa com o fisioterapeuta pelo app. '
        'Sessões presenciais, quando indicadas, têm frequência e formato definidos pelo '
        'fisioterapeuta e não estão incluídas sem limite. Avaliação avulsa, pacotes de '
        'sessões e reabilitação pós-operatória podem ser combinados à parte.',
        3,
    ),
)

DISCOUNTS = ((2, Decimal('10.00')), (3, Decimal('15.00')))


def add_plans(apps, schema_editor):
    ServicePlan = apps.get_model('intake', 'ServicePlan')
    ComboDiscount = apps.get_model('intake', 'ComboDiscount')
    for service, name, price, scope, order in PLANS:
        ServicePlan.objects.get_or_create(
            service=service,
            defaults={'name': name, 'monthly_price': price, 'scope': scope, 'order': order},
        )
    for services, percent in DISCOUNTS:
        ComboDiscount.objects.get_or_create(services=services, defaults={'percent': percent})


class Migration(migrations.Migration):
    dependencies = [
        ('intake', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(add_plans, migrations.RunPython.noop),
    ]
