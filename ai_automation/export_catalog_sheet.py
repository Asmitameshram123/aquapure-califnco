"""Export all 54 AquaPure catalog products to products_sheet.csv for Google Sheets & n8n."""

from __future__ import annotations

import csv
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT_DIR / "mobile_app"))

from app.data.catalog import PRODUCTS  # noqa: E402

OUT_CSV = Path(__file__).resolve().parent / "products_sheet.csv"


def export_csv() -> Path:
    fieldnames = ["id", "sku", "name", "category", "short_tagline", "retail_price", "wholesale_price", "warranty", "posted"]
    with OUT_CSV.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        for p in PRODUCTS:
            writer.writerow(
                {
                    "id": p["id"],
                    "sku": p["sku"],
                    "name": p["name"],
                    "category": p["category"],
                    "short_tagline": p["short_tagline"],
                    "retail_price": p["retail_price"],
                    "wholesale_price": p["wholesale_price"],
                    "warranty": p["warranty"],
                    "posted": "NO",
                }
            )
    print(f"Exported {len(PRODUCTS)} products to {OUT_CSV}")
    return OUT_CSV


if __name__ == "__main__":
    export_csv()
