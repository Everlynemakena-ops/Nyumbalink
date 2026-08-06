from django.db.models import Q
from django.utils import timezone
from rest_framework import permissions, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from .filters import PropertyFilter
from .models import Amenity, Inquiry, PriceAlert, PriceWatch, Property, PropertyImage, Review, SavedProperty
from .serializers import (
    AgentPropertySerializer,
    AmenitySerializer,
    InquiryCreateSerializer,
    InquirySerializer,
    PriceAlertSerializer,
    PriceWatchSerializer,
    PropertyDetailSerializer,
    PropertyListSerializer,
    PropertyWriteSerializer,
    ReviewSerializer,
    SavedPropertySerializer,
)


class IsAgentForWrite(permissions.BasePermission):
    """Anyone can read. Only agents can create listings. Only the owning agent can edit/delete theirs."""

    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True
        if not request.user or not request.user.is_authenticated:
            return False
        if view.action == "create":
            profile = getattr(request.user, "agent_profile", None)
            return bool(profile and profile.is_verified)
        return True  # update/destroy: ownership is checked object-level below

    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS:
            return True
        return obj.agent_id == request.user.id


class PropertyViewSet(viewsets.ModelViewSet):
    """
    list / retrieve / create / update / delete properties.

    Supports:
      ?search=          free text over title, description, address, city
      ?ordering=         e.g. price, -price, size_sqft, -created_at
      ?listing_type=      sale | rent
      ?property_type=     apartment | villa | house | commercial | plot
      ?city=              partial match
      ?min_price= &max_price=
      ?min_size= &max_size=
      ?bedrooms=          minimum bedrooms
      ?amenity=           school | hospital | park | shopping | transit

    Creating/editing a listing (agents only) accepts multipart form data —
    regular fields for the listing, plus one or more files under the
    "images" key to attach as photos.
    """

    filterset_class = PropertyFilter
    search_fields = ["title", "description", "address", "city"]
    ordering_fields = ["price", "size_sqft", "created_at"]
    permission_classes = [IsAgentForWrite]

    def get_queryset(self):
        base = Property.objects.prefetch_related("images", "reviews", "nearby_amenities")
        user = self.request.user
        # Public browsing (list/map) always stays "active only". Any
        # detail-level action (retrieve, update, toggle_active, reviews...)
        # lets an agent reach their own listing even while it's inactive.
        if self.action in ("list", "map_markers"):
            return base.filter(is_active=True)
        if user.is_authenticated:
            return base.filter(Q(is_active=True) | Q(agent=user))
        return base.filter(is_active=True)

    def get_serializer_class(self):
        if self.action == "list":
            return PropertyListSerializer
        return PropertyDetailSerializer

    def _attach_uploaded_images(self, prop, request):
        files = request.FILES.getlist("images")
        start_order = prop.images.count()
        for i, f in enumerate(files):
            PropertyImage.objects.create(property=prop, image=f, order=start_order + i)

    def create(self, request, *args, **kwargs):
        serializer = PropertyWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        prop = serializer.save(agent=request.user, is_active=True)
        self._attach_uploaded_images(prop, request)
        out = PropertyDetailSerializer(prop, context=self.get_serializer_context())
        return Response(out.data, status=201)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = PropertyWriteSerializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        prop = serializer.save()
        self._attach_uploaded_images(prop, request)
        out = PropertyDetailSerializer(prop, context=self.get_serializer_context())
        return Response(out.data)

    @action(detail=True, methods=["post"])
    def toggle_active(self, request, pk=None):
        """Flip a listing between active/inactive — the owning agent only."""
        prop = self.get_object()
        prop.is_active = not prop.is_active
        prop.save(update_fields=["is_active"])
        out = PropertyDetailSerializer(prop, context=self.get_serializer_context())
        return Response(out.data)

    @action(detail=False, methods=["get"], permission_classes=[permissions.IsAuthenticated])
    def my_listings(self, request):
        """The current agent's own listings — active or not — for their dashboard."""
        qs = Property.objects.filter(agent=request.user).prefetch_related("images").order_by("-created_at")
        serializer = AgentPropertySerializer(qs, many=True, context=self.get_serializer_context())
        return Response(serializer.data)

    @action(detail=True, methods=["get", "post"], permission_classes=[permissions.IsAuthenticatedOrReadOnly])
    def reviews(self, request, pk=None):
        prop = self.get_object()
        if request.method == "POST":
            serializer = ReviewSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            serializer.save(property=prop, user=request.user if request.user.is_authenticated else None)
            return Response(serializer.data, status=201)
        serializer = ReviewSerializer(prop.reviews.all(), many=True)
        return Response(serializer.data)

    @action(detail=False, methods=["get"])
    def map_markers(self, request):
        """Lightweight payload for plotting all matching properties on the map."""
        qs = self.filter_queryset(self.get_queryset())
        data = [
            {
                "id": p.id,
                "title": p.title,
                "price": p.price,
                "listing_type": p.listing_type,
                "latitude": p.latitude,
                "longitude": p.longitude,
            }
            for p in qs
        ]
        return Response(data)


class AmenityViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Amenity.objects.all()
    serializer_class = AmenitySerializer
    filterset_fields = ["category"]
    permission_classes = [permissions.AllowAny]


class SavedPropertyViewSet(viewsets.ModelViewSet):
    serializer_class = SavedPropertySerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return SavedProperty.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class PriceAlertViewSet(viewsets.ModelViewSet):
    serializer_class = PriceAlertSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return PriceAlert.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class PriceWatchViewSet(viewsets.ModelViewSet):
    """Subscribe/unsubscribe to SMS price-drop alerts for one property."""

    serializer_class = PriceWatchSerializer
    permission_classes = [permissions.IsAuthenticated]
    filterset_fields = ["property"]

    def get_queryset(self):
        return PriceWatch.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class ReviewViewSet(viewsets.ModelViewSet):
    """A user editing or deleting their own review. New reviews are still
    posted through PropertyViewSet's `reviews` action — this only covers
    changing/removing one you already left."""

    serializer_class = ReviewSerializer
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def get_queryset(self):
        # Scoping to the current user here (rather than an object-level
        # permission check) means trying to touch someone else's review
        # 404s instead of 403 — it doesn't even reveal the review exists.
        return Review.objects.filter(user=self.request.user)


class InquiryViewSet(viewsets.ModelViewSet):
    """
    Visitors POST an inquiry about a property (no login required — same as
    a "contact the agent" form). The owning agent can list the inquiries on
    their own listings and respond to them; nobody else can see them.
    """

    http_method_names = ["get", "post", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return InquiryCreateSerializer
        return InquirySerializer

    def get_permissions(self):
        if self.action == "create":
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def get_queryset(self):
        user = self.request.user
        if not user.is_authenticated:
            return Inquiry.objects.none()
        return Inquiry.objects.filter(property__agent=user).select_related("property")

    def perform_create(self, serializer):
        sender = self.request.user if self.request.user.is_authenticated else None
        serializer.save(sender=sender)

    @action(detail=False, methods=["get"])
    def mine(self, request):
        """Inquiries the current user personally sent, with any agent replies."""
        if not request.user.is_authenticated:
            return Response([])
        qs = Inquiry.objects.filter(sender=request.user).select_related("property").order_by("-created_at")
        return Response(InquirySerializer(qs, many=True).data)

    @action(detail=True, methods=["post"])
    def respond(self, request, pk=None):
        inquiry = self.get_object()  # queryset already scopes to the agent's own properties
        text = (request.data.get("agent_response") or "").strip()
        if not text:
            return Response({"detail": "agent_response is required."}, status=400)
        inquiry.agent_response = text
        inquiry.responded_at = timezone.now()
        inquiry.save(update_fields=["agent_response", "responded_at"])
        return Response(InquirySerializer(inquiry).data)
