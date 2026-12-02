"""Automated test suite for AquaPure FastAPI backend, catalog, payments, and AI automation."""

from __future__ import annotations

import hashlib
import hmac
import sys
from pathlib import Path

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "mobile_app"))
sys.path.insert(0, str(ROOT / "ai_automation"))

from app.main import app  # noqa: E402
from app.data.catalog import PRODUCTS  # noqa: E402

client = TestClient(app)


def test_health_and_catalog_exceeds_50_items():
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["catalog_count"] >= 50
    assert len(PRODUCTS) == 54


def test_all_product_images_exist():
    img_dir = ROOT / "mobile_app" / "static" / "images" / "products"
    for product in PRODUCTS:
        img_path = img_dir / f"{product['id']}.png"
        assert img_path.exists(), f"Missing image for {product['id']}"


def test_customer_vs_dealer_pricing():
    cust_resp = client.get("/api/products?role=customer").json()
    deal_resp = client.get("/api/products?role=dealer").json()
    assert cust_resp["count"] == 54
    assert deal_resp["count"] == 54

    c0 = cust_resp["products"][0]
    d0 = deal_resp["products"][0]
    assert c0["active_price"] == c0["retail_price"]
    assert d0["active_price"] == d0["wholesale_price"]
    assert d0["active_price"] < c0["active_price"]


def test_category_and_search_filtering():
    resp = client.get("/api/products?category=Pumps&search=100%20GPD")
    assert resp.status_code == 200
    data = resp.json()
    assert data["count"] >= 1
    assert all(p["category"] == "Pumps" for p in data["products"])


def test_razorpay_order_and_signature_verification(monkeypatch):
    monkeypatch.setenv("RAZORPAY_KEY_SECRET", "")
    order_resp = client.post(
        "/api/payments/create-order",
        json={"amount_inr": 13490, "receipt": "AQ-123456", "customer_name": "Test", "role": "customer"},
    )
    assert order_resp.status_code == 200
    order_data = order_resp.json()
    assert order_data["amount"] == 1349000

    verify_resp = client.post(
        "/api/payments/verify",
        json={
            "razorpay_order_id": order_data["order_id"],
            "razorpay_payment_id": "pay_test_999",
            "razorpay_signature": "",
        },
    )
    assert verify_resp.status_code == 200
    assert verify_resp.json()["verified"] is True


def test_hmac_verification_helper():
    from app.config import Settings
    from app.services.payments import verify_razorpay_signature

    s = Settings()
    s.RAZORPAY_KEY_SECRET = "test_secret_123"
    sig = hmac.new(b"test_secret_123", b"order_live_1|pay_live_1", hashlib.sha256).hexdigest()
    assert verify_razorpay_signature(s, "order_live_1", "pay_live_1", sig) is True
    assert verify_razorpay_signature(s, "order_live_1", "pay_live_1", "bad_sig") is False


def test_notification_endpoint_graceful_fallback():
    resp = client.post(
        "/api/notifications/send",
        json={
            "event_type": "order_placed",
            "recipient_name": "Riya",
            "recipient_email": "riya@example.com",
            "recipient_phone": "+919876543210",
            "reference_id": "AQ-555555",
            "summary": "1x Royale RO",
            "amount_inr": 13490,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert "email" in body and "sms" in body


def test_pwa_routes_served():
    assert client.get("/").status_code == 200
    assert client.get("/manifest.json").status_code == 200
    assert client.get("/sw.js").status_code == 200
    assert client.get("/firebase-messaging-sw.js").status_code == 200
