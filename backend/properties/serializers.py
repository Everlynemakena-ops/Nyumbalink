import json

from django.contrib.auth import authenticate, get_user_model
from rest_framework import serializers

from .models import (
    ListingPayment,
    Location,
    MoveInChecklist,
    Property,
    PropertyImage,
    RentalApplication,
    ShortlistItem,
    UserPreference,
    VerificationSubmission,
    ViewingRequest,
)

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    full_name = serializers.SerializerMethodField()
    verification_status = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "full_name",
            "phone_number",
            "role",
            "is_verified",
            "verification_status",
            "date_joined",
        ]
        read_only_fields = ["id", "is_verified", "verification_status", "date_joined"]

    def get_full_name(self, obj):
        name = f"{obj.first_name} {obj.last_name}".strip()
        return name or obj.username

    def get_verification_status(self, obj):
        submission = VerificationSubmission.objects.filter(user=obj).first()
        if submission:
            return submission.status
        if obj.is_verified or obj.is_staff or obj.role == User.Role.ADMIN:
            return VerificationSubmission.Status.APPROVED
        return "unverified"


class VerificationSubmissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = VerificationSubmission
        fields = [
            "id",
            "user",
            "national_id_number",
            "id_document",
            "ownership_document",
            "authority_declaration",
            "authority_notes",
            "earb_registration_number",
            "earb_certificate_serial",
            "earb_certificate_doc",
            "status",
            "admin_note",
            "submitted_at",
            "reviewed_at",
        ]
        read_only_fields = [
            "id",
            "user",
            "status",
            "admin_note",
            "submitted_at",
            "reviewed_at",
        ]

    def validate(self, attrs):
        request = self.context.get("request")
        user = request.user if request else getattr(self.instance, "user", None)
        earb_reg = (attrs.get("earb_registration_number") or "").strip()
        earb_serial = (attrs.get("earb_certificate_serial") or "").strip()
        ownership_doc = attrs.get("ownership_document") or getattr(
            self.instance, "ownership_document", None
        )
        authority_declaration = attrs.get(
            "authority_declaration",
            getattr(self.instance, "authority_declaration", False),
        )

        if user and user.role in {User.Role.LANDLORD, User.Role.AGENT}:
            if not authority_declaration:
                raise serializers.ValidationError(
                    {
                        "authority_declaration": (
                            "You must declare that you own this property or hold written authority to list it."
                        )
                    }
                )

        if user and user.role == User.Role.AGENT and not (earb_reg or earb_serial):
            raise serializers.ValidationError(
                {
                    "earb_registration_number": (
                        "Provide an EARB registration number or certificate serial number."
                    )
                }
            )
        if user and user.role == User.Role.LANDLORD and self.instance is None and not ownership_doc:
            raise serializers.ValidationError(
                {
                    "ownership_document": (
                        "Upload proof of ownership (title deed, allotment letter, or utility bill)."
                    )
                }
            )
        return attrs


class ListingPaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = ListingPayment
        fields = [
            "id",
            "property",
            "paid_by",
            "amount",
            "phone_number",
            "payment_method",
            "reference_code",
            "status",
            "paid_at",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "property",
            "paid_by",
            "amount",
            "status",
            "paid_at",
            "created_at",
        ]


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)
    password_confirm = serializers.CharField(write_only=True, required=False)

    class Meta:
        model = User
        fields = [
            "username",
            "email",
            "password",
            "password_confirm",
            "first_name",
            "last_name",
            "phone_number",
            "role",
        ]
        extra_kwargs = {
            "email": {"required": True},
        }

    def validate_email(self, value):
        normalized = value.strip().lower()
        if User.objects.filter(email__iexact=normalized).exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return normalized

    def validate_role(self, value):
        allowed_roles = {
            User.Role.HOUSE_HUNTER,
            User.Role.LANDLORD,
            User.Role.AGENT,
        }
        if value not in allowed_roles:
            raise serializers.ValidationError(
                "Role must be 'house_hunter', 'landlord', or 'agent'."
            )
        return value

    def validate(self, attrs):
        password_confirm = attrs.pop("password_confirm", None)
        if password_confirm is not None and attrs.get("password") != password_confirm:
            raise serializers.ValidationError({"password_confirm": "Passwords do not match."})
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        role = validated_data.get("role") or User.Role.HOUSE_HUNTER
        validated_data["role"] = role
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        UserPreference.objects.get_or_create(user=user)
        return user


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField(required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        username_input = (attrs.get("username") or "").strip()
        email_input = (attrs.get("email") or "").strip()
        password = attrs.get("password")

        if not username_input and not email_input:
            raise serializers.ValidationError(
                "Provide either a username or an email address."
            )

        lookup_username = username_input
        if not lookup_username and email_input:
            matched_user = User.objects.filter(email__iexact=email_input).first()
            if matched_user:
                lookup_username = matched_user.username
            else:
                raise serializers.ValidationError("Invalid credentials.")

        user = authenticate(username=lookup_username, password=password)
        if not user:
            if "@" in username_input and not email_input:
                matched_user = User.objects.filter(email__iexact=username_input).first()
                if matched_user:
                    user = authenticate(username=matched_user.username, password=password)

        if not user:
            raise serializers.ValidationError("Invalid username/email or password.")
        if not user.is_active:
            raise serializers.ValidationError("This account is inactive.")

        attrs["user"] = user
        return attrs


class LocationSerializer(serializers.ModelSerializer):
    display_name = serializers.SerializerMethodField()

    class Meta:
        model = Location
        fields = [
            "id",
            "county",
            "town_or_subcounty",
            "estate_or_area",
            "slug",
            "display_name",
        ]
        read_only_fields = ["id", "slug", "display_name"]

    def get_display_name(self, obj):
        parts = [obj.estate_or_area, obj.town_or_subcounty, obj.county]
        return ", ".join([p for p in parts if p])


class UserPreferenceSerializer(serializers.ModelSerializer):
    preferred_location_ids = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=Location.objects.all(),
        source="preferred_locations",
        required=False,
    )
    preferred_locations = LocationSerializer(many=True, read_only=True)

    class Meta:
        model = UserPreference
        fields = [
            "id",
            "user",
            "preferred_locations",
            "preferred_location_ids",
            "min_budget",
            "max_budget",
            "preferred_property_type",
            "min_bedrooms",
            "required_amenities",
            "alerts_enabled",
            "notify_sms",
            "notify_whatsapp",
            "updated_at",
        ]
        read_only_fields = ["id", "user", "updated_at"]


class PropertyImageSerializer(serializers.ModelSerializer):
    image_url = serializers.SerializerMethodField()
    url = serializers.SerializerMethodField()

    class Meta:
        model = PropertyImage
        fields = [
            "id",
            "property",
            "image",
            "image_url",
            "url",
            "is_primary",
            "uploaded_at",
        ]
        read_only_fields = ["id", "property", "image_url", "url", "uploaded_at"]

    def _build_full_url(self, obj):
        raw_url = obj.resolved_url
        if not raw_url:
            return None
        if raw_url.startswith("http://") or raw_url.startswith("https://"):
            return raw_url
        request = self.context.get("request")
        if request:
            return request.build_absolute_uri(raw_url)
        return raw_url

    def get_image_url(self, obj):
        return self._build_full_url(obj)

    def get_url(self, obj):
        return self._build_full_url(obj)


