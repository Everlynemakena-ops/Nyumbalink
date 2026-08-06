from django.contrib.auth.models import User
from rest_framework import serializers

from .models import (
    AgentProfile,
    Amenity,
    Inquiry,
    PriceAlert,
    PriceWatch,
    Property,
    PropertyImage,
    Review,
    SavedProperty,
)


def _image_url(image_obj, request):
    """Uploaded images resolve to a relative /media/... path — turn that into
    an absolute URL (using the request) so the frontend, served from a
    different origin/port in dev, can actually load it."""
    if not image_obj:
        return None
    url = image_obj.get_url()
    if url and request and url.startswith("/"):
        return request.build_absolute_uri(url)
    return url


class AmenitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Amenity
        fields = ["id", "name", "category", "latitude", "longitude"]


class PropertyImageSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = PropertyImage
        fields = ["id", "url", "caption", "order"]

    def get_url(self, obj):
        return _image_url(obj, self.context.get("request"))


class ReviewSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source="user.username", read_only=True)
    user_id = serializers.IntegerField(source="user.id", read_only=True)

    class Meta:
        model = Review
        fields = ["id", "user_id", "user_name", "rating", "comment", "created_at"]
        read_only_fields = ["user_id", "user_name", "created_at"]


class PropertyListSerializer(serializers.ModelSerializer):
    """Lightweight serializer for grid/list + map marker views."""

    thumbnail = serializers.SerializerMethodField()
    average_rating = serializers.ReadOnlyField()

    class Meta:
        model = Property
        fields = [
            "id", "title", "listing_type", "property_type", "price", "size_sqft",
            "bedrooms", "bathrooms", "city", "latitude", "longitude",
            "thumbnail", "average_rating",
        ]

    def get_thumbnail(self, obj):
        first = obj.images.first()
        return _image_url(first, self.context.get("request"))


def _agent_payload(agent):
    if not agent:
        return None
    profile = getattr(agent, "agent_profile", None)
    return {
        "id": agent.id,
        "username": agent.username,
        "agency_name": getattr(profile, "agency_name", "") if profile else "",
        "phone": getattr(profile, "phone", "") if profile else "",
    }


class PropertyDetailSerializer(serializers.ModelSerializer):
    images = PropertyImageSerializer(many=True, read_only=True)
    reviews = ReviewSerializer(many=True, read_only=True)
    nearby_amenities = AmenitySerializer(many=True, read_only=True)
    average_rating = serializers.ReadOnlyField()
    agent = serializers.SerializerMethodField()
    is_owner = serializers.SerializerMethodField()

    class Meta:
        model = Property
        fields = [
            "id", "title", "description", "listing_type", "property_type",
            "price", "size_sqft", "bedrooms", "bathrooms",
            "address", "city", "state", "zip_code", "latitude", "longitude",
            "contact_name", "contact_phone", "contact_email",
            "images", "reviews", "nearby_amenities", "average_rating",
            "agent", "is_owner", "is_active",
            "created_at", "updated_at",
        ]

    def get_agent(self, obj):
        return _agent_payload(obj.agent)

    def get_is_owner(self, obj):
        request = self.context.get("request")
        return bool(request and request.user.is_authenticated and obj.agent_id == request.user.id)


class PropertyWriteSerializer(serializers.ModelSerializer):
    """Used by agents to create/edit their own listings.

    Deliberately excludes `is_active` — DRF treats a missing boolean field
    in multipart/form-data as False (HTML checkbox semantics) rather than
    falling back to the model default, which would silently deactivate
    listings on every edit. Active/inactive is toggled through the
    dedicated `toggle_active` action instead, using an explicit JSON body.
    """

    class Meta:
        model = Property
        fields = [
            "id", "title", "description", "listing_type", "property_type",
            "price", "size_sqft", "bedrooms", "bathrooms",
            "address", "city", "state", "zip_code", "latitude", "longitude",
            "contact_name", "contact_phone", "contact_email",
        ]


class AgentPropertySerializer(serializers.ModelSerializer):
    """Row in an agent's own listings dashboard."""

    thumbnail = serializers.SerializerMethodField()
    inquiry_count = serializers.IntegerField(source="inquiries.count", read_only=True)

    class Meta:
        model = Property
        fields = [
            "id", "title", "listing_type", "property_type", "price", "city",
            "is_active", "thumbnail", "inquiry_count", "created_at",
        ]

    def get_thumbnail(self, obj):
        first = obj.images.first()
        return _image_url(first, self.context.get("request"))


class SavedPropertySerializer(serializers.ModelSerializer):
    property = PropertyListSerializer(read_only=True)
    property_id = serializers.PrimaryKeyRelatedField(
        queryset=Property.objects.all(), source="property", write_only=True
    )

    class Meta:
        model = SavedProperty
        fields = ["id", "property", "property_id", "saved_at"]


class PriceAlertSerializer(serializers.ModelSerializer):
    class Meta:
        model = PriceAlert
        fields = [
            "id", "city", "listing_type", "min_price", "max_price",
            "phone_number", "is_active", "created_at",
        ]


class PriceWatchSerializer(serializers.ModelSerializer):
    property_title = serializers.CharField(source="property.title", read_only=True)

    class Meta:
        model = PriceWatch
        fields = [
            "id", "property", "property_title", "phone_number",
            "last_notified_price", "is_active", "created_at",
        ]
        read_only_fields = ["last_notified_price"]


class AgentProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = AgentProfile
        fields = ["agency_name", "phone", "created_at"]
        read_only_fields = ["created_at"]


class InquiryCreateSerializer(serializers.ModelSerializer):
    """What a site visitor submits from a property's detail page."""

    class Meta:
        model = Inquiry
        fields = ["id", "property", "sender_name", "sender_email", "sender_phone", "message", "created_at"]
        read_only_fields = ["id", "created_at"]


class InquirySerializer(serializers.ModelSerializer):
    """Agent-facing view of an inquiry on one of their properties."""

    property_id = serializers.IntegerField(source="property.id", read_only=True)
    property_title = serializers.CharField(source="property.title", read_only=True)

    class Meta:
        model = Inquiry
        fields = [
            "id", "property_id", "property_title", "sender_name", "sender_email",
            "sender_phone", "message", "created_at", "agent_response", "responded_at",
        ]
        read_only_fields = [
            "id", "property_id", "property_title", "sender_name", "sender_email",
            "sender_phone", "message", "created_at", "responded_at",
        ]


class UserSerializer(serializers.ModelSerializer):
    is_agent = serializers.SerializerMethodField()
    agent_profile = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "username", "email", "is_agent", "agent_profile"]

    def get_is_agent(self, obj):
        return hasattr(obj, "agent_profile")

    def get_agent_profile(self, obj):
        profile = getattr(obj, "agent_profile", None)
        if not profile:
            return None
        return {"agency_name": profile.agency_name, "phone": profile.phone, "is_verified": profile.is_verified}
