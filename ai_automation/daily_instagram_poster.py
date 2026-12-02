"""
Daily AI Instagram Product Poster (Python Automation Pipeline)
--------------------------------------------------------------
Automates posting 1 product daily to Instagram without manual input:
1. Picks the next unposted product from products_sheet.csv
2. Generates an engaging caption + hashtags via Gemini API or Groq API
3. Generates an AI product scene image via Hugging Face Inference API
   (falls back cleanly to studio product render if HF token is absent)
4. Uploads the image to ImgBB or Cloudinary for a public HTTPS URL
5. Publishes to Instagram Business via Meta Graph API (or saves preview in --dry-run)

Usage:
    python daily_instagram_poster.py --dry-run
    python daily_instagram_poster.py
"""

from __future__ import annotations

import argparse
import base64
import csv
import json
import os
import time
from datetime import datetime
from pathlib import Path

import httpx
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
load_dotenv(PROJECT_ROOT / ".env")

SHEET_CSV = BASE_DIR / "products_sheet.csv"
OUTPUT_DIR = BASE_DIR / "output"
LOG_FILE = BASE_DIR / "posted_log.json"


def pick_next_product(csv_path: Path) -> tuple[dict, list[dict]]:
    with csv_path.open("r", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    if not rows:
        raise RuntimeError("products_sheet.csv is empty. Run export_catalog_sheet.py first.")

    for row in rows:
        if row.get("posted", "").strip().upper() != "YES":
            return row, rows

    # Reset cycle once all 54 products are posted
    for row in rows:
        row["posted"] = "NO"
    return rows[0], rows


def save_sheet(csv_path: Path, rows: list[dict]) -> None:
    fieldnames = list(rows[0].keys())
    with csv_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def generate_caption(product: dict) -> tuple[str, str]:
    prompt = (
        "Write an engaging, crisp Instagram product post (70-100 words) for an Indian "
        "water purifier brand named AquaPure. Include 10 relevant hashtags at the end.\n"
        f"Product: {product['name']}\n"
        f"Category: {product['category']}\n"
        f"Highlight: {product['short_tagline']}\n"
        f"Price: ₹{product['retail_price']} | Warranty: {product['warranty']}\n"
        "Include a clear CTA to order via the AquaPure App."
    )

    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    if gemini_key:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={gemini_key}"
        resp = httpx.post(url, json={"contents": [{"parts": [{"text": prompt}]}]}, timeout=25.0)
        if resp.status_code == 200:
            text = resp.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
            return text, "gemini-2.0-flash"

    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    if groq_key:
        resp = httpx.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={"Authorization": f"Bearer {groq_key}"},
            json={
                "model": "llama-3.1-8b-instant",
                "messages": [{"role": "user", "content": prompt}],
                "temperature": 0.7,
            },
            timeout=25.0,
        )
        if resp.status_code == 200:
            text = resp.json()["choices"][0]["message"]["content"].strip()
            return text, "groq-llama-3.1-8b"

    # Zero-key fallback template so dry-run & local verification always succeed
    fallback = (
        f"💧 Upgrade to pure, healthy hydration with the {product['name']}!\n\n"
        f"✨ {product['short_tagline']}\n"
        f"🛡️ {product['warranty']} | Special Price: ₹{product['retail_price']}\n\n"
        "Order directly on the AquaPure App with doorstep installation & live tracking!\n\n"
        "#AquaPure #WaterPurifier #ROWater #CleanDrinkingWater #HealthyHome "
        "#PureWater #KitchenUpgrade #CopperWater #AlkalineWater #IndiaHomes"
    )
    return fallback, "local-template-fallback"


def generate_product_image(product: dict, out_path: Path) -> str:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    hf_token = os.getenv("HF_API_TOKEN", "").strip()
    prompt = (
        f"Clean photorealistic commercial product photography of {product['name']} "
        f"({product['category']}) in a bright modern Indian kitchen with a crystal glass "
        "of pure water beside it, soft natural studio lighting, 4k crisp detail"
    )

    if hf_token:
        models = [
            "https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell",
            "https://router.huggingface.co/hf-inference/models/stabilityai/stable-diffusion-xl-base-1.0",
        ]
        for model_url in models:
            try:
                resp = httpx.post(
                    model_url,
                    headers={"Authorization": f"Bearer {hf_token}"},
                    json={"inputs": prompt},
                    timeout=60.0,
                )
                if resp.status_code == 200 and resp.headers.get("content-type", "").startswith("image/"):
                    out_path.write_bytes(resp.content)
                    return f"huggingface:{model_url.rsplit('/', 1)[-1]}"
            except Exception:
                continue

    # Fallback: copy matching high-res local studio render if HF token is not configured
    studio_src = PROJECT_ROOT / "mobile_app" / "static" / "images" / "products" / f"{product['id']}.png"
    if studio_src.exists():
        out_path.write_bytes(studio_src.read_bytes())
        return "local-studio-render"

    raise RuntimeError("No HF_API_TOKEN configured and studio fallback image missing.")


