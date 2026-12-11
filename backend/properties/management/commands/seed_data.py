import random

from django.core.management.base import BaseCommand

from properties.models import Amenity, Property, PropertyImage

CITIES = [
    ("Nairobi", -1.2864, 36.8172),
    ("Mombasa", -4.0500, 39.6667),
    ("Nakuru", -0.2833, 36.0667),
    ("Kisumu", -0.1000, 34.7500),
    ("Meru", 0.0500, 37.6500),
]

CITY_POSTAL_CODES = {
    "Nairobi": "00100",
    "Mombasa": "80100",
    "Nakuru": "20100",
    "Kisumu": "40100",
    "Meru": "60200",
}

KENYAN_STREETS = [
    "Kenyatta Avenue",
    "Moi Avenue",
    "Ngong Road",
    "Waiyaki Way",
    "Kimathi Street",
    "Oginga Odinga Street",
    "Nyerere Avenue",
]

SAMPLE_IMAGES = [
    "https://images.unsplash.com/photo-1560518883-ce09059eeffa",
    "https://images.unsplash.com/photo-1568605114967-8130f3a36994",
    "https://images.unsplash.com/photo-1600585154340-be6161a56a0c",
    "https://images.unsplash.com/photo-1512917774080-9991f1c4c750",
]

AMENITY_NAMES = {
    "school": ["Brookhouse Academy", "St. Mary's School", "Sunrise Preparatory"],
    "hospital": ["Aga Khan Hospital", "Nairobi West Medical Center", "Mediheal Clinic"],
    "park": ["Uhuru Gardens", "Uhuru Park", "Riverside Green"],
    "shopping": ["Sarit Centre", "Naivas Mall", "City Plaza"],
    "transit": ["Central Bus Terminus", "SGR & Commuter Station"],
}


class Command(BaseCommand):
    help = "Seed the database with demo Kenyan properties, amenities, and photos."

    def add_arguments(self, parser):
        parser.add_argument("--count", type=int, default=24, help="Number of properties to create")

    def handle(self, *args, **options):
        count = options["count"]

        self.stdout.write("Clearing existing demo data...")
        Property.objects.all().delete()
        Amenity.objects.all().delete()

        self.stdout.write("Creating amenities...")
        amenities = []
        for city_name, lat, lng in CITIES:
            for category, names in AMENITY_NAMES.items():
                for name in names:
                    a = Amenity.objects.create(
                        name=f"{name} ({city_name})",
                        category=category,
                        latitude=lat + random.uniform(-0.03, 0.03),
                        longitude=lng + random.uniform(-0.03, 0.03),
                    )
                    amenities.append(a)

        self.stdout.write(f"Creating {count} properties...")
        listing_types = ["sale", "rent"]
        property_types = ["apartment", "villa", "house", "commercial", "plot"]

        for i in range(count):
            city_name, lat, lng = random.choice(CITIES)
            listing_type = random.choice(listing_types)
            property_type = random.choice(property_types)
            bedrooms = random.randint(1, 5)
            size = random.randint(500, 4500)

            if listing_type == "rent":
                base_price = random.randint(18, 180) * 1000  # KES 18,000 - 180,000/mo
            else:
                base_price = random.randint(45, 450) * 100000  # KES 4.5M - 45M

            prop = Property.objects.create(
                title=f"{bedrooms} Bedroom {property_type.title()} in {city_name} #{i + 1}",
                description=(
                    f"A well-maintained {property_type} located in a prime area of {city_name}, "
                    f"close to schools, hospitals, and shopping centers. Ideal for families and professionals."
                ),
                listing_type=listing_type,
                property_type=property_type,
                price=base_price,
                size_sqft=size,
                bedrooms=bedrooms,
                bathrooms=max(1, bedrooms - 1),
                address=f"Plot {random.randint(1, 500)}, {random.choice(KENYAN_STREETS)}",
                city=city_name,
                state="",
                zip_code=CITY_POSTAL_CODES[city_name],
                latitude=lat + random.uniform(-0.04, 0.04),
                longitude=lng + random.uniform(-0.04, 0.04),
                contact_name="Agent " + random.choice(["Wanjiku", "Kamau", "Otieno", "Mutua", "Chebet"]),
                contact_phone="+254 700 000000",
                contact_email="agent@nyumbalink.co.ke",
            )

            for order, url in enumerate(random.sample(SAMPLE_IMAGES, 2)):
                PropertyImage.objects.create(
                    property=prop,
                    image_url=f"{url}?auto=format&fit=crop&w=1200&q=60",
                    order=order,
                )

            nearby = [a for a in amenities if a.name.endswith(f"({city_name})")]
            prop.nearby_amenities.set(random.sample(nearby, min(4, len(nearby))))

        self.stdout.write(self.style.SUCCESS("Kenyan seed data created successfully."))