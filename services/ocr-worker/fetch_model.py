from __future__ import annotations

import hashlib
from pathlib import Path

from huggingface_hub import snapshot_download

REPOSITORY = "kha-white/manga-ocr-base"
REVISION = "aa6573bd10b0d446cbf622e29c3e084914df9741"
WEIGHT_SHA256 = "c63e0bb5b3ff798c5991de18a8e0956c7ee6d1563aca6729029815eda6f5c2eb"
ROOT = Path(__file__).resolve().parents[2]
DESTINATION = ROOT / "data" / "models" / "manga-ocr-base"


def main() -> None:
    snapshot_download(
        repo_id=REPOSITORY,
        revision=REVISION,
        local_dir=DESTINATION,
        allow_patterns=["config.json", "preprocessor_config.json", "pytorch_model.bin",
                        "special_tokens_map.json", "tokenizer_config.json", "vocab.txt"],
    )
    weights = DESTINATION / "pytorch_model.bin"
    digest = hashlib.sha256(weights.read_bytes()).hexdigest()
    if weights.stat().st_size != 444_135_475 or digest != WEIGHT_SHA256:
        raise SystemExit(f"Pinned model weight validation failed: size={weights.stat().st_size}, sha256={digest}")
    print(f"Verified {REPOSITORY}@{REVISION}: {weights.stat().st_size} bytes, sha256={digest}")


if __name__ == "__main__":
    main()
