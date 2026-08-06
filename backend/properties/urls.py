from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .auth_views import AgentProfileView, ChangePasswordView, LoginView, MeView, RegisterView
from .views import (
    AmenityViewSet,
    InquiryViewSet,
    PriceAlertViewSet,
    PriceWatchViewSet,
    PropertyViewSet,
    ReviewViewSet,
    SavedPropertyViewSet,
)

router = DefaultRouter()
router.register("properties", PropertyViewSet, basename="property")
router.register("amenities", AmenityViewSet, basename="amenity")
router.register("saved-properties", SavedPropertyViewSet, basename="saved-property")
router.register("price-alerts", PriceAlertViewSet, basename="price-alert")
router.register("price-watches", PriceWatchViewSet, basename="price-watch")
router.register("inquiries", InquiryViewSet, basename="inquiry")
router.register("reviews", ReviewViewSet, basename="review")

urlpatterns = [
    path("auth/register/", RegisterView.as_view(), name="register"),
    path("auth/login/", LoginView.as_view(), name="login"),
    path("auth/me/", MeView.as_view(), name="me"),
    path("auth/change-password/", ChangePasswordView.as_view(), name="change-password"),
    path("agent/profile/", AgentProfileView.as_view(), name="agent-profile"),
    path("", include(router.urls)),
]
