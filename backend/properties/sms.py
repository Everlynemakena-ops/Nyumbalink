import logging

from django.conf import settings

logger = logging.getLogger(__name__)


def normalize_phone(phone_number):
    """Normalize Kenyan/international numbers to E.164 format (e.g. +254712345678)."""
    if not phone_number:
        return ""
    cleaned = "".join(ch for ch in str(phone_number).strip() if ch.isdigit() or ch == "+")
    if not cleaned:
        return ""
    if cleaned.startswith("+"):
        return cleaned
    if cleaned.startswith("254"):
        return f"+{cleaned}"
    if cleaned.startswith("0") and len(cleaned) >= 10:
        return f"+254{cleaned[1:]}"
    return f"+{cleaned}"


def _twilio_sms_configured():
    return bool(
        getattr(settings, "TWILIO_ACCOUNT_SID", "")
        and getattr(settings, "TWILIO_AUTH_TOKEN", "")
        and getattr(settings, "TWILIO_FROM_NUMBER", "")
    )


def _twilio_whatsapp_configured():
    return bool(
        getattr(settings, "TWILIO_ACCOUNT_SID", "")
        and getattr(settings, "TWILIO_AUTH_TOKEN", "")
        and getattr(settings, "TWILIO_WHATSAPP_NUMBER", "")
    )


def _get_twilio_client():
    try:
        from twilio.base.exceptions import TwilioRestException
        from twilio.rest import Client
    except ImportError:
        logger.warning("The `twilio` package isn't installed. Run: pip install twilio")
        return None, None

    client = Client(settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN)
    return client, TwilioRestException


def send_sms(to_number, body):
    """Send SMS via Twilio. Returns True on success, False otherwise (never raises)."""
    formatted_to = normalize_phone(to_number)
    if not formatted_to:
        logger.warning("[SMS skipped — invalid/empty phone] raw=%s", to_number)
        return False

    if not _twilio_sms_configured():
        logger.info("[SMS not sent — Twilio not configured] to=%s: %s", formatted_to, body)
        return False

    client, TwilioRestException = _get_twilio_client()
    if not client:
        return False

    try:
        client.messages.create(
            body=body,
            from_=settings.TWILIO_FROM_NUMBER,
            to=formatted_to,
        )
        return True
    except TwilioRestException:
        logger.exception("Twilio rejected the SMS to %s", formatted_to)
        return False


def send_whatsapp(to_number, body):
    """Send WhatsApp message via Twilio. Returns True on success, False otherwise (never raises)."""
    formatted_to = normalize_phone(to_number)
    if not formatted_to:
        logger.warning("[WhatsApp skipped — invalid/empty phone] raw=%s", to_number)
        return False

    if not _twilio_whatsapp_configured():
        logger.info(
            "[WhatsApp not sent — Twilio WhatsApp not configured] to=%s: %s",
            formatted_to,
            body,
        )
        return False

    client, TwilioRestException = _get_twilio_client()
    if not client:
        return False

    wa_from = settings.TWILIO_WHATSAPP_NUMBER
    if not wa_from.startswith("whatsapp:"):
        wa_from = f"whatsapp:{normalize_phone(wa_from)}"

    try:
        client.messages.create(
            body=body,
            from_=wa_from,
            to=f"whatsapp:{formatted_to}",
        )
        return True
    except TwilioRestException:
        logger.exception("Twilio rejected the WhatsApp message to %s", formatted_to)
        return False


def dispatch_alert(phone_number, body, send_via_sms=True, send_via_whatsapp=False):
    """Send alert over enabled channels without raising on delivery errors."""
    sms_ok = send_sms(phone_number, body) if send_via_sms else False
    wa_ok = send_whatsapp(phone_number, body) if send_via_whatsapp else False
    return sms_ok or wa_ok


def notify_price_drop(property_obj, old_price, new_price):
    """Notify every active watcher of `property_obj` that its price dropped."""
    watches = property_obj.price_watches.filter(is_active=True).select_related("user")
    area = getattr(getattr(property_obj, "location", None), "estate_or_area", "") or getattr(
        property_obj, "city", ""
    )

    for watch in watches:
        target_phone = getattr(watch, "phone_number", "") or getattr(watch.user, "phone_number", "")
        body = (
            f"Price drop on {property_obj.title}: "
            f"KES {old_price:,.0f} -> KES {new_price:,.0f}. "
            f"{area} ({property_obj.get_property_type_display()})."
        )
        sent = send_sms(target_phone, body)
        if sent and hasattr(watch, "last_notified_price"):
            watch.last_notified_price = new_price
            watch.save(update_fields=["last_notified_price"])


def notify_viewing_event(viewing_request, event_type):
    """Notify landlord on new request, or house hunter on status updates."""
    prop = viewing_request.property
    area = getattr(getattr(prop, "location", None), "estate_or_area", "")
    mode_label = viewing_request.get_viewing_mode_display()

    if event_type == "requested":
        hunter_name = (
            viewing_request.house_hunter.get_full_name()
            or viewing_request.house_hunter.username
        )
        body = (
            f"NyumbaLink: {hunter_name} requested a {mode_label} for {prop.title} "
            f"({area}) on {viewing_request.preferred_date} at {viewing_request.preferred_time_slot}."
        )
        dispatch_alert(
            getattr(prop.landlord, "phone_number", ""),
            body,
            send_via_sms=True,
            send_via_whatsapp=True,
        )
    elif event_type in {"confirmed", "rescheduled", "cancelled"}:
        link_text = f" Link: {viewing_request.meeting_link}" if viewing_request.meeting_link else ""
        body = (
            f"NyumbaLink: Viewing for {prop.title} ({area}) on "
            f"{viewing_request.preferred_date} ({viewing_request.preferred_time_slot}) "
            f"is {viewing_request.get_status_display().upper()}.{link_text}"
        )
        dispatch_alert(
            getattr(viewing_request.house_hunter, "phone_number", ""),
            body,
            send_via_sms=True,
            send_via_whatsapp=True,
        )