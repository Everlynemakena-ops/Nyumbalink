# NestFinder — Real Estate Management System

NestFinder is a full-stack real estate management platform built with **Django REST Framework** and **React (Vite)**. It provides separate portals for users, real estate agents, and administrators, enabling seamless property discovery, listing management, and communication between buyers and agents.

The platform includes advanced property search and filtering, an interactive map displaying nearby amenities (schools, hospitals, parks, etc.), property image galleries, saved properties, price-drop SMS alerts, reviews and ratings, and direct property inquiries.

---

## Features

### User Portal
- Browse and search properties using advanced filters
- View detailed property information with image carousels
- Explore nearby amenities through an interactive map (Leaflet + OpenStreetMap)
- Save favorite properties
- Watch a specific property and get a **text alert if its price drops** (via Twilio)
- Rate and review properties — edit or delete your own reviews anytime
- Send inquiries directly to property agents, and track replies from your profile

### Agent Portal
- Register as a real estate agent
- Agent accounts require **admin verification** before they can log in or publish listings
- Create, update, and manage property listings, including toggling a listing active/inactive
- Upload multiple property images
- Pick a property's location by clicking on a map instead of typing coordinates
- Receive and respond to user inquiries

### Admin Portal
- Verify and approve agent accounts
- Manage users and agents
- Manage property listings
- Moderate reviews and ratings

---

## Tech Stack

### Backend
- Python
- Django 5.0.6
- Django REST Framework 3.15.1
- django-filter
- django-cors-headers
- Pillow
- Twilio
- SQLite (default database — see note below on switching to MySQL)

### Frontend
- React 18
- Vite
- React Router
- Axios
- Leaflet
- OpenStreetMap
- CSS

---

## Getting Started

### Backend

```bash
cd backend
python -m venv venv && source venv/bin/activate   # optional but recommended
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_data --count 30   # populates sample properties + amenities
python manage.py createsuperuser        # for /admin/
python manage.py runserver
```

Backend runs at `http://localhost:8000`. Admin panel: `http://localhost:8000/admin/`.

To verify a pending agent account, go to `/admin/` → **Agent profiles** → select the account → run the "Verify selected agents" action.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at `http://localhost:5173` and proxies API requests to the backend, so start the backend first (or alongside it in another terminal).

### SMS alerts (optional)

Price-drop alerts work out of the box without any setup — if Twilio credentials aren't configured, the SMS is logged to the console instead of sent, so you can still test the full flow locally. To send real texts, set these as environment variables before starting the backend:
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=

### Switching to MySQL

SQLite is used by default for zero-config local development. To use MySQL instead, install `mysqlclient` and update the `DATABASES` setting in `backend/realestate_backend/settings.py` (a commented-out MySQL config is included there).

---

## Project Highlights

- Full-stack Real Estate Management System
- Separate User, Agent, and Admin portals
- Admin approval workflow for agents
- Property search with advanced filters
- Interactive property map with nearby amenities
- Click-to-pick location on a map when creating a listing
- Multiple image uploads and photo galleries
- Saved/Favorite properties
- Price-drop SMS alerts on watched properties
- Reviews and ratings system, editable/deletable by their author
- Property inquiry system with replies visible in the buyer's profile
- RESTful API architecture
- Responsive modern UI

---

## Future Improvements

- Email notifications
- Property recommendation system
- Mortgage/EMI calculator
- Appointment scheduling for property visits
- Online property booking
- AI-powered property recommendations
- Real-time chat between users and agents
- General (non-property-specific) price/criteria alerts for new matching listings

---

## License

This project is intended for educational and learning purposes.