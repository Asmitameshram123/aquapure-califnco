"""Pydantic schemas for AquaPure API endpoints."""

from __future__ import annotations

from pydantic import BaseModel, Field


class PaymentOrderRequest(BaseModel):
    amount_inr: int = Field(..., gt=0, description="Order total in INR (rupees)")
    receipt: str = Field(..., min_length=3, max_length=40)
    customer_name: str = ""
    role: str = "customer"


class PaymentVerifyRequest(BaseModel):
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str = ""


class NotificationRequest(BaseModel):
    event_type: str = Field(..., description="order_placed | service_booked | dealer_approved")
    recipient_name: str
    recipient_email: str = ""
    recipient_phone: str = ""
    reference_id: str
    summary: str
    amount_inr: int | None = None
