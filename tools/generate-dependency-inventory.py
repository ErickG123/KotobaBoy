#!/usr/bin/env python3
"""Write a lockfile-derived third-party inventory for review and release packaging."""
from __future__ import annotations

import csv
import email
import json
import re
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def cargo_records() -> list[dict[str, str]]:
    lock = tomllib.loads((ROOT / "Cargo.lock").read_text(encoding="utf-8"))
    registry = Path.home() / ".cargo" / "registry" / "src"
    records = []
    for package in lock["package"]:
        source = package.get("source", "workspace")
        license_id = "workspace"
        if source.startswith("registry+"):
            license_id = "NOT_FOUND_IN_LOCAL_REGISTRY"
            for registry_root in registry.glob("*"):
                manifest = registry_root / f"{package['name']}-{package['version']}" / "Cargo.toml"
                if manifest.is_file():
                    metadata = tomllib.loads(manifest.read_text(encoding="utf-8"))
                    license_id = metadata.get("package", {}).get("license") or "SEE_LICENSE_FILE"
                    break
        records.append({"ecosystem": "cargo", "name": package["name"], "version": package["version"],
                        "license": license_id, "source": source})
    return records


def npm_records() -> list[dict[str, str]]:
    lock = json.loads((ROOT / "apps/desktop/package-lock.json").read_text(encoding="utf-8"))
    records = []
    for path, package in lock.get("packages", {}).items():
        if not path or not package.get("version"):
            continue
        records.append({"ecosystem": "npm", "name": path.removeprefix("node_modules/"),
                        "version": package["version"], "license": str(package.get("license", "NOASSERTION")),
                        "source": str(package.get("resolved", "package-lock.json"))})
    return records


def python_records() -> list[dict[str, str]]:
    requirements = ROOT / "services/ocr-worker/requirements.lock"
    installed_metadata = ROOT / "services/ocr-worker/.venv/Lib/site-packages"
    metadata_by_name: dict[tuple[str, str], str] = {}
    if installed_metadata.is_dir():
        for metadata_file in installed_metadata.glob("*.dist-info/METADATA"):
            message = email.message_from_bytes(metadata_file.read_bytes())
            name = re.sub(r"[-_.]+", "-", message.get("Name", "")).lower()
            version = message.get("Version", "")
            license_id = message.get("License-Expression")
            if not license_id:
                raw_license = message.get("License", "").strip()
                # Legacy Core Metadata sometimes stores the entire license text here.
                # Keep short identifiers; inventory generation must never emit a full
                # license document into the CSV license column.
                if len(raw_license) <= 120 and "\n" not in raw_license:
                    license_id = raw_license
                elif "apache license" in raw_license.lower() and "version 2.0" in raw_license.lower():
                    license_id = "Apache-2.0"
                else:
                    license_id = ""
            if not license_id:
                classifiers = message.get_all("Classifier", [])
                license_classifiers = [value.removeprefix("License :: ") for value in classifiers
                                       if value.startswith("License :: ")]
                classifier_map = {
                    "OSI Approved :: MIT License": "MIT",
                    "OSI Approved :: Apache Software License": "Apache-2.0",
                    "OSI Approved :: BSD License": "BSD",
                    "OSI Approved :: Mozilla Public License 2.0 (MPL 2.0)": "MPL-2.0",
                }
                license_id = next((classifier_map[value] for value in license_classifiers
                                   if value in classifier_map), "SEE_LICENSE_FILE")
            metadata_by_name[(name, version)] = license_id.replace("\n", " ").strip() or "SEE_LICENSE_FILE"
    output = ROOT / "docs/development/dependency-inventory.csv"
    previous: dict[tuple[str, str, str], str] = {}
    if output.is_file():
        with output.open(encoding="utf-8", newline="") as stream:
            previous = {(row["ecosystem"], row["name"], row["version"]): row["license"]
                        for row in csv.DictReader(stream)}
    records = []
    for raw in requirements.read_text(encoding="utf-8-sig").splitlines():
        if not raw or raw.startswith("#"):
            continue
        name, version = raw.split("==", 1)
        normalized = re.sub(r"[-_.]+", "-", name).lower()
        records.append({"ecosystem": "python", "name": name, "version": version,
                        "license": metadata_by_name.get((normalized, version),
                                                         previous.get(("python", name, version), "SEE_PACKAGE_METADATA")),
                        "source": "services/ocr-worker/requirements.lock"})
    return records


def main() -> None:
    output = ROOT / "docs/development/dependency-inventory.csv"
    records = cargo_records() + npm_records() + python_records()
    records.sort(key=lambda row: (row["ecosystem"], row["name"].lower(), row["version"]))
    with output.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=("ecosystem", "name", "version", "license", "source"))
        writer.writeheader()
        writer.writerows(records)
    print(f"Wrote {len(records)} dependency records to {output.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
