"""Versioned, local-only NDJSON worker for Japanese OCR crops."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import Any

from PIL import Image

PROTOCOL_VERSION = 1
MAX_IMAGE_BYTES = 8 * 1024 * 1024
MODEL_REVISION = "aa6573bd10b0d446cbf622e29c3e084914df9741"
SAFE_ERROR_MESSAGES = {
    "unsupported protocol version",
    "request id must be a non-empty string up to 128 characters",
    "imagePath is invalid",
    "image must be a file inside the private OCR temp directory",
    "unsupported image type",
    "image size is outside the allowed limit",
    "image dimensions are outside the allowed limit",
    "KOTOBA_OCR_TEMP_DIR is not configured",
    "local Manga OCR model is not installed",
}


def public_error(error: Exception) -> str:
    message = str(error)
    if message in SAFE_ERROR_MESSAGES:
        return message
    return f"Falha local de OCR ({type(error).__name__})."


def validate_request(value: Any, temp_root: Path) -> tuple[str, Path]:
    if not isinstance(value, dict) or value.get("version") != PROTOCOL_VERSION:
        raise ValueError("unsupported protocol version")
    request_id = value.get("id")
    if not isinstance(request_id, str) or not request_id or len(request_id) > 128:
        raise ValueError("request id must be a non-empty string up to 128 characters")
    raw_path = value.get("imagePath")
    if not isinstance(raw_path, str) or len(raw_path) > 2048:
        raise ValueError("imagePath is invalid")
    root = temp_root.resolve(strict=True)
    image = Path(raw_path).resolve(strict=True)
    if not image.is_file() or os.path.commonpath((str(root), str(image))) != str(root):
        raise ValueError("image must be a file inside the private OCR temp directory")
    if image.suffix.lower() not in {".png", ".jpg", ".jpeg", ".bmp"}:
        raise ValueError("unsupported image type")
    if image.stat().st_size <= 0 or image.stat().st_size > MAX_IMAGE_BYTES:
        raise ValueError("image size is outside the allowed limit")
    with Image.open(image) as decoded:
        if decoded.width <= 0 or decoded.height <= 0 or decoded.width * decoded.height > 16_000_000:
            raise ValueError("image dimensions are outside the allowed limit")
        decoded.verify()
    return request_id, image


def main() -> int:
    if hasattr(sys.stdin, "reconfigure"):
        sys.stdin.reconfigure(encoding="utf-8")
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    temp_dir = os.environ.get("KOTOBA_OCR_TEMP_DIR")
    model_dir = Path(os.environ.get("KOTOBA_MANGA_OCR_MODEL", "data/models/manga-ocr-base")).resolve()
    recognizer = None
    for line in sys.stdin:
        request_id = None
        try:
            request = json.loads(line)
            request_id = request.get("id") if isinstance(request, dict) else None
            if not temp_dir:
                raise RuntimeError("KOTOBA_OCR_TEMP_DIR is not configured")
            request_id, image_path = validate_request(request, Path(temp_dir))
            if not model_dir.is_dir() or not (model_dir / "pytorch_model.bin").is_file():
                raise RuntimeError("local Manga OCR model is not installed")
            if recognizer is None:
                os.environ["HF_HUB_OFFLINE"] = "1"
                os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
                os.environ.setdefault("OMP_NUM_THREADS", "2")
                os.environ.setdefault("MKL_NUM_THREADS", "2")
                import torch

                torch.set_num_threads(2)
                torch.set_num_interop_threads(1)
                from manga_ocr import MangaOcr

                recognizer = MangaOcr(str(model_dir), force_cpu=True)
            text = recognizer(str(image_path))
            result = {"version": PROTOCOL_VERSION, "id": request_id, "ok": True,
                      "text": text, "modelRevision": MODEL_REVISION}
        except Exception as error:  # noqa: BLE001 - per-request failures are returned, worker stays alive.
            safe_error = public_error(error)
            print(f"OCR request failed: {type(error).__name__}", file=sys.stderr, flush=True)
            result = {"version": PROTOCOL_VERSION, "id": request_id, "ok": False,
                      "error": safe_error}
        print(json.dumps(result, ensure_ascii=False, separators=(",", ":")), flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
