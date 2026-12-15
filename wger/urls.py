# -*- coding: utf-8 -*-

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
from django.conf import settings
from django.conf.urls import include
from django.conf.urls.i18n import i18n_patterns
from django.conf.urls.static import static
from django.contrib.sitemaps.views import (
    index,
    sitemap,
)
from django.urls import path

# Third Party
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerSplitView,
)
from rest_framework import routers
from rest_framework_simplejwt.views import (
    TokenRefreshView,
    TokenVerifyView,
)

# wger
from wger.care.api import (
    exercise_videos as care_exercise_videos,
    subscription as care_subscription,
    team_exercises as care_team_exercises,
    views as care_api_views,
)
from wger.core.api import views as core_api_views
from wger.exercises.api import views as exercises_api_views
from wger.exercises.sitemap import ExercisesSitemap
from wger.gallery.api import views as gallery_api_views
from wger.intake.api import payment_views as intake_payment_views, views as intake_api_views
from wger.manager.api import (
    periodization as periodization_api,
    views as manager_api_views,
)
from wger.measurements.api import views as measurements_api_views
from wger.nutrition.api import (
    assessment as nutrition_assessment_api,
    views as nutrition_api_views,
)
from wger.physio.api import views as physio_api_views
from wger.trophies.api import views as trophies_api_views
from wger.utils import oidc_auth
from wger.utils.api_schema import CachedSchemaGenerator
from wger.utils.generic_views import TextTemplateView
from wger.weight.api import views as weight_api_views


#
# REST API
#
router = routers.DefaultRouter()

# Care app
router.register(r'organization', care_api_views.OrganizationViewSet, basename='organization')
router.register(r'membership', care_api_views.MembershipViewSet, basename='membership')
router.register(
    r'professional-registration',
    care_api_views.ProfessionalRegistrationViewSet,
    basename='professional-registration',
)
router.register(
    r'care-relationship',
    care_api_views.CareRelationshipViewSet,
    basename='care-relationship',
)
router.register(r'access-grant', care_api_views.AccessGrantViewSet, basename='access-grant')
router.register(r'consent', care_api_views.ConsentRecordViewSet, basename='consent')
router.register(r'data-request', care_api_views.DataRequestViewSet, basename='data-request')
router.register(r'intake', intake_api_views.IntakeViewSet, basename='intake')
router.register(
    r'intake-document',
    intake_api_views.IntakeDocumentViewSet,
    basename='intake-document',
)
router.register(r'intake-team', intake_api_views.TeamIntakeViewSet, basename='intake-team')
router.register(r'payment', intake_payment_views.PaymentViewSet, basename='payment')
router.register(r'appointment', care_api_views.AppointmentViewSet, basename='appointment')
router.register(r'care-message', care_api_views.MessageViewSet, basename='care-message')
router.register(
    r'exercise-team-video',
    care_exercise_videos.TeamExerciseVideoViewSet,
    basename='exercise-team-video',
)
router.register(
    r'exercise-team-new',
    care_team_exercises.TeamExerciseViewSet,
    basename='exercise-team-new',
)
router.register(
    r'multidisciplinary-note',
    care_api_views.MultidisciplinaryNoteViewSet,
    basename='multidisciplinary-note',
)

# Physio app
router.register(
    r'physio-protocol',
    physio_api_views.PhysioProtocolViewSet,
    basename='physio-protocol',
)
router.register(
    r'protocol-exercise',
    physio_api_views.ProtocolExerciseViewSet,
    basename='protocol-exercise',
)
router.register(r'pain-record', physio_api_views.PainRecordViewSet, basename='pain-record')
router.register(
    r'nutritional-anamnesis',
    nutrition_assessment_api.NutritionalAnamnesisViewSet,
    basename='nutritional-anamnesis',
)
router.register(
    r'nutritional-assessment',
    nutrition_assessment_api.NutritionalAssessmentViewSet,
    basename='nutritional-assessment',
)
router.register(r'training-plan', periodization_api.TrainingPlanViewSet, basename='training-plan')
router.register(
    r'training-block', periodization_api.TrainingBlockViewSet, basename='training-block'
)
router.register(
    r'exercise-record',
    physio_api_views.ExerciseRecordViewSet,
    basename='exercise-record',
)
router.register(
    r'functional-assessment',
    physio_api_views.FunctionalAssessmentViewSet,
    basename='functional-assessment',
)

#
# Application
#

