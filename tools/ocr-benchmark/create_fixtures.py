from __future__ import annotations

import json
import os
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "tests" / "fixtures" / "ocr-generated"
FONT_CANDIDATES = [
    Path(r"C:\Windows\Fonts\meiryo.ttc"),
    Path(r"C:\Windows\Fonts\YuGothM.ttc"),
    Path(r"C:\Windows\Fonts\msgothic.ttc"),
]
CASES = {
    'dialog_kanji': "\u307e\u3060\u5192\u967a\u306f\u7d42\u308f\u3063\u3066\u3044\u306a\u3044\uff01",
    'question_kanji': "\u541b\u306f\u3069\u3053\u3078\u884c\u304f\u306e\uff1f",
    'kana_only': "\u304d\u307f\u306f\u3069\u3053\u3078\u3044\u304f\u306e\uff1f",
    'dakuten': "\u304c\u3063\u3053\u3046\u3078\u884c\u3063\u305f",
    'verb_past': "\u98df\u3079\u306a\u304b\u3063\u305f",
    'pixel_small': "\u307e\u3060\u884c\u304f\uff01",
    'blank': "",
}


def find_font() -> Path:
    configured = Path(os.environ["KOTOBA_JP_FONT"]) if os.environ.get("KOTOBA_JP_FONT") else None
    for candidate in [configured, *FONT_CANDIDATES]:
        if candidate and candidate.is_file():
            return candidate
    raise SystemExit("Japanese font unavailable; set KOTOBA_JP_FONT or install a Japanese system font.")


def main() -> None:
    font_path = find_font()
    OUTPUT.mkdir(parents=True, exist_ok=True)
    rng = random.Random(73921)
    for name, text in CASES.items():
        font = ImageFont.truetype(str(font_path), 12 if name == "pixel_small" else 22)
        image = Image.new("RGB", (400, 64), (226, 232, 220))
        draw = ImageDraw.Draw(image)
        draw.rounded_rectangle((2, 2, 397, 61), radius=7, outline=(70, 95, 79), width=2)
        if text:
            draw.text((12, 15), text, font=font, fill=(24, 43, 35), stroke_width=0)
        if name == "dakuten":
            pixels = image.load()
            for _ in range(450):
                x, y = rng.randrange(image.width), rng.randrange(image.height)
                pixels[x, y] = rng.choice([(145, 174, 148), (238, 226, 175), (62, 92, 72)])
        image.save(OUTPUT / f"{name}.png", optimize=True)
    print(f"Generated {len(CASES)} original OCR fixtures in {OUTPUT}")


if __name__ == "__main__":
    main()