class PropertySerializer(serializers.ModelSerializer):
    landlord_detail = UserSerializer(source="landlord", read_only=True)
    location_detail = LocationSerializer(source="location", read_only=True)
    images = PropertyImageSerializer(many=True, read_only=True)
    uploaded_images = serializers.ListField(
        child=serializers.ImageField(),
        write_only=True,
        required=False,
    )
    image = serializers.ImageField(write_only=True, required=False)
    match_score = serializers.FloatField(read_only=True, required=False)
    is_landlord_verified = serializers.BooleanField(read_only=True)
    can_publish_live = serializers.BooleanField(read_only=True)
    latest_listing_payment = serializers.SerializerMethodField()

    class Meta:
        model = Property
        fields = [
            "id",
            "landlord",
            "landlord_detail",
            "location",
            "location_detail",
            "title",
            "description",
            "property_type",
            "bedrooms",
            "bathrooms",
            "monthly_rent",
            "deposit_amount",
            "viewing_fee",
            "listing_fee_amount",
            "listing_fee_paid",
            "listing_payment_reference",
            "listing_paid_at",
            "is_landlord_verified",
            "can_publish_live",
            "latest_listing_payment",
            "amenities",
            "address_notes",
            "latitude",
            "longitude",
            "status",
            "is_verified",
            "images",
            "uploaded_images",
            "image",
            "match_score",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "landlord",
            "listing_fee_amount",
            "listing_fee_paid",
            "listing_payment_reference",
            "listing_paid_at",
            "is_landlord_verified",
            "can_publish_live",
            "latest_listing_payment",
            "is_verified",
            "created_at",
            "updated_at",
        ]

    def to_internal_value(self, data):
        mutable = data.copy() if hasattr(data, "copy") else dict(data)
        if "amenities" in mutable and isinstance(mutable.get("amenities"), str):
            raw_amenities = mutable["amenities"].strip()
            if raw_amenities:
                try:
                    parsed = json.loads(raw_amenities)
                    if isinstance(parsed, list):
                        mutable["amenities"] = parsed
                except ValueError:
                    mutable["amenities"] = [
                        item.strip() for item in raw_amenities.split(",") if item.strip()
                    ]
            else:
                mutable["amenities"] = []
        return super().to_internal_value(mutable)

    def get_latest_listing_payment(self, obj):
        payment = obj.listing_payments.order_by("-created_at").first()
        if not payment:
            return None
        return ListingPaymentSerializer(payment).data

    def validate_amenities(self, value):
        if value is None:
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError("Amenities must be a list of strings.")
        return [str(item).strip() for item in value if str(item).strip()]

    def validate(self, attrs):
        request = self.context.get("request")
        owner = getattr(self.instance, "landlord", None) or (request.user if request else None)

        viewing_fee = attrs.get("viewing_fee", getattr(self.instance, "viewing_fee", 0))
        if viewing_fee and float(viewing_fee) > 0:
            if not owner or not getattr(owner, "is_verified", False):
                raise serializers.ValidationError(
                    {
                        "viewing_fee": (
                            "Only verified landlords or EARB-verified agents can charge a viewing fee."
                        )
                    }
                )

        lat = attrs.get("latitude", getattr(self.instance, "latitude", None))
        lng = attrs.get("longitude", getattr(self.instance, "longitude", None))
        if lat is not None and not (-90 <= float(lat) <= 90):
            raise serializers.ValidationError({"latitude": "Latitude must be between -90 and 90."})
        if lng is not None and not (-180 <= float(lng) <= 180):
            raise serializers.ValidationError({"longitude": "Longitude must be between -180 and 180."})

        return attrs

    def create(self, validated_data):
        uploaded_images = list(validated_data.pop("uploaded_images", []) or [])
        single_image = validated_data.pop("image", None)
        if single_image:
            uploaded_images.insert(0, single_image)

        request = self.context.get("request")
        if (
            "landlord" not in validated_data
            and request
            and getattr(request, "user", None)
            and request.user.is_authenticated
        ):
            validated_data["landlord"] = request.user

        prop = super().create(validated_data)

        has_existing_primary = PropertyImage.objects.filter(
            property=prop, is_primary=True
        ).exists()
        for idx, file_obj in enumerate(uploaded_images):
            PropertyImage.objects.create(
                property=prop,
                image=file_obj,
                is_primary=(idx == 0 and not has_existing_primary),
            )

        return prop


class ShortlistItemSerializer(serializers.ModelSerializer):
    property_detail = PropertySerializer(source="property", read_only=True)

    class Meta:
        model = ShortlistItem
        fields = [
            "id",
            "user",
            "property",
            "property_detail",
            "is_selected_for_compare",
            "notes",
            "created_at",
        ]
        read_only_fields = ["id", "user", "created_at"]