# Manager app
router.register(r'routine', manager_api_views.RoutineViewSet, basename='routine')
router.register(r'templates', manager_api_views.UserRoutineTemplateViewSet, basename='templates')
router.register(
    r'public-templates',
    manager_api_views.PublicRoutineTemplateViewSet,
    basename='public-templates',
)
router.register(
    r'workoutsession',
    manager_api_views.WorkoutSessionViewSet,
    basename='workoutsession',
)
router.register(
    r'day',
    manager_api_views.RoutineDayViewSet,
    basename='day',
)
router.register(
    r'slot',
    manager_api_views.SlotViewSet,
    basename='slot',
)
router.register(
    r'slot-entry',
    manager_api_views.SlotEntryViewSet,
    basename='slot-entry',
)
router.register(
    r'weight-config',
    manager_api_views.WeightConfigViewSet,
    basename='weight-config',
)
router.register(
    r'max-weight-config',
    manager_api_views.MaxWeightConfigViewSet,
    basename='max-weight-config',
)
router.register(
    r'repetitions-config',
    manager_api_views.RepetitionsConfigViewSet,
    basename='repetitions-config',
)
router.register(
    r'max-repetitions-config',
    manager_api_views.MaxRepetitionsConfigViewSet,
    basename='max-repetitions-config',
)
router.register(
    r'sets-config',
    manager_api_views.SetsConfigViewSet,
    basename='sets-config',
)
router.register(
    r'max-sets-config',
    manager_api_views.MaxSetsConfigViewSet,
    basename='max-sets-config',
)
router.register(
    r'rest-config',
    manager_api_views.RestConfigViewSet,
    basename='rest-config',
)
router.register(
    r'max-rest-config',
    manager_api_views.MaxRestConfigViewSet,
    basename='max-rest-config',
)
router.register(r'rir-config', manager_api_views.RiRConfigViewSet, basename='rir-config')
router.register(r'max-rir-config', manager_api_views.MaxRiRConfigViewSet, basename='max-rir-config')
router.register(r'workoutlog', manager_api_views.WorkoutLogViewSet, basename='workoutlog')

# Core app
router.register(r'language', core_api_views.LanguageViewSet, basename='language')
router.register(r'license', core_api_views.LicenseViewSet, basename='license')
# userprofile is not registered here: a user has exactly one profile, so it is
# a plain path without list or detail routes (see UserProfileView)
router.register(
    r'setting-repetitionunit',
    core_api_views.RepetitionUnitViewSet,
    basename='setting-repetition-unit',
)
router.register(
    r'setting-weightunit', core_api_views.RoutineWeightUnitViewSet, basename='setting-weight-unit'
)

# Exercises app
router.register(
    r'exerciseinfo',
    exercises_api_views.ExerciseInfoViewset,
    basename='exerciseinfo',
)

router.register(
    r'exercise-translation',
    exercises_api_views.ExerciseTranslationViewSet,
    basename='exercise-translation',
)
router.register(
    r'exercise',
    exercises_api_views.ExerciseViewSet,
    basename='exercise',
)
router.register(
    r'equipment',
    exercises_api_views.EquipmentViewSet,
    basename='equipment',
)
router.register(
    r'deletion-log',
    exercises_api_views.DeletionLogViewSet,
    basename='deletion-log',
)
router.register(
    r'exercisecategory',
    exercises_api_views.ExerciseCategoryViewSet,
    basename='exercisecategory',
)
router.register(
    r'video',
    exercises_api_views.ExerciseVideoViewSet,
    basename='video',
)
router.register(
    r'exerciseimage',
    exercises_api_views.ExerciseImageViewSet,
    basename='exerciseimage',
)
router.register(
    r'exercisecomment',
    exercises_api_views.ExerciseCommentViewSet,
    basename='exercisecomment',
)
router.register(
    r'exercisealias',
    exercises_api_views.ExerciseAliasViewSet,
    basename='exercisealias',
)
router.register(
    r'muscle',
    exercises_api_views.MuscleViewSet,
    basename='muscle',
)

