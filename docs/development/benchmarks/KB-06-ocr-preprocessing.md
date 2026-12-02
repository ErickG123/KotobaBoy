# KB-06 OCR preprocessing benchmark

Date: 2026-12-02  
Host: Windows x64, Python 3.12.3, CPU inference.  
Model: `kha-white/manga-ocr-base`, revision `aa6573bd10b0d446cbf622e29c3e084914df9741`.  
Command: `$env:KOTOBA_JP_FONT='C:\Windows\Fonts\meiryo.ttc'; services/ocr-worker/.venv/Scripts/python.exe tools/ocr-benchmark/create_fixtures.py; $env:HF_HUB_OFFLINE='1'; services/ocr-worker/.venv/Scripts/python.exe tools/ocr-benchmark/benchmark.py`

Seven deterministic generated images were tested: six text cases (including kanji, kana, dakuten and 12 px pixel text) and one blank image. Each was run once in each of the six modes exposed by the desktop UI. This is a small diagnostic fixture set, not a universal accuracy estimate. Latency is single-run per case/mode after model initialization; the aggregate p50/p95 therefore has only 42 observations and is not a throughput guarantee.

The Python preprocessing matches the desktop pixel operations: nearest-neighbor integer scaling; grayscale with `floor(0.299R + 0.587G + 0.114B + 0.5)`; contrast `floor((gray - 128) * 1.5 + 128 + 0.5)` clamped to 8-bit; threshold white at gray `>=160`. Filtered variants are enlarged 4x. The model runs offline from the local pinned cache.

| UI mode | Exact text cases | Text cases | Mean CER on text cases | Blank false positive | p50 / p95 (ms) |
|---|---:|---:|---:|---|---:|
| Original | 3 | 6 | 0.3125 | Yes | 223.21 / 239.25 |
| Nearest neighbor 2x | 3 | 6 | 0.3667 | Yes | 220.27 / 232.93 |
| Nearest neighbor 4x | 3 | 6 | 0.2667 | Yes | 218.02 / 237.95 |
| Nearest neighbor 6x | 3 | 6 | 0.2667 | Yes | 223.40 / 234.88 |
| Gray + contrast 4x | 3 | 6 | 0.2667 | Yes | 217.07 / 234.07 |
| Threshold 4x | 3 | 6 | 0.2667 | Yes | 218.93 / 226.57 |

All modes exactly recognized the same three of six nonblank cases. The 4x, 6x and filtered modes had a lower mean text CER than original in this fixture set; 2x was worse. Each mode hallucinated text on the blank image, so the UI must keep manual review and must not claim a confidence score. No mode is selected automatically beyond the unchanged original default. A previous benchmark artifact used different contrast/threshold parameters; the current `tools/ocr-benchmark/output/results.json` records the latest app-aligned run and is ignored by Git. Latencies vary between repeats and should be interpreted only as diagnostics.

The fixture generator is deterministic with fixed font and random seed. Repeated hashes and test commands are recorded in report `docs/development/reports/KB-06.md`.
