"""Generate 192x192 and 512x512 PWA app icons for AquaPure."""

from pathlib import Path
from PIL import Image, ImageDraw

OUT_DIR = Path(__file__).resolve().parents[1] / "static" / "images"


def make_icon(size: int) -> None:
    img = Image.new("RGBA", (size, size), (2, 132, 199, 255))
    draw = ImageDraw.Draw(img)
    # Gradient ocean circle
    for i in range(size // 2, 0, -4):
        t = i / (size / 2)
        col = (int(2 + 12 * (1 - t)), int(132 + 52 * (1 - t)), int(199 + 46 * (1 - t)), 255)
        draw.ellipse([size // 2 - i, size // 2 - i, size // 2 + i, size // 2 + i], fill=col)

    # Stylized water droplet
    cx, cy = size // 2, int(size * 0.56)
    r = int(size * 0.24)
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 255, 255, 255))
    draw.polygon(
        [(cx, int(size * 0.16)), (cx - int(r * 0.94), cy - int(r * 0.22)), (cx + int(r * 0.94), cy - int(r * 0.22))],
        fill=(255, 255, 255, 255),
    )
    # Inner shimmer
    draw.ellipse(
        [cx - int(r * 0.45), cy - int(r * 0.15), cx - int(r * 0.15), cy + int(r * 0.35)],
        fill=(186, 230, 253, 255),
    )
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    img.convert("RGB").save(OUT_DIR / f"icon-{size}.png", "PNG")


if __name__ == "__main__":
    make_icon(192)
    make_icon(512)
    print("Generated PWA icons.")
