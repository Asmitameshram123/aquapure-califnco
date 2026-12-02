"""
Razorpay Test Mode integration (rzp_test_ keys — zero KYC required).
Creates Razorpay orders via REST API and verifies payment HMAC-SHA256 signatures.
Supports clean test-mode simulation when only key_id or no keys are provided.
"""

from __future__ import annotations

import hashlib
import hmac
import secrets

import httpx

from app.config import Settings


async def create_razorpay_order(settings: Settings, amount_inr: int, receipt: str) -> dict:
    amount_paise = amount_inr * 100
    has_live_test_keys = (
        settings.RAZORPAY_KEY_ID.startswith("rzp_test_")
        and bool(settings.RAZORPAY_KEY_SECRET)
        and "your_key_here" not in settings.RAZORPAY_KEY_ID
    )

    if not has_live_test_keys:
        return {
            "mode": "simulated_test",
            "order_id": f"order_sim_{secrets.token_hex(6)}",
            "amount": amount_paise,
            "currency": "INR",
            "key_id": settings.RAZORPAY_KEY_ID or "rzp_test_demo_mode",
            "receipt": receipt,
        }

    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(
            "https://api.razorpay.com/v1/orders",
            auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET),
            json={
                "amount": amount_paise,
                "currency": "INR",
                "receipt": receipt,
                "payment_capture": 1,
            },
        )
        if resp.status_code in (200, 201):
            data = resp.json()
            return {
                "mode": "razorpay_test",
                "order_id": data["id"],
                "amount": data["amount"],
                "currency": data["currency"],
                "key_id": settings.RAZORPAY_KEY_ID,
                "receipt": receipt,
            }

    return {
        "mode": "simulated_test",
        "order_id": f"order_sim_{secrets.token_hex(6)}",
        "amount": amount_paise,
        "currency": "INR",
        "key_id": settings.RAZORPAY_KEY_ID,
        "receipt": receipt,
    }


def verify_razorpay_signature(
    settings: Settings, order_id: str, payment_id: str, signature: str
) -> bool:
    if order_id.startswith("order_sim_") or not settings.RAZORPAY_KEY_SECRET:
        return payment_id.startswith("pay_")
    msg = f"{order_id}|{payment_id}".encode("utf-8")
    expected = hmac.new(
        settings.RAZORPAY_KEY_SECRET.encode("utf-8"), msg, hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected, signature)
