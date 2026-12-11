import base64
import json
import logging
import re
from datetime import datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import requests
from django.conf import settings
from django.core.cache import cache
from django.db import transaction
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST

from .models import ListingPayment, Property, User

logger = logging.getLogger(__name__)


def get_mpesa_base_url():
    env = (getattr(settings, "MPESA_ENVIRONMENT", "sandbox") or "sandbox").strip().lower()
    if env == "sandbox":
        return "https://sandbox.safaricom.co.ke"
    return "https://api.safaricom.co.ke"


def get_nairobi_timestamp():
    try:
        return datetime.now(ZoneInfo("Africa/Nairobi")).strftime("%Y%m%d%H%M%S")
    except ZoneInfoNotFoundError:
        return datetime.now().strftime("%Y%m%d%H%M%S")


def normalize_kenyan_phone(raw_phone):
    cleaned = re.sub(r"[\s\-\+]", "", str(raw_phone or "").strip())
    if cleaned.startswith("0") and len(cleaned) == 10:
        cleaned = "254" + cleaned[1:]
    elif len(cleaned) == 9 and cleaned.startswith(("7", "1")):
        cleaned = "254" + cleaned
    if not cleaned.isdigit() or len(cleaned) != 12 or not cleaned.startswith("254"):
        return None
    return cleaned


def initiate_stk_push(
    *,
    phone_number,
    amount,
    account_reference="NYUMBALINK",
    transaction_desc="Move-In Payment",
    meta=None,
):
    """Send a Safaricom Daraja STK Push and cache transaction state by CheckoutRequestID."""
    phone = normalize_kenyan_phone(phone_number)
    if not phone:
        return {
            "ok": False,
            "http_status": 400,
            "detail": "Enter a valid Safaricom number, e.g. 0712345678 or 254712345678.",
        }

    try:
        parsed_amount = int(float(amount)) if amount is not None and str(amount).strip() != "" else 0
    except (ValueError, TypeError):
        return {
            "ok": False,
            "http_status": 400,
            "detail": "Enter a valid whole-number amount.",
        }

    if parsed_amount < 1:
        return {
            "ok": False,
            "http_status": 400,
            "detail": "Amount must be at least KES 1.",
        }

    consumer_key = (getattr(settings, "MPESA_CONSUMER_KEY", "") or "").strip()
    consumer_secret = (getattr(settings, "MPESA_CONSUMER_SECRET", "") or "").strip()
    shortcode = (str(getattr(settings, "MPESA_SHORTCODE", "") or "")).strip()
    passkey = (getattr(settings, "MPESA_PASSKEY", "") or "").strip()
    callback_url = (getattr(settings, "MPESA_CALLBACK_URL", "") or "").strip()

    if not all([consumer_key, consumer_secret, shortcode, passkey, callback_url]):
        return {
            "ok": False,
            "http_status": 500,
            "detail": "M-Pesa settings are missing. Check your .env file.",
        }

    base_url = get_mpesa_base_url()

    try:
        token_response = requests.get(
            f"{base_url}/oauth/v1/generate",
            params={"grant_type": "client_credentials"},
            auth=(consumer_key, consumer_secret),
            timeout=20,
        )
    except requests.Timeout:
        return {"ok": False, "http_status": 504, "detail": "Safaricom request timed out. Try again."}
    except requests.RequestException:
        logger.exception("Could not connect to Safaricom during token request")
        return {"ok": False, "http_status": 502, "detail": "Could not connect to Safaricom."}

    if not token_response.ok:
        logger.error(
            "M-Pesa token error: status=%s body=%s",
            token_response.status_code,
            token_response.text,
        )
        err = {
            "ok": False,
            "http_status": 502,
            "detail": "Could not get Safaricom access token. Check your consumer key and secret.",
        }
        if settings.DEBUG:
            err["upstream_status"] = token_response.status_code
            err["upstream_body"] = token_response.text
        return err

    token = token_response.json().get("access_token")
    if not token:
        return {"ok": False, "http_status": 502, "detail": "Safaricom did not return an access token."}

    timestamp = get_nairobi_timestamp()
    password = base64.b64encode(f"{shortcode}{passkey}{timestamp}".encode()).decode()

    account_ref = str(account_reference or "NYUMBALINK").strip()[:12] or "NYUMBALINK"
    tx_desc = str(transaction_desc or "Move-In Payment").strip()[:50] or "Move-In Payment"

    payload = {
        "BusinessShortCode": shortcode,
        "Password": password,
        "Timestamp": timestamp,
        "TransactionType": "CustomerPayBillOnline",
        "Amount": parsed_amount,
        "PartyA": phone,
        "PartyB": shortcode,
        "PhoneNumber": phone,
        "CallBackURL": callback_url,
        "AccountReference": account_ref,
        "TransactionDesc": tx_desc,
    }

    try:
        response = requests.post(
            f"{base_url}/mpesa/stkpush/v1/processrequest",
            json=payload,
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
            },
            timeout=30,
        )
    except requests.Timeout:
        return {"ok": False, "http_status": 504, "detail": "Safaricom request timed out. Try again."}
    except requests.RequestException:
        logger.exception("Could not connect to Safaricom during STK push")
        return {"ok": False, "http_status": 502, "detail": "Could not connect to Safaricom."}

    try:
        result = response.json()
    except ValueError:
        logger.error("Invalid Safaricom response: %s", response.text)
        return {"ok": False, "http_status": 502, "detail": "Safaricom returned an invalid response."}

    if not response.ok or str(result.get("ResponseCode", "0")) != "0":
        logger.error("STK Push error: %s", result)
        return {
            "ok": False,
            "http_status": 502,
            "detail": (
                result.get("errorMessage")
                or result.get("ResponseDescription")
                or "Safaricom rejected the payment request."
            ),
        }

    checkout_id = result.get("CheckoutRequestID")
    if checkout_id:
        record = {
            "checkout_request_id": checkout_id,
            "status": "PENDING",
            "result_desc": "",
            "mpesa_receipt_number": "",
            "phone_number": phone,
            "amount": parsed_amount,
        }
        if isinstance(meta, dict):
            record.update(meta)
        cache.set(f"mpesa_tx_{checkout_id}", record, timeout=3600)

    return {
        "ok": True,
        "http_status": 200,
        "data": {
            "checkout_request_id": checkout_id,
            "merchant_request_id": result.get("MerchantRequestID"),
            "customer_message": result.get(
                "CustomerMessage",
                "M-Pesa prompt sent! Enter your PIN on your phone.",
            ),
            "raw": result,
        },
    }


