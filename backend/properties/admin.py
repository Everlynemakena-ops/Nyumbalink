from django.contrib import admin
from django.utils import timezone

from .models import (
    ListingPayment,
    Location,
    MoveInChecklist,
    Notification,
    Property,
    PropertyImage,
    RentalApplication,
    ShortlistItem,
    User,
    UserPreference,
    VerificationSubmission,
    ViewingRequest,
)


def _is_privileged_user(user):
    return bool(user and (user.is_staff or getattr(user, "role", None) == User.Role.ADMIN))


@admin.action(description="Approve selected verification submissions")
def approve_submissions(modeladmin, request, queryset):
    now = timezone.now()
    for submission in queryset.select_related("user"):
        submission.status = VerificationSubmission.Status.APPROVED
        submission.reviewed_by = request.user
        submission.reviewed_at = now
        submission.save(
            update_fields=[
                "status",
                "reviewed_by",
                "reviewed_at",
            ]
        )
        if submission.user and not submission.user.is_verified:
            submission.user.is_verified = True
            submission.user.save(update_fields=["is_verified"])


@admin.action(description="Reject selected verification submissions")
def reject_submissions(modeladmin, request, queryset):
    now = timezone.now()
    for submission in queryset.select_related("user"):
        submission.status = VerificationSubmission.Status.REJECTED
        submission.reviewed_by = request.user
        submission.reviewed_at = now
        submission.save(
            update_fields=[
                "status",
                "reviewed_by",
                "reviewed_at",
            ]
        )
        if submission.user and not _is_privileged_user(submission.user) and submission.user.is_verified:
            submission.user.is_verified = False
            submission.user.save(update_fields=["is_verified"])


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ("username", "email", "phone_number", "role", "is_verified", "is_staff")
    list_filter = ("role", "is_verified", "is_staff")
    search_fields = ("username", "email", "phone_number")


@admin.register(VerificationSubmission)
class VerificationSubmissionAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "user",
        "national_id_number",
        "authority_declaration",
        "earb_registration_number",
        "status",
        "reviewed_by",
        "reviewed_at",
        "submitted_at",
    )
    list_filter = ("status", "authority_declaration", "submitted_at", "reviewed_at")
    search_fields = (
        "user__username",
        "user__email",
        "user__phone_number",
        "national_id_number",
        "earb_registration_number",
        "earb_certificate_serial",
    )
    readonly_fields = ("submitted_at",)
    actions = [approve_submissions, reject_submissions]

    def save_model(self, request, obj, form, change):
        if "status" in getattr(form, "changed_data", []):
            if not obj.reviewed_by:
                obj.reviewed_by = request.user
            if not obj.reviewed_at:
                obj.reviewed_at = timezone.now()
        super().save_model(request, obj, form, change)

        if obj.user:
            if obj.status == VerificationSubmission.Status.APPROVED:
                if not obj.user.is_verified:
                    obj.user.is_verified = True
                    obj.user.save(update_fields=["is_verified"])
            elif obj.status == VerificationSubmission.Status.REJECTED:
                if not _is_privileged_user(obj.user) and obj.user.is_verified:
                    obj.user.is_verified = False
                    obj.user.save(update_fields=["is_verified"])


@admin.register(Location)
class LocationAdmin(admin.ModelAdmin):
    list_display = ("estate_or_area", "town_or_subcounty", "county", "slug")
    list_filter = ("county", "town_or_subcounty")
    search_fields = ("estate_or_area", "town_or_subcounty", "county")
    prepopulated_fields = {"slug": ("county", "town_or_subcounty", "estate_or_area")}


@admin.register(UserPreference)
class UserPreferenceAdmin(admin.ModelAdmin):
    list_display = ("user", "preferred_property_type", "min_budget", "max_budget", "min_bedrooms")
    filter_horizontal = ("preferred_locations",)


class PropertyImageInline(admin.TabularInline):
    model = PropertyImage
    extra = 1


@admin.register(Property)
class PropertyAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "location",
        "property_type",
        "monthly_rent",
        "deposit_amount",
        "listing_fee_amount",
        "listing_fee_paid",
        "listing_payment_reference",
        "status",
        "is_verified",
        "landlord",
    )
    list_filter = ("property_type", "status", "is_verified", "listing_fee_paid", "location__county")
    search_fields = (
        "title",
        "description",
        "listing_payment_reference",
        "location__estate_or_area",
        "landlord__username",
    )
    inlines = [PropertyImageInline]


@admin.register(ListingPayment)
class ListingPaymentAdmin(admin.ModelAdmin):
    list_display = (
        "reference_code",
        "property",
        "paid_by",
        "amount",
        "payment_method",
        "status",
        "paid_at",
        "created_at",
    )
    list_filter = ("status", "payment_method", "paid_at", "created_at")
    search_fields = (
        "reference_code",
        "phone_number",
        "property__title",
        "paid_by__username",
        "paid_by__email",
    )
    readonly_fields = ("created_at",)


@admin.register(ShortlistItem)
class ShortlistItemAdmin(admin.ModelAdmin):
    list_display = ("user", "property", "is_selected_for_compare", "created_at")
    list_filter = ("is_selected_for_compare",)


@admin.register(ViewingRequest)
class ViewingRequestAdmin(admin.ModelAdmin):
    list_display = ("property", "house_hunter", "preferred_date", "preferred_time_slot", "status")
    list_filter = ("status", "preferred_date")


@admin.register(RentalApplication)
class RentalApplicationAdmin(admin.ModelAdmin):
    list_display = ("id", "property", "applicant", "move_in_date", "agreed_rent", "agreed_deposit", "status")
    list_filter = ("status", "move_in_date")


@admin.register(MoveInChecklist)
class MoveInChecklistAdmin(admin.ModelAdmin):
    list_display = ("id", "application", "keys_handed_over", "tenant_confirmed", "landlord_confirmed", "updated_at")
    list_filter = ("keys_handed_over", "tenant_confirmed", "landlord_confirmed")


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ("title", "recipient", "notification_type", "is_read", "created_at")
    list_filter = ("notification_type", "is_read", "created_at")
    search_fields = ("title", "message", "recipient__username", "recipient__email")