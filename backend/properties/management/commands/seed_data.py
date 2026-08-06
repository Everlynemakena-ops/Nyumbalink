import random

from django.core.management.base import BaseCommand

from properties.models import Amenity, Property, PropertyImage

CITIES = [
    ("Durgapur", 23.5204, 87.3119),
    ("Kolkata", 22.5726, 88.3639),
    ("Bengaluru", 12.9716, 77.5946),
    ("Pune", 18.5204, 73.8567),
]

SAMPLE_IMAGES = [
    "https://images.unsplash.com/photo-1560518883-ce09059eeffa",
    "https://images.unsplash.com/photo-1568605114967-8130f3a36994",
    "https://images.unsplash.com/photo-1600585154340-be6161a56a0c",
    "https://images.unsplash.com/photo-1512917774080-9991f1c4c750",
]

AMENITY_NAMES = {
    "school": ["Greenwood Public School", "St. Xavier's School", "Sunrise Academy"],
    "hospital": ["City Care Hospital", "Apollo Clinic", "Lifeline Medical Center"],
    "park": ["Central Park", "Riverside Gardens", "Community Green"],
    "shopping": ["Metro Mall", "Highstreet Plaza", "City Bazaar"],
    "transit": ["Metro Station", "Central Bus Depot"],
}


class Command(BaseCommand):
    help = "Seed the database with demo properties, amenities, and photos."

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
            base_price = size * random.randint(80, 250)
            if listing_type == "rent":
                base_price = base_price // 40

            prop = Property.objects.create(
                title=f"{bedrooms}BHK {property_type.title()} in {city_name} #{i + 1}",
                description=(
                    f"A well-maintained {property_type} located in a prime area of {city_name}, "
                    f"close to schools, hospitals, and parks. Ideal for families and professionals."
                ),
                listing_type=listing_type,
                property_type=property_type,
                price=base_price,
                size_sqft=size,
                bedrooms=bedrooms,
                bathrooms=max(1, bedrooms - 1),
                address=f"{random.randint(1, 500)} Main Street",
                city=city_name,
                state="",
                zip_code=str(random.randint(100000, 999999)),
                latitude=lat + random.uniform(-0.05, 0.05),
                longitude=lng + random.uniform(-0.05, 0.05),
                contact_name="Agent " + random.choice(["Rahul", "Priya", "Sam", "Anita"]),
                contact_phone="+91 90000 00000",
                contact_email="agent@example.com",
            )

            for order, url in enumerate(random.sample(SAMPLE_IMAGES, 2)):
                PropertyImage.objects.create(
                    property=prop,
                    image_url=f"{url}?auto=format&fit=crop&w=1200&q=60",
                    order=order,
                )

            nearby = [a for a in amenities if a.name.endswith(f"({city_name})")]
            prop.nearby_amenities.set(random.sample(nearby, min(4, len(nearby))))

        self.stdout.write(self.style.SUCCESS("Seed data created successfully."))