def _settle_listing_fee_callback(record, receipt_number, result_desc):
    """Mark listing fee paid on successful STK callback and publish if unblocked."""
    property_id = record.get("property_id")
    if not property_id:
        return

    from .views import _dispatch_new_property_alerts, _publish_blockers

    with transaction.atomic():
        prop = Property.objects.select_for_update().filter(pk=property_id).first()
        if not prop:
            return

        paid_by = User.objects.filter(pk=record.get("user_id")).first() or prop.landlord
        checkout_id = record.get("checkout_request_id") or ""
        ref_code = (receipt_number or checkout_id)[:64]

        payment = None
        if checkout_id:
            payment = ListingPayment.objects.filter(
                property=prop, reference_code=checkout_id
            ).first()
        if not payment and ref_code:
            payment = ListingPayment.objects.filter(reference_code=ref_code).first()

        now = timezone.now()
        if payment:
            payment.reference_code = ref_code or payment.reference_code
            payment.status = ListingPayment.Status.PAID
            payment.paid_at = now
            payment.save(update_fields=["reference_code", "status", "paid_at"])
        elif ref_code:
            ListingPayment.objects.create(
                property=prop,
                paid_by=paid_by,
                amount=prop.listing_fee_amount,
                phone_number=record.get("phone_number") or paid_by.phone_number or "",
                payment_method=ListingPayment.PaymentMethod.MPESA,
                reference_code=ref_code,
                status=ListingPayment.Status.PAID,
                paid_at=now,
            )

        prop.refresh_from_db()
        actor = paid_by or prop.landlord
        publish_now = bool(record.get("publish_now", True))
        if publish_now and not _publish_blockers(prop, actor):
            if prop.status != Property.Status.AVAILABLE:
                prop.status = Property.Status.AVAILABLE
                prop.is_verified = prop.is_landlord_verified
                prop.save(update_fields=["status", "is_verified", "updated_at"])
                transaction.on_commit(lambda: _dispatch_new_property_alerts(prop.pk))

        logger.info(
            "Listing fee settled for property=%s receipt=%s desc=%s",
            prop.pk,
            ref_code,
            result_desc,
        )


