# Third-party notices

This notice describes third-party material used by the current development build. The lockfile-derived package inventory is in [dependency-inventory.csv](dependency-inventory.csv). Review the license field and upstream license files for each package before redistributing a build. A license identifier is not a substitute for the full license text where a license requires one.

## Components and data

| Component | Pinned version / artifact | License and required handling |
|---|---|---|
| mGBA | 0.10.5, commit `26b7884bc25a5933960f3cdcd98bac1ae14d42e2` | MPL-2.0. Upstream source checkout is in `native/dependencies/mgba` while building; preserve its `LICENSE` and `res/licenses/*` notices. No local upstream patches are listed in the dependency lock. For binary distribution, provide the corresponding source and notices as required by MPL-2.0. |
| KotobaBoy mGBA shim | Workspace source in `native/mgba-shim` | Project source, links to the mGBA C API; it is not a modified copy of upstream mGBA. |
| Lindera and embedded IPADIC package | Lindera 7.0.0 API; resolved dictionary crates in `Cargo.lock` | Lindera crate metadata declares MIT. Review notices shipped with the exact embedded dictionary crate and retain those notices with redistributed binaries. Do not infer the dictionary corpus license solely from the Rust wrapper license. |
| JMdict / KANJIDIC2 | `scriptin/jmdict-simplified` release `3.6.2+20261201004531`; archive hashes in `data/language/manifest.json` | EDRDG terms, CC BY-SA 4.0. Attribute EDRDG and the converter; preserve license and update/source information; share adaptations on compatible terms. The data is downloaded/imported separately and excluded from Git and the installer. [EDRDG license](https://www.edrdg.org/edrdg/licence.html). |
| KanjiVG stroke data | Official `r20260714` main archive; SHA-256 and extracted tree hash in `data/language/manifest.json` | CC BY-SA 3.0. Credit Ulrich Apel, KanjiVG contributors and [KanjiVG](https://kanjivg.tagaini.net/); link the license; identify format changes; share adaptations under the same or compatible license. Downloaded/imported separately and excluded from Git and the installer. [Upstream repository and license](https://github.com/KanjiVG/kanjivg). |
| Manga OCR Python package | `manga-ocr==0.1.16` in `requirements.lock` | Apache-2.0. Keep the upstream license and notices. [Upstream license](https://github.com/kha-white/manga-ocr/blob/master/LICENSE). |
| Manga OCR model and training sources | `kha-white/manga-ocr-base`, revision `aa6573bd10b0d446cbf622e29c3e084914df9741`; weight SHA-256 `c63e0bb5b3ff798c5991de18a8e0956c7ee6d1563aca6729029815eda6f5c2eb` | The pinned model card declares Apache-2.0 and lists Manga109-s. The author's training-project README at commit `c333b5d36e88d539d6b040b4c4cf90ad5ecd4f69` acknowledges Manga109-s and CC-100. Official Manga109-s terms allow commercial use of ML/image-processing results under conditions, prohibit dataset redistribution, and require disclosure when publishing results/models. CC-100 describes Common Crawl text and makes no IP claim on corpus preparation; this does not settle rights in original crawled content. Neither dataset nor model weights are bundled; weights are provisioned separately. Product/output legal review remains open. [Pinned model card](https://huggingface.co/kha-white/manga-ocr-base/tree/aa6573bd10b0d446cbf622e29c3e084914df9741), [pinned author README](https://github.com/kha-white/manga-ocr/blob/c333b5d36e88d539d6b040b4c4cf90ad5ecd4f69/README.md), [Manga109 official terms](https://manga109.github.io/manga109-project-website/en/index.html), [CC-100 source](https://data.statmt.org/cc-100/). |
| Angular / Tauri / Rust dependencies | Exact versions in `apps/desktop/package-lock.json` and `Cargo.lock` | Per-package license expressions and source references are in the CSV inventory. Multiple licenses apply; comply with the selected license terms for each dependency. |
| Python OCR dependencies | Exact versions in `services/ocr-worker/requirements.lock` | The locked inventory records SPDX expressions or the package's declared license. Package license/copyright files are retained where present; legacy BSD declarations use the exact upstream license file. |

## Distribution state

The NSIS package is a **development preview**, not an approved public release. The OCR worker and model are not bundled; users must provision them separately. `npm run package` generates an offline legal bundle and embeds it under the install resource directory `third-party/`. The current bundle contains the 1,126-row package inventory, applicable SPDX license texts, package license/copyright/notice files, and the exact mGBA source plus KotobaBoy shim and build script. `SOURCE-AVAILABILITY.md` identifies the source archive and its SHA-256. The installer is unsigned; the language data and optional OCR model are downloaded separately and are not included.

SPDX texts are taken from the pinned [SPDX License List 3.29.0](https://github.com/spdx/license-list-data/releases/tag/v3.29.0); their local checksums are recorded in `licenses/spdx/manifest.json`. EDRDG data uses CC BY-SA 4.0; its complete text is included with the legal bundle. Review the package-specific notices and applicable obligations before public redistribution.

## Regenerating the inventory

After `npm ci`, Cargo dependency resolution/build, and optional OCR setup, run:

```powershell
python tools/generate-dependency-inventory.py
python tools/fetch-spdx-license-texts.py
python tools/prepare-third-party-bundle.py
```

The inventory generator reads lockfiles and local package metadata without changing dependency versions. The SPDX fetcher uses the pinned SPDX release and stores hashes. The bundle preparation script verifies every applicable package has its declared standard license text or an upstream license file, verifies the pinned mGBA revision, and writes generated files under ignored `target/`.
