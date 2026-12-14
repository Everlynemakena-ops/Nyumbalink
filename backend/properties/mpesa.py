import base64
import logging
import os
import uuid
from datetime import datetime

import requests
from django.core.cache import cache
from django.db import transaction
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from .models import (
    ListingPayment,
    MoveInChecklist,
    Notification,
    Property,
    RentalApplication,
    User,
)

logger = logging.getLogger(__name__)

STK_CACHE_PREFIX = "nyumbalink_stk_"
STK_CACHE_TTL = 60 * 30  # 30 minutes
DEFAULT_CALLBACK_URL = (
    "https://nyumbalink-backend-z4q7.onrender.com/api/payments/move-in/stk-callback/"
)


def _format_mpesa_phone(phone_number):
    digits = "".join(
        ch for ch in (str(phone_number) if phone_number is not None else "") if ch.isdigit()
    )
    if not digits:
        return None
    if digits.startswith("254") and len(digits) == 12:
        return digits
    if digits.startswith("0") and len(digits) == 10:
        return f"254{digits[1:]}"
    if len(digits) == 9:
        return f"254{digits}"
    return None


def normalize_kenyan_phone(phone_number):
    return _format_mpesa_phone(phone_number)


def _mpesa_base_url():
    env = (
        os.getenv("MPESA_ENV")
        or os.getenv("MPESA_ENVIRONMENT")
        or "sandbox"
    ).strip().lower()
    if env in ("production", "prod", "live"):
        return "https://api.safaricom.co.ke"
    return "https://sandbox.safaricom.co.ke"


def _resolve_callback_url(callback_url=None):
    raw = (
        callback_url
        or os.getenv("MPESA_CALLBACK_URL")
        or DEFAULT_CALLBACK_URL
    )
    cleaned = str(raw or "").strip().strip('"').strip("'")
    if not cleaned.startswith("https://"):
        if cleaned:
            logger.warning(
                "Invalid MPESA_CALLBACK_URL '%s'; falling back to DEFAULT_CALLBACK_URL.",
                cleaned,
            )
        return DEFAULT_CALLBACK_URL
    return cleaned


def _get_mpesa_access_token():
    consumer_key = (os.getenv("MPESA_CONSUMER_KEY") or "").strip()
    consumer_secret = (os.getenv("MPESA_CONSUMER_SECRET") or "").strip()
    if not consumer_key or not consumer_secret:
        return None, "MPESA_CONSUMER_KEY or MPESA_CONSUMER_SECRET is not configured."

    token_cache_key = "nyumbalink_mpesa_oauth_token"
    cached_token = cache.get(token_cache_key)
    if cached_token:
        return cached_token, None

    url = f"{_mpesa_base_url()}/oauth/v1/generate?grant_type=client_credentials"
    try:
        resp = requests.get(
            url,
            auth=(consumer_key, consumer_secret),
            timeout=15,
        )
        resp.raise_for_status()
        payload = resp.json()
        token = payload.get("access_token")
        if not token:
            return None, "Daraja OAuth response did not include access_token."
        expires_in = int(payload.get("expires_in") or 3500)
        cache.set(token_cache_key, token, timeout=max(60, expires_in - 60))
        return token, None
    except Exception as exc:
        logger.error("Failed to fetch M-Pesa OAuth token: %s", exc)
        return None, f"Unable to authenticate with M-Pesa: {exc}"


