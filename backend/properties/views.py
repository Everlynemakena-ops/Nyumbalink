import os
import uuid
from decimal import Decimal

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import IntegrityError
from django.db.models import Q
from django.utils import timezone
from dotenv import load_dotenv
from google import genai
from rest_framework import permissions, serializers, status, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (
    ListingPayment,
    Location,
    MoveInChecklist,
    Notification,
    Property,
    PropertyImage,
    RentalApplication,
    ShortlistItem,
    UserPreference,
    VerificationSubmission,
    ViewingRequest,
)
from .serializers import (
    ListingPaymentSerializer,
    LocationSerializer,
    LoginSerializer,
    MoveInChecklistSerializer,
    PropertyImageSerializer,
    PropertySerializer,
    RegisterSerializer,
    RentalApplicationSerializer,
    ShortlistItemSerializer,
    UserPreferenceSerializer,
    UserSerializer,
    VerificationSubmissionSerializer,
    ViewingRequestSerializer,
)

User = get_user_model()


class _NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = [
            "id",
            "notification_type",
            "title",
            "message",
            "is_read",
            "viewing",
            "application",
            "created_at",
        ]
        read_only_fields = fields


class IsOwnerOrAdmin(permissions.BasePermission):
    def has_object_permission(self, request, view, obj):
        if request.user.is_staff or getattr(request.user, "role", None) == User.Role.ADMIN:
            return True

        # Allow read access to property details for authenticated/read-only viewers
        if isinstance(obj, Property) and request.method in permissions.SAFE_METHODS:
            return True

        for attr in ("landlord", "user", "applicant", "house_hunter", "paid_by", "recipient"):
            owner = getattr(obj, attr, None)
            if owner is not None:
                return owner == request.user
        if hasattr(obj, "property") and hasattr(obj.property, "landlord"):
            return obj.property.landlord == request.user
        if hasattr(obj, "application") and hasattr(obj.application, "applicant"):
            return obj.application.applicant == request.user or (
                obj.application.property.landlord == request.user
            )
        return False


def _user_is_verified(user):
    if not user or not user.is_authenticated:
        return False
    if user.is_staff or getattr(user, "role", None) == User.Role.ADMIN or bool(user.is_verified):
        return True
    submission = VerificationSubmission.objects.filter(user=user).first()
    return bool(submission and submission.status == VerificationSubmission.Status.APPROVED)


def _user_verification_status(user):
    if not user or not user.is_authenticated:
        return "unverified"
    submission = VerificationSubmission.objects.filter(user=user).first()
    if submission:
        return submission.status
    if user.is_staff or getattr(user, "role", None) == User.Role.ADMIN or bool(user.is_verified):
        return VerificationSubmission.Status.APPROVED
    return "unverified"


def _property_publish_blockers(prop):
    blockers = []
    if not prop.is_landlord_verified:
        blockers.append("Landlord verification must be approved before publishing live.")
    if not prop.listing_fee_paid:
        blockers.append(
            f"Listing fee (KES {prop.listing_fee_amount}) must be paid before publishing live."
        )
    return blockers


def _serialize_landlord_listing(request, prop):
    data = dict(PropertySerializer(prop, context={"request": request}).data)
    now = timezone.now()
    anchor = prop.updated_at or prop.created_at or now
    days_vacant = max(0, (now - anchor).days)
    raw_status = prop.status
    data.setdefault("raw_status", raw_status)
    data["days_vacant"] = days_vacant
    data["vacancy_days"] = days_vacant
    data["is_landlord_verified"] = bool(prop.is_landlord_verified)
    data["can_publish_live"] = bool(prop.can_publish_live)
    return data