# Nutrition app
router.register(r'ingredient', nutrition_api_views.IngredientViewSet, basename='api-ingredient')
router.register(
    r'ingredientinfo', nutrition_api_views.IngredientInfoViewSet, basename='api-ingredientinfo'
)
router.register(
    r'ingredient-off-search',
    nutrition_api_views.IngredientOffSearchViewSet,
    basename='api-ingredient-off-search',
)
router.register(
    r'ingredient-sync',
    nutrition_api_views.IngredientSyncViewSet,
    basename='api-ingredient-sync',
)
router.register(
    r'ingredientweightunit',
    nutrition_api_views.IngredientWeightUnitViewSet,
    basename='ingredientweightunit',
)
router.register(
    r'nutritionplan', nutrition_api_views.NutritionPlanViewSet, basename='nutritionplan'
)
router.register(
    r'nutritionplaninfo', nutrition_api_views.NutritionPlanInfoViewSet, basename='nutritionplaninfo'
)
router.register(r'nutritiondiary', nutrition_api_views.LogItemViewSet, basename='nutritiondiary')
router.register(r'meal', nutrition_api_views.MealViewSet, basename='meal')
router.register(r'mealitem', nutrition_api_views.MealItemViewSet, basename='mealitem')
router.register(
    r'substitution-option',
    nutrition_api_views.SubstitutionOptionViewSet,
    basename='substitution-option',
)
router.register(
    r'meal-adherence',
    nutrition_api_views.MealAdherenceViewSet,
    basename='meal-adherence',
)
router.register(r'water-log', nutrition_api_views.WaterLogViewSet, basename='water-log')
router.register(
    r'professional-food',
    nutrition_api_views.ProfessionalFoodViewSet,
    basename='professional-food',
)
router.register(r'ingredient-image', nutrition_api_views.ImageViewSet, basename='ingredientimage')

# Weight app
router.register(r'weightentry', weight_api_views.WeightEntryViewSet, basename='weightentry')

# Gallery app
router.register(r'gallery', gallery_api_views.GalleryImageViewSet, basename='gallery')

# Measurements app
router.register(
    r'measurement',
    measurements_api_views.MeasurementViewSet,
    basename='measurement',
)
router.register(
    r'measurement-category',
    measurements_api_views.CategoryViewSet,
    basename='measurement-category',
)

# Trophies app
router.register(r'trophy', trophies_api_views.TrophyViewSet, basename='trophy')
router.register(r'user-trophy', trophies_api_views.UserTrophyViewSet, basename='user-trophy')
router.register(
    r'user-statistics',
    trophies_api_views.UserStatisticsViewSet,
    basename='user-statistics',
)

#
# Sitemaps
#
sitemaps = {
    'exercises': ExercisesSitemap,
}  # 'nutrition': NutritionSitemap}

#
# The actual URLs
#
urlpatterns = i18n_patterns(
    path('', include(('wger.core.urls', 'core'), namespace='core')),
    path('routine/', include(('wger.manager.urls', 'manager'), namespace='manager')),
    path('exercise/', include(('wger.exercises.urls', 'exercise'), namespace='exercise')),
    path('weight/', include(('wger.weight.urls', 'weight'), namespace='weight')),
    path('nutrition/', include(('wger.nutrition.urls', 'nutrition'), namespace='nutrition')),
    path('software/', include(('wger.software.urls', 'software'), namespace='software')),
    path('config/', include(('wger.config.urls', 'config'), namespace='config')),
    path('gym/', include(('wger.gym.urls', 'gym'), namespace='gym')),
    path('gallery/', include(('wger.gallery.urls', 'gallery'), namespace='gallery')),
    path('trophies/', include(('wger.trophies.urls', 'trophies'), namespace='trophies')),
    path(
        'measurement/',
        include(('wger.measurements.urls', 'measurements'), namespace='measurements'),
    ),
    path('email/', include(('wger.mailer.urls', 'email'), namespace='email')),
    path('sitemap.xml', index, {'sitemaps': sitemaps}, name='sitemap'),
    path(
        'sitemap-<section>.xml',
        sitemap,
        {'sitemaps': sitemaps},
        name='django.contrib.sitemaps.views.sitemap',
    ),
)