class ViewingRequestSerializer(serializers.ModelSerializer):
    property_detail = PropertySerializer(source="property", read_only=True)
    house_hunter_detail = UserSerializer(source="house_hunter", read_only=True)
    viewing_mode_display = serializers.CharField(
        source="get_viewing_mode_display", read_only=True
    )

    class Meta:
        model = ViewingRequest
        fields = [
            "id",
            "property",
            "property_detail",
            "house_hunter",
            "house_hunter_detail",
            "preferred_date",
            "preferred_time_slot",
            "proposed_slots",
            "viewing_mode",
            "viewing_mode_display",
            "meeting_link",
            "landlord_note",
            "status",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "house_hunter", "created_at", "updated_at"]

    def validate_proposed_slots(self, value):
        if value is None:
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError("Proposed slots must be a list of strings.")
        return [str(item).strip() for item in value if str(item).strip()][:3]

    def validate(self, attrs):
        request = self.context.get("request")
        user = getattr(request, "user", None)
        prop = attrs.get("property") or getattr(self.instance, "property", None)
        pref_date = attrs.get("preferred_date") or getattr(self.instance, "preferred_date", None)
        pref_slot = attrs.get("preferred_time_slot") or getattr(
            self.instance, "preferred_time_slot", None
        )
        next_status = attrs.get("status") or getattr(
            self.instance, "status", ViewingRequest.Status.REQUESTED
        )

        if self.instance is None:
            attrs.pop("meeting_link", None)
            attrs.pop("landlord_note", None)
            attrs.pop("proposed_slots", None)
        elif (
            user
            and prop
            and user != prop.landlord
            and not (user.is_staff or getattr(user, "role", None) == "admin")
        ):
            attrs.pop("meeting_link", None)
            attrs.pop("landlord_note", None)
            attrs.pop("proposed_slots", None)

        if prop and pref_date and pref_slot and next_status in {
            ViewingRequest.Status.REQUESTED,
            ViewingRequest.Status.CONFIRMED,
            ViewingRequest.Status.RESCHEDULED,
        }:
            conflict_qs = ViewingRequest.objects.filter(
                property=prop,
                preferred_date=pref_date,
                preferred_time_slot=pref_slot,
                status__in=[
                    ViewingRequest.Status.REQUESTED,
                    ViewingRequest.Status.CONFIRMED,
                    ViewingRequest.Status.RESCHEDULED,
                ],
            )
            if self.instance:
                conflict_qs = conflict_qs.exclude(pk=self.instance.pk)
            if conflict_qs.exists():
                raise serializers.ValidationError(
                    {"preferred_time_slot": "This time slot is already booked for this property."}
                )

        return attrs


class RentalApplicationSerializer(serializers.ModelSerializer):
    property_detail = PropertySerializer(source="property", read_only=True)
    applicant_detail = UserSerializer(source="applicant", read_only=True)

    class Meta:
        model = RentalApplication
        fields = [
            "id",
            "property",
            "property_detail",
            "applicant",
            "applicant_detail",
            "viewing",
            "move_in_date",
            "occupants_count",
            "phone_number",
            "employment_or_income_note",
            "agreed_rent",
            "agreed_deposit",
            "landlord_note",
            "status",
            "reviewed_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "applicant",
            "agreed_rent",
            "agreed_deposit",
            "reviewed_at",
            "created_at",
            "updated_at",
        ]


class MoveInChecklistSerializer(serializers.ModelSerializer):
    class Meta:
        model = MoveInChecklist
        fields = [
            "id",
            "application",
            "water_meter_reading",
            "electricity_meter_reading",
            "deposit_receipt_reference",
            "keys_handed_over",
            "inventory_notes",
            "tenant_confirmed",
            "landlord_confirmed",
            "updated_at",
        ]
        read_only_fields = ["id", "application", "updated_at"]