import builtins
import uuid
from decimal import Decimal

from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone
from django.utils.text import slugify


DEFAULT_PROPERTY_IMAGE_URLS = {
    "bedsitter": "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1200&q=80",
    "studio": "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=1200&q=80",
    "1br": "https://images.unsplash.com/photo-1560185127-6ed189bf02f4?auto=format&fit=crop&w=1200&q=80",
    "2br": "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80",
    "3br_plus": "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80",
    "maisonette": "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80",
}
FALLBACK_PROPERTY_IMAGE_URL = (
    "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=1200&q=80"
)


class User(AbstractUser):
    class Role(models.TextChoices):
        HOUSE_HUNTER = "house_hunter", "House Hunter"
        LANDLORD = "landlord", "Landlord"
        AGENT = "agent", "Registered Agent"
        ADMIN = "admin", "Admin"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True)
    phone_number = models.CharField(max_length=15, blank=True)
    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.HOUSE_HUNTER,
    )
    is_verified = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.username} ({self.role})"


class VerificationSubmission(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending Review"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="verification_submission",
    )
    national_id_number = models.CharField(max_length=20, unique=True)
    id_document = models.FileField(upload_to="verification/ids/%Y/%m/")
    ownership_document = models.FileField(
        upload_to="verification/ownership/%Y/%m/",
        blank=True,
        null=True,
        help_text="Title deed, allotment letter, or KPLC/water bill for landlords",
    )
    authority_declaration = models.BooleanField(
        default=False,
        help_text="Confirms legal ownership or written authority to list the property",
    )
    authority_notes = models.TextField(
        blank=True,
        help_text="Parcel/LR number, utility account details, or caretaker mandate reference",
    )
    earb_registration_number = models.CharField(max_length=50, blank=True)
    earb_certificate_serial = models.CharField(max_length=50, blank=True)
    earb_certificate_doc = models.FileField(
        upload_to="verification/earb/%Y/%m/",
        blank=True,
        null=True,
        help_text="EARB Registration & Annual Practicing Certificate for agents",
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )
    admin_note = models.TextField(blank=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_verifications",
    )
    submitted_at = models.DateTimeField(auto_now_add=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-submitted_at"]

    @builtins.property
    def is_approved(self):
        return self.status == self.Status.APPROVED

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        should_verify = self.status == self.Status.APPROVED
        if self.user.is_verified != should_verify:
            self.user.is_verified = should_verify
            self.user.save(update_fields=["is_verified"])

    def __str__(self):
        return f"Verification: {self.user.username} ({self.status})"


class Location(models.Model):
    county = models.CharField(max_length=100, db_index=True)
    town_or_subcounty = models.CharField(max_length=100, db_index=True)
    estate_or_area = models.CharField(max_length=120, db_index=True)
    slug = models.SlugField(max_length=255, unique=True, blank=True)

    class Meta:
        ordering = ["county", "town_or_subcounty", "estate_or_area"]
        constraints = [
            models.UniqueConstraint(
                fields=["county", "town_or_subcounty", "estate_or_area"],
                name="unique_location_hierarchy",
            )
        ]

    def save(self, *args, **kwargs):
        if not self.slug:
            base = f"{self.county}-{self.town_or_subcounty}-{self.estate_or_area}"
            self.slug = slugify(base)
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.estate_or_area}, {self.town_or_subcounty} ({self.county})"