#
# URLs without language prefix
#
urlpatterns += [
    path('i18n/', include('django.conf.urls.i18n')),
    path('robots.txt', TextTemplateView.as_view(template_name='robots.txt'), name='robots'),
    # allauth account pages are mounted without a language prefix: the OAuth
    # callback's redirect_uri has to be stable
    path('account/', include('allauth.urls')),
    # REST auth API consumed by the Flutter app.
    path('allauth/', include('allauth.headless.urls')),
    # OAuth2/OIDC provider. Mounted at the root, the paths (/.well-known/... and
    # /identity/o/...) are part of the include. The authorization endpoint is
    # wrapped to keep the flow from starting when the provider isn't configured.
    path('identity/o/authorize', oidc_auth.authorization_view, name='oidc-authorize'),
    path('', include('allauth.idp.urls')),
    # API
    path(
        'api/v2/exercise-submission/',
        exercises_api_views.ExerciseSubmissionViewSet.as_view(),
        name='exercise-submission',
    ),
    path('api/v2/check-language/', core_api_views.check_language, name='check-language'),
    path(
        'api/v2/userprofile/',
        core_api_views.UserProfileView.as_view(),
        name='userprofile',
    ),
    path(
        'api/v2/userprofile/verify-email/',
        core_api_views.VerifyEmailView.as_view(),
        name='userprofile-verify-email',
    ),
    path('api/v2/care/modules/', care_api_views.ModulesView.as_view(), name='care-modules'),
    path('api/v2/care/my-day/', care_api_views.MyDayView.as_view(), name='care-my-day'),
    path('api/v2/intake-form/', intake_api_views.FormView.as_view(), name='intake-form'),
    path('api/v2/intake-offer/', intake_api_views.OfferView.as_view(), name='intake-offer'),
    path(
        'api/v2/payment-notice/',
        intake_payment_views.PaymentNoticeView.as_view(),
        name='payment-notice',
    ),
    path(
        'api/v2/intake-options/',
        intake_api_views.PlanOptionsView.as_view(),
        name='intake-options',
    ),
    path('api/v2/care/my-data/', care_api_views.MyDataView.as_view(), name='care-my-data'),
    path('api/v2/care/calendar/', care_api_views.CalendarView.as_view(), name='care-calendar'),
    path('api/v2/care/activity/', care_api_views.ActivityView.as_view(), name='care-activity'),
    path('api/v2/care/mfa/', care_api_views.MfaView.as_view(), name='care-mfa'),
    path(
        'api/v2/care/subscription/',
        care_subscription.ProfessionalSubscriptionView.as_view(),
        name='professional-subscription',
    ),
    path(
        'api/v2/care/push-devices/',
        care_api_views.PushDeviceView.as_view(),
        name='care-push-devices',
    ),
    path(
        'api/v2/care/app-handoff/',
        care_api_views.AppHandoffView.as_view(),
        name='care-app-handoff',
    ),
    path(
        'api/v2/care/push-devices/remove/',
        care_api_views.PushDeviceRemoveView.as_view(),
        name='care-push-devices-remove',
    ),
    path(
        'api/v2/care/notices/',
        care_api_views.NotificationPreferenceView.as_view(),
        name='care-notices',
    ),
    path('api/v2/care/mfa/qr/', care_api_views.MfaQrView.as_view(), name='care-mfa-qr'),
    path(
        'api/v2/care/consistency/',
        care_api_views.ConsistencyView.as_view(),
        name='care-consistency',
    ),
    path(
        'api/v2/care/gamification/',
        care_api_views.GamificationView.as_view(),
        name='care-gamification',
    ),
    path('api/v2/', include(router.urls)),
    path('api/v2/token/refresh', TokenRefreshView.as_view(), name='token_refresh'),
    path('api/v2/token/verify', TokenVerifyView.as_view(), name='token_verify'),
    # Others
    path(
        'api/v2/version/',
        core_api_views.ApplicationVersionView.as_view({'get': 'get'}),
        name='app_version',
    ),
    path(
        'api/v2/check-permission/',
        core_api_views.PermissionView.as_view({'get': 'get'}),
        name='permission',
    ),
    path(
        'api/v2/min-app-version/',
        core_api_views.RequiredApplicationVersionView.as_view({'get': 'get'}),
        name='min_app_version',
    ),
    path(
        'api/v2/min-server-version/',
        core_api_views.RequiredServerVersionView.as_view({'get': 'get'}),
        name='min_server_version',
    ),
    path(
        'api/v2/powersync-token',
        core_api_views.get_powersync_token,
        name='get_token',
    ),
    path(
        'api/v2/powersync-keys',
        core_api_views.get_powersync_keys,
        name='powersync-keys',
    ),
    path(
        'api/v2/upload-powersync-data',
        core_api_views.upload_powersync_data,
        name='powersync-data',
    ),
    # Api documentation
    #
    # metadata_class=None disables the OPTIONS handler on the HTML views: its
    # metadata response would otherwise be rendered through the UI template,
    # which requires context only the GET handler provides, and crash with 500.
    path(
        'api/v2/schema',
        SpectacularAPIView.as_view(generator_class=CachedSchemaGenerator),
        name='schema',
    ),
    path(
        'api/v2/schema/ui',
        SpectacularSwaggerSplitView.as_view(url_name='schema', metadata_class=None),
        name='api-swagger-ui',
    ),
    path(
        'api/v2/schema/redoc',
        SpectacularRedocView.as_view(url_name='schema', metadata_class=None),
        name='api-redoc',
    ),
]


#
# URL for user uploaded files, served like this during development only
#
if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
    # urlpatterns.append(path('__debug__/', include('debug_toolbar.urls')))

if settings.EXPOSE_PROMETHEUS_METRICS:
    urlpatterns += [path('prometheus/', include('django_prometheus.urls'))]
