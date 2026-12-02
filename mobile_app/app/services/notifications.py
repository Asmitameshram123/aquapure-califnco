"""
Free-tier Notification Services:
1. EmailJS REST API (free 200 emails/month)
2. TextBee Android SMS Gateway (free open-source SMS gateway)
Falls back gracefully to simulated status when keys are not configured.
"""

from __future__ import annotations

import logging
import httpx

from app.config import Settings

logger = logging.getLogger(__name__)


async def send_emailjs(
    settings: Settings,
    to_email: str,
    to_name: str,
    subject: str,
    message: str,
    reference_id: str,
) -> dict:
    if not (settings.EMAILJS_SERVICE_ID and settings.EMAILJS_TEMPLATE_ID and settings.EMAILJS_PUBLIC_KEY):
        return {
            "channel": "emailjs",
            "status": "simulated",
            "detail": "EmailJS keys not set in .env; logged locally.",
            "to": to_email,
        }

    payload: dict = {
        "service_id": settings.EMAILJS_SERVICE_ID,
        "template_id": settings.EMAILJS_TEMPLATE_ID,
        "user_id": settings.EMAILJS_PUBLIC_KEY,
        "template_params": {
            "to_email": to_email,
            "to_name": to_name,
            "subject": subject,
            "message": message,
            "reference_id": reference_id,
        },
    }
    if settings.EMAILJS_PRIVATE_KEY:
        payload["accessToken"] = settings.EMAILJS_PRIVATE_KEY

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post("https://api.emailjs.com/api/v1.0/email/send", json=payload)
            if resp.status_code in (200, 201):
                return {"channel": "emailjs", "status": "sent", "to": to_email}
            return {
                "channel": "emailjs",
                "status": "error",
                "code": resp.status_code,
                "detail": resp.text[:200],
            }
    except Exception as exc:
        logger.warning("EmailJS request failed: %s", exc)
        return {"channel": "emailjs", "status": "error", "detail": str(exc)}


async def send_textbee_sms(settings: Settings, phone: str, message: str) -> dict:
    cleaned_phone = phone.strip()
    if not cleaned_phone:
        return {"channel": "textbee", "status": "skipped", "detail": "No phone number provided."}

    if not (settings.TEXTBEE_API_KEY and settings.TEXTBEE_DEVICE_ID):
        return {
            "channel": "textbee",
            "status": "simulated",
            "detail": "TextBee keys not set in .env; SMS logged locally.",
            "to": cleaned_phone,
        }

    url = f"https://api.textbee.dev/api/v1/gateway/devices/{settings.TEXTBEE_DEVICE_ID}/send-sms"
    headers = {"x-api-key": settings.TEXTBEE_API_KEY, "Content-Type": "application/json"}
    payload = {"recipients": [cleaned_phone], "message": message}

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(url, json=payload, headers=headers)
            if resp.status_code in (200, 201):
                return {"channel": "textbee", "status": "sent", "to": cleaned_phone}
            return {
                "channel": "textbee",
                "status": "error",
                "code": resp.status_code,
                "detail": resp.text[:200],
            }
    except Exception as exc:
        logger.warning("TextBee SMS failed: %s", exc)
        return {"channel": "textbee", "status": "error", "detail": str(exc)}
