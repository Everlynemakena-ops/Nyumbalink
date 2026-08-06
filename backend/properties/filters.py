import django_filters

from .models import Property


class PropertyFilter(django_filters.FilterSet):
    min_price = django_filters.NumberFilter(field_name="price", lookup_expr="gte")
    max_price = django_filters.NumberFilter(field_name="price", lookup_expr="lte")
    min_size = django_filters.NumberFilter(field_name="size_sqft", lookup_expr="gte")
    max_size = django_filters.NumberFilter(field_name="size_sqft", lookup_expr="lte")
    bedrooms = django_filters.NumberFilter(field_name="bedrooms", lookup_expr="gte")
    city = django_filters.CharFilter(field_name="city", lookup_expr="icontains")
    amenity = django_filters.CharFilter(field_name="nearby_amenities__category", lookup_expr="iexact")

    class Meta:
        model = Property
        fields = [
            "listing_type", "property_type", "city",
            "min_price", "max_price", "min_size", "max_size", "bedrooms", "amenity",
        ]
