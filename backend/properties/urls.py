from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    AdminVerificationSubmissionListView,
    AdminVerificationSubmissionReviewView,
    ApplicationMoveInPaymentStatusView,
    ApplicationMoveInPaymentView,
    ApplicationMoveInStkCallbackView,
    CurrentUserView,
    LandlordDashboardView,
    LandlordListingDetailView,
    ListingFeePaymentStatusView,
    ListingFeeStkCallbackView,
    LocationViewSet,
    LoginView,
    LogoutView,
    MoveInChecklistViewSet,
    NyumbaLinkChatView,
    PropertyViewSet,
    RegisterView,
    RentalApplicationViewSet,
    ShortlistViewSet,
    UserPreferenceView,
    VerificationSubmissionView,
    ViewingRequestViewSet,
)

router = DefaultRouter()
router.register(r"locations", LocationViewSet, basename="location")
router.register(r"properties", PropertyViewSet, basename="property")
router.register(r"shortlist", ShortlistViewSet, basename="shortlist")
router.register(r"viewings", ViewingRequestViewSet, basename="viewing")
router.register(r"applications", RentalApplicationViewSet, basename="application")
router.register(
    r"move-in-checklists", MoveInChecklistViewSet, basename="move-in-checklist"
)

urlpatterns = [
    path("chat/", NyumbaLinkChatView.as_view(), name="nyumbalink-chat"),
    path("auth/register/", RegisterView.as_view(), name="auth-register"),
    path("auth/login/", LoginView.as_view(), name="auth-login"),
    path("auth/logout/", LogoutView.as_view(), name="auth-logout"),
    path("auth/me/", CurrentUserView.as_view(), name="auth-me"),
    path(
        "landlord/dashboard/",
        LandlordDashboardView.as_view(),
        name="landlord-dashboard",
    ),
    path(
        "landlord/listings/<uuid:pk>/",
        LandlordListingDetailView.as_view(),
        name="landlord-listing-detail",
    ),
    path(
        "verification/",
        VerificationSubmissionView.as_view(),
        name="verification-submission",
    ),
    path(
        "verification/submissions/",
        AdminVerificationSubmissionListView.as_view(),
        name="admin-verification-submissions",
    ),
    path(
        "verification/submissions/<uuid:pk>/review/",
        AdminVerificationSubmissionReviewView.as_view(),
        name="admin-verification-review",
    ),
    path("preferences/", UserPreferenceView.as_view(), name="user-preferences"),
    path(
        "applications/<uuid:pk>/move-in-payment/",
        ApplicationMoveInPaymentView.as_view(),
        name="application-move-in-payment",
    ),
    path(
        "payments/move-in/stk-callback/",
        ApplicationMoveInStkCallbackView.as_view(),
        name="move-in-stk-callback",
    ),
    path(
        "payments/move-in/status/<str:checkout_request_id>/",
        ApplicationMoveInPaymentStatusView.as_view(),
        name="move-in-payment-status",
    ),
    path(
        "payments/listing-fee/stk-callback/",
        ListingFeeStkCallbackView.as_view(),
        name="listing-fee-stk-callback",
    ),
    path(
        "payments/listing-fee/status/<str:checkout_request_id>/",
        ListingFeePaymentStatusView.as_view(),
        name="listing-fee-payment-status",
    ),
    path(
        "mpesa/listing-fee/status/<str:checkout_request_id>/",
        ListingFeePaymentStatusView.as_view(),
        name="mpesa-listing-fee-status",
    ),
    path("", include(router.urls)),
]