class UserPreference(models.Model):
    class PropertyType(models.TextChoices):
        ANY = "any", "Any"
        BEDSITTER = "bedsitter", "Bedsitter"
        STUDIO = "studio", "Studio"
        ONE_BR = "1br", "1 Bedroom"
        TWO_BR = "2br", "2 Bedrooms"
        THREE_BR_PLUS = "3br_plus", "3+ Bedrooms"
        MAISONETTE = "maisonette", "Maisonette"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="house_preference",
    )
    preferred_locations = models.ManyToManyField(
        Location,
        blank=True,
        related_name="interested_users",
    )
    min_budget = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True
    )
    max_budget = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True
    )
    preferred_property_type = models.CharField(
        max_length=20,
        choices=PropertyType.choices,
        default=PropertyType.ANY,
    )
    min_bedrooms = models.PositiveSmallIntegerField(default=0)
    required_amenities = models.JSONField(default=list, blank=True)
    alerts_enabled = models.BooleanField(default=True)
    notify_sms = models.BooleanField(default=True)
    notify_whatsapp = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Preferences for {self.user.username}"


class Property(models.Model):
    class PropertyType(models.TextChoices):
        BEDSITTER = "bedsitter", "Bedsitter"
        STUDIO = "studio", "Studio"
        ONE_BR = "1br", "1 Bedroom"
        TWO_BR = "2br", "2 Bedrooms"
        THREE_BR_PLUS = "3br_plus", "3+ Bedrooms"
        MAISONETTE = "maisonette", "Maisonette"

    class Status(models.TextChoices):
        AVAILABLE = "available", "Available"
        RESERVED = "reserved", "Reserved"
        OCCUPIED = "occupied", "Occupied"
        INACTIVE = "inactive", "Inactive"

    DEFAULT_LISTING_FEE = Decimal("500.00")

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    landlord = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="properties",
    )
    location = models.ForeignKey(
        Location,
        on_delete=models.PROTECT,
        related_name="properties",
    )
    title = models.CharField(max_length=200)
    description = models.TextField()
    property_type = models.CharField(
        max_length=20,
        choices=PropertyType.choices,
    )
    bedrooms = models.PositiveSmallIntegerField(default=0)
    bathrooms = models.PositiveSmallIntegerField(default=1)
    monthly_rent = models.DecimalField(max_digits=12, decimal_places=2, db_index=True)
    deposit_amount = models.DecimalField(max_digits=12, decimal_places=2)
    viewing_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    listing_fee_amount = models.DecimalField(
        max_digits=10, decimal_places=2, default=DEFAULT_LISTING_FEE
    )
    listing_fee_paid = models.BooleanField(default=False, db_index=True)
    listing_payment_reference = models.CharField(max_length=100, blank=True)
    listing_paid_at = models.DateTimeField(null=True, blank=True)
    amenities = models.JSONField(default=list, blank=True)
    address_notes = models.CharField(max_length=255, blank=True)
    latitude = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True
    )
    longitude = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.INACTIVE,
        db_index=True,
    )
    is_verified = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = "Properties"
        ordering = ["-created_at"]

    @builtins.property
    def is_landlord_verified(self):
        landlord = self.landlord
        if not landlord:
            return False
        if landlord.is_staff or landlord.role == User.Role.ADMIN or landlord.is_verified:
            return True
        submission = getattr(landlord, "verification_submission", None)
        return bool(submission and submission.status == VerificationSubmission.Status.APPROVED)

    @builtins.property
    def can_publish_live(self):
        return bool(self.is_landlord_verified and self.listing_fee_paid)

    @builtins.property
    def primary_image_url(self):
        first_image = self.images.first()
        if first_image and first_image.resolved_url:
            return first_image.resolved_url
        return DEFAULT_PROPERTY_IMAGE_URLS.get(
            self.property_type, FALLBACK_PROPERTY_IMAGE_URL
        )

    def __str__(self):
        return f"{self.title} - {self.location.estate_or_area} (KES {self.monthly_rent})"


