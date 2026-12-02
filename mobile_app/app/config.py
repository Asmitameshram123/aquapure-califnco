"""Application settings loaded from .env for AquaPure Mobile App."""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(PROJECT_ROOT / ".env")


class Settings:
    APP_NAME: str = os.getenv("APP_NAME", "AquaPure Water Solutions")
    APP_ENV: str = os.getenv("APP_ENV", "development")

    # Firebase public web config
    FIREBASE_API_KEY: str = os.getenv("FIREBASE_API_KEY", "")
    FIREBASE_AUTH_DOMAIN: str = os.getenv("FIREBASE_AUTH_DOMAIN", "")
    FIREBASE_PROJECT_ID: str = os.getenv("FIREBASE_PROJECT_ID", "")
    FIREBASE_STORAGE_BUCKET: str = os.getenv("FIREBASE_STORAGE_BUCKET", "")
    FIREBASE_MESSAGING_SENDER_ID: str = os.getenv("FIREBASE_MESSAGING_SENDER_ID", "")
    FIREBASE_APP_ID: str = os.getenv("FIREBASE_APP_ID", "")
    FIREBASE_VAPID_KEY: str = os.getenv("FIREBASE_VAPID_KEY", "")

    # Razorpay Test Mode
    RAZORPAY_KEY_ID: str = os.getenv("RAZORPAY_KEY_ID", "")
    RAZORPAY_KEY_SECRET: str = os.getenv("RAZORPAY_KEY_SECRET", "")

    # EmailJS
    EMAILJS_SERVICE_ID: str = os.getenv("EMAILJS_SERVICE_ID", "")
    EMAILJS_TEMPLATE_ID: str = os.getenv("EMAILJS_TEMPLATE_ID", "")
    EMAILJS_PUBLIC_KEY: str = os.getenv("EMAILJS_PUBLIC_KEY", "")
    EMAILJS_PRIVATE_KEY: str = os.getenv("EMAILJS_PRIVATE_KEY", "")

    # TextBee SMS
    TEXTBEE_API_KEY: str = os.getenv("TEXTBEE_API_KEY", "")
    TEXTBEE_DEVICE_ID: str = os.getenv("TEXTBEE_DEVICE_ID", "")

    def public_client_config(self) -> dict:
        firebase_ready = bool(self.FIREBASE_API_KEY and self.FIREBASE_PROJECT_ID)
        return {
            "appName": self.APP_NAME,
            "firebaseConfigured": firebase_ready,
            "firebase": {
                "apiKey": self.FIREBASE_API_KEY,
                "authDomain": self.FIREBASE_AUTH_DOMAIN,
                "projectId": self.FIREBASE_PROJECT_ID,
                "storageBucket": self.FIREBASE_STORAGE_BUCKET,
                "messagingSenderId": self.FIREBASE_MESSAGING_SENDER_ID,
                "appId": self.FIREBASE_APP_ID,
            },
            "vapidKey": self.FIREBASE_VAPID_KEY,
            "razorpayKeyId": self.RAZORPAY_KEY_ID,
            "emailjs": {
                "serviceId": self.EMAILJS_SERVICE_ID,
                "templateId": self.EMAILJS_TEMPLATE_ID,
                "publicKey": self.EMAILJS_PUBLIC_KEY,
            },
        }


@lru_cache
def get_settings() -> Settings:
    return Settings()