def initiate_stk_push(
    phone_number,
    amount,
    account_reference="NyumbaLink",
    transaction_desc="NyumbaLink Payment",
    meta=None,
    callback_url=None,
):
    """
    Initiate an M-Pesa STK Push to any valid Kenyan Safaricom number and store
    transaction metadata in cache for callback settlement and frontend polling.
    """
    formatted_phone = _format_mpesa_phone(phone_number)
    if not formatted_phone:
        err = "Enter a valid Kenyan phone number (e.g. 07XXXXXXXX or 2547XXXXXXXX)."
        return {
            "ok": False,
            "ResponseCode": "1",
            "ResponseDescription": err,
            "errorMessage": err,
            "detail": err,
        }

    try:
        numeric_amount = int(round(float(amount)))
    except (TypeError, ValueError):
        err = "Invalid payment amount."
        return {
            "ok": False,
            "ResponseCode": "1",
            "ResponseDescription": err,
            "errorMessage": err,
            "detail": err,
        }

    if numeric_amount < 1:
        err = "Payment amount must be at least KES 1."
        return {
            "ok": False,
            "ResponseCode": "1",
            "ResponseDescription": err,
            "errorMessage": err,
            "detail": err,
        }

    shortcode = (os.getenv("MPESA_SHORTCODE") or "").strip()
    passkey = (os.getenv("MPESA_PASSKEY") or "").strip()
    resolved_callback = _resolve_callback_url(callback_url)
    now_ts = timezone.now().timestamp()

    if not shortcode or not passkey:
        checkout_id = f"ws_CO_{uuid.uuid4().hex[:16]}"
        merchant_id = f"mr_{uuid.uuid4().hex[:12]}"
        customer_msg = "Check your phone to enter your M-Pesa PIN."
        record = {
            "status": "pending",
            "checkout_request_id": checkout_id,
            "merchant_request_id": merchant_id,
            "phone_number": formatted_phone,
            "amount": numeric_amount,
            "account_reference": account_reference,
            "meta": meta or {},
            "simulated": True,
            "created_at_ts": now_ts,
            "result_desc": "STK push simulated (MPESA_SHORTCODE / MPESA_PASSKEY not set).",
            "mpesa_receipt_number": "",
        }
        cache.set(f"{STK_CACHE_PREFIX}{checkout_id}", record, timeout=STK_CACHE_TTL)
        return {
            "ok": True,
            "ResponseCode": "0",
            "CheckoutRequestID": checkout_id,
            "MerchantRequestID": merchant_id,
            "CustomerMessage": customer_msg,
            "data": record,
        }

    token, auth_err = _get_mpesa_access_token()
    if auth_err:
        return {
            "ok": False,
            "ResponseCode": "1",
            "ResponseDescription": auth_err,
            "errorMessage": auth_err,
            "detail": auth_err,
        }

    timestamp = datetime.now().strftime("%Y%m%d%H%M%S")
    password = base64.b64encode(f"{shortcode}{passkey}{timestamp}".encode()).decode()
    stk_url = f"{_mpesa_base_url()}/mpesa/stkpush/v1/processrequest"

    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }
    body = {
        "BusinessShortCode": shortcode,
        "Password": password,
        "Timestamp": timestamp,
        "TransactionType": (
            os.getenv("MPESA_TRANSACTION_TYPE") or "CustomerPayBillOnline"
        ).strip(),
        "Amount": numeric_amount,
        "PartyA": formatted_phone,
        "PartyB": shortcode,
        "PhoneNumber": formatted_phone,
        "CallBackURL": resolved_callback,
        "AccountReference": str(account_reference)[:12] or "NyumbaLink",
        "TransactionDesc": str(transaction_desc)[:13] or "NyumbaLink",
    }

    try:
        resp = requests.post(stk_url, json=body, headers=headers, timeout=20)
        try:
            data = resp.json()
        except ValueError:
            data = {"raw_text": resp.text}
        if not resp.ok:
            logger.error(
                "M-Pesa STK push HTTP %s: %s | sent_body=%s",
                resp.status_code,
                data,
                {**body, "Password": "***"},
            )
            err = (
                data.get("errorMessage")
                or data.get("ResponseDescription")
                or data.get("raw_text")
                or f"HTTP {resp.status_code} Bad Request from M-Pesa."
            )
            return {
                "ok": False,
                "ResponseCode": str(data.get("errorCode") or "1"),
                "ResponseDescription": err,
                "errorMessage": err,
                "detail": err,
            }
    except Exception as exc:
        logger.error("M-Pesa STK push request failed: %s", exc)
        err = f"Failed to send STK prompt: {exc}"
        return {
            "ok": False,
            "ResponseCode": "1",
            "ResponseDescription": err,
            "errorMessage": err,
            "detail": err,
        }

    if str(data.get("ResponseCode")) != "0":
        err = (
            data.get("ResponseDescription")
            or data.get("errorMessage")
            or "M-Pesa rejected the STK push request."
        )
        return {
            "ok": False,
            "ResponseCode": str(data.get("ResponseCode") or "1"),
            "ResponseDescription": err,
            "errorMessage": err,
            "detail": err,
        }

    checkout_id = data.get("CheckoutRequestID") or f"ws_CO_{uuid.uuid4().hex[:16]}"
    merchant_id = data.get("MerchantRequestID") or ""
    customer_msg = data.get("CustomerMessage") or "Prompt sent to phone."
    record = {
        "status": "pending",
        "checkout_request_id": checkout_id,
        "merchant_request_id": merchant_id,
        "phone_number": formatted_phone,
        "amount": numeric_amount,
        "account_reference": account_reference,
        "meta": meta or {},
        "created_at_ts": now_ts,
        "result_desc": customer_msg,
        "mpesa_receipt_number": "",
    }
    cache.set(f"{STK_CACHE_PREFIX}{checkout_id}", record, timeout=STK_CACHE_TTL)
    return {
        "ok": True,
        "ResponseCode": "0",
        "CheckoutRequestID": checkout_id,
        "MerchantRequestID": merchant_id,
        "CustomerMessage": customer_msg,
        "data": record,
    }