class ListingPayment(models.Model):
    class PaymentMethod(models.TextChoices):
        MPESA = "mpesa", "M-Pesa"
        BANK_TRANSFER = "bank_transfer", "Bank Transfer"
        MANUAL_VERIFIED = "manual_verified", "Manual / Admin Confirmed"

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        PAID = "paid", "Paid"
        FAILED = "failed", "Failed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    property = models.ForeignKey(
        Property,
        on_delete=models.CASCADE,
        related_name="listing_payments",
    )
    paid_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="listing_payments",
    )
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    phone_number = models.CharField(max_length=20, blank=True)
    payment_method = models.CharField(
        max_length=20,
        choices=PaymentMethod.choices,
        default=PaymentMethod.MPESA,
    )
    checkout_request_id = models.CharField(
        max_length=100,
        blank=True,
        null=True,
        unique=True,
        db_index=True,
    )
    reference_code = models.CharField(max_length=100, unique=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )
    paid_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        if self.status == self.Status.PAID and not self.paid_at:
            self.paid_at = timezone.now()
        super().save(*args, **kwargs)
        if self.status == self.Status.PAID:
            prop = self.property
            paid_timestamp = self.paid_at or timezone.now()
            updates = []
            if not prop.listing_fee_paid:
                prop.listing_fee_paid = True
                updates.append("listing_fee_paid")
            if self.reference_code and prop.listing_payment_reference != self.reference_code:
                prop.listing_payment_reference = self.reference_code
                updates.append("listing_payment_reference")
            if not prop.listing_paid_at:
                prop.listing_paid_at = paid_timestamp
                updates.append("listing_paid_at")
            if updates:
                updates.append("updated_at")
                prop.save(update_fields=updates)

    def __str__(self):
        return f"ListingPayment {self.reference_code} ({self.status}) - KES {self.amount}"


class PropertyImage(models.Model):
    property = models.ForeignKey(
        Property,
        on_delete=models.CASCADE,
        related_name="images",
    )
    image = models.ImageField(upload_to="properties/%Y/%m/", blank=True, null=True)
    image_url = models.URLField(blank=True)
    is_primary = models.BooleanField(default=False)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-is_primary", "uploaded_at"]

    @builtins.property
    def resolved_url(self):
        if self.image and hasattr(self.image, "url"):
            return self.image.url
        return self.image_url or ""

    def save(self, *args, **kwargs):
        if not self.image and not self.image_url and self.property_id:
            prop_type = getattr(self.property, "property_type", None)
            self.image_url = DEFAULT_PROPERTY_IMAGE_URLS.get(
                prop_type, FALLBACK_PROPERTY_IMAGE_URL
            )
            if not self.pk and not PropertyImage.objects.filter(
                property_id=self.property_id, is_primary=True
            ).exists():
                self.is_primary = True
        super().save(*args, **kwargs)
        if self.is_primary and self.property_id:
            PropertyImage.objects.filter(
                property_id=self.property_id, is_primary=True
            ).exclude(pk=self.pk).update(is_primary=False)

    def __str__(self):
        return f"Image for {self.property.title}"


class ShortlistItem(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="shortlist_items",
    )
    property = models.ForeignKey(
        Property,
        on_delete=models.CASCADE,
        related_name="shortlisted_by",
    )
    is_selected_for_compare = models.BooleanField(default=False)
    notes = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "property"],
                name="unique_user_property_shortlist",
            )
        ]

    def __str__(self):
        return f"{self.user.username} -> {self.property.title}"


class ViewingRequest(models.Model):
    class Mode(models.TextChoices):
        PHYSICAL = "physical", "Physical Visit"
        VIRTUAL = "virtual", "Virtual Video Tour"

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        REQUESTED = "requested", "Requested"
        CONFIRMED = "confirmed", "Confirmed"
        RESCHEDULED = "rescheduled", "Rescheduled"
        COMPLETED = "completed", "Completed"
        CANCELLED = "cancelled", "Cancelled"
        NO_SHOW = "no_show", "No Show"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    property = models.ForeignKey(
        Property,
        on_delete=models.CASCADE,
        related_name="viewing_requests",
    )
    house_hunter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="viewing_requests",
    )
    preferred_date = models.DateField()
    preferred_time_slot = models.CharField(max_length=50)
    proposed_slots = models.JSONField(default=list, blank=True)
    viewing_mode = models.CharField(
        max_length=15,
        choices=Mode.choices,
        default=Mode.PHYSICAL,
    )
    meeting_link = models.URLField(blank=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.REQUESTED,
    )
    landlord_note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["property", "preferred_date", "preferred_time_slot"],
                condition=models.Q(status__in=["pending", "requested", "confirmed"]),
                name="unique_active_viewing_slot",
            )
        ]

    @builtins.property
    def is_virtual(self):
        return self.viewing_mode == self.Mode.VIRTUAL

    def __str__(self):
        return (
            f"Viewing: {self.property.title} by {self.house_hunter.username} "
            f"on {self.preferred_date} ({self.get_viewing_mode_display()})"
        )


