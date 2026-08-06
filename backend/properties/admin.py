from django.contrib import admin

from .models import (
    Amenity,
    AgentProfile,
    Inquiry,
    PriceAlert,
    PriceWatch,
    Property,
    PropertyImage,
    Review,
    SavedProperty,
)


class PropertyImageInline(admin.TabularInline):
    model = PropertyImage
    extra = 1


@admin.register(Property)
class PropertyAdmin(admin.ModelAdmin):
    list_display = ["title", "listing_type", "property_type", "price", "city", "agent", "is_active"]
    list_filter = ["listing_type", "property_type", "city", "is_active"]
    search_fields = ["title", "address", "city"]
    inlines = [PropertyImageInline]


@admin.register(Amenity)
class AmenityAdmin(admin.ModelAdmin):
    list_display = ["name", "category", "latitude", "longitude"]
    list_filter = ["category"]


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ["property", "user", "rating", "created_at"]


admin.site.register(SavedProperty)
admin.site.register(PriceAlert)


@admin.register(PriceWatch)
class PriceWatchAdmin(admin.ModelAdmin):
    list_display = ["user", "property", "phone_number", "last_notified_price", "is_active", "created_at"]
    list_filter = ["is_active"]


@admin.register(AgentProfile)
class AgentProfileAdmin(admin.ModelAdmin):
    list_display = ["user", "agency_name", "phone", "is_verified", "created_at"]
    list_filter = ["is_verified"]
    actions = ["verify_agents"]

    @admin.action(description="Verify selected agents")
    def verify_agents(self, request, queryset):
        updated = queryset.update(is_verified=True)
        self.message_user(request, f"Verified {updated} agent account(s).")


@admin.register(Inquiry)
class InquiryAdmin(admin.ModelAdmin):
    list_display = ["property", "sender_name", "sender_email", "created_at", "responded_at"]
    list_filter = ["responded_at"]
