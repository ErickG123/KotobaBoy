#!/usr/bin/env python3
"""Prepare offline third-party notices and pinned mGBA source for the Tauri bundle."""
from __future__ import annotations

import csv
import hashlib
import json
import re
import shutil
import subprocess
import tomllib
import zipfile
from email import message_from_bytes
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "target/third-party-resources"
SPDX = ROOT / "docs/development/licenses/spdx"
LICENSE_NAME = re.compile(r"^(licen[cs]e|copying|notice|copyright)([-_.].*)?$", re.IGNORECASE)
ALIASES = {
    "MIT License": "MIT", "MIT license": "MIT", "ISC License": "ISC",
    "Apache 2.0 License": "Apache-2.0",
}


def normalized(value: str) -> str:
    return re.sub(r"[-_.]+", "-", value).lower()


def package_roots(row: dict[str, str]) -> list[tuple[Path, str]]:
    name, version, ecosystem = row["name"], row["version"], row["ecosystem"]
    if ecosystem == "cargo":
        if row["source"] == "workspace":
            return []
        roots = Path.home() / ".cargo/registry/src"
        return [(path, str(path)) for registry in roots.glob("*")
                if (path := registry / f"{name}-{version}").is_dir()]
    if ecosystem == "npm":
        path = ROOT / "apps/desktop/node_modules" / Path(*name.split("/"))
        return [(path, str(path))] if path.is_dir() else []

    site = ROOT / "services/ocr-worker/.venv/Lib/site-packages"
    match = []
    for metadata in site.glob("*.dist-info/METADATA"):
        message = message_from_bytes(metadata.read_bytes())
        if normalized(message.get("Name", "")) == normalized(name) and message.get("Version") == version:
            dist = metadata.parent
            match.append((dist, str(dist)))
            package = site / re.sub(r"[-.]+", "_", name)
            if package.is_dir():
                match.append((package, str(package)))
            break
    if not match:
        vendored = ROOT / "docs/development/licenses/python" / f"{name}@{version}"
        if vendored.is_dir():
            match.append((vendored, str(vendored)))
    return match


def license_files(roots: list[tuple[Path, str]]) -> list[tuple[Path, Path]]:
    found: dict[str, tuple[Path, Path]] = {}
    for root, _ in roots:
        for path in root.rglob("*"):
            if path.is_file() and LICENSE_NAME.match(path.name):
                try:
                    relative = path.relative_to(root)
                except ValueError:
                    continue
                # Keep each path once; package roots can include both dist-info and module dirs.
                key = f"{root.name}/{relative.as_posix()}"
                found[key] = (path, relative)
    return list(found.values())