@csrf_exempt
@require_POST
def mpesa_stk_push(request):
    try:
        body = json.loads(request.body or b"{}")
        raw_phone = body.get("phone_number") or body.get("phone") or ""
        raw_amount = body.get("amount", 0)
        account_ref = body.get("account_reference") or "NYUMBALINK"
        tx_desc = body.get("transaction_desc") or "Move-In Payment"

        res = initiate_stk_push(
            phone_number=raw_phone,
            amount=raw_amount,
            account_reference=account_ref,
            transaction_desc=tx_desc,
        )
        if not res["ok"]:
            err_body = {"detail": res["detail"]}
            for extra in ("upstream_status", "upstream_body"):
                if extra in res:
                    err_body[extra] = res[extra]
            return JsonResponse(err_body, status=res["http_status"])

        return JsonResponse(res["data"], status=200)

    except json.JSONDecodeError:
        return JsonResponse(
            {"detail": "Enter a valid phone number and whole-number amount."},
            status=400,
        )
    except Exception as exc:
        logger.exception("Unexpected M-Pesa error")
        payload = {"detail": "Unexpected server error. Check the Django terminal."}
        if settings.DEBUG:
            payload["debug_error"] = str(exc)
        return JsonResponse(payload, status=500)


@require_GET
def mpesa_payment_status(request, checkout_request_id):
    record = cache.get(f"mpesa_tx_{checkout_request_id}")
    if not record:
        return JsonResponse(
            {
                "checkout_request_id": checkout_request_id,
                "status": "PENDING",
                "result_desc": "",
                "mpesa_receipt_number": "",
            },
            status=200,
        )
    return JsonResponse(
        {
            "checkout_request_id": record.get("checkout_request_id", checkout_request_id),
            "status": record.get("status", "PENDING"),
            "result_desc": record.get("result_desc", ""),
            "mpesa_receipt_number": record.get("mpesa_receipt_number", ""),
        },
        status=200,
    )


@csrf_exempt
@require_POST
def mpesa_callback(request):
    try:
        callback_data = json.loads(request.body or b"{}")
        logger.info("M-Pesa callback received: %s", callback_data)

        stk_callback = callback_data.get("Body", {}).get("stkCallback", {}) or {}
        checkout_id = stk_callback.get("CheckoutRequestID")
        result_code = stk_callback.get("ResultCode")
        result_desc = stk_callback.get("ResultDesc", "")

        receipt_number = ""
        callback_items = stk_callback.get("CallbackMetadata", {}).get("Item", []) or []
        for item in callback_items:
            if item.get("Name") == "MpesaReceiptNumber":
                receipt_number = str(item.get("Value") or "")
                break

        if checkout_id:
            existing_record = cache.get(f"mpesa_tx_{checkout_id}") or {}
            if result_code == 0:
                status_val = "COMPLETED"
            elif result_code == 1032:
                status_val = "CANCELLED"
            else:
                status_val = "FAILED"

            updated_record = {
                **existing_record,
                "checkout_request_id": checkout_id,
                "status": status_val,
                "result_desc": result_desc,
                "mpesa_receipt_number": receipt_number,
            }
            cache.set(f"mpesa_tx_{checkout_id}", updated_record, timeout=3600)

            if status_val == "COMPLETED" and existing_record.get("purpose") == "listing_fee":
                _settle_listing_fee_callback(updated_record, receipt_number, result_desc)

        return JsonResponse({"ResultCode": 0, "ResultDesc": "Accepted"})

    except (ValueError, json.JSONDecodeError):
        return JsonResponse(
            {"ResultCode": 1, "ResultDesc": "Invalid callback data"},
            status=400,
        )