class RentalApplication(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        SUBMITTED = "submitted", "Submitted"
        UNDER_REVIEW = "under_review", "Under Review"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"
        WITHDRAWN = "withdrawn", "Withdrawn"
        DEPOSIT_PAID = "deposit_paid", "Deposit Paid"
        ACTIVE_LEASE = "active_lease", "Active Lease"
        ENDED = "ended", "Ended"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    property = models.ForeignKey(
        Property,
        on_delete=models.CASCADE,
        related_name="applications",
    )
    applicant = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="rental_applications",
    )
    viewing = models.ForeignKey(
        ViewingRequest,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="applications",
    )
    move_in_date = models.DateField()
    occupants_count = models.PositiveSmallIntegerField(default=1)
    phone_number = models.CharField(max_length=20, blank=True)
    employment_or_income_note = models.TextField(blank=True)
    landlord_note = models.TextField(blank=True)
    agreed_rent = models.DecimalField(max_digits=12, decimal_places=2)
    agreed_deposit = models.DecimalField(max_digits=12, decimal_places=2)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.SUBMITTED,
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        if not self.agreed_rent:
            self.agreed_rent = self.property.monthly_rent
        if not self.agreed_deposit:
            self.agreed_deposit = self.property.deposit_amount
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Application #{str(self.id)[:8]} - {self.property.title} ({self.status})"


class MoveInChecklist(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    application = models.OneToOneField(
        RentalApplication,
        on_delete=models.CASCADE,
        related_name="move_in_checklist",
    )
    water_meter_reading = models.CharField(max_length=100, blank=True)
    electricity_meter_reading = models.CharField(max_length=100, blank=True)
    deposit_receipt_reference = models.CharField(max_length=100, blank=True)
    keys_handed_over = models.BooleanField(default=False)
    inventory_notes = models.TextField(
        blank=True,
        help_text="Condition of walls, taps, sockets, locks, windows, etc.",
    )
    tenant_confirmed = models.BooleanField(default=False)
    landlord_confirmed = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Move-In Checklist - {self.application.property.title}"


class Notification(models.Model):
    class NotificationType(models.TextChoices):
        VIEWING_CONFIRMED = "viewing_confirmed", "Viewing Confirmed"
        VIEWING_RESCHEDULED = "viewing_rescheduled", "Viewing Rescheduled"
        APPLICATION_APPROVED = "application_approved", "Application Approved"
        APPLICATION_REJECTED = "application_rejected", "Application Rejected"
        VERIFICATION_APPROVED = "verification_approved", "Verification Approved"
        VERIFICATION_REJECTED = "verification_rejected", "Verification Rejected"
        LISTING_PUBLISHED = "listing_published", "Listing Published"
        GENERAL = "general", "General Notification"

    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False,
    )
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    notification_type = models.CharField(
        max_length=30,
        choices=NotificationType.choices,
        default=NotificationType.GENERAL,
    )
    title = models.CharField(max_length=200)
    message = models.TextField()
    is_read = models.BooleanField(default=False)
    viewing = models.ForeignKey(
        ViewingRequest,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="notifications",
    )
    application = models.ForeignKey(
        RentalApplication,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="notifications",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.title} - {self.recipient.username}"