def source_archive(destination: Path) -> str:
    mgba = ROOT / "native/dependencies/mgba"
    revision = subprocess.check_output(["git", "-C", str(mgba), "rev-parse", "HEAD"], text=True).strip()
    expected = "26b7884bc25a5933960f3cdcd98bac1ae14d42e2"
    if revision != expected:
        raise RuntimeError(f"mGBA source revision mismatch: expected {expected}, found {revision}")

    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_suffix(".upstream.zip")
    subprocess.run(["git", "-C", str(mgba), "archive", "--format=zip", f"--output={temporary}", revision], check=True)
    shim = ROOT / "native/mgba-shim"
    build_script = ROOT / "scripts/build-mgba.ps1"
    lock = ROOT / "native/mgba.lock.json"
    fixed_time = (1980, 1, 1, 0, 0, 0)
    with zipfile.ZipFile(temporary, "r") as upstream, zipfile.ZipFile(destination, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as output:
        for info in upstream.infolist():
            normalized_info = zipfile.ZipInfo(info.filename, date_time=fixed_time)
            normalized_info.compress_type = zipfile.ZIP_DEFLATED
            normalized_info.external_attr = info.external_attr
            output.writestr(normalized_info, upstream.read(info.filename))
        for path in sorted(shim.rglob("*")):
            if path.is_file():
                info = zipfile.ZipInfo(f"kotobaboy/native/mgba-shim/{path.relative_to(shim).as_posix()}", date_time=fixed_time)
                info.compress_type = zipfile.ZIP_DEFLATED
                output.writestr(info, path.read_bytes())
        info = zipfile.ZipInfo("kotobaboy/scripts/build-mgba.ps1", date_time=fixed_time)
        info.compress_type = zipfile.ZIP_DEFLATED
        output.writestr(info, build_script.read_bytes())
        if lock.is_file():
            info = zipfile.ZipInfo("kotobaboy/native/mgba.lock.json", date_time=fixed_time)
            info.compress_type = zipfile.ZIP_DEFLATED
            output.writestr(info, lock.read_bytes())
        info = zipfile.ZipInfo("SOURCE-REVISION.txt", date_time=fixed_time)
        info.compress_type = zipfile.ZIP_DEFLATED
        output.writestr(info, f"mGBA {revision}\nKotobaBoy shim and build script included under kotobaboy/.\n")
    temporary.unlink()
    return revision


def main() -> None:
    if OUTPUT.exists():
        expected = (ROOT / "target/third-party-resources").resolve()
        if OUTPUT.resolve() != expected or ROOT.resolve() not in OUTPUT.resolve().parents:
            raise RuntimeError(f"Refusing to clear unexpected generated path: {OUTPUT.resolve()}")
        shutil.rmtree(OUTPUT)
    (OUTPUT / "licenses/spdx").mkdir(parents=True)
    (OUTPUT / "licenses/packages").mkdir(parents=True)

    spdx_manifest = json.loads((SPDX / "manifest.json").read_text(encoding="utf-8"))
    for path in SPDX.glob("*.txt"):
        expected_hash = spdx_manifest["licenses"].get(path.stem) or spdx_manifest["exceptions"].get(path.stem)
        if expected_hash and hashlib.sha256(path.read_bytes()).hexdigest() != expected_hash:
            raise RuntimeError(f"SPDX text hash mismatch: {path.name}")
        shutil.copy2(path, OUTPUT / "licenses/spdx" / path.name)
    shutil.copy2(SPDX / "manifest.json", OUTPUT / "licenses/spdx/manifest.json")
    for filename in ("THIRD_PARTY_NOTICES.md", "dependency-inventory.csv"):
        shutil.copy2(ROOT / "docs/development" / filename, OUTPUT / filename)

    records = list(csv.DictReader((ROOT / "docs/development/dependency-inventory.csv").open(encoding="utf-8")))
    notice_rows: list[dict[str, str]] = []
    unresolved: list[str] = []
    for row in records:
        expression = row["license"]
        roots = package_roots(row)
        files = license_files(roots)
        package_dir = Path("licenses/packages") / row["ecosystem"] / f"{row['name']}@{row['version']}"
        copied: list[str] = []
        for path, relative in files:
            target = OUTPUT / package_dir / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(path, target)
            copied.append(target.relative_to(OUTPUT).as_posix())

        aliases = [key for key in ALIASES if key.lower() in expression.lower()]
        license_ids = [license_id for license_id in spdx_manifest["licenses"]
                       if re.search(rf"(?<![A-Za-z0-9.-]){re.escape(license_id)}(?![A-Za-z0-9.-])", expression)]
        remaining = expression
        for alias in aliases:
            remaining = re.sub(re.escape(alias), "", remaining, flags=re.IGNORECASE)
        for license_id in spdx_manifest["licenses"]:
            remaining = re.sub(rf"(?<![A-Za-z0-9.-]){re.escape(license_id)}(?![A-Za-z0-9.-])", "", remaining)
        for exception_id in spdx_manifest["exceptions"]:
            remaining = re.sub(rf"(?<![A-Za-z0-9.-]){re.escape(exception_id)}(?![A-Za-z0-9.-])", "", remaining)
        remaining = re.sub(r"\b(?:AND|OR|WITH)\b|[()/,\s]+", "", remaining, flags=re.IGNORECASE)
        if row["source"] != "workspace" and remaining and not files:
            unresolved.append(f"{row['ecosystem']} {row['name']} {row['version']}: {expression}")
        notice_rows.append({
            "ecosystem": row["ecosystem"], "name": row["name"], "version": row["version"],
            "license": expression, "spdx_texts": ";".join(sorted(set(license_ids + aliases))),
            "package_license_files": ";".join(copied), "source": row["source"],
        })

    mgba_root = ROOT / "native/dependencies/mgba"
    mgba_files = license_files([(mgba_root, str(mgba_root))])
    mgba_copied: list[str] = []
    for path, relative in mgba_files:
        target = OUTPUT / "licenses/packages/mgba-0.10.5" / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(path, target)
        mgba_copied.append(target.relative_to(OUTPUT).as_posix())
    notice_rows.append({
        "ecosystem": "native", "name": "mGBA", "version": "0.10.5+26b7884bc25a5933960f3cdcd98bac1ae14d42e2",
        "license": "MPL-2.0", "spdx_texts": "MPL-2.0",
        "package_license_files": ";".join(mgba_copied), "source": "https://github.com/mgba-emu/mgba",
    })

    notice_path = OUTPUT / "PACKAGE-NOTICES.csv"
    with notice_path.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=("ecosystem", "name", "version", "license", "spdx_texts", "package_license_files", "source"))
        writer.writeheader()
        writer.writerows(notice_rows)

    external_components = [
        {"component": "JMdict and KANJIDIC2 data", "revision": "scriptin/jmdict-simplified 3.6.2+20261201004531",
         "license": "CC-BY-SA-4.0", "bundled": "No; downloaded to the user's data directory",
         "license_text": "licenses/spdx/CC-BY-SA-4.0.txt", "source": "https://www.edrdg.org/edrdg/licence.html"},
        {"component": "Manga OCR model", "revision": "aa6573bd10b0d446cbf622e29c3e084914df9741",
         "license": "Apache-2.0", "bundled": "No; fetched by optional local setup",
         "license_text": "licenses/spdx/Apache-2.0.txt", "source": "https://huggingface.co/kha-white/manga-ocr-base/tree/aa6573bd10b0d446cbf622e29c3e084914df9741"},
    ]
    with (OUTPUT / "EXTERNAL-COMPONENTS.csv").open("w", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=("component", "revision", "license", "bundled", "license_text", "source"))
        writer.writeheader()
        writer.writerows(external_components)

    if unresolved:
        raise RuntimeError("License text/source unresolved for:\n" + "\n".join(unresolved))

    archive = OUTPUT / "source/mGBA-0.10.5-kotobaboy-source.zip"
    revision = source_archive(archive)
    source_hash = hashlib.sha256(archive.read_bytes()).hexdigest()
    (OUTPUT / "SOURCE-AVAILABILITY.md").write_text(
        "# Corresponding mGBA source\n\n"
        f"This installer includes the corresponding mGBA source archive at `source/{archive.name}`.\n"
        f"Upstream revision: `{revision}`. Archive SHA-256: `{source_hash}`.\n\n"
        "The archive contains the upstream tracked source and the KotobaBoy C shim and build script. "
        "Upstream license texts and notices are included in `licenses/packages` and the upstream `res/licenses` tree.\n",
        encoding="utf-8",
    )
    print(f"Prepared notices for {len(records)} locked packages, {len(spdx_manifest['licenses'])} SPDX license texts, and mGBA source {revision}.")


if __name__ == "__main__":
    main()