def trigger_stk_push(
    phone_number,
    amount,
    account_reference="NyumbaLink",
    transaction_desc="NyumbaLink Payment",
    callback_url=None,
    meta=None,
):
    return initiate_stk_push(
        phone_number=phone_number,
        amount=amount,
        account_reference=account_reference,
        transaction_desc=transaction_desc,
        meta=meta,
        callback_url=callback_url,
    )


def _extract_callback_metadata(stk_callback):
    items = (stk_callback.get("CallbackMetadata") or {}).get("Item") or []
    parsed = {}
    for item in items:
        name = item.get("Name")
        if name:
            parsed[name] = item.get("Value")
    return parsed


def _settle_listing_fee_callback(checkout_id, meta, receipt_number, phone_number, amount):
    from .views import _dispatch_new_property_alerts, _publish_blockers

    property_id = meta.get("property_id")
    user_id = meta.get("user_id")
    publish_now = bool(meta.get("publish_now", True))

    prop = Property.objects.filter(pk=property_id).first()
    if not prop:
        logger.warning("Listing fee callback: property %s not found.", property_id)
        return

    payer = User.objects.filter(pk=user_id).first() or prop.landlord
    ref_code = (receipt_number or checkout_id or f"MPESA-{prop.pk}")[:64].upper()

    with transaction.atomic():
        payment = ListingPayment.objects.filter(reference_code=checkout_id[:64]).first()
        if payment:
            payment.reference_code = ref_code
            payment.property = prop
            payment.paid_by = payer
            payment.amount = amount or prop.listing_fee_amount
            payment.phone_number = phone_number or payment.phone_number
            payment.payment_method = ListingPayment.PaymentMethod.MPESA
            payment.status = ListingPayment.Status.PAID
            payment.paid_at = timezone.now()
            payment.save()
        else:
            ListingPayment.objects.update_or_create(
                reference_code=ref_code,
                defaults={
                    "property": prop,
                    "paid_by": payer,
                    "amount": amount or prop.listing_fee_amount,
                    "phone_number": phone_number or "",
                    "payment_method": ListingPayment.PaymentMethod.MPESA,
                    "status": ListingPayment.Status.PAID,
                    "paid_at": timezone.now(),
                },
            )

        prop.refresh_from_db()
        blockers = _publish_blockers(prop, payer)
        if publish_now and not blockers:
            prop.status = Property.Status.AVAILABLE
            prop.is_verified = prop.is_landlord_verified
            prop.save(update_fields=["status", "is_verified", "updated_at"])
            transaction.on_commit(lambda: _dispatch_new_property_alerts(prop.pk))