def upload_public_image(image_path: Path) -> tuple[str, str]:
    imgbb_key = os.getenv("IMGBB_API_KEY", "").strip()
    if imgbb_key:
        b64 = base64.b64encode(image_path.read_bytes()).decode("utf-8")
        resp = httpx.post(
            "https://api.imgbb.com/1/upload",
            data={"key": imgbb_key, "image": b64},
            timeout=30.0,
        )
        if resp.status_code == 200:
            return resp.json()["data"]["url"], "imgbb"

    cloud_name = os.getenv("CLOUDINARY_CLOUD_NAME", "").strip()
    preset = os.getenv("CLOUDINARY_UPLOAD_PRESET", "").strip()
    if cloud_name and preset:
        with image_path.open("rb") as f:
            resp = httpx.post(
                f"https://api.cloudinary.com/v1_1/{cloud_name}/image/upload",
                data={"upload_preset": preset},
                files={"file": f},
                timeout=30.0,
            )
        if resp.status_code == 200:
            return resp.json()["secure_url"], "cloudinary"

    return f"file://{image_path}", "local-only"


def publish_to_instagram(image_url: str, caption: str) -> dict:
    ig_user_id = os.getenv("IG_USER_ID", "").strip()
    access_token = os.getenv("META_ACCESS_TOKEN", "").strip()
    if not (ig_user_id and access_token) or not image_url.startswith("https://"):
        return {"status": "skipped", "reason": "IG_USER_ID / META_ACCESS_TOKEN or public HTTPS image URL not configured."}

    create_resp = httpx.post(
        f"https://graph.facebook.com/v21.0/{ig_user_id}/media",
        params={"image_url": image_url, "caption": caption, "access_token": access_token},
        timeout=25.0,
    )
    if create_resp.status_code != 200:
        return {"status": "error", "stage": "create_container", "detail": create_resp.text}

    creation_id = create_resp.json()["id"]
    time.sleep(8)
    pub_resp = httpx.post(
        f"https://graph.facebook.com/v21.0/{ig_user_id}/media_publish",
        params={"creation_id": creation_id, "access_token": access_token},
        timeout=25.0,
    )
    if pub_resp.status_code != 200:
        return {"status": "error", "stage": "media_publish", "detail": pub_resp.text}
    return {"status": "published", "media_id": pub_resp.json().get("id")}


def append_log(entry: dict) -> None:
    logs = json.loads(LOG_FILE.read_text(encoding="utf-8")) if LOG_FILE.exists() else []
    logs.insert(0, entry)
    LOG_FILE.write_text(json.dumps(logs[:100], indent=2, ensure_ascii=False), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description="Daily AI Instagram Product Poster")
    parser.add_argument("--dry-run", action="store_true", help="Generate caption + image without publishing to Instagram")
    args = parser.parse_args()

    product, all_rows = pick_next_product(SHEET_CSV)
    caption, caption_source = generate_caption(product)

    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    img_path = OUTPUT_DIR / f"{product['id']}_{stamp}.png"
    image_source = generate_product_image(product, img_path)

    if args.dry_run:
        public_url, host_source = f"file://{img_path}", "dry-run"
        ig_result = {"status": "dry_run", "note": "Skipped Meta Graph API publish in --dry-run mode."}
    else:
        public_url, host_source = upload_public_image(img_path)
        ig_result = publish_to_instagram(public_url, caption)
        if ig_result.get("status") == "published":
            product["posted"] = "YES"
            save_sheet(SHEET_CSV, all_rows)

    summary = {
        "timestamp": datetime.now().isoformat(),
        "product_id": product["id"],
        "product_name": product["name"],
        "caption_source": caption_source,
        "image_source": image_source,
        "host_source": host_source,
        "image_path": str(img_path),
        "public_url": public_url,
        "instagram_result": ig_result,
        "caption_preview": caption,
    }
    append_log(summary)
    print(json.dumps(summary, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
