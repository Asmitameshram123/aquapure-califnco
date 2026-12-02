"""
Generates clean, studio-lit 600x600 product PNG renders for all 54 catalog items.
Each product variant renders an accurate, high-contrast silhouette matching the
product name (RO tower, copper/dark/silver finish, commercial skid, dispenser,
booster pump, RO membrane, spun filter, TDS meter, faucet, tank, SMPS, etc.).
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT_DIR))

from app.data.catalog import PRODUCTS  # noqa: E402

OUT_DIR = ROOT_DIR / "static" / "images" / "products"
SIZE = 1200  # 2x supersampling -> downsampled to 600x600
FINAL_SIZE = 600


def _load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ]
    for path in candidates:
        if Path(path).exists():
            try:
                return ImageFont.truetype(path, size)
            except OSError:
                pass
    return ImageFont.load_default()


def _studio_backdrop(accent_rgb: tuple[int, int, int]) -> Image.Image:
    img = Image.new("RGBA", (SIZE, SIZE), (245, 249, 253, 255))
    draw = ImageDraw.Draw(img)

    # Subtle radial studio spotlight
    cx, cy = SIZE // 2, int(SIZE * 0.44)
    for r in range(560, 40, -24):
        t = 1.0 - (r / 560.0)
        col = (
            int(241 + 14 * t),
            int(247 + 8 * t),
            int(253 + 2 * t),
            255,
        )
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)

    # Soft studio floor pedestal line
    floor_y = int(SIZE * 0.80)
    draw.rectangle([0, floor_y, SIZE, SIZE], fill=(234, 241, 248, 255))
    draw.line([(0, floor_y), (SIZE, floor_y)], fill=(216, 228, 240, 255), width=3)

    # Subtle colored aura behind product
    aura = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    ad = ImageDraw.Draw(aura)
    ad.ellipse(
        [SIZE // 2 - 330, SIZE // 2 - 340, SIZE // 2 + 330, SIZE // 2 + 280],
        fill=(*accent_rgb, 26),
    )
    aura = aura.filter(ImageFilter.GaussianBlur(70))
    img = Image.alpha_composite(img, aura)
    return img


def _add_floor_shadow(img: Image.Image, width: int = 440, y: int = 965) -> Image.Image:
    shadow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    cx = SIZE // 2
    sd.ellipse([cx - width // 2, y - 34, cx + width // 2, y + 34], fill=(15, 35, 65, 58))
    shadow = shadow.filter(ImageFilter.GaussianBlur(26))
    return Image.alpha_composite(img, shadow)


def _draw_ro_tower(draw: ImageDraw.ImageDraw, body: tuple, trim: tuple, water: tuple, dark_body: bool = False) -> None:
    # Main wall-mount purifier cabinet
    x1, y1, x2, y2 = 340, 170, 860, 940
    # Outer shadow lip
    draw.rounded_rectangle([x1 - 8, y1 - 4, x2 + 8, y2 + 8], radius=68, fill=(205, 218, 232, 255))
    draw.rounded_rectangle([x1, y1, x2, y2], radius=64, fill=body, outline=(190, 206, 222, 255), width=4)

    # Top metallic bevel
    draw.rounded_rectangle([x1 + 18, y1 + 18, x2 - 18, y1 + 118], radius=46, fill=trim)

    # Digital TDS LED circle
    draw.ellipse([545, 218, 655, 328], fill=(15, 23, 42, 255), outline=(226, 232, 240, 255), width=5)
    draw.arc([556, 229, 644, 317], start=130, end=410, fill=(56, 189, 248, 255), width=8)
    f_small = _load_font(30, bold=True)
    draw.text((600, 273), "042", fill=(125, 211, 252, 255), font=f_small, anchor="mm")

    # Translucent water tank window
    wx1, wy1, wx2, wy2 = 390, 360, 810, 790
    draw.rounded_rectangle([wx1, wy1, wx2, wy2], radius=38, fill=(224, 242, 254, 255) if not dark_body else (20, 46, 72, 255), outline=trim, width=5)
    # Water fill level
    draw.rounded_rectangle([wx1 + 8, 495, wx2 - 8, wy2 - 8], radius=30, fill=water)
    # Specular gloss reflection
    draw.rounded_rectangle([wx1 + 26, wy1 + 26, wx1 + 64, wy2 - 36], radius=16, fill=(255, 255, 255, 95))

    # Chrome dispensing tap at bottom center
    draw.rounded_rectangle([568, 825, 632, 875], radius=16, fill=(148, 163, 184, 255))
    draw.rounded_rectangle([585, 865, 615, 932], radius=10, fill=(100, 116, 139, 255))
    draw.rounded_rectangle([545, 922, 655, 955], radius=14, fill=(51, 65, 85, 255))


def _draw_ro_undersink(draw: ImageDraw.ImageDraw) -> None:
    # Compact under-sink unit + white tank + chrome tap
    # Pressurized white tank on right
    draw.rounded_rectangle([635, 390, 910, 920], radius=110, fill=(250, 252, 255, 255), outline=(203, 213, 225, 255), width=5)
    draw.rounded_rectangle([655, 420, 890, 510], radius=55, fill=(226, 232, 240, 255))
    draw.rectangle([755, 345, 790, 400], fill=(37, 99, 235, 255))
    # Main sleek under-sink purifier box on left
    draw.rounded_rectangle([250, 260, 610, 920], radius=44, fill=(255, 255, 255, 255), outline=(186, 200, 216, 255), width=5)
    draw.rounded_rectangle([272, 282, 588, 385], radius=28, fill=(15, 118, 194, 255))
    for idx, cx in enumerate([340, 430, 520]):
        draw.rounded_rectangle([cx - 32, 430, cx + 32, 850], radius=24, fill=(226, 238, 250, 255), outline=(147, 197, 253, 255), width=4)
        draw.rectangle([cx - 20, 455 + idx * 15, cx + 20, 510 + idx * 15], fill=(37, 99, 235, 255))


def _draw_ro_commercial(draw: ImageDraw.ImageDraw) -> None:
    # Steel skid commercial RO frame
    draw.rounded_rectangle([260, 210, 940, 930], radius=24, fill=(238, 242, 246, 255), outline=(100, 116, 139, 255), width=12)
    # 2 Blue jumbo pre-filter bowls
    for bx in (325, 460):
        draw.rounded_rectangle([bx, 420, bx + 110, 860], radius=26, fill=(29, 78, 216, 255), outline=(30, 58, 138, 255), width=4)
        draw.rectangle([bx - 8, 390, bx + 118, 438], fill=(30, 41, 59, 255))
    # 2 Horizontal stainless membrane housings at top
    for my in (250, 340):
        draw.rounded_rectangle([300, my, 900, my + 70], radius=32, fill=(203, 213, 225, 255), outline=(100, 116, 139, 255), width=4)
    # Pressure gauge + rotameters on right
    draw.ellipse([700, 460, 820, 580], fill=(255, 255, 255, 255), outline=(51, 65, 85, 255), width=8)
    draw.line([(760, 520), (796, 488)], fill=(220, 38, 38, 255), width=6)
    for rx in (680, 780):
        draw.rounded_rectangle([rx, 615, rx + 50, 830], radius=12, fill=(224, 242, 254, 255), outline=(56, 189, 248, 255), width=4)


def _draw_ro_gravity(draw: ImageDraw.ImageDraw) -> None:
    # Two-tier transparent gravity purifier
    draw.rounded_rectangle([380, 210, 820, 535], radius=45, fill=(224, 242, 254, 255), outline=(125, 211, 252, 255), width=5)
    draw.rounded_rectangle([380, 535, 820, 895], radius=45, fill=(240, 249, 255, 255), outline=(56, 189, 248, 255), width=6)
    draw.rounded_rectangle([395, 620, 805, 880], radius=34, fill=(147, 213, 250, 255))
    draw.rounded_rectangle([365, 185, 835, 245], radius=24, fill=(14, 116, 144, 255))
    draw.rounded_rectangle([570, 505, 630, 575], radius=18, fill=(255, 255, 255, 255), outline=(14, 116, 144, 255), width=4)
    # Base & tap
    draw.rounded_rectangle([375, 880, 825, 935], radius=20, fill=(15, 23, 42, 255))
    draw.rectangle([585, 795, 615, 845], fill=(30, 41, 59, 255))


def _draw_dispenser(draw: ImageDraw.ImageDraw, body: tuple, accent: tuple, tabletop: bool = False, cooler_ss: bool = False, jar_pump: bool = False) -> None:
    if jar_pump:
        # Rechargeable jar water pump
        draw.rounded_rectangle([470, 480, 730, 890], radius=45, fill=(255, 255, 255, 255), outline=(148, 163, 184, 255), width=5)
        draw.rounded_rectangle([470, 480, 730, 590], radius=40, fill=(15, 23, 42, 255))
        draw.ellipse([560, 505, 640, 565], fill=(56, 189, 248, 255))
        # Curved SS spout
        draw.arc([580, 260, 910, 580], start=200, end=330, fill=(148, 163, 184, 255), width=26)
        return

    if cooler_ss:
        draw.rounded_rectangle([310, 240, 890, 920], radius=28, fill=(212, 220, 229, 255), outline=(100, 116, 139, 255), width=6)
        draw.rounded_rectangle([335, 265, 865, 360], radius=16, fill=(148, 163, 184, 255))
        draw.rounded_rectangle([350, 520, 850, 690], radius=20, fill=(51, 65, 85, 255))
        for tx in (470, 730):
            draw.rounded_rectangle([tx - 24, 540, tx + 24, 615], radius=10, fill=(226, 232, 240, 255))
        return

    top_y = 380 if tabletop else 190
    x1, x2 = 385, 815
    draw.rounded_rectangle([x1, top_y, x2, 925], radius=36, fill=body, outline=(186, 200, 216, 255), width=5)
    # Dispense recess
    rec_top = top_y + 160
    rec_bot = rec_top + 210
    draw.rounded_rectangle([x1 + 38, rec_top, x2 - 38, rec_bot], radius=24, fill=(30, 41, 59, 255))
    # Hot (red), Normal (gray), Cold (blue) taps
    for tx, tcol in [(475, (239, 68, 68, 255)), (600, (148, 163, 184, 255)), (725, (14, 165, 233, 255))]:
        draw.rounded_rectangle([tx - 24, rec_top + 18, tx + 24, rec_top + 82], radius=12, fill=tcol)
    # Top accent strip
    draw.rounded_rectangle([x1 + 24, top_y + 24, x2 - 24, top_y + 110], radius=22, fill=accent)
    if not tabletop:
        # Lower storage/bottle door
        draw.rounded_rectangle([x1 + 28, rec_bot + 40, x2 - 28, 890], radius=22, fill=(241, 245, 249, 255) if body[0] > 100 else (30, 41, 59, 255), outline=(148, 163, 184, 255), width=3)


def _draw_pump(draw: ImageDraw.ImageDraw, primary: tuple, accent: tuple) -> None:
    # Mounting foot
    draw.rounded_rectangle([320, 780, 880, 855], radius=18, fill=(30, 41, 59, 255))
    # Motor cylindrical body
    draw.rounded_rectangle([390, 340, 870, 760], radius=95, fill=primary, outline=(30, 41, 59, 255), width=5)
    # Cooling fins
    for fx in range(620, 830, 34):
        draw.line([(fx, 370), (fx, 730)], fill=accent, width=10)
    # Pump head front chamber
    draw.rounded_rectangle([265, 365, 455, 735], radius=48, fill=(51, 65, 85, 255), outline=(15, 23, 42, 255), width=5)
    draw.ellipse([295, 415, 425, 545], fill=(148, 163, 184, 255))
    draw.ellipse([295, 565, 425, 695], fill=(148, 163, 184, 255))
    # Ports
    draw.rounded_rectangle([325, 290, 395, 375], radius=14, fill=(203, 213, 225, 255))
    draw.rounded_rectangle([195, 515, 275, 585], radius=14, fill=(203, 213, 225, 255))


def _draw_filter(draw: ImageDraw.ImageDraw, variant: str) -> None:
    if variant == "filter_uv":
        # Glass UV-C germicidal lamp
        draw.rounded_rectangle([555, 190, 645, 910], radius=36, fill=(219, 234, 254, 255), outline=(96, 165, 250, 255), width=6)
        draw.rounded_rectangle([545, 180, 655, 250], radius=16, fill=(241, 245, 249, 255), outline=(148, 163, 184, 255), width=4)
        draw.rounded_rectangle([545, 850, 655, 920], radius=16, fill=(241, 245, 249, 255), outline=(148, 163, 184, 255), width=4)
        draw.line([(580, 140), (580, 180)], fill=(234, 179, 8, 255), width=10)
        draw.line([(620, 140), (620, 180)], fill=(234, 179, 8, 255), width=10)
        return

    if variant == "filter_kit":
        # 4 side-by-side cartridges
        cols = [(224, 242, 254, 255), (30, 41, 59, 255), (2, 132, 199, 255), (180, 83, 9, 255)]
        for i, c in enumerate(cols):
            x = 245 + i * 190
            draw.rounded_rectangle([x, 260, x + 145, 870], radius=36, fill=c, outline=(148, 163, 184, 255), width=4)
            draw.rounded_rectangle([x + 15, 220, x + 130, 270], radius=16, fill=(241, 245, 249, 255))
        return

    # Single cartridge silhouette
    fill_map = {
        "filter_spun": ((248, 250, 252, 255), (203, 213, 225, 255)),
        "filter_inline_white": ((255, 255, 255, 255), (14, 165, 233, 255)),
        "filter_carbon": ((30, 41, 59, 255), (100, 116, 139, 255)),
        "filter_membrane": ((3, 105, 161, 255), (56, 189, 248, 255)),
        "filter_copper": ((180, 83, 9, 255), (245, 158, 11, 255)),
    }
    body, band = fill_map.get(variant, ((255, 255, 255, 255), (14, 165, 233, 255)))
    draw.rounded_rectangle([440, 225, 760, 895], radius=55, fill=body, outline=(148, 163, 184, 255), width=5)
    # Top/bottom end caps
    draw.rounded_rectangle([430, 195, 770, 275], radius=24, fill=band)
    draw.rounded_rectangle([430, 845, 770, 925], radius=24, fill=band)
    # Center label band
    draw.rectangle([445, 470, 755, 640], fill=(255, 255, 255, 220))
    f_lbl = _load_font(42, bold=True)
    draw.text((600, 555), "AQUAPURE", fill=(15, 23, 42, 255), font=f_lbl, anchor="mm")


def _draw_spare(draw: ImageDraw.ImageDraw, variant: str) -> None:
    if variant == "spare_tds":
        draw.rounded_rectangle([455, 185, 745, 895], radius=48, fill=(248, 250, 252, 255), outline=(148, 163, 184, 255), width=5)
        draw.rounded_rectangle([490, 245, 710, 420], radius=22, fill=(186, 230, 253, 255), outline=(14, 116, 144, 255), width=5)
        f_num = _load_font(68, bold=True)
        draw.text((600, 330), "042", fill=(15, 23, 42, 255), font=f_num, anchor="mm")
        draw.rounded_rectangle([520, 480, 680, 545], radius=20, fill=(14, 165, 233, 255))
        draw.rounded_rectangle([515, 780, 685, 920], radius=26, fill=(30, 41, 59, 255))
    elif variant == "spare_tank":
        draw.ellipse([320, 240, 880, 880], fill=(248, 250, 252, 255), outline=(148, 163, 184, 255), width=6)
        draw.rectangle([390, 815, 810, 905], fill=(30, 41, 59, 255))
        draw.rectangle([575, 175, 625, 255], fill=(37, 99, 235, 255))
    elif variant == "spare_faucet":
        draw.arc([390, 210, 810, 680], start=180, end=360, fill=(203, 213, 225, 255), width=42)
        draw.line([(411, 445), (411, 860)], fill=(148, 163, 184, 255), width=42)
        draw.rounded_rectangle([350, 825, 520, 900], radius=18, fill=(100, 116, 139, 255))
        draw.line([(490, 770), (630, 770)], fill=(51, 65, 85, 255), width=26)
    elif variant == "spare_smps":
        draw.rounded_rectangle([360, 290, 840, 830], radius=36, fill=(30, 41, 59, 255), outline=(15, 23, 42, 255), width=6)
        draw.rounded_rectangle([420, 355, 780, 485], radius=18, fill=(14, 165, 233, 255))
        f_smps = _load_font(44, bold=True)
        draw.text((600, 420), "24V 2.5A", fill=(255, 255, 255, 255), font=f_smps, anchor="mm")
    elif variant == "spare_tube":
        for r in range(290, 190, -24):
            draw.ellipse([600 - r, 560 - r, 600 + r, 560 + r], outline=(248, 250, 252, 255), width=16)
            draw.ellipse([600 - r, 560 - r, 600 + r, 560 + r], outline=(148, 163, 184, 255), width=3)
    elif variant == "spare_fittings":
        # Grid of crisp blue & white push-fit elbows
        for r in range(2):
            for c in range(2):
                cx = 430 + c * 340
                cy = 400 + r * 320
                draw.rounded_rectangle([cx - 90, cy - 35, cx + 65, cy + 35], radius=22, fill=(255, 255, 255, 255), outline=(148, 163, 184, 255), width=5)
                draw.rounded_rectangle([cx - 35, cy - 35, cx + 35, cy + 120], radius=22, fill=(255, 255, 255, 255), outline=(148, 163, 184, 255), width=5)
                draw.ellipse([cx - 105, cy - 38, cx - 65, cy + 38], fill=(14, 165, 233, 255))
    elif variant == "spare_housing":
        draw.rounded_rectangle([440, 260, 760, 880], radius=48, fill=(224, 242, 254, 255), outline=(56, 189, 248, 255), width=6)
        draw.rounded_rectangle([415, 210, 785, 320], radius=28, fill=(3, 105, 161, 255))
    else:
        # Solenoid valve / switch
        draw.rounded_rectangle([420, 390, 780, 740], radius=32, fill=(30, 41, 59, 255))
        draw.rounded_rectangle([465, 260, 735, 420], radius=22, fill=(234, 179, 8, 255))
        draw.rectangle([330, 535, 430, 605], fill=(148, 163, 184, 255))
        draw.rectangle([770, 535, 870, 605], fill=(148, 163, 184, 255))


def render_product(product: dict) -> Path:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    variant = product.get("variant", "ro_tower_blue")

    accent_map = {
        "Purifiers": (14, 165, 233),
        "Dispensers": (59, 130, 246),
        "Pumps": (37, 99, 235),
        "Filters": (16, 185, 129),
        "Spares": (99, 102, 241),
    }
    accent = accent_map.get(product["category"], (14, 165, 233))
    if "copper" in variant:
        accent = (217, 119, 6)

    img = _studio_backdrop(accent)
    img = _add_floor_shadow(img)
    draw = ImageDraw.Draw(img, "RGBA")

    if variant == "ro_tower_blue":
        _draw_ro_tower(draw, (255, 255, 255, 255), (14, 116, 194, 255), (56, 189, 248, 200))
    elif variant == "ro_tower_copper":
        _draw_ro_tower(draw, (255, 251, 245, 255), (180, 83, 9, 255), (245, 158, 11, 180))
    elif variant == "ro_tower_teal":
        _draw_ro_tower(draw, (248, 252, 252, 255), (13, 148, 136, 255), (45, 212, 191, 190))
    elif variant == "ro_tower_silver":
        _draw_ro_tower(draw, (226, 232, 240, 255), (71, 85, 105, 255), (56, 189, 248, 180))
    elif variant == "ro_tower_dark":
        _draw_ro_tower(draw, (30, 41, 59, 255), (15, 23, 42, 255), (14, 165, 233, 210), dark_body=True)
    elif variant == "ro_undersink":
        _draw_ro_undersink(draw)
    elif variant == "ro_commercial":
        _draw_ro_commercial(draw)
    elif variant == "ro_gravity":
        _draw_ro_gravity(draw)
    elif variant == "disp_floor_white":
        _draw_dispenser(draw, (255, 255, 255, 255), (14, 165, 233, 255))
    elif variant == "disp_floor_silver":
        _draw_dispenser(draw, (203, 213, 225, 255), (51, 65, 85, 255))
    elif variant == "disp_floor_dark":
        _draw_dispenser(draw, (30, 41, 59, 255), (14, 165, 233, 255))
    elif variant == "disp_tabletop":
        _draw_dispenser(draw, (255, 255, 255, 255), (2, 132, 199, 255), tabletop=True)
    elif variant == "disp_cooler_ss":
        _draw_dispenser(draw, (212, 220, 229, 255), (51, 65, 85, 255), cooler_ss=True)
    elif variant == "disp_jar_pump":
        _draw_dispenser(draw, (255, 255, 255, 255), (14, 165, 233, 255), jar_pump=True)
    elif variant == "pump_standard":
        _draw_pump(draw, (30, 41, 59, 255), (71, 85, 105, 255))
    elif variant == "pump_blue":
        _draw_pump(draw, (29, 78, 216, 255), (96, 165, 250, 255))
    elif variant == "pump_heavy":
        _draw_pump(draw, (15, 118, 110, 255), (45, 212, 191, 255))
    elif variant.startswith("filter_"):
        _draw_filter(draw, variant)
    else:
        _draw_spare(draw, variant)

    # Clean top-left SKU stamp and bottom product model pill
    f_sku = _load_font(28, bold=True)
    draw.rounded_rectangle([54, 48, 270, 104], radius=24, fill=(255, 255, 255, 225), outline=(203, 213, 225, 255), width=2)
    draw.text((162, 76), product["sku"], fill=(30, 41, 59, 255), font=f_sku, anchor="mm")

    f_tag = _load_font(28, bold=True)
    label = product["name"].replace("AquaPure ", "")[:30]
    draw.rounded_rectangle([180, 1055, 1020, 1128], radius=34, fill=(15, 23, 42, 230))
    draw.text((600, 1091), label, fill=(248, 250, 252, 255), font=f_tag, anchor="mm")

    out_path = OUT_DIR / f"{product['id']}.png"
    img.resize((FINAL_SIZE, FINAL_SIZE), Image.Resampling.LANCZOS).convert("RGB").save(out_path, "PNG", optimize=True)
    return out_path


def main() -> None:
    count = 0
    for product in PRODUCTS:
        render_product(product)
        count += 1
    print(f"Generated {count} studio product images in {OUT_DIR}")


if __name__ == "__main__":
    main()