def _settle_move_in_callback(meta, receipt_number):
    application_id = meta.get("application_id")
    if not application_id:
        return

    app = (
        RentalApplication.objects.select_related("property", "applicant")
        .filter(pk=application_id)
        .first()
    )
    if not app:
        return

    with transaction.atomic():
        if hasattr(RentalApplication.Status, "DEPOSIT_PAID"):
            app.status = RentalApplication.Status.DEPOSIT_PAID
            app.save(update_fields=["status", "updated_at"])
        checklist, _ = MoveInChecklist.objects.get_or_create(application=app)
        if hasattr(checklist, "deposit_paid"):
            checklist.deposit_paid = True
            checklist.save(update_fields=["deposit_paid"])

        Notification.objects.create(
            recipient=app.applicant,
            notification_type=getattr(
                Notification.NotificationType,
                "APPLICATION_APPROVED",
                list(Notification.NotificationType.values)[0],
            ),
            title="Move-In Payment Confirmed",
            message=(
                f"Move-in payment confirmed for '{app.property.title}'"
                + (f" (Receipt: {receipt_number})." if receipt_number else ".")
            ),
            application=app,
        )


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def mpesa_callback(request):
    """Safaricom Daraja STK Push callback handler."""
    body = request.data if isinstance(request.data, dict) else {}
    stk_callback = (body.get("Body") or {}).get("stkCallback") or body

    checkout_id = stk_callback.get("CheckoutRequestID") or ""
    result_code = int(stk_callback.get("ResultCode", 1))
    result_desc = stk_callback.get("ResultDesc") or ""

    cache_key = f"{STK_CACHE_PREFIX}{checkout_id}" if checkout_id else None
    record = cache.get(cache_key) if cache_key else {}
    record = dict(record or {})
    meta = dict(record.get("meta") or {})

    meta_items = _extract_callback_metadata(stk_callback)
    receipt = str(meta_items.get("MpesaReceiptNumber") or "").strip()
    phone = str(meta_items.get("PhoneNumber") or record.get("phone_number") or "").strip()
    cb_amount = meta_items.get("Amount") or record.get("amount")

    if result_code == 0:
        record["status"] = "completed"
        record["result_desc"] = result_desc or "Payment confirmed."
        record["mpesa_receipt_number"] = receipt
        if meta.get("purpose") == "listing_fee":
            _settle_listing_fee_callback(checkout_id, meta, receipt, phone, cb_amount)
        elif meta.get("purpose") == "move_in":
            _settle_move_in_callback(meta, receipt)
    else:
        record["status"] = "failed"
        record["result_desc"] = result_desc or "Payment cancelled or failed."

    if cache_key:
        cache.set(cache_key, record, timeout=STK_CACHE_TTL)

    return Response({"ResultCode": 0, "ResultDesc": "Accepted"}, status=status.HTTP_200_OK)


@api_view(["GET"])
@permission_classes([permissions.IsAuthenticated])
def mpesa_payment_status(request, checkout_request_id):
    """Poll cached STK push status from the frontend."""
    cache_key = f"{STK_CACHE_PREFIX}{checkout_request_id}"
    record = cache.get(cache_key)
    if not record:
        payment = ListingPayment.objects.filter(
            reference_code__iexact=checkout_request_id
        ).first()
        if payment and payment.status == ListingPayment.Status.PAID:
            return Response(
                {
                    "status": "completed",
                    "checkout_request_id": checkout_request_id,
                    "mpesa_receipt_number": payment.reference_code,
                    "result_desc": "Payment confirmed.",
                },
                status=status.HTTP_200_OK,
            )
        return Response(
            {"status": "not_found", "detail": "Transaction status not found or expired."},
            status=status.HTTP_404_NOT_FOUND,
        )

    record = dict(record)
    meta = dict(record.get("meta") or {})

    if (
        record.get("status") == "pending"
        and meta.get("purpose") == "listing_fee"
        and "sandbox" in _mpesa_base_url()
    ):
        created_ts = record.get("created_at_ts")
        now_ts = timezone.now().timestamp()
        if not created_ts:
            record["created_at_ts"] = now_ts
            cache.set(cache_key, record, timeout=STK_CACHE_TTL)
        elif now_ts - float(created_ts) >= 5:
            receipt = f"SBX{uuid.uuid4().hex[:7].upper()}"
            _settle_listing_fee_callback(
                checkout_id=checkout_request_id,
                meta=meta,
                receipt_number=receipt,
                phone_number=record.get("phone_number", ""),
                amount=record.get("amount"),
            )
            record["status"] = "completed"
            record["result_desc"] = "Sandbox listing fee payment confirmed."
            record["mpesa_receipt_number"] = receipt
            cache.set(cache_key, record, timeout=STK_CACHE_TTL)

    return Response(record, status=status.HTTP_200_OK)