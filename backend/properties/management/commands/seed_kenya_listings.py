from decimal import Decimal
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction

from properties.models import Location, Property, PropertyImage

User = get_user_model()

# All 47 Kenyan Counties -> Subcounties -> Sample Estates/Areas
KENYA_LOCATIONS = {
    "Mombasa": {
        "Nyali": ["Kongowea", "Nyali Centre", "Bamburi"],
        "Mvita": ["Tudor", "Ganjoni", "Tononoka"],
        "Kisauni": ["Mtwapa Border", "Barsheba", "Utange"],
        "Likoni": ["Shelly Beach", "Mtongwe"],
        "Changamwe": ["Port Reitz", "Chaani"],
        "Jomvu": ["Mikindani", "Miritini"],
    },
    "Kwale": {
        "Msambweni": ["Diani Beach", "Ukunda"],
        "Matuga": ["Kwale Town", "Kombani"],
        "Kinango": ["Kinango Centre", "Samburu"],
        "Lunga Lunga": ["Lunga Lunga Town"],
    },
    "Kilifi": {
        "Kilifi North": ["Mnarani", "Kibaoni", "Bofa"],
        "Kilifi South": ["Mtwapa", "Kikambala"],
        "Malindi": ["Malindi Town", "Casuarina"],
        "Magarini": ["Marafa", "Gongoni"],
        "Kaloleni": ["Mariakani", "Kaloleni Town"],
        "Rabai": ["Mazeras", "Rabai Centre"],
        "Ganze": ["Ganze Centre"],
    },
    "Tana River": {
        "Galole": ["Hola Town"],
        "Garsen": ["Garsen Town"],
        "Bura": ["Bura Town"],
    },
    "Lamu": {
        "Lamu West": ["Lamu Island", "Mpeketoni", "Hindi"],
        "Lamu East": ["Faza", "Kiunga"],
    },
    "Taita-Taveta": {
        "Voi": ["Voi Town", "Sofia"],
        "Taveta": ["Taveta Town"],
        "Mwatate": ["Mwatate Town"],
        "Wundanyi": ["Wundanyi Town"],
    },
    "Garissa": {
        "Garissa Township": ["Garissa CBD", "Bulla Iftin"],
        "Balambala": ["Balambala Centre"],
        "Dadaab": ["Dadaab Town"],
        "Fafi": ["Bura East"],
        "Ijara": ["Masalani"],
        "Lagdera": ["Modogashe"],
    },
    "Wajir": {
        "Wajir East": ["Wajir Town"],
        "Wajir North": ["Bute"],
        "Wajir South": ["Habaswein"],
        "Wajir West": ["Griftu"],
        "Eldas": ["Eldas Centre"],
        "Tarbaj": ["Tarbaj Centre"],
    },
    "Mandera": {
        "Mandera East": ["Mandera Town"],
        "Mandera North": ["Rhamu"],
        "Mandera South": ["Elwak"],
        "Mandera West": ["Takaba"],
        "Banissa": ["Banissa Town"],
        "Lafey": ["Lafey Town"],
    },
    "Marsabit": {
        "Saku": ["Marsabit Town"],
        "Moyale": ["Moyale Town"],
        "Laisamis": ["Laisamis Centre"],
        "North Horr": ["North Horr Centre"],
    },
    "Isiolo": {
        "Isiolo North": ["Isiolo Town", "Bulla Pesa", "Kambi Garba"],
        "Isiolo South": ["Garbatulla", "Merti"],
    },
    "Meru": {
        "Igembe North": ["Maua Town", "Antubetwe", "Laare", "Mutuati"],
        "Igembe Central": ["Kangeta", "Njia"],
        "Igembe South": ["Kiegoi", "Athiru Gaiti"],
        "North Imenti": ["Makutano", "Meru Town", "Kaaga", "Kambakia"],
        "Central Imenti": ["Gatimbi", "Kariene"],
        "South Imenti": ["Nkubu", "Mitunguu"],
        "Tigania East": ["Muriri", "Muthara"],
        "Tigania West": ["Kianjai", "Uringu"],
        "Buuri": ["Timau", "Kiirua"],
    },
    "Tharaka-Nithi": {
        "Meru South": ["Chuka Town", "Ndagani", "Kibugua"],
        "Maara": ["Chogoria", "Marima"],
        "Tharaka North": ["Gatunga"],
        "Tharaka South": ["Marimanti"],
    },
    "Embu": {
        "Manyatta": ["Embu Town", "Kamiu", "Blue Valley"],
        "Runyenjes": ["Runyenjes Town", "Kigumo"],
        "Mbeere North": ["Siakago"],
        "Mbeere South": ["Kiritiri"],
    },
    "Kitui": {
        "Kitui Central": ["Kitui Town", "Kwa Vonza"],
        "Mwingi Central": ["Mwingi Town"],
        "Kitui West": ["Kabati"],
        "Kitui East": ["Zombe"],
        "Kitui South": ["Mutomo"],
        "Kitui Rural": ["Kisasi"],
        "Mwingi North": ["Kyuso"],
        "Mwingi West": ["Migwani"],
    },
    "Machakos": {
        "Mavoko": ["Syokimau", "Mlolongo", "Athi River"],
        "Machakos Town": ["Machakos CBD", "Katoloni"],
        "Kangundo": ["Kangundo Town", "Tala"],
        "Matungulu": ["Joska", "Kamulu Border"],
        "Kathiani": ["Kathiani Centre"],
        "Masinga": ["Masinga Centre"],
        "Yatta": ["Matuu"],
        "Mwala": ["Makutano Mwala"],
    },
    "Makueni": {
        "Makueni": ["Wote Town"],
        "Kibwezi East": ["Mtito Andei", "Kibwezi Town"],
        "Kibwezi West": ["Makindu", "Emali"],
        "Mbooni": ["Kikima"],
        "Kilome": ["Salama"],
        "Kaiti": ["Okia"],
    },
    "Nyandarua": {
        "Ol Kalou": ["Ol Kalou Town"],
        "Kinangop": ["Engineer", "Njabini"],
        "Kipipiri": ["Miharati"],
        "Ndaragwa": ["Ndaragwa Centre"],
        "Ol Joro Orok": ["Ol Joro Orok Town"],
    },
    "Nyeri": {
        "Nyeri Town": ["Kamakwa", "Ruring'u", "King'ong'o"],
        "Mathira East": ["Karatina Town"],
        "Mathira West": ["Kiamariga"],
        "Kieni East": ["Naro Moru"],
        "Kieni West": ["Mweiga"],
        "Othaya": ["Othaya Town"],
        "Mukurweini": ["Mukurweini Town"],
        "Tetu": ["Wamagana"],
    },
    "Kirinyaga": {
        "Kirinyaga Central": ["Kerugoya Town", "Kutus"],
        "Mwea East": ["Wang'uru", "Ngurubani"],
        "Mwea West": ["Kagio"],
        "Kirinyaga East": ["Kianyaga"],
        "Kirinyaga West": ["Baricho"],
    },
    "Murang'a": {
        "Kiharu": ["Murang'a Town", "Mukuyu"],
        "Gatanga": ["Blue Post", "Kirwara"],
        "Kandara": ["Kenol", "Kabati"],
        "Maragua": ["Maragua Town", "Makuyu"],
        "Kangema": ["Kangema Town"],
        "Mathioya": ["Kiria-ini"],
        "Kigumo": ["Kigumo Centre"],
        "Kahuro": ["Kahuro Centre"],
    },
    "Kiambu": {
        "Ruiru": ["Kahawa Sukari", "Membley", "Ruiru Town", "Kamakis"],
        "Juja": ["Juja Town", "Gate C", "Kalimoni"],
        "Thika Town": ["Section 9", "Makongeni", "Ngoingwa"],
        "Kikuyu": ["Kikuyu Town", "Regen", "Kinoo"],
        "Kiambaa": ["Banana Hill", "Ndenderu", "Ruaka"],
        "Kiambu": ["Kiambu Town", "Kirigiti"],
        "Kabete": ["Uthiru", "Wangige"],
        "Limuru": ["Limuru Town", "Tigoni"],
        "Githunguri": ["Githunguri Town"],
        "Gatundu North": ["Kamwangi"],
        "Gatundu South": ["Gatundu Town"],
        "Lari": ["Kimende"],
    },
    "Turkana": {
        "Turkana Central": ["Lodwar Town"],
        "Turkana West": ["Kakuma"],
        "Turkana South": ["Lokichar"],
        "Turkana North": ["Lokitaung"],
        "Turkana East": ["Lokori"],
        "Loima": ["Lorugum"],
    },
    "West Pokot": {
        "West Pokot": ["Kapenguria", "Makutano"],
        "Pokot South": ["Chepareria"],
        "Pokot Central": ["Sigor"],
        "Pokot North": ["Alale"],
    },
    "Samburu": {
        "Samburu Central": ["Maralal Town"],
        "Samburu East": ["Archers Post", "Wamba"],
        "Samburu North": ["Baragoi"],
    },
    "Trans Nzoia": {
        "Saboti": ["Kitale Town", "Section 6"],
        "Kiminini": ["Kiminini Centre", "Maili Saba"],
        "Cherangany": ["Kachibora"],
        "Kwanza": ["Kwanza Centre"],
        "Endebess": ["Endebess Centre"],
    },
    "Uasin Gishu": {
        "Ainabkoi": ["Eldoret CBD", "Annex", "Kapsoya"],
        "Kapseret": ["Langas", "Pioneer", "Elgon View"],
        "Kesses": ["Cheptiret", "Moi University Stage"],
        "Moiben": ["Ziwa", "Chepkoilel"],
        "Soy": ["Moi's Bridge", "Maili Tisa"],
        "Turbo": ["Turbo Town", "Huruma"],
    },
    "Elgeyo-Marakwet": {
        "Keiyo North": ["Iten Town"],
        "Keiyo South": ["Chepkorio"],
        "Marakwet East": ["Chesoi"],
        "Marakwet West": ["Kapsowar"],
    },
    "Nandi": {
        "Emgwen": ["Kapsabet Town"],
        "Chesumei": ["Mosoriot"],
        "Nandi Hills": ["Nandi Hills Town"],
        "Aldai": ["Kobujoi"],
        "Mosop": ["Kabiyet"],
        "Tindiret": ["Songhor"],
    },
    "Baringo": {
        "Baringo Central": ["Kabarnet Town"],
        "Eldama Ravine": ["Eldama Ravine Town"],
        "Baringo South": ["Marigat"],
        "Mogotio": ["Mogotio Town"],
        "Baringo North": ["Kabartonjo"],
        "Tiaty": ["Chemolingot"],
    },
    "Laikipia": {
        "Laikipia East": ["Nanyuki Town", "Thingithu", "Majengo"],
        "Nyahururu": ["Nyahururu Town", "Manguo"],
        "Laikipia West": ["Rumuruti"],
        "Laikipia North": ["Doldol"],
    },
    "Nakuru": {
        "Nakuru Town East": ["Section 58", "Milimani", "Free Area", "Naka"],
        "Nakuru Town West": ["London", "Shaabab", "Kaptembwa"],
        "Naivasha": ["Naivasha Town", "Kayole Naivasha", "Karagita"],
        "Gilgil": ["Gilgil Town"],
        "Njoro": ["Njoro Town", "Egerton Gate"],
        "Rongai": ["Salgaa", "Kiamunyi"],
        "Bahati": ["Dundori", "Maili Sita"],
        "Molo": ["Molo Town"],
        "Subukia": ["Subukia Town"],
        "Kuresoi North": ["Kamara"],
        "Kuresoi South": ["Olenguruone"],
    },
    "Narok": {
        "Narok North": ["Narok Town", "Majengo Narok"],
        "Narok South": ["Ololulung'a"],
        "Narok East": ["Suswa"],
        "Narok West": ["Sekenani"],
        "Transmara East": ["Emurua Dikirr"],
        "Transmara West": ["Kilgoris"],
    },
    "Kajiado": {
        "Kajiado North": ["Ongata Rongai", "Ngong Town", "Kiserian"],
        "Kajiado East": ["Kitengela", "Isinya"],
        "Kajiado Central": ["Kajiado Town", "Bissil"],
        "Kajiado South": ["Loitokitok"],
        "Kajiado West": ["Kimuka"],
    },
    "Kericho": {
        "Ainamoi": ["Kericho Town", "Nyagacho"],
        "Bureti": ["Litein"],
        "Belgut": ["Sosiot"],
        "Kipkelion East": ["Londiani"],
        "Kipkelion West": ["Kipkelion Town"],
        "Soin/Sigowet": ["Chepkemel"],
    },
    "Bomet": {
        "Bomet Central": ["Bomet Town"],
        "Sotik": ["Sotik Town"],
        "Chepalungu": ["Siongiroi"],
        "Bomet East": ["Longisa"],
        "Konoin": ["Mogogosiek"],
    },
    "Kakamega": {
        "Lurambi": ["Kakamega Town", "Sichirayi", "Milimani Kakamega"],
        "Mumias West": ["Mumias Town"],
        "Shinyalu": ["Khayega"],
        "Lugari": ["Lumakanda"],
        "Malava": ["Malava Town"],
        "Butere": ["Butere Town"],
        "Khwisero": ["Khwisero Centre"],
        "Matungu": ["Matungu Centre"],
        "Navakholo": ["Navakholo Centre"],
        "Ikolomani": ["Malinya"],
        "Likuyani": ["Kongoni"],
    },
    "Vihiga": {
        "Vihiga": ["Mbale Town", "Chavakali"],
        "Luanda": ["Luanda Town"],
        "Sabatia": ["Wodanga"],
        "Hamisi": ["Serem"],
        "Emuhaya": ["Kilingili"],
    },
    "Bungoma": {
        "Kanduyi": ["Bungoma Town", "Kanduyi"],
        "Webuye East": ["Webuye Town"],
        "Webuye West": ["Matulo"],
        "Kimilili": ["Kimilili Town"],
        "Bumula": ["Bumula Centre"],
        "Kabuchai": ["Chwele"],
        "Sirisia": ["Sirisia Town"],
        "Tongaren": ["Naitiri"],
        "Mt. Elgon": ["Kapsokwony"],
    },
    "Busia": {
        "Matayos": ["Busia Town", "Marachi"],
        "Teso North": ["Malaba Town"],
        "Teso South": ["Amagoro"],
        "Nambale": ["Nambale Town"],
        "Butula": ["Bumala"],
        "Funyula": ["Funyula Town"],
        "Budalangi": ["Port Victoria"],
    },
    "Siaya": {
        "Alego Usonga": ["Siaya Town"],
        "Bondo": ["Bondo Town"],
        "Ugenya": ["Ukwala"],
        "Ugunja": ["Ugunja Town"],
        "Gem": ["Yala"],
        "Rarieda": ["Madiany"],
    },
    "Kisumu": {
        "Kisumu Central": ["Milimani Kisumu", "Kondele", "Polyview"],
        "Kisumu East": ["Mamboleo", "Lolwe", "Manyatta"],
        "Kisumu West": ["Maseno", "Otonglo"],
        "Nyando": ["Ahero"],
        "Muhoroni": ["Muhoroni Town"],
        "Nyakach": ["Pap Onditi"],
        "Seme": ["Kombewa"],
    },
    "Homa Bay": {
        "Homa Bay Town": ["Homa Bay CBD", "Shauri Yako"],
        "Kasipul": ["Oyugis"],
        "Mbita": ["Mbita Town"],
        "Rachuonyo North": ["Kendu Bay"],
        "Ndhiwa": ["Ndhiwa Town"],
        "Rangwe": ["Rangwe Centre"],
        "Kabondo Kasipul": ["Kadongo"],
        "Suba": ["Magunga"],
    },
    "Migori": {
        "Suna East": ["Migori Town"],
        "Suna West": ["Oruba"],
        "Rongo": ["Rongo Town"],
        "Awendo": ["Awendo Town"],
        "Kuria East": ["Kegonga"],
        "Kuria West": ["Isebania"],
        "Uriri": ["Uriri Centre"],
        "Nyatike": ["Macalder"],
    },
    "Kisii": {
        "Kitutu Chache South": ["Kisii Town", "Mwembe", "Nyanchwa"],
        "Nyaribari Chache": ["Jogoo", "Keumbu"],
        "Bonchari": ["Suneka"],
        "South Mugirango": ["Etago"],
        "Bomachoge Borabu": ["Kenyenya"],
        "Bomachoge Chache": ["Ogembo"],
        "Bobasi": ["Nyamache"],
        "Kitutu Chache North": ["Marani"],
        "Nyaribari Masaba": ["Masimba"],
    },
    "Nyamira": {
        "Nyamira South": ["Nyamira Town"],
        "Borabu": ["Chepilat"],
        "Manga": ["Manga Centre"],
        "Masaba North": ["Keroka"],
        "Nyamira North": ["Ekerenyo"],
    },
    "Nairobi": {
        "Westlands": ["Kilimani", "Westlands CBD", "Parklands", "Kangemi"],
        "Roysambu": ["Roysambu", "Kahawa West", "Zimmerman", "Githurai 44"],
        "Kasarani": ["Kasarani", "Mwiki", "Clay City", "Ruai"],
        "Embakasi East": ["Utawala", "Embakasi", "Tassia"],
        "Embakasi West": ["Umoja I", "Umoja II", "Buruburu"],
        "Dagoretti North": ["Kileleshwa", "Lavington", "Kawangware"],
        "Lang'ata": ["South C", "Nairobi West", "Karen"],
        "Ruaraka": ["Baba Dogo", "Lucky Summer"],
        "Starehe": ["Ngara", "Pangani", "South B"],
        "Makadara": ["Donholm", "South B Industrial"],
        "Dagoretti South": ["Mutuini", "Riruta", "Waithaka"],
        "Embakasi Central": ["Kayole", "Komarock"],
        "Embakasi North": ["Dandora"],
        "Embakasi South": ["Pipeline", "Imara Daima"],
        "Kamukunji": ["Eastleigh", "California"],
        "Kibra": ["Woodley", "Olympic"],
        "Mathare": ["Mabatini", "Huruma"],
    },
}