class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        token, _ = Token.objects.get_or_create(user=user)
        return Response(
            {
                "token": token.key,
                "user": UserSerializer(user, context={"request": request}).data,
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        token, _ = Token.objects.get_or_create(user=user)
        return Response(
            {
                "token": token.key,
                "user": UserSerializer(user, context={"request": request}).data,
            },
            status=status.HTTP_200_OK,
        )


class LogoutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        Token.objects.filter(user=request.user).delete()
        return Response({"detail": "Logged out successfully."}, status=status.HTTP_200_OK)


class CurrentUserView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(
            UserSerializer(request.user, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )

    def patch(self, request):
        serializer = UserSerializer(
            request.user,
            data=request.data,
            partial=True,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)


class LandlordDashboardView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        props = list(
            Property.objects.filter(landlord=user)
            .select_related("location", "landlord")
            .prefetch_related("images", "listing_payments")
        )
        viewings = list(
            ViewingRequest.objects.filter(property__landlord=user)
            .select_related("property", "house_hunter")
            .order_by("-created_at")
        )
        applications = list(
            RentalApplication.objects.filter(property__landlord=user)
            .select_related("property", "applicant", "viewing")
            .order_by("-created_at")
        )
        payments = list(
            ListingPayment.objects.filter(property__landlord=user)
            .select_related("property", "paid_by")
            .order_by("-created_at")
        )

        serialized_listings = [_serialize_landlord_listing(request, p) for p in props]

        combined_requests = []
        for v in viewings:
            combined_requests.append(
                {
                    "id": str(v.id),
                    "kind": "viewing",
                    "request_type": "Viewing Request",
                    "property": str(v.property_id),
                    "property_title": v.property.title,
                    "requester_name": v.house_hunter.get_full_name() or v.house_hunter.username,
                    "preferred_date": str(v.preferred_date),
                    "preferred_time_slot": v.preferred_time_slot,
                    "viewing_mode": v.viewing_mode,
                    "status": v.get_status_display(),
                    "raw_status": v.status,
                    "created_at": v.created_at.isoformat() if v.created_at else None,
                }
            )
        for app in applications:
            combined_requests.append(
                {
                    "id": str(app.id),
                    "kind": "application",
                    "request_type": "Rental Application",
                    "property": str(app.property_id),
                    "property_title": app.property.title,
                    "requester_name": app.applicant.get_full_name() or app.applicant.username,
                    "move_in_date": str(app.move_in_date),
                    "agreed_rent": float(app.agreed_rent or 0),
                    "agreed_deposit": float(app.agreed_deposit or 0),
                    "status": app.get_status_display(),
                    "raw_status": app.status,
                    "created_at": app.created_at.isoformat() if app.created_at else None,
                }
            )
        combined_requests.sort(key=lambda r: r.get("created_at") or "", reverse=True)

        revenue_statuses = {
            RentalApplication.Status.APPROVED,
            RentalApplication.Status.DEPOSIT_PAID,
            RentalApplication.Status.ACTIVE_LEASE,
        }
        transactions = []
        total_revenue = Decimal("0.00")

        for app in applications:
            if app.status in revenue_statuses:
                amount = Decimal(app.agreed_deposit or 0) + Decimal(app.agreed_rent or 0)
                if amount <= 0:
                    amount = Decimal(app.agreed_rent or 0)
                total_revenue += amount
                transactions.append(
                    {
                        "id": f"APP-{str(app.id)[:8]}",
                        "date": (app.reviewed_at or app.created_at).strftime("%Y-%m-%d"),
                        "description": f"Tenancy / Deposit - {app.property.title}",
                        "amount_kes": float(amount),
                        "status": app.get_status_display(),
                    }
                )

        for pay in payments:
            if pay.status == ListingPayment.Status.PAID:
                transactions.append(
                    {
                        "id": f"FEE-{str(pay.id)[:8]}",
                        "date": (pay.paid_at or pay.created_at).strftime("%Y-%m-%d"),
                        "description": f"Listing Fee ({pay.reference_code}) - {pay.property.title}",
                        "amount_kes": -float(pay.amount),
                        "status": "Paid",
                    }
                )

        available_balance = max(Decimal("0.00"), total_revenue)
        verification_status = _user_verification_status(user)
        is_verified = _user_is_verified(user)

        return Response(
            {
                "available_balance": float(available_balance),
                "total_revenue": float(total_revenue),
                "is_verified": is_verified,
                "verification_status": verification_status,
                "default_listing_fee": float(Property.DEFAULT_LISTING_FEE),
                "listings": serialized_listings,
                "requests": combined_requests,
                "transactions": transactions,
            },
            status=status.HTTP_200_OK,
        )


class LandlordListingDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, pk):
        prop = (
            Property.objects.select_related("location", "landlord")
            .prefetch_related("images", "listing_payments")
            .filter(pk=pk, landlord=request.user)
            .first()
        )
        if not prop:
            return Response(
                {"detail": "Listing not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        next_status = str(request.data.get("status") or "").strip().lower()
        valid_statuses = {choice for choice, _ in Property.Status.choices}
        if next_status not in valid_statuses:
            return Response(
                {"detail": f"Invalid status '{next_status}'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if next_status == Property.Status.AVAILABLE:
            blockers = _property_publish_blockers(prop)
            if blockers:
                return Response(
                    {"detail": " ".join(blockers), "blockers": blockers},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        prop.status = next_status
        prop.save(update_fields=["status", "updated_at"])
        return Response(
            _serialize_landlord_listing(request, prop),
            status=status.HTTP_200_OK,
        )


load_dotenv(os.path.join(settings.BASE_DIR, ".env"), override=True)


class NyumbaLinkChatView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        user_message = str(request.data.get("message") or "").strip()
        portal = str(request.data.get("portal") or "house_hunter").strip().lower()

        if not user_message:
            return Response(
                {"detail": "Message is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        api_key = os.environ.get("GEMINI_API_KEY") or getattr(settings, "GEMINI_API_KEY", "")
        if not api_key:
            return Response(
                {"detail": "GEMINI_API_KEY is not configured on the server."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        available_props = (
            Property.objects.filter(status=Property.Status.AVAILABLE)
            .select_related("location")
            .order_by("-created_at")[:25]
        )

        listing_lines = []
        for prop in available_props:
            loc_parts = []
            if prop.location:
                for part in (
                    prop.location.estate_or_area,
                    prop.location.town_or_subcounty,
                    prop.location.county,
                ):
                    if part and part not in loc_parts:
                        loc_parts.append(part)
            loc_str = ", ".join(loc_parts) if loc_parts else "Location not specified"
            rent_str = (
                f"KES {prop.monthly_rent:,.0f}/month"
                if prop.monthly_rent is not None
                else "Rent on inquiry"
            )
            prop_type = (
                prop.get_property_type_display()
                if hasattr(prop, "get_property_type_display")
                else prop.property_type
            )
            listing_lines.append(f"- {prop.title} ({prop_type}) in {loc_str}: {rent_str}")

        listings_context = (
            "\n".join(listing_lines)
            if listing_lines
            else "No currently available listings in the database."
        )

        role_instruction = (
            "You are assisting a landlord on NyumbaLink with listing visibility, verification, listing fees, and tenant requests."
            if portal == "landlord"
            else "You are assisting a house hunter on NyumbaLink in finding available rentals, towns/estates, and monthly rent in KES."
        )

        prompt = (
            f"{role_instruction}\n"
            "Use only the available property listings below when referencing current rentals and prices in KES.\n"
            "If no matching listing is in the list, say so clearly and suggest checking other towns or filters.\n\n"
            f"Available Properties:\n{listings_context}\n\n"
            f"User Question: {user_message}"
        )

        try:
            client = genai.Client(api_key=api_key)
            response = client.models.generate_content(
                model="gemini-3.5-flash-lite",
                contents=prompt,
            )
            reply_text = (response.text or "").strip() or "I couldn't generate a response right now."
            return Response({"reply": reply_text}, status=status.HTTP_200_OK)
        except Exception as exc:
            return Response(
                {"detail": f"AI assistant error: {exc}"},
                status=status.HTTP_502_BAD_GATEWAY,
            )


class AdminVerificationSubmissionListView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        qs = VerificationSubmission.objects.select_related("user", "reviewed_by").all()

        status_filter = (request.query_params.get("status") or "").strip().lower()
        if status_filter:
            qs = qs.filter(status=status_filter)

        serializer = VerificationSubmissionSerializer(
            qs, many=True, context={"request": request}
        )
        return Response(serializer.data, status=status.HTTP_200_OK)


class AdminVerificationSubmissionReviewView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def _review(self, request, pk, target_status):
        submission = (
            VerificationSubmission.objects.select_related("user").filter(pk=pk).first()
        )
        if not submission:
            return Response(
                {"detail": "Verification submission not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        action_name = str(
            request.data.get("action")
            or request.data.get("status")
            or target_status
            or ""
        ).strip().lower()
        if action_name in ("approve", "approved"):
            submission.status = VerificationSubmission.Status.APPROVED
            notif_type = Notification.NotificationType.VERIFICATION_APPROVED
            title = "Account Verification Approved"
            default_msg = "Your verification submission has been approved."
        elif action_name in ("reject", "rejected"):
            submission.status = VerificationSubmission.Status.REJECTED
            notif_type = Notification.NotificationType.VERIFICATION_REJECTED
            title = "Account Verification Rejected"
            default_msg = "Your verification submission was rejected."
        else:
            return Response(
                {"detail": "Invalid review action. Use 'approve' or 'reject'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        submission.reviewed_by = request.user
        submission.reviewed_at = timezone.now()
        if "admin_note" in request.data:
            submission.admin_note = request.data["admin_note"]
        elif "note" in request.data:
            submission.admin_note = request.data["note"]
        submission.save()

        Notification.objects.create(
            recipient=submission.user,
            notification_type=notif_type,
            title=title,
            message=submission.admin_note or default_msg,
        )

        serializer = VerificationSubmissionSerializer(
            submission, context={"request": request}
        )
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request, pk):
        return self._review(request, pk, "approve")

    def patch(self, request, pk):
        return self._review(request, pk, request.data.get("status") or "approve")


class VerificationSubmissionView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        submissions = VerificationSubmission.objects.select_related(
            "user", "reviewed_by"
        ).filter(user=request.user)
        serializer = VerificationSubmissionSerializer(
            submissions, many=True, context={"request": request}
        )
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request):
        serializer = VerificationSubmissionSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        submission = serializer.save(user=request.user)
        return Response(
            VerificationSubmissionSerializer(
                submission, context={"request": request}
            ).data,
            status=status.HTTP_201_CREATED,
        )


class LocationViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Location.objects.all()
    serializer_class = LocationSerializer
    permission_classes = [permissions.AllowAny]

import os
import uuid
from decimal import Decimal

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import IntegrityError
from django.db.models import Q
from django.utils import timezone
from dotenv import load_dotenv
from google import genai
from rest_framework import permissions, serializers, status, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (
    ListingPayment,
    Location,
    MoveInChecklist,
    Notification,
    Property,
    PropertyImage,
    RentalApplication,
    ShortlistItem,
    UserPreference,
    VerificationSubmission,
    ViewingRequest,
)
from .serializers import (
    ListingPaymentSerializer,
    LocationSerializer,
    LoginSerializer,
    MoveInChecklistSerializer,
    PropertyImageSerializer,
    PropertySerializer,
    RegisterSerializer,
    RentalApplicationSerializer,
    ShortlistItemSerializer,
    UserPreferenceSerializer,
    UserSerializer,
    VerificationSubmissionSerializer,
    ViewingRequestSerializer,
)

User = get_user_model()


class _NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = [
            "id",
            "notification_type",
            "title",
            "message",
            "is_read",
            "viewing",
            "application",
            "created_at",
        ]
        read_only_fields = fields


class IsOwnerOrAdmin(permissions.BasePermission):
    def has_object_permission(self, request, view, obj):
        if request.user.is_staff or getattr(request.user, "role", None) == User.Role.ADMIN:
            return True

        # Allow read access to property details for authenticated/read-only viewers
        if isinstance(obj, Property) and request.method in permissions.SAFE_METHODS:
            return True

        for attr in ("landlord", "user", "applicant", "house_hunter", "paid_by", "recipient"):
            owner = getattr(obj, attr, None)
            if owner is not None:
                return owner == request.user
        if hasattr(obj, "property") and hasattr(obj.property, "landlord"):
            return obj.property.landlord == request.user
        if hasattr(obj, "application") and hasattr(obj.application, "applicant"):
            return obj.application.applicant == request.user or (
                obj.application.property.landlord == request.user
            )
        return False


def _user_is_verified(user):
    if not user or not user.is_authenticated:
        return False
    if user.is_staff or getattr(user, "role", None) == User.Role.ADMIN or bool(user.is_verified):
        return True
    submission = VerificationSubmission.objects.filter(user=user).first()
    return bool(submission and submission.status == VerificationSubmission.Status.APPROVED)


def _user_verification_status(user):
    if not user or not user.is_authenticated:
        return "unverified"
    submission = VerificationSubmission.objects.filter(user=user).first()
    if submission:
        return submission.status
    if user.is_staff or getattr(user, "role", None) == User.Role.ADMIN or bool(user.is_verified):
        return VerificationSubmission.Status.APPROVED
    return "unverified"


def _property_publish_blockers(prop):
    blockers = []
    if not prop.is_landlord_verified:
        blockers.append("Landlord verification must be approved before publishing live.")
    if not prop.listing_fee_paid:
        blockers.append(
            f"Listing fee (KES {prop.listing_fee_amount}) must be paid before publishing live."
        )
    return blockers


def _serialize_landlord_listing(request, prop):
    data = dict(PropertySerializer(prop, context={"request": request}).data)
    now = timezone.now()
    anchor = prop.updated_at or prop.created_at or now
    days_vacant = max(0, (now - anchor).days)
    raw_status = prop.status
    data.setdefault("raw_status", raw_status)
    data["days_vacant"] = days_vacant
    data["vacancy_days"] = days_vacant
    data["is_landlord_verified"] = bool(prop.is_landlord_verified)
    data["can_publish_live"] = bool(prop.can_publish_live)
    return data


class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        token, _ = Token.objects.get_or_create(user=user)
        return Response(
            {
                "token": token.key,
                "user": UserSerializer(user, context={"request": request}).data,
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        token, _ = Token.objects.get_or_create(user=user)
        return Response(
            {
                "token": token.key,
                "user": UserSerializer(user, context={"request": request}).data,
            },
            status=status.HTTP_200_OK,
        )


class LogoutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        Token.objects.filter(user=request.user).delete()
        return Response({"detail": "Logged out successfully."}, status=status.HTTP_200_OK)


class CurrentUserView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(
            UserSerializer(request.user, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )

    def patch(self, request):
        serializer = UserSerializer(
            request.user,
            data=request.data,
            partial=True,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)


class LandlordDashboardView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        props = list(
            Property.objects.filter(landlord=user)
            .select_related("location", "landlord")
            .prefetch_related("images", "listing_payments")
        )
        viewings = list(
            ViewingRequest.objects.filter(property__landlord=user)
            .select_related("property", "house_hunter")
            .order_by("-created_at")
        )
        applications = list(
            RentalApplication.objects.filter(property__landlord=user)
            .select_related("property", "applicant", "viewing")
            .order_by("-created_at")
        )
        payments = list(
            ListingPayment.objects.filter(property__landlord=user)
            .select_related("property", "paid_by")
            .order_by("-created_at")
        )

        serialized_listings = [_serialize_landlord_listing(request, p) for p in props]

        combined_requests = []
        for v in viewings:
            combined_requests.append(
                {
                    "id": str(v.id),
                    "kind": "viewing",
                    "request_type": "Viewing Request",
                    "property": str(v.property_id),
                    "property_title": v.property.title,
                    "requester_name": v.house_hunter.get_full_name() or v.house_hunter.username,
                    "preferred_date": str(v.preferred_date),
                    "preferred_time_slot": v.preferred_time_slot,
                    "viewing_mode": v.viewing_mode,
                    "status": v.get_status_display(),
                    "raw_status": v.status,
                    "created_at": v.created_at.isoformat() if v.created_at else None,
                }
            )
        for app in applications:
            combined_requests.append(
                {
                    "id": str(app.id),
                    "kind": "application",
                    "request_type": "Rental Application",
                    "property": str(app.property_id),
                    "property_title": app.property.title,
                    "requester_name": app.applicant.get_full_name() or app.applicant.username,
                    "move_in_date": str(app.move_in_date),
                    "agreed_rent": float(app.agreed_rent or 0),
                    "agreed_deposit": float(app.agreed_deposit or 0),
                    "status": app.get_status_display(),
                    "raw_status": app.status,
                    "created_at": app.created_at.isoformat() if app.created_at else None,
                }
            )
        combined_requests.sort(key=lambda r: r.get("created_at") or "", reverse=True)

        revenue_statuses = {
            RentalApplication.Status.APPROVED,
            RentalApplication.Status.DEPOSIT_PAID,
            RentalApplication.Status.ACTIVE_LEASE,
        }
        transactions = []
        total_revenue = Decimal("0.00")

        for app in applications:
            if app.status in revenue_statuses:
                amount = Decimal(app.agreed_deposit or 0) + Decimal(app.agreed_rent or 0)
                if amount <= 0:
                    amount = Decimal(app.agreed_rent or 0)
                total_revenue += amount
                transactions.append(
                    {
                        "id": f"APP-{str(app.id)[:8]}",
                        "date": (app.reviewed_at or app.created_at).strftime("%Y-%m-%d"),
                        "description": f"Tenancy / Deposit - {app.property.title}",
                        "amount_kes": float(amount),
                        "status": app.get_status_display(),
                    }
                )

        for pay in payments:
            if pay.status == ListingPayment.Status.PAID:
                transactions.append(
                    {
                        "id": f"FEE-{str(pay.id)[:8]}",
                        "date": (pay.paid_at or pay.created_at).strftime("%Y-%m-%d"),
                        "description": f"Listing Fee ({pay.reference_code}) - {pay.property.title}",
                        "amount_kes": -float(pay.amount),
                        "status": "Paid",
                    }
                )

        available_balance = max(Decimal("0.00"), total_revenue)
        verification_status = _user_verification_status(user)
        is_verified = _user_is_verified(user)

        return Response(
            {
                "available_balance": float(available_balance),
                "total_revenue": float(total_revenue),
                "is_verified": is_verified,
                "verification_status": verification_status,
                "default_listing_fee": float(Property.DEFAULT_LISTING_FEE),
                "listings": serialized_listings,
                "requests": combined_requests,
                "transactions": transactions,
            },
            status=status.HTTP_200_OK,
        )


class LandlordListingDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, pk):
        prop = (
            Property.objects.select_related("location", "landlord")
            .prefetch_related("images", "listing_payments")
            .filter(pk=pk, landlord=request.user)
            .first()
        )
        if not prop:
            return Response(
                {"detail": "Listing not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        next_status = str(request.data.get("status") or "").strip().lower()
        valid_statuses = {choice for choice, _ in Property.Status.choices}
        if next_status not in valid_statuses:
            return Response(
                {"detail": f"Invalid status '{next_status}'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if next_status == Property.Status.AVAILABLE:
            blockers = _property_publish_blockers(prop)
            if blockers:
                return Response(
                    {"detail": " ".join(blockers), "blockers": blockers},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        prop.status = next_status
        prop.save(update_fields=["status", "updated_at"])
        return Response(
            _serialize_landlord_listing(request, prop),
            status=status.HTTP_200_OK,
        )


load_dotenv(os.path.join(settings.BASE_DIR, ".env"), override=True)


class NyumbaLinkChatView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        user_message = str(request.data.get("message") or "").strip()
        portal = str(request.data.get("portal") or "house_hunter").strip().lower()

        if not user_message:
            return Response(
                {"detail": "Message is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        api_key = os.environ.get("GEMINI_API_KEY") or getattr(settings, "GEMINI_API_KEY", "")
        if not api_key:
            return Response(
                {"detail": "GEMINI_API_KEY is not configured on the server."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        available_props = (
            Property.objects.filter(status=Property.Status.AVAILABLE)
            .select_related("location")
            .order_by("-created_at")[:25]
        )

        listing_lines = []
        for prop in available_props:
            loc_parts = []
            if prop.location:
                for part in (
                    prop.location.estate_or_area,
                    prop.location.town_or_subcounty,
                    prop.location.county,
                ):
                    if part and part not in loc_parts:
                        loc_parts.append(part)
            loc_str = ", ".join(loc_parts) if loc_parts else "Location not specified"
            rent_str = (
                f"KES {prop.monthly_rent:,.0f}/month"
                if prop.monthly_rent is not None
                else "Rent on inquiry"
            )
            prop_type = (
                prop.get_property_type_display()
                if hasattr(prop, "get_property_type_display")
                else prop.property_type
            )
            listing_lines.append(f"- {prop.title} ({prop_type}) in {loc_str}: {rent_str}")

        listings_context = (
            "\n".join(listing_lines)
            if listing_lines
            else "No currently available listings in the database."
        )

        role_instruction = (
            "You are assisting a landlord on NyumbaLink with listing visibility, verification, listing fees, and tenant requests."
            if portal == "landlord"
            else "You are assisting a house hunter on NyumbaLink in finding available rentals, towns/estates, and monthly rent in KES."
        )

        prompt = (
            f"{role_instruction}\n"
            "Use only the available property listings below when referencing current rentals and prices in KES.\n"
            "If no matching listing is in the list, say so clearly and suggest checking other towns or filters.\n\n"
            f"Available Properties:\n{listings_context}\n\n"
            f"User Question: {user_message}"
        )

        try:
            client = genai.Client(api_key=api_key)
            response = client.models.generate_content(
                model="gemini-3.5-flash-lite",
                contents=prompt,
            )
            reply_text = (response.text or "").strip() or "I couldn't generate a response right now."
            return Response({"reply": reply_text}, status=status.HTTP_200_OK)
        except Exception as exc:
            return Response(
                {"detail": f"AI assistant error: {exc}"},
                status=status.HTTP_502_BAD_GATEWAY,
            )


class AdminVerificationSubmissionListView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        qs = VerificationSubmission.objects.select_related("user", "reviewed_by").all()

        status_filter = (request.query_params.get("status") or "").strip().lower()
        if status_filter:
            qs = qs.filter(status=status_filter)

        serializer = VerificationSubmissionSerializer(
            qs, many=True, context={"request": request}
        )
        return Response(serializer.data, status=status.HTTP_200_OK)


class AdminVerificationSubmissionReviewView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def _review(self, request, pk, target_status):
        submission = (
            VerificationSubmission.objects.select_related("user").filter(pk=pk).first()
        )
        if not submission:
            return Response(
                {"detail": "Verification submission not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        action_name = str(
            request.data.get("action")
            or request.data.get("status")
            or target_status
            or ""
        ).strip().lower()
        if action_name in ("approve", "approved"):
            submission.status = VerificationSubmission.Status.APPROVED
            notif_type = Notification.NotificationType.VERIFICATION_APPROVED
            title = "Account Verification Approved"
            default_msg = "Your verification submission has been approved."
        elif action_name in ("reject", "rejected"):
            submission.status = VerificationSubmission.Status.REJECTED
            notif_type = Notification.NotificationType.VERIFICATION_REJECTED
            title = "Account Verification Rejected"
            default_msg = "Your verification submission was rejected."
        else:
            return Response(
                {"detail": "Invalid review action. Use 'approve' or 'reject'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        submission.reviewed_by = request.user
        submission.reviewed_at = timezone.now()
        if "admin_note" in request.data:
            submission.admin_note = request.data["admin_note"]
        elif "note" in request.data:
            submission.admin_note = request.data["note"]
        submission.save()

        Notification.objects.create(
            recipient=submission.user,
            notification_type=notif_type,
            title=title,
            message=submission.admin_note or default_msg,
        )

        serializer = VerificationSubmissionSerializer(
            submission, context={"request": request}
        )
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request, pk):
        return self._review(request, pk, "approve")

    def patch(self, request, pk):
        return self._review(request, pk, request.data.get("status") or "approve")

import os
import uuid
from decimal import Decimal

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import IntegrityError
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from dotenv import load_dotenv
from google import genai
from rest_framework import permissions, serializers, status, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (
    ListingPayment,
    Location,
    MoveInChecklist,
    Notification,
    Property,
    PropertyImage,
    RentalApplication,
    ShortlistItem,
    UserPreference,
    VerificationSubmission,
    ViewingRequest,
)
from .mpesa_daraja import normalize_kenyan_phone, trigger_stk_push
from .serializers import (
    ListingPaymentSerializer,
    LocationSerializer,
    LoginSerializer,
    MoveInChecklistSerializer,
    PropertyImageSerializer,
    PropertySerializer,
    RegisterSerializer,
    RentalApplicationSerializer,
    ShortlistItemSerializer,
    UserPreferenceSerializer,
    UserSerializer,
    VerificationSubmissionSerializer,
    ViewingRequestSerializer,
)

User = get_user_model()


class _NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = [
            "id",
            "notification_type",
            "title",
            "message",
            "is_read",
            "viewing",
            "application",
            "created_at",
        ]
        read_only_fields = fields


class IsOwnerOrAdmin(permissions.BasePermission):
    def has_object_permission(self, request, view, obj):
        if request.user.is_staff or getattr(request.user, "role", None) == User.Role.ADMIN:
            return True

        if isinstance(obj, Property) and request.method in permissions.SAFE_METHODS:
            return True

        for attr in ("landlord", "user", "applicant", "house_hunter", "paid_by", "recipient"):
            owner = getattr(obj, attr, None)
            if owner is not None:
                return owner == request.user
        if hasattr(obj, "property") and hasattr(obj.property, "landlord"):
            return obj.property.landlord == request.user
        if hasattr(obj, "application") and hasattr(obj.application, "applicant"):
            return obj.application.applicant == request.user or (
                obj.application.property.landlord == request.user
            )
        return False


def _user_is_verified(user):
    if not user or not user.is_authenticated:
        return False
    if user.is_staff or getattr(user, "role", None) == User.Role.ADMIN or bool(user.is_verified):
        return True
    submission = VerificationSubmission.objects.filter(user=user).first()
    return bool(submission and submission.status == VerificationSubmission.Status.APPROVED)


def _user_verification_status(user):
    if not user or not user.is_authenticated:
        return "unverified"
    submission = VerificationSubmission.objects.filter(user=user).first()
    if submission:
        return submission.status
    if user.is_staff or getattr(user, "role", None) == User.Role.ADMIN or bool(user.is_verified):
        return VerificationSubmission.Status.APPROVED
    return "unverified"


def _property_publish_blockers(prop):
    blockers = []
    if not prop.is_landlord_verified:
        blockers.append("Landlord verification must be approved before publishing live.")
    if not prop.listing_fee_paid:
        blockers.append(
            f"Listing fee (KES {prop.listing_fee_amount}) must be paid before publishing live."
        )
    return blockers


def _serialize_landlord_listing(request, prop):
    data = dict(PropertySerializer(prop, context={"request": request}).data)
    now = timezone.now()
    anchor = prop.updated_at or prop.created_at or now
    days_vacant = max(0, (now - anchor).days)
    raw_status = prop.status
    data.setdefault("raw_status", raw_status)
    data["days_vacant"] = days_vacant
    data["vacancy_days"] = days_vacant
    data["is_landlord_verified"] = bool(prop.is_landlord_verified)
    data["can_publish_live"] = bool(prop.can_publish_live)
    return data


class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        token, _ = Token.objects.get_or_create(user=user)
        return Response(
            {
                "token": token.key,
                "user": UserSerializer(user, context={"request": request}).data,
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        token, _ = Token.objects.get_or_create(user=user)
        return Response(
            {
                "token": token.key,
                "user": UserSerializer(user, context={"request": request}).data,
            },
            status=status.HTTP_200_OK,
        )


class LogoutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        Token.objects.filter(user=request.user).delete()
        return Response({"detail": "Logged out successfully."}, status=status.HTTP_200_OK)


class CurrentUserView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(
            UserSerializer(request.user, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )

    def patch(self, request):
        serializer = UserSerializer(
            request.user,
            data=request.data,
            partial=True,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)


class LandlordDashboardView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        props = list(
            Property.objects.filter(landlord=user)
            .select_related("location", "landlord")
            .prefetch_related("images", "listing_payments")
        )
        viewings = list(
            ViewingRequest.objects.filter(property__landlord=user)
            .select_related("property", "house_hunter")
            .order_by("-created_at")
        )
        applications = list(
            RentalApplication.objects.filter(property__landlord=user)
            .select_related("property", "applicant", "viewing")
            .order_by("-created_at")
        )
        payments = list(
            ListingPayment.objects.filter(property__landlord=user)
            .select_related("property", "paid_by")
            .order_by("-created_at")
        )

        serialized_listings = [_serialize_landlord_listing(request, p) for p in props]

        combined_requests = []
        for v in viewings:
            combined_requests.append(
                {
                    "id": str(v.id),
                    "kind": "viewing",
                    "request_type": "Viewing Request",
                    "property": str(v.property_id),
                    "property_title": v.property.title,
                    "requester_name": v.house_hunter.get_full_name() or v.house_hunter.username,
                    "preferred_date": str(v.preferred_date),
                    "preferred_time_slot": v.preferred_time_slot,
                    "viewing_mode": v.viewing_mode,
                    "status": v.get_status_display(),
                    "raw_status": v.status,
                    "created_at": v.created_at.isoformat() if v.created_at else None,
                }
            )
        for app in applications:
            combined_requests.append(
                {
                    "id": str(app.id),
                    "kind": "application",
                    "request_type": "Rental Application",
                    "property": str(app.property_id),
                    "property_title": app.property.title,
                    "requester_name": app.applicant.get_full_name() or app.applicant.username,
                    "move_in_date": str(app.move_in_date),
                    "agreed_rent": float(app.agreed_rent or 0),
                    "agreed_deposit": float(app.agreed_deposit or 0),
                    "status": app.get_status_display(),
                    "raw_status": app.status,
                    "created_at": app.created_at.isoformat() if app.created_at else None,
                }
            )
        combined_requests.sort(key=lambda r: r.get("created_at") or "", reverse=True)

        revenue_statuses = {
            RentalApplication.Status.APPROVED,
            RentalApplication.Status.DEPOSIT_PAID,
            RentalApplication.Status.ACTIVE_LEASE,
        }
        transactions = []
        total_revenue = Decimal("0.00")

        for app in applications:
            if app.status in revenue_statuses:
                amount = Decimal(app.agreed_deposit or 0) + Decimal(app.agreed_rent or 0)
                if amount <= 0:
                    amount = Decimal(app.agreed_rent or 0)
                total_revenue += amount
                transactions.append(
                    {
                        "id": f"APP-{str(app.id)[:8]}",
                        "date": (app.reviewed_at or app.created_at).strftime("%Y-%m-%d"),
                        "description": f"Tenancy / Deposit - {app.property.title}",
                        "amount_kes": float(amount),
                        "status": app.get_status_display(),
                    }
                )

        for pay in payments:
            if pay.status == ListingPayment.Status.PAID:
                transactions.append(
                    {
                        "id": f"FEE-{str(pay.id)[:8]}",
                        "date": (pay.paid_at or pay.created_at).strftime("%Y-%m-%d"),
                        "description": f"Listing Fee ({pay.reference_code}) - {pay.property.title}",
                        "amount_kes": -float(pay.amount),
                        "status": "Paid",
                    }
                )

        available_balance = max(Decimal("0.00"), total_revenue)
        verification_status = _user_verification_status(user)
        is_verified = _user_is_verified(user)

        return Response(
            {
                "available_balance": float(available_balance),
                "total_revenue": float(total_revenue),
                "is_verified": is_verified,
                "verification_status": verification_status,
                "default_listing_fee": float(Property.DEFAULT_LISTING_FEE),
                "listings": serialized_listings,
                "requests": combined_requests,
                "transactions": transactions,
            },
            status=status.HTTP_200_OK,
        )


class LandlordListingDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, pk):
        prop = (
            Property.objects.select_related("location", "landlord")
            .prefetch_related("images", "listing_payments")
            .filter(pk=pk, landlord=request.user)
            .first()
        )
        if not prop:
            return Response(
                {"detail": "Listing not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        next_status = str(request.data.get("status") or "").strip().lower()
        valid_statuses = {choice for choice, _ in Property.Status.choices}
        if next_status not in valid_statuses:
            return Response(
                {"detail": f"Invalid status '{next_status}'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if next_status == Property.Status.AVAILABLE:
            blockers = _property_publish_blockers(prop)
            if blockers:
                return Response(
                    {"detail": " ".join(blockers), "blockers": blockers},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        prop.status = next_status
        prop.save(update_fields=["status", "updated_at"])
        return Response(
            _serialize_landlord_listing(request, prop),
            status=status.HTTP_200_OK,
        )


load_dotenv(os.path.join(settings.BASE_DIR, ".env"), override=True)


class NyumbaLinkChatView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        user_message = str(request.data.get("message") or "").strip()
        portal = str(request.data.get("portal") or "house_hunter").strip().lower()

        if not user_message:
            return Response(
                {"detail": "Message is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        api_key = os.environ.get("GEMINI_API_KEY") or getattr(settings, "GEMINI_API_KEY", "")
        if not api_key:
            return Response(
                {"detail": "GEMINI_API_KEY is not configured on the server."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        available_props = (
            Property.objects.filter(status=Property.Status.AVAILABLE)
            .select_related("location")
            .order_by("-created_at")[:25]
        )

        listing_lines = []
        for prop in available_props:
            loc_parts = []
            if prop.location:
                for part in (
                    prop.location.estate_or_area,
                    prop.location.town_or_subcounty,
                    prop.location.county,
                ):
                    if part and part not in loc_parts:
                        loc_parts.append(part)
            loc_str = ", ".join(loc_parts) if loc_parts else "Location not specified"
            rent_str = (
                f"KES {prop.monthly_rent:,.0f}/month"
                if prop.monthly_rent is not None
                else "Rent on inquiry"
            )
            prop_type = (
                prop.get_property_type_display()
                if hasattr(prop, "get_property_type_display")
                else prop.property_type
            )
            listing_lines.append(f"- {prop.title} ({prop_type}) in {loc_str}: {rent_str}")

        listings_context = (
            "\n".join(listing_lines)
            if listing_lines
            else "No currently available listings in the database."
        )

        role_instruction = (
            "You are assisting a landlord on NyumbaLink with listing visibility, verification, listing fees, and tenant requests."
            if portal == "landlord"
            else "You are assisting a house hunter on NyumbaLink in finding available rentals, towns/estates, and monthly rent in KES."
        )

        prompt = (
            f"{role_instruction}\n"
            "Use only the available property listings below when referencing current rentals and prices in KES.\n"
            "If no matching listing is in the list, say so clearly and suggest checking other towns or filters.\n\n"
            f"Available Properties:\n{listings_context}\n\n"
            f"User Question: {user_message}"
        )

        try:
            client = genai.Client(api_key=api_key)
            response = client.models.generate_content(
                model="gemini-3.5-flash-lite",
                contents=prompt,
            )
            reply_text = (response.text or "").strip() or "I couldn't generate a response right now."
            return Response({"reply": reply_text}, status=status.HTTP_200_OK)
        except Exception as exc:
            return Response(
                {"detail": f"AI assistant error: {exc}"},
                status=status.HTTP_502_BAD_GATEWAY,
            )


class AdminVerificationSubmissionListView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        qs = VerificationSubmission.objects.select_related("user", "reviewed_by").all()

        status_filter = (request.query_params.get("status") or "").strip().lower()
        if status_filter:
            qs = qs.filter(status=status_filter)

        serializer = VerificationSubmissionSerializer(
            qs, many=True, context={"request": request}
        )
        return Response(serializer.data, status=status.HTTP_200_OK)


class AdminVerificationSubmissionReviewView(APIView):
    permission_classes = [permissions.IsAdminUser]

    def _review(self, request, pk, target_status):
        submission = (
            VerificationSubmission.objects.select_related("user").filter(pk=pk).first()
        )
        if not submission:
            return Response(
                {"detail": "Verification submission not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        action_name = str(
            request.data.get("action")
            or request.data.get("status")
            or target_status
            or ""
        ).strip().lower()
        if action_name in ("approve", "approved"):
            submission.status = VerificationSubmission.Status.APPROVED
            notif_type = Notification.NotificationType.VERIFICATION_APPROVED
            title = "Account Verification Approved"
            default_msg = "Your verification submission has been approved."
        elif action_name in ("reject", "rejected"):
            submission.status = VerificationSubmission.Status.REJECTED
            notif_type = Notification.NotificationType.VERIFICATION_REJECTED
            title = "Account Verification Rejected"
            default_msg = "Your verification submission was rejected."
        else:
            return Response(
                {"detail": "Invalid review action. Use 'approve' or 'reject'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        submission.reviewed_by = request.user
        submission.reviewed_at = timezone.now()
        if "admin_note" in request.data:
            submission.admin_note = request.data["admin_note"]
        elif "note" in request.data:
            submission.admin_note = request.data["note"]
        submission.save()

        Notification.objects.create(
            recipient=submission.user,
            notification_type=notif_type,
            title=title,
            message=submission.admin_note or default_msg,
        )

        serializer = VerificationSubmissionSerializer(
            submission, context={"request": request}
        )
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request, pk):
        return self._review(request, pk, "approve")

    def patch(self, request, pk):
        return self._review(request, pk, request.data.get("status") or "approve")


class VerificationSubmissionView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        submissions = VerificationSubmission.objects.select_related(
            "user", "reviewed_by"
        ).filter(user=request.user)
        serializer = VerificationSubmissionSerializer(
            submissions, many=True, context={"request": request}
        )
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request):
        serializer = VerificationSubmissionSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        submission = serializer.save(user=request.user)
        return Response(
            VerificationSubmissionSerializer(
                submission, context={"request": request}
            ).data,
            status=status.HTTP_201_CREATED,
        )


class LocationViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Location.objects.all()
    serializer_class = LocationSerializer
    permission_classes = [permissions.AllowAny]


class UserPreferenceView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def _get_or_create_pref(self, user):
        pref = (
            UserPreference.objects.select_related("user")
            .prefetch_related("preferred_locations")
            .filter(user=user)
            .first()
        )
        if not pref:
            pref = UserPreference.objects.create(user=user)
        return pref

    def get(self, request):
        pref = self._get_or_create_pref(request.user)
        serializer = UserPreferenceSerializer(pref, context={"request": request})
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request):
        pref = self._get_or_create_pref(request.user)
        serializer = UserPreferenceSerializer(
            pref, data=request.data, partial=True, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        serializer.save(user=request.user)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def put(self, request):
        return self.post(request)

    def patch(self, request):
        return self.post(request)


class PropertyViewSet(viewsets.ModelViewSet):
    serializer_class = PropertySerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly, IsOwnerOrAdmin]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        qs = (
            Property.objects.select_related("landlord", "location")
            .prefetch_related("images", "listing_payments")
            .all()
        )
        user = self.request.user
        mine = self.request.query_params.get("mine") in ("1", "true", "yes")
        include_all = self.request.query_params.get("include_all") in ("1", "true", "yes")

        if user.is_authenticated and mine:
            qs = qs.filter(landlord=user)
        elif not (
            include_all
            and user.is_authenticated
            and (user.is_staff or getattr(user, "role", None) == User.Role.ADMIN)
        ):
            if user.is_authenticated:
                qs = qs.filter(Q(status=Property.Status.AVAILABLE) | Q(landlord=user))
            else:
                qs = qs.filter(status=Property.Status.AVAILABLE)

        location_id = self.request.query_params.get("location")
        if location_id:
            qs = qs.filter(location_id=location_id)

        prop_type = self.request.query_params.get("property_type")
        if prop_type:
            qs = qs.filter(property_type=prop_type)

        min_rent = self.request.query_params.get("min_rent")
        if min_rent:
            qs = qs.filter(monthly_rent__gte=min_rent)

        max_rent = self.request.query_params.get("max_rent")
        if max_rent:
            qs = qs.filter(monthly_rent__lte=max_rent)

        search = (self.request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(title__icontains=search)
                | Q(description__icontains=search)
                | Q(location__estate_or_area__icontains=search)
                | Q(location__town_or_subcounty__icontains=search)
                | Q(location__county__icontains=search)
            )

        return qs

    @action(detail=False, methods=["get"], url_path="matches")
    def matches(self, request):
        qs = self.filter_queryset(self.get_queryset())
        serializer = self.get_serializer(qs, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["request"] = self.request
        return context

    def perform_create(self, serializer):
        prop = serializer.save(landlord=self.request.user)
        uploaded_files = (
            self.request.FILES.getlist("uploaded_images")
            or self.request.FILES.getlist("images")
        )
        for idx, file_obj in enumerate(uploaded_files):
            PropertyImage.objects.create(
                property=prop,
                image=file_obj,
                is_primary=(idx == 0 and not prop.images.filter(is_primary=True).exists()),
            )

    @action(
        detail=False, methods=["get"], permission_classes=[permissions.IsAuthenticated]
    )
    def mine(self, request):
        qs = self.get_queryset().filter(landlord=request.user)
        serializer = self.get_serializer(qs, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @action(
        detail=True,
        methods=["post"],
        url_path="initiate_listing_fee_stk",
        permission_classes=[permissions.IsAuthenticated],
    )
    def initiate_listing_fee_stk(self, request, pk=None):
        prop = self.get_object()
        self.check_object_permissions(request, prop)

        raw_phone = request.data.get("phone_number") or request.user.phone_number or ""
        phone_number = normalize_kenyan_phone(raw_phone)
        if not phone_number:
            return Response(
                {"detail": "Enter a valid Safaricom phone number (e.g., 0712345678)."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        amount = int(round(float(prop.listing_fee_amount or Property.DEFAULT_LISTING_FEE)))
        if amount < 1:
            return Response(
                {"detail": "Invalid listing fee amount."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        callback_url = (
            os.environ.get("MPESA_LISTING_CALLBACK_URL")
            or "https://nyumbalink-backend-z4q7.onrender.com/api/payments/listing-fee/stk-callback/"
        )
        try:
            stk_res = trigger_stk_push(
                phone_number=phone_number,
                amount=amount,
                account_reference=f"FEE-{str(prop.id)[:8].upper()}",
                transaction_desc="Listing Fee",
                callback_url=callback_url,
            )
        except Exception as exc:
            return Response(
                {"detail": f"M-Pesa gateway error: {exc}"},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        checkout_request_id = str(stk_res.get("CheckoutRequestID") or "").strip()
        if not checkout_request_id:
            return Response(
                {
                    "detail": stk_res.get("errorMessage")
                    or stk_res.get("ResponseDescription")
                    or "Could not initiate M-Pesa payment. Check your number and try again."
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )

        ref_code = f"STK-{uuid.uuid4().hex[:10].upper()}"
        payment = ListingPayment.objects.create(
            property=prop,
            paid_by=request.user,
            amount=amount,
            phone_number=phone_number,
            payment_method=ListingPayment.PaymentMethod.MPESA,
            checkout_request_id=checkout_request_id,
            reference_code=ref_code,
            status=ListingPayment.Status.PENDING,
        )

        return Response(
            {
                "checkout_request_id": checkout_request_id,
                "CheckoutRequestID": checkout_request_id,
                "payment_id": str(payment.id),
                "status": payment.status,
                "customer_message": stk_res.get(
                    "CustomerMessage", "Check your phone to enter your M-Pesa PIN."
                ),
            },
            status=status.HTTP_200_OK,
        )

    @action(
        detail=True,
        methods=["post"],
        url_path="pay_listing_fee",
        permission_classes=[permissions.IsAuthenticated],
    )
    def pay_listing_fee(self, request, pk=None):
        prop = self.get_object()
        self.check_object_permissions(request, prop)

        ref_code = (
            request.data.get("reference_code")
            or request.data.get("mpesa_receipt_number")
            or f"SAMPLE-{timezone.now().strftime('%Y%m%d%H%M%S')}"
        ).strip()
        checkout_req_id = (request.data.get("checkout_request_id") or "").strip() or None

        payment = (
            ListingPayment.objects.filter(property=prop).order_by("-created_at").first()
        )
        if not payment:
            payment = ListingPayment.objects.create(
                property=prop,
                paid_by=request.user,
                amount=prop.listing_fee_amount,
                status=ListingPayment.Status.PAID,
                reference_code=ref_code,
                checkout_request_id=checkout_req_id,
                paid_at=timezone.now(),
            )
        else:
            payment.status = ListingPayment.Status.PAID
            payment.reference_code = payment.reference_code or ref_code
            if checkout_req_id:
                payment.checkout_request_id = checkout_req_id
            if not payment.paid_at:
                payment.paid_at = timezone.now()
            payment.save()

        Notification.objects.create(
            recipient=request.user,
            notification_type=Notification.NotificationType.LISTING_PUBLISHED,
            title="Listing Fee Payment Confirmed",
            message=(
                f"Payment of KES {payment.amount} for '{prop.title}' "
                f"is confirmed (Ref: {payment.reference_code})."
            ),
        )

        prop.refresh_from_db()
        return Response(
            {
                "payment": ListingPaymentSerializer(
                    payment, context={"request": request}
                ).data,
                "property": PropertySerializer(prop, context={"request": request}).data,
                "listing_fee_paid": bool(prop.listing_fee_paid),
                "can_publish_live": bool(prop.can_publish_live),
            },
            status=status.HTTP_200_OK,
        )


class ShortlistViewSet(viewsets.ModelViewSet):
    serializer_class = ShortlistItemSerializer
    permission_classes = [permissions.IsAuthenticated, IsOwnerOrAdmin]

    def get_queryset(self):
        user = self.request.user
        qs = ShortlistItem.objects.select_related(
            "user", "property", "property__location", "property__landlord"
        ).prefetch_related("property__images")
        if user.is_staff or getattr(user, "role", None) == User.Role.ADMIN:
            return qs
        return qs.filter(user=user)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        prop = serializer.validated_data["property"]
        notes = serializer.validated_data.get("notes", "")

        existing = ShortlistItem.objects.filter(user=request.user, property=prop).first()
        if existing:
            if notes and not existing.notes:
                existing.notes = notes
                existing.save(update_fields=["notes"])
            out = self.get_serializer(existing, context={"request": request})
            return Response(out.data, status=status.HTTP_200_OK)

        try:
            item = serializer.save(user=request.user)
        except IntegrityError:
            existing = ShortlistItem.objects.filter(user=request.user, property=prop).first()
            if existing:
                out = self.get_serializer(existing, context={"request": request})
                return Response(out.data, status=status.HTTP_200_OK)
            return Response(
                {"detail": "This property is already in your shortlist."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        out = self.get_serializer(item, context={"request": request})
        return Response(out.data, status=status.HTTP_201_CREATED)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    @action(detail=False, methods=["get"], url_path="compare")
    def compare(self, request):
        qs = self.get_queryset().filter(is_selected_for_compare=True)
        serializer = self.get_serializer(qs, many=True, context={"request": request})
        return Response(serializer.data, status=status.HTTP_200_OK)


class ViewingRequestViewSet(viewsets.ModelViewSet):
    serializer_class = ViewingRequestSerializer
    permission_classes = [permissions.IsAuthenticated, IsOwnerOrAdmin]

    def get_queryset(self):
        user = self.request.user
        qs = ViewingRequest.objects.select_related(
            "property", "property__landlord", "property__location", "house_hunter"
        )
        if user.is_staff or getattr(user, "role", None) == User.Role.ADMIN:
            return qs
        return qs.filter(Q(house_hunter=user) | Q(property__landlord=user))

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        prop = serializer.validated_data["property"]

        active_viewing = ViewingRequest.objects.filter(
            house_hunter=request.user,
            property=prop,
            status__in=[
                ViewingRequest.Status.PENDING,
                ViewingRequest.Status.CONFIRMED,
            ],
        ).first()
        if active_viewing:
            return Response(
                {
                    "detail": (
                        f"You already have an active viewing request ({active_viewing.get_status_display()}) "
                        f"for '{prop.title}'."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            viewing = serializer.save(house_hunter=request.user)
        except IntegrityError:
            return Response(
                {
                    "detail": (
                        f"You already have a viewing request for '{prop.title}'."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        Notification.objects.create(
            recipient=viewing.property.landlord,
            notification_type=Notification.NotificationType.VIEWING_REQUESTED,
            title="New Property Viewing Request",
            message=(
                f"{request.user.get_full_name() or request.user.username} "
                f"requested a viewing for '{viewing.property.title}' on {viewing.preferred_date}."
            ),
            viewing=viewing,
        )
        out = self.get_serializer(viewing, context={"request": request})
        return Response(out.data, status=status.HTTP_201_CREATED)

    def perform_create(self, serializer):
        viewing = serializer.save(house_hunter=self.request.user)
        Notification.objects.create(
            recipient=viewing.property.landlord,
            notification_type=Notification.NotificationType.VIEWING_REQUESTED,
            title="New Property Viewing Request",
            message=(
                f"{self.request.user.get_full_name() or self.request.user.username} "
                f"requested a viewing for '{viewing.property.title}' on {viewing.preferred_date}."
            ),
            viewing=viewing,
        )

    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated])
    def confirm(self, request, pk=None):
        viewing = self.get_object()
        if viewing.property.landlord != request.user and not request.user.is_staff:
            return Response(
                {"detail": "Only the property landlord can confirm this viewing."},
                status=status.HTTP_403_FORBIDDEN,
            )
        viewing.status = ViewingRequest.Status.CONFIRMED
        viewing.save(update_fields=["status", "updated_at"])
        Notification.objects.create(
            recipient=viewing.house_hunter,
            notification_type=Notification.NotificationType.VIEWING_CONFIRMED,
            title="Viewing Request Confirmed",
            message=f"Your viewing for '{viewing.property.title}' on {viewing.preferred_date} is confirmed.",
            viewing=viewing,
        )
        return Response(self.get_serializer(viewing).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated])
    def cancel(self, request, pk=None):
        viewing = self.get_object()
        viewing.status = ViewingRequest.Status.CANCELLED
        viewing.save(update_fields=["status", "updated_at"])
        return Response(self.get_serializer(viewing).data, status=status.HTTP_200_OK)


class RentalApplicationViewSet(viewsets.ModelViewSet):
    serializer_class = RentalApplicationSerializer
    permission_classes = [permissions.IsAuthenticated, IsOwnerOrAdmin]

    def get_queryset(self):
        user = self.request.user
        qs = RentalApplication.objects.select_related(
            "property", "property__landlord", "property__location", "applicant", "viewing"
        )
        if user.is_staff or getattr(user, "role", None) == User.Role.ADMIN:
            return qs
        return qs.filter(Q(applicant=user) | Q(property__landlord=user))

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        prop = serializer.validated_data["property"]

        existing_app = RentalApplication.objects.filter(
            applicant=request.user,
            property=prop,
        ).exclude(status=RentalApplication.Status.REJECTED).first()
        if existing_app:
            return Response(
                {
                    "detail": (
                        f"You already have a rental application ({existing_app.get_status_display()}) "
                        f"for '{prop.title}'."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            application = serializer.save(
                applicant=request.user,
                agreed_rent=serializer.validated_data.get("agreed_rent") or prop.monthly_rent,
                agreed_deposit=serializer.validated_data.get("agreed_deposit")
                or getattr(prop, "deposit_amount", Decimal("0.00")),
            )
        except IntegrityError:
            return Response(
                {
                    "detail": (
                        f"You have already submitted a rental application for '{prop.title}'."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        Notification.objects.create(
            recipient=prop.landlord,
            notification_type=Notification.NotificationType.APPLICATION_SUBMITTED,
            title="New Rental Application",
            message=(
                f"{request.user.get_full_name() or request.user.username} "
                f"submitted an application for '{prop.title}'."
            ),
            application=application,
        )
        out = self.get_serializer(application, context={"request": request})
        return Response(out.data, status=status.HTTP_201_CREATED)

    def perform_create(self, serializer):
        prop = serializer.validated_data["property"]
        application = serializer.save(
            applicant=self.request.user,
            agreed_rent=serializer.validated_data.get("agreed_rent") or prop.monthly_rent,
            agreed_deposit=serializer.validated_data.get("agreed_deposit")
            or getattr(prop, "deposit_amount", Decimal("0.00")),
        )
        Notification.objects.create(
            recipient=prop.landlord,
            notification_type=Notification.NotificationType.APPLICATION_SUBMITTED,
            title="New Rental Application",
            message=(
                f"{self.request.user.get_full_name() or self.request.user.username} "
                f"submitted an application for '{prop.title}'."
            ),
            application=application,
        )

    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated])
    def approve(self, request, pk=None):
        application = self.get_object()
        if application.property.landlord != request.user and not request.user.is_staff:
            return Response(
                {"detail": "Only the property landlord can approve this application."},
                status=status.HTTP_403_FORBIDDEN,
            )
        application.status = RentalApplication.Status.APPROVED
        application.reviewed_at = timezone.now()
        application.save(update_fields=["status", "reviewed_at", "updated_at"])
        MoveInChecklist.objects.get_or_create(application=application)
        Notification.objects.create(
            recipient=application.applicant,
            notification_type=Notification.NotificationType.APPLICATION_APPROVED,
            title="Rental Application Approved",
            message=f"Your rental application for '{application.property.title}' was approved.",
            application=application,
        )
        return Response(self.get_serializer(application).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated])
    def reject(self, request, pk=None):
        application = self.get_object()
        if application.property.landlord != request.user and not request.user.is_staff:
            return Response(
                {"detail": "Only the property landlord can reject this application."},
                status=status.HTTP_403_FORBIDDEN,
            )
        application.status = RentalApplication.Status.REJECTED
        application.reviewed_at = timezone.now()
        application.save(update_fields=["status", "reviewed_at", "updated_at"])
        Notification.objects.create(
            recipient=application.applicant,
            notification_type=Notification.NotificationType.APPLICATION_REJECTED,
            title="Rental Application Declined",
            message=f"Your rental application for '{application.property.title}' was declined.",
            application=application,
        )
        return Response(self.get_serializer(application).data, status=status.HTTP_200_OK)


class MoveInChecklistViewSet(viewsets.ModelViewSet):
    serializer_class = MoveInChecklistSerializer
    permission_classes = [permissions.IsAuthenticated, IsOwnerOrAdmin]

    def get_queryset(self):
        user = self.request.user
        qs = MoveInChecklist.objects.select_related(
            "application",
            "application__property",
            "application__property__landlord",
            "application__applicant",
        )
        if user.is_staff or getattr(user, "role", None) == User.Role.ADMIN:
            return qs
        return qs.filter(
            Q(application__applicant=user) | Q(application__property__landlord=user)
        )


class ApplicationMoveInPaymentView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        application = get_object_or_404(
            RentalApplication.objects.select_related("property", "property__landlord", "applicant"),
            pk=pk,
        )

        is_allowed = (
            request.user.is_staff
            or application.applicant == request.user
            or application.property.landlord == request.user
        )
        if not is_allowed:
            return Response(
                {"detail": "Not authorized to initiate move-in payment for this application."},
                status=status.HTTP_403_FORBIDDEN,
            )

        raw_phone = (
            request.data.get("phone_number")
            or request.data.get("phone")
            or request.data.get("mpesa_phone")
            or ""
        )
        phone_number = normalize_kenyan_phone(raw_phone)
        if not phone_number:
            return Response(
                {"detail": "Could not initiate M-Pesa payment. Enter a valid Safaricom number (e.g., 0712345678)."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        default_total = Decimal(application.agreed_deposit or 0) + Decimal(application.agreed_rent or 0)
        if default_total <= 0:
            default_total = Decimal(application.property.monthly_rent or 0)

        raw_amount = (
            request.data.get("amount")
            or request.data.get("total_payable")
            or default_total
        )
        try:
            amount = int(round(float(raw_amount)))
        except (TypeError, ValueError):
            amount = 0

        if amount < 1:
            return Response(
                {"detail": "Invalid move-in payment amount."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        callback_url = (
            os.environ.get("MPESA_MOVEIN_CALLBACK_URL")
            or os.environ.get("MPESA_CALLBACK_URL")
            or "https://nyumbalink-backend-z4q7.onrender.com/api/payments/move-in/stk-callback/"
        )

        try:
            stk_res = trigger_stk_push(
                phone_number=phone_number,
                amount=amount,
                account_reference=f"MOVE-{str(application.id)[:7].upper()}",
                transaction_desc="Move-In Fee",
                callback_url=callback_url,
            )
        except Exception as exc:
            return Response(
                {"detail": f"Could not initiate M-Pesa payment: {exc}"},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        checkout_request_id = str(stk_res.get("CheckoutRequestID") or "").strip()
        if not checkout_request_id:
            return Response(
                {
                    "detail": stk_res.get("errorMessage")
                    or stk_res.get("ResponseDescription")
                    or "Could not initiate M-Pesa payment. Check your number and try again."
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )

        checklist, _ = MoveInChecklist.objects.get_or_create(application=application)
        # Store checkout_request_id if your MoveInChecklist model has that field:
        if hasattr(checklist, "checkout_request_id"):
            checklist.checkout_request_id = checkout_request_id
            checklist.save(update_fields=["checkout_request_id"])

        return Response(
            {
                "checkout_request_id": checkout_request_id,
                "CheckoutRequestID": checkout_request_id,
                "phone_number": phone_number,
                "amount": amount,
                "status": "PENDING",
                "customer_message": stk_res.get(
                    "CustomerMessage", "Check your phone to enter your M-Pesa PIN."
                ),
            },
            status=status.HTTP_200_OK,
        )


class ApplicationMoveInStkCallbackView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        body = request.data.get("Body", {}) if isinstance(request.data, dict) else {}
        stk_callback = body.get("stkCallback", {}) if isinstance(body, dict) else {}
        checkout_request_id = str(
            stk_callback.get("CheckoutRequestID")
            or request.data.get("checkout_request_id")
            or ""
        ).strip()
        result_code = stk_callback.get("ResultCode", request.data.get("ResultCode", 1))

        if checkout_request_id and int(result_code) == 0:
            checklist = (
                MoveInChecklist.objects.select_related("application", "application__property", "application__applicant")
                .filter(checkout_request_id=checkout_request_id)
                .first()
                if hasattr(MoveInChecklist, "checkout_request_id")
                else None
            )
            if checklist and checklist.application:
                app = checklist.application
                if hasattr(RentalApplication.Status, "DEPOSIT_PAID"):
                    app.status = RentalApplication.Status.DEPOSIT_PAID
                    app.save(update_fields=["status", "updated_at"])
                Notification.objects.create(
                    recipient=app.applicant,
                    notification_type=getattr(
                        Notification.NotificationType,
                        "APPLICATION_APPROVED",
                        list(Notification.NotificationType.values)[0],
                    ),
                    title="Move-In Payment Confirmed",
                    message=f"Your move-in payment for '{app.property.title}' has been received.",
                    application=app,
                )

        return Response({"ResultCode": 0, "ResultDesc": "Accepted"}, status=status.HTTP_200_OK)


class ApplicationMoveInPaymentStatusView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, checkout_request_id):
        checklist = (
            MoveInChecklist.objects.select_related("application")
            .filter(checkout_request_id=checkout_request_id)
            .first()
            if hasattr(MoveInChecklist, "checkout_request_id")
            else None
        )
        paid = bool(
            checklist
            and checklist.application
            and checklist.application.status
            in {
                getattr(RentalApplication.Status, "DEPOSIT_PAID", ""),
                getattr(RentalApplication.Status, "ACTIVE_LEASE", ""),
            }
        )
        return Response(
            {
                "checkout_request_id": checkout_request_id,
                "status": "PAID" if paid else "PENDING",
                "paid": paid,
            },
            status=status.HTTP_200_OK,
        )


class ListingFeeStkCallbackView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        body = request.data.get("Body", {}) if isinstance(request.data, dict) else {}
        stk_callback = body.get("stkCallback", {}) if isinstance(body, dict) else {}

        checkout_request_id = (
            stk_callback.get("CheckoutRequestID")
            or request.data.get("checkout_request_id")
            or request.data.get("CheckoutRequestID")
            or ""
        ).strip()
        result_code = stk_callback.get("ResultCode", request.data.get("ResultCode", 0))

        if not checkout_request_id:
            return Response(
                {"ResultCode": 1, "ResultDesc": "Missing CheckoutRequestID"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        payment = ListingPayment.objects.filter(
            checkout_request_id=checkout_request_id
        ).first()
        if not payment:
            return Response(
                {"ResultCode": 1, "ResultDesc": "Payment record not found"},
                status=status.HTTP_404_NOT_FOUND,
            )

        if int(result_code) == 0:
            receipt = ""
            items = stk_callback.get("CallbackMetadata", {}).get("Item", [])
            for item in items:
                if item.get("Name") == "MpesaReceiptNumber":
                    receipt = str(item.get("Value") or "").strip()
                    break

            payment.status = ListingPayment.Status.PAID
            if receipt:
                payment.reference_code = receipt
            if not payment.paid_at:
                payment.paid_at = timezone.now()
            payment.save()
        else:
            payment.status = ListingPayment.Status.FAILED
            payment.save(update_fields=["status", "updated_at"])

        return Response(
            {"ResultCode": 0, "ResultDesc": "Accepted"},
            status=status.HTTP_200_OK,
        )


class ListingFeePaymentStatusView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, checkout_request_id):
        payment = (
            ListingPayment.objects.select_related("property", "paid_by")
            .filter(checkout_request_id=checkout_request_id)
            .first()
        )
        if not payment:
            return Response(
                {"detail": "Payment not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if (
            payment.paid_by != request.user
            and payment.property.landlord != request.user
            and not request.user.is_staff
        ):
            return Response(
                {"detail": "Not authorized to view this payment."},
                status=status.HTTP_403_FORBIDDEN,
            )

        return Response(
            {
                "checkout_request_id": payment.checkout_request_id,
                "status": payment.status,
                "reference_code": payment.reference_code,
                "amount": float(payment.amount),
                "paid_at": payment.paid_at.isoformat() if payment.paid_at else None,
                "listing_fee_paid": bool(payment.property.listing_fee_paid),
                "can_publish_live": bool(payment.property.can_publish_live),
            },
            status=status.HTTP_200_OK,
        )