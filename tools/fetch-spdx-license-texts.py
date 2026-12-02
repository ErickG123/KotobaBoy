#!/usr/bin/env python3
"""Fetch the SPDX texts referenced by the locked dependency inventory."""
from __future__ import annotations

import csv
import hashlib
import json
import re
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPDX_VERSION = "v3.29.0"
BASE = f"https://raw.githubusercontent.com/spdx/license-list-data/{SPDX_VERSION}"
OUTPUT = ROOT / "docs/development/licenses/spdx"
ADDITIONAL_LICENSE_IDS = {"CC-BY-SA-4.0"}  # EDRDG language datasets used by the optional importer.


def fetch_json(url: str) -> dict:
    request = urllib.request.Request(url, headers={"User-Agent": "KotobaBoy-license-manifest/1.0"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def fetch_text(url: str) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": "KotobaBoy-license-manifest/1.0"})
    with urllib.request.urlopen(request, timeout=30) as response:
        payload = response.read()
    if not payload.strip():
        raise RuntimeError(f"SPDX returned an empty text file: {url}")
    return payload


def main() -> None:
    licenses = fetch_json(f"{BASE}/json/licenses.json")["licenses"]
    exceptions = fetch_json(f"{BASE}/json/exceptions.json")["exceptions"]
    expressions = [row["license"] for row in csv.DictReader(
        (ROOT / "docs/development/dependency-inventory.csv").open(encoding="utf-8")
    )]

    license_ids = {item["licenseId"] for item in licenses}
    exception_ids = {item["licenseExceptionId"] for item in exceptions}
    found_licenses: set[str] = set()
    found_exceptions: set[str] = set()
    for expression in expressions:
        if len(expression) > 300:
            continue
        found_licenses.update(item for item in license_ids if re.search(rf"(?<![A-Za-z0-9.-]){re.escape(item)}(?![A-Za-z0-9.-])", expression))
        found_exceptions.update(item for item in exception_ids if re.search(rf"(?<![A-Za-z0-9.-]){re.escape(item)}(?![A-Za-z0-9.-])", expression))
    found_licenses.update(ADDITIONAL_LICENSE_IDS & license_ids)

    OUTPUT.mkdir(parents=True, exist_ok=True)
    manifest: dict[str, object] = {"spdxLicenseList": SPDX_VERSION, "licenses": {}, "exceptions": {}}
    for license_id in sorted(found_licenses):
        payload = fetch_text(f"{BASE}/text/{license_id}.txt")
        (OUTPUT / f"{license_id}.txt").write_bytes(payload)
        manifest["licenses"][license_id] = hashlib.sha256(payload).hexdigest()
    for exception_id in sorted(found_exceptions):
        payload = fetch_text(f"{BASE}/text/{exception_id}.txt")
        (OUTPUT / f"{exception_id}.txt").write_bytes(payload)
        manifest["exceptions"][exception_id] = hashlib.sha256(payload).hexdigest()
    (OUTPUT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Fetched {len(found_licenses)} SPDX licenses and {len(found_exceptions)} exceptions from {SPDX_VERSION}.")


if __name__ == "__main__":
    main()