VICTOR_LISTINGS = [
    {
        "county": "Meru",
        "subcounty": "Igembe North",
        "estate": "Maua Town",
        "title": "Modern 1-Bedroom Apartment Near Maua Stage",
        "description": "Newly tiled 1-bedroom apartment with reliable borehole water, 24/7 security guard, token electricity, and easy walking access to Maua town centre.",
        "property_type": "1br",
        "bedrooms": 1,
        "bathrooms": 1,
        "monthly_rent": Decimal("8500.00"),
        "deposit_amount": Decimal("8500.00"),
        "amenities": ["Water", "Security", "Parking", "Balcony"],
        "address_notes": "200m off Maua-Meru highway near main stage",
        "latitude": Decimal("0.233500"),
        "longitude": Decimal("37.940800"),
        "image_url": "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=900",
    },
    {
        "county": "Meru",
        "subcounty": "North Imenti",
        "estate": "Makutano",
        "title": "Spacious 2-Bedroom Master Ensuite in Makutano",
        "description": "Executive 2-bedroom unit in a gated compound with cabro parking, CCTV, high-speed fiber readiness, and constant water supply.",
        "property_type": "2br",
        "bedrooms": 2,
        "bathrooms": 2,
        "monthly_rent": Decimal("18000.00"),
        "deposit_amount": Decimal("18000.00"),
        "amenities": ["Water", "Parking", "Security", "Wi-Fi", "Balcony"],
        "address_notes": "Behind Makutano shopping centre, quiet residential court",
        "latitude": Decimal("0.051200"),
        "longitude": Decimal("37.648500"),
        "image_url": "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=900",
    },
    {
        "county": "Nairobi",
        "subcounty": "Roysambu",
        "estate": "Roysambu",
        "title": "Executive Bedsitter Next to TRM Drive",
        "description": "Clean, well-lit bedsitter with inbuilt wardrobe, open kitchen shelf, instant shower, rooftop drying area, and biometric gate access.",
        "property_type": "bedsitter",
        "bedrooms": 0,
        "bathrooms": 1,
        "monthly_rent": Decimal("10500.00"),
        "deposit_amount": Decimal("10500.00"),
        "amenities": ["Water", "Security", "Wi-Fi"],
        "address_notes": "4 minutes walk from Thika Road Mall (TRM)",
        "latitude": Decimal("-1.218500"),
        "longitude": Decimal("36.886900"),
        "image_url": "https://images.unsplash.com/photo-1536376072261-38c75010e6c9?w=900",
    },
    {
        "county": "Nairobi",
        "subcounty": "Westlands",
        "estate": "Kilimani",
        "title": "2-Bedroom Modern Apartment on Kindaruma Road",
        "description": "Bright 2-bedroom apartment with balcony, backup generator, borehole, lift access, and basement parking.",
        "property_type": "2br",
        "bedrooms": 2,
        "bathrooms": 2,
        "monthly_rent": Decimal("55000.00"),
        "deposit_amount": Decimal("55000.00"),
        "amenities": ["Water", "Parking", "Security", "Wi-Fi", "Balcony"],
        "address_notes": "Along Kindaruma Road, 5 mins to Yaya Centre",
        "latitude": Decimal("-1.292100"),
        "longitude": Decimal("36.787600"),
        "image_url": "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=900",
    },
    {
        "county": "Kiambu",
        "subcounty": "Ruiru",
        "estate": "Kahawa Sukari",
        "title": "Serene 3-Bedroom Maisonette in Kahawa Sukari",
        "description": "Family-friendly 3-bedroom maisonette with private compound, DSQ, solar water heating, and 24-hour estate patrol.",
        "property_type": "maisonette",
        "bedrooms": 3,
        "bathrooms": 3,
        "monthly_rent": Decimal("45000.00"),
        "deposit_amount": Decimal("45000.00"),
        "amenities": ["Water", "Parking", "Security", "Wi-Fi", "Balcony"],
        "address_notes": "1st South Avenue, Kahawa Sukari",
        "latitude": Decimal("-1.187400"),
        "longitude": Decimal("36.935200"),
        "image_url": "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=900",
    },
    {
        "county": "Nakuru",
        "subcounty": "Nakuru Town East",
        "estate": "Section 58",
        "title": "Cozy 1-Bedroom Apartment in Section 58",
        "description": "Quiet neighborhood 1-bedroom apartment with spacious living area, ample parking, and reliable water supply.",
        "property_type": "1br",
        "bedrooms": 1,
        "bathrooms": 1,
        "monthly_rent": Decimal("14000.00"),
        "deposit_amount": Decimal("14000.00"),
        "amenities": ["Water", "Parking", "Security"],
        "address_notes": "Near Section 58 shopping complex",
        "latitude": Decimal("-0.289600"),
        "longitude": Decimal("36.088400"),
        "image_url": "https://images.unsplash.com/photo-1493809842364-78817add7ffb?w=900",
    },
    {
        "county": "Mombasa",
        "subcounty": "Nyali",
        "estate": "Nyali Centre",
        "title": "Airy 2-Bedroom Coastal Apartment Near Nyali Beach",
        "description": "Cool, spacious 2-bedroom apartment with ceiling fans, balcony breeze, freshwater supply, and secure parking.",
        "property_type": "2br",
        "bedrooms": 2,
        "bathrooms": 2,
        "monthly_rent": Decimal("35000.00"),
        "deposit_amount": Decimal("35000.00"),
        "amenities": ["Water", "Parking", "Security", "Wi-Fi", "Balcony"],
        "address_notes": "Off Links Road, 600m from Nyali Centre",
        "latitude": Decimal("-4.034500"),
        "longitude": Decimal("39.714300"),
        "image_url": "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=900",
    },
    {
        "county": "Kisumu",
        "subcounty": "Kisumu Central",
        "estate": "Milimani Kisumu",
        "title": "Executive Studio Apartment in Milimani",
        "description": "Modern self-contained studio ideal for young professionals, featuring gated security, backup water tanks, and fiber internet.",
        "property_type": "studio",
        "bedrooms": 0,
        "bathrooms": 1,
        "monthly_rent": Decimal("15000.00"),
        "deposit_amount": Decimal("15000.00"),
        "amenities": ["Water", "Parking", "Security", "Wi-Fi"],
        "address_notes": "Near State House Road, Milimani",
        "latitude": Decimal("-0.106200"),
        "longitude": Decimal("34.752300"),
        "image_url": "https://images.unsplash.com/photo-1505691938895-1758d7feb511?w=900",
    },
]


