from __future__ import annotations

import json
import math
import statistics
import time
from pathlib import Path

from PIL import Image
from manga_ocr import MangaOcr

ROOT = Path(__file__).resolve().parents[2]
MODEL = ROOT / "data" / "models" / "manga-ocr-base"
FIXTURES = ROOT / "tests" / "fixtures" / "ocr-generated"
GROUND_TRUTH = json.loads((Path(__file__).parent / "ground_truth.json").read_text(encoding="utf-8"))


def canonical(text: str) -> str:
    return "".join(text.split()).replace("…", "...")


def edit_distance(left: str, right: str) -> int:
    previous = list(range(len(right) + 1))
    for row, char_left in enumerate(left, 1):
        current = [row]
        for column, char_right in enumerate(right, 1):
            current.append(min(current[-1] + 1, previous[column] + 1,
                               previous[column - 1] + (char_left != char_right)))
        previous = current
    return previous[-1]


def variants(image: Image.Image):
    yield "original", image
    for scale in (2, 4, 6):
        enlarged = image.resize((image.width * scale, image.height * scale), Image.Resampling.NEAREST)
        yield f"nearest_{scale}x", enlarged
    # Match Canvas ImageData and preprocessOcrPixels in the desktop app.
    rgb = image.convert("RGB").tobytes()
    luminance = bytearray(image.width * image.height)
    for pixel_index in range(image.width * image.height):
        offset = pixel_index * 3
        value = math.floor(rgb[offset] * 0.299 + rgb[offset + 1] * 0.587 + rgb[offset + 2] * 0.114 + 0.5)
        luminance[pixel_index] = value
    gray = Image.frombytes("L", image.size, bytes(luminance))
    # JS Math.round is floor(value + 0.5), unlike Python's bankers' rounding.
    gray_contrast = gray.point(lambda pixel: max(0, min(255, math.floor((pixel - 128) * 1.5 + 128 + 0.5))))
    yield "gray_contrast_4x", gray_contrast.resize((image.width * 4, image.height * 4), Image.Resampling.NEAREST)
    app_threshold = gray.point(lambda pixel: 255 if pixel >= 160 else 0)
    yield "threshold_4x", app_threshold.resize((image.width * 4, image.height * 4), Image.Resampling.NEAREST)


def main() -> None:
    import os

    os.environ["HF_HUB_OFFLINE"] = "1"
    ocr = MangaOcr(str(MODEL), force_cpu=True)
    results = []
    for name, truth in GROUND_TRUTH.items():
        image = Image.open(FIXTURES / f"{name}.png").convert("RGB")
        for variant, processed in variants(image):
            start = time.perf_counter()
            recognized = ocr(processed)
            elapsed_ms = (time.perf_counter() - start) * 1000
            expected, actual = canonical(truth), canonical(recognized)
            distance = edit_distance(expected, actual)
            cer = distance / max(1, len(expected))
            results.append({"case": name, "variant": variant, "groundTruth": expected,
                            "text": actual, "editDistance": distance, "cer": cer,
                            "exactMatch": actual == expected, "elapsedMs": round(elapsed_ms, 2)})
            print(f"{name:18} {variant:18} CER={cer:.3f} exact={actual == expected} {elapsed_ms:.0f}ms")
    times = [row["elapsedMs"] for row in results]
    sorted_times = sorted(times)
    percentile = lambda p: sorted_times[min(len(sorted_times) - 1, int((len(sorted_times) - 1) * p))]
    summary = {
        "modelRevision": "aa6573bd10b0d446cbf622e29c3e084914df9741",
        "modelDevice": "CPU",
        "cases": len(GROUND_TRUTH),
        "runs": len(results),
        "exactMatchRate": sum(row["exactMatch"] for row in results) / len(results),
        "meanCer": statistics.mean(row["cer"] for row in results),
        "p50Ms": percentile(0.50),
        "p95Ms": percentile(0.95),
        "preprocessing": "Matches desktop app pixel formulas: nearest-neighbor 2x/4x/6x; grayscale contrast 1.5x centered at 128; grayscale threshold >=160; both filtered modes 4x.",
        "perVariant": {
            variant: {
                "exactTextCases": sum(row["exactMatch"] for row in results if row["variant"] == variant and row["groundTruth"] != ""),
                "textCaseCount": sum(row["groundTruth"] != "" for row in results if row["variant"] == variant),
                "meanTextCer": statistics.mean(row["cer"] for row in results if row["variant"] == variant and row["groundTruth"] != ""),
                "blankFalsePositive": next(row["text"] != "" for row in results if row["variant"] == variant and row["groundTruth"] == ""),
                "p50Ms": sorted(row["elapsedMs"] for row in results if row["variant"] == variant)[3],
                "p95Ms": sorted(row["elapsedMs"] for row in results if row["variant"] == variant)[5],
            }
            for variant in dict.fromkeys(row["variant"] for row in results)
        },
        "results": results,
    }
    output = Path(__file__).parent / "output" / "results.json"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Saved benchmark: {output}")


if __name__ == "__main__":
    main()
