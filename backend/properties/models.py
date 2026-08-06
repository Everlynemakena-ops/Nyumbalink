from django.conf import settings
from django.db import models


class Amenity(models.Model):
    class Category(models.TextChoices):
        SCHOOL = "school", "School"
        HOSPITAL = "hospital", "Hospital"
        PARK = "park", "Park"
        SHOPPING = "shopping", "Shopping"
        TRANSIT = "transit", "Transit"
        OTHER = "other", "Other"

    name = models.CharField(max_length=150)
    category = models.CharField(max_length=20, choices=Category.choices)
    latitude = models.FloatField()
    longitude = models.FloatField()

    def __str__(self):
        return f"{self.name} ({self.get_category_display()})"


class Property(models.Model):
    class ListingType(models.TextChoices):
        SALE = "sale", "For Sale"
        RENT = "rent", "For Rent"

    class PropertyType(models.TextChoices):
        APARTMENT = "apartment", "Apartment"
        VILLA = "villa", "Villa"
        HOUSE = "house", "House"
        COMMERCIAL = "commercial", "Commercial"
        PLOT = "plot", "Plot"

    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    listing_type = models.CharField(max_length=10, choices=ListingType.choices)
    property_type = models.CharField(max_length=20, choices=PropertyType.choices)

    price = models.DecimalField(max_digits=14, decimal_places=2)
    size_sqft = models.PositiveIntegerField(help_text="Size in square feet")
    bedrooms = models.PositiveSmallIntegerField(default=0)
    bathrooms = models.PositiveSmallIntegerField(default=0)

    address = models.CharField(max_length=255)
    city = models.CharField(max_length=100)
    state = models.CharField(max_length=100, blank=True)
    zip_code = models.CharField(max_length=20, blank=True)
    latitude = models.FloatField()
    longitude = models.FloatField()

    contact_name = models.CharField(max_length=150, blank=True)
    contact_phone = models.CharField(max_length=30, blank=True)
    contact_email = models.EmailField(blank=True)

    agent = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="listings",
    )

    nearby_amenities = models.ManyToManyField(Amenity, blank=True, related_name="properties")

    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name_plural = "properties"

    def __str__(self):
        return self.title

    def save(self, *args, **kwargs):
        old_price = None
        if self.pk:
            old_price = (
                Property.objects.filter(pk=self.pk).values_list("price", flat=True).first()
            )
        super().save(*args, **kwargs)
        if old_price is not None and self.price < old_price:
            from .sms import notify_price_drop

            notify_price_drop(self, old_price, self.price)

    @property
    def average_rating(self):
        agg = self.reviews.aggregate(models.Avg("rating"))["rating__avg"]
        return round(agg, 1) if agg else None


class PropertyImage(models.Model):
    property = models.ForeignKey(Property, on_delete=models.CASCADE, related_name="images")
    image = models.ImageField(upload_to="property_photos/", blank=True, null=True)
    image_url = models.URLField(blank=True, help_text="Use instead of `image` for seeded/demo data")
    caption = models.CharField(max_length=200, blank=True)
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["order"]

    def __str__(self):
        return f"Image for {self.property.title}"

    def get_url(self):
        if self.image:
            return self.image.url
        return self.image_url


class Review(models.Model):
    property = models.ForeignKey(Property, on_delete=models.CASCADE, related_name="reviews")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    rating = models.PositiveSmallIntegerField()
    comment = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.rating}\u2605 by {self.user} on {self.property.title}"


class SavedProperty(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="saved_properties")
    property = models.ForeignKey(Property, on_delete=models.CASCADE, related_name="saved_by")
    saved_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("user", "property")
        ordering = ["-saved_at"]

    def __str__(self):
        return f"{self.user} saved {self.property.title}"


class PriceAlert(models.Model):
    """Powers Scenario 5: notifications for new listings matching criteria."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="price_alerts")
    city = models.CharField(max_length=100, blank=True)
    listing_type = models.CharField(max_length=10, choices=Property.ListingType.choices, blank=True)
    min_price = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    max_price = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    phone_number = models.CharField(max_length=30, blank=True, help_text="For Twilio SMS alerts")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Alert for {self.user} in {self.city or 'any city'}"


class PriceWatch(models.Model):
    """A user subscribing to SMS alerts for price drops on one specific property."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="price_watches")
    property = models.ForeignKey(Property, on_delete=models.CASCADE, related_name="price_watches")
    phone_number = models.CharField(max_length=30)
    last_notified_price = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("user", "property")
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.user} watches {self.property.title} for price drops"


class AgentProfile(models.Model):
    """Marks a user as a real estate agent who can list and manage properties.

    is_verified starts False: an admin must approve the account (see
    AgentProfileAdmin's "Verify selected agents" action) before it can
    log in or create listings.
    """

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="agent_profile")
    agency_name = models.CharField(max_length=150, blank=True)
    phone = models.CharField(max_length=30, blank=True)
    is_verified = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Agent: {self.user}"


class Inquiry(models.Model):
    """A visitor reaching out about a property; the owning agent can respond."""

    property = models.ForeignKey(Property, on_delete=models.CASCADE, related_name="inquiries")
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="inquiries_sent"
    )
    sender_name = models.CharField(max_length=150)
    sender_email = models.EmailField(blank=True)
    sender_phone = models.CharField(max_length=30, blank=True)
    message = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    agent_response = models.TextField(blank=True)
    responded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name_plural = "inquiries"

    def __str__(self):
        return f"Inquiry from {self.sender_name} about {self.property.title}"
