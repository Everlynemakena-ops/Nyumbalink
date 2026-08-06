"""
Sends the SMS alerts described in the original spec: "Twilio API: For
sending property updates and alerts to users via SMS." Specifically, this
notifies anyone watching a property when its price drops.

Nothing here requires a real Twilio account to run the rest of the app —
if TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_FROM_NUMBER aren't set,
sends are logged instead of attempted, so `python manage.py runserver`
and the demo flow both work out of the box. Set those three as real
environment variables (see backend/.env.example) to go live.
"""

import logging

from django.conf import settings

logger = logging.getLogger(__name__)


def _twilio_configured():
    return bool(settings.TWILIO_ACCOUNT_SID and settings.TWILIO_AUTH_TOKEN and settings.TWILIO_FROM_NUMBER)


def send_sms(to_number, body):
    """Low-level send. Returns True on success, False otherwise (never raises)."""
    if not _twilio_configured():
        logger.info("[SMS not sent — Twilio not configured] to=%s: %s", to_number, body)
        return False

    try:
        from twilio.base.exceptions import TwilioRestException
        from twilio.rest import Client
    except ImportError:
        logger.warning("The `twilio` package isn't installed. Run: pip install twilio")
        return False

    try:
        client = Client(settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN)
        client.messages.create(body=body, from_=settings.TWILIO_FROM_NUMBER, to=to_number)
        return True
    except TwilioRestException:
        logger.exception("Twilio rejected the SMS to %s", to_number)
        return False


def notify_price_drop(property_obj, old_price, new_price):
    """Notify every active watcher of `property_obj` that its price dropped."""
    watches = property_obj.price_watches.filter(is_active=True).select_related("user")

    for watch in watches:
        body = (
            f"Price drop on {property_obj.title}: "
            f"₹{old_price:,.0f} → ₹{new_price:,.0f}. "
            f"{property_obj.city}, {property_obj.property_type}."
        )
        sent = send_sms(watch.phone_number, body)
        if sent:
            watch.last_notified_price = new_price
            watch.save(update_fields=["last_notified_price"])