class Command(BaseCommand):
    help = "Seeds Kenya's 47 counties, subcounties, estates, and rental listings under landlord Victor Murithi."

    @transaction.atomic
    def handle(self, *args, **options):
        # 1. Find or create landlord Victor Murithi
        landlord = (
            User.objects.filter(first_name__iexact="Victor", last_name__iexact="Murithi").first()
            or User.objects.filter(username__iexact="victor_murithi").first()
        )

        if not landlord:
            landlord = User.objects.create_user(
                username="victor_murithi",
                email="victor.murithi@nyumbalink.co.ke",
                password="Password123!",
                first_name="Victor",
                last_name="Murithi",
                phone_number="0712345678",
                role=User.Role.LANDLORD,
                is_verified=True,
            )
            self.stdout.write(self.style.SUCCESS("Created landlord account: victor_murithi (Password123!)"))
        else:
            if landlord.role != User.Role.LANDLORD:
                landlord.role = User.Role.LANDLORD
                landlord.save(update_fields=["role"])
            self.stdout.write(self.style.SUCCESS(f"Using existing landlord: {landlord.username}"))

        # 2. Seed all 47 counties, subcounties & estates
        created_locs = 0
        for county, subcounties in KENYA_LOCATIONS.items():
            for subcounty, estates in subcounties.items():
                for estate in estates:
                    _, created = Location.objects.get_or_create(
                        county=county,
                        town_or_subcounty=subcounty,
                        estate_or_area=estate,
                    )
                    if created:
                        created_locs += 1

        self.stdout.write(
            self.style.SUCCESS(f"Locations synced across all 47 counties ({created_locs} new added).")
        )

        # 3. Create listings under Victor Murithi
        created_props = 0
        for item in VICTOR_LISTINGS:
            loc, _ = Location.objects.get_or_create(
                county=item["county"],
                town_or_subcounty=item["subcounty"],
                estate_or_area=item["estate"],
            )
            prop, created = Property.objects.get_or_create(
                landlord=landlord,
                title=item["title"],
                defaults={
                    "location": loc,
                    "description": item["description"],
                    "property_type": item["property_type"],
                    "bedrooms": item["bedrooms"],
                    "bathrooms": item["bathrooms"],
                    "monthly_rent": item["monthly_rent"],
                    "deposit_amount": item["deposit_amount"],
                    "amenities": item["amenities"],
                    "address_notes": item["address_notes"],
                    "latitude": item["latitude"],
                    "longitude": item["longitude"],
                    "status": Property.Status.AVAILABLE,
                    "is_verified": True,
                },
            )
            if created:
                created_props += 1
                if item.get("image_url"):
                    PropertyImage.objects.create(
                        property=prop,
                        image_url=item["image_url"],
                        is_primary=True,
                    )

        self.stdout.write(
            self.style.SUCCESS(
                f"Added {created_props} rental listings under {landlord.first_name} {landlord.last_name}."
            )
        )