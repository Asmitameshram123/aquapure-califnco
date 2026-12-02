"""
AquaPure Mobile App Backend (FastAPI + Mobile-First Android PWA).
Serves the mobile PWA, 54-item water purifier catalog, Razorpay Test Mode API,
and EmailJS / TextBee notification hooks.
"""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

from app.config import get_settings
from app.data.catalog import CATEGORIES, PRODUCTS, get_product_by_id, get_products
from app.models.schemas import (
    NotificationRequest,
    PaymentOrderRequest,
    PaymentVerifyRequest,
)
from app.services.notifications import send_emailjs, send_textbee_sms
from app.services.payments import create_razorpay_order, verify_razorpay_signature

BASE_DIR = Path(__file__).resolve().parents[1]
STATIC_DIR = BASE_DIR / "static"
TEMPLATES_DIR = BASE_DIR / "templates"

app = FastAPI(
    title="AquaPure Water Purifier Mobile App",
    description="Python FastAPI backend + Mobile-First Android PWA for Califnco Round 1",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")
templates = Jinja2Templates(directory=str(TEMPLATES_DIR))


@app.get("/", response_class=HTMLResponse)
async def serve_mobile_app(request: Request):
    settings = get_settings()
    return templates.TemplateResponse(
        request,
        "index.html",
        {
            "app_name": settings.APP_NAME,
            "client_config": settings.public_client_config(),
        },
    )


@app.get("/manifest.json")
async def serve_manifest():
    return FileResponse(STATIC_DIR / "manifest.json", media_type="application/manifest+json")


@app.get("/sw.js")
async def serve_service_worker():
    return FileResponse(STATIC_DIR / "sw.js", media_type="application/javascript")


@app.get("/firebase-messaging-sw.js")
async def serve_fcm_worker():
    return FileResponse(STATIC_DIR / "firebase-messaging-sw.js", media_type="application/javascript")


@app.get("/api/health")
async def health_check():
    return {
        "status": "ok",
        "catalog_count": len(PRODUCTS),
        "categories": CATEGORIES[1:],
    }


@app.get("/api/config")
async def public_config():
    return get_settings().public_client_config()


@app.get("/api/products")
async def list_products(
    category: str | None = Query(default=None),
    search: str | None = Query(default=None),
    role: str = Query(default="customer"),
):
    items = get_products(category=category, search=search)
    is_dealer = role.lower() == "dealer"
    enriched = []
    for item in items:
        copy = dict(item)
        copy["active_price"] = item["wholesale_price"] if is_dealer else item["retail_price"]
        copy["is_dealer_price"] = is_dealer
        enriched.append(copy)
    return {
        "count": len(enriched),
        "categories": CATEGORIES,
        "role": "dealer" if is_dealer else "customer",
        "products": enriched,
    }


@app.get("/api/products/{product_id}")
async def product_detail(product_id: str):
    item = get_product_by_id(product_id)
    if not item:
        raise HTTPException(status_code=404, detail="Product not found")
    return item


@app.post("/api/payments/create-order")
async def api_create_payment_order(payload: PaymentOrderRequest):
    settings = get_settings()
    order = await create_razorpay_order(settings, payload.amount_inr, payload.receipt)
    return order


@app.post("/api/payments/verify")
async def api_verify_payment(payload: PaymentVerifyRequest):
    settings = get_settings()
    ok = verify_razorpay_signature(
        settings,
        payload.razorpay_order_id,
        payload.razorpay_payment_id,
        payload.razorpay_signature,
    )
    if not ok:
        return JSONResponse(status_code=400, content={"verified": False, "detail": "Invalid signature"})
    return {"verified": True, "payment_id": payload.razorpay_payment_id}


@app.post("/api/notifications/send")
async def api_send_notifications(payload: NotificationRequest):
    settings = get_settings()
    subject = f"AquaPure Update [{payload.reference_id}]"
    body = (
        f"Hi {payload.recipient_name}, {payload.summary}. "
        f"Reference: {payload.reference_id}."
    )
    if payload.amount_inr:
        body += f" Total: ₹{payload.amount_inr}."

    email_res = (
        await send_emailjs(
            settings,
            to_email=payload.recipient_email,
            to_name=payload.recipient_name,
            subject=subject,
            message=body,
            reference_id=payload.reference_id,
        )
        if payload.recipient_email
        else {"channel": "emailjs", "status": "skipped"}
    )
    sms_res = await send_textbee_sms(settings, payload.recipient_phone, body)
    return {"email": email_res, "sms": sms_res}
