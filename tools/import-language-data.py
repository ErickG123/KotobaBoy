#!/usr/bin/env python3
"""Build a user-local, atomically replaced SQLite index from verified language JSON."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sqlite3
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Iterator, Any

CHUNK = 1024 * 1024
RELEASE = "3.6.2+20261201004531"
KANJIVG_RELEASE = "r20260714"
KANJIVG_ARCHIVE_SHA256 = "b5df6cd2bc249dd49b8041eb99e38ba9f8dc6b9ea57962a80084b4a315d1a7fc"
KANJIVG_TREE_SHA256 = "d724fbaceda45291adbff34cd170427d0087035bb3c0245c0c4f91a50ee9b5e6"
KANJIVG_FILE_COUNT = 6703


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for block in iter(lambda: source.read(CHUNK), b""):
            digest.update(block)
    return digest.hexdigest()


def json_array(path: Path, key: str) -> Iterator[dict[str, Any]]:
    decoder = json.JSONDecoder()
    marker = re.compile(r'"' + re.escape(key) + r'"\s*:\s*\[')
    buffer = ""
    position = 0
    started = False
    eof = False
    with path.open("r", encoding="utf-8") as source:
        while True:
            if not started:
                match = marker.search(buffer)
                if match:
                    buffer = buffer[match.end():]
                    position = 0
                    started = True
                elif eof:
                    raise ValueError(f"Missing JSON array: {key}")
                else:
                    block = source.read(CHUNK)
                    eof = not block
                    buffer += block
                    if len(buffer) > CHUNK * 4 and not match:
                        buffer = buffer[-CHUNK:]
                    continue

            while position < len(buffer) and (buffer[position].isspace() or buffer[position] == ","):
                position += 1
            if position < len(buffer) and buffer[position] == "]":
                return
            if position >= len(buffer) and eof:
                raise ValueError(f"Unexpected end of JSON array: {key}")
            try:
                item, end = decoder.raw_decode(buffer, position)
            except json.JSONDecodeError:
                if eof:
                    raise
                block = source.read(CHUNK)
                eof = not block
                buffer += block
                continue
            if not isinstance(item, dict):
                raise ValueError(f"Non-object item in {key}")
            yield item
            position = end
            if position > CHUNK:
                buffer = buffer[position:]
                position = 0


def verify_manifest(source: Path) -> dict[str, Any]:
    manifest = json.loads((source / "manifest.json").read_text(encoding="utf-8-sig"))
    if manifest.get("release") != RELEASE:
        raise ValueError("Language source release does not match the pinned importer")
    for filename, expected in (("jmdict-all.json", "356af617ab9ee1404befffb2263e260dbc3c8b9a56f31983ae9ab123aa130649"),
                               ("kanjidic2-all.json", "d90987e77140692dd21c2e69cf155c8a998f94aaa12da6dffb2c9ee1f9ec15ae")):
        path = source / filename
        if not path.is_file() or sha256(path) != manifest["files"][filename]["sha256"]:
            raise ValueError(f"Extracted data failed manifest hash verification: {filename}")
        if manifest["files"][filename]["archiveSha256"] != expected:
            raise ValueError(f"Manifest archive pin mismatch: {filename}")
    strokes = manifest.get("files", {}).get("kanjivg-main")
    if strokes is not None:
        directory = source / "kanjivg-main"
        all_files = list(directory.iterdir())
        svg_files = sorted(path for path in all_files if path.is_file() and re.fullmatch(r"[0-9a-f]{5,6}\.svg", path.name))
        if strokes.get("release") != KANJIVG_RELEASE or strokes.get("archiveSha256") != KANJIVG_ARCHIVE_SHA256:
            raise ValueError("KanjiVG pin mismatch")
        if len(svg_files) != KANJIVG_FILE_COUNT or len(svg_files) != strokes.get("fileCount") or len(all_files) != len(svg_files):
            raise ValueError("KanjiVG file count does not match its manifest")
        tree = "".join(f"{path.name}:{sha256(path)}\n" for path in svg_files).encode("utf-8")
        tree_hash = hashlib.sha256(tree).hexdigest()
        if tree_hash != KANJIVG_TREE_SHA256 or tree_hash != strokes.get("treeSha256"):
            raise ValueError("KanjiVG extracted data failed tree hash verification")
    elif (source / "kanjivg-main").exists():
        raise ValueError("KanjiVG directory exists without a verified manifest record")
    return manifest


def parse_kanjivg_svg(path: Path) -> tuple[str, dict[str, Any]]:
    raw = path.read_bytes()
    if len(raw) > 262_144:
        raise ValueError(f"Oversized KanjiVG SVG: {path.name}")
    svg_start = raw.find(b"<svg")
    if svg_start < 0:
        raise ValueError(f"Missing SVG root: {path.name}")
    # Discard the upstream XML declaration/comment/DOCTYPE; only parse the SVG tree.
    try:
        root = ET.fromstring(raw[svg_start:])
    except ET.ParseError as error:
        raise ValueError(f"Malformed KanjiVG SVG: {path.name}") from error
    if root.tag.rsplit("}", 1)[-1] != "svg":
        raise ValueError(f"Unexpected SVG root: {path.name}")
    view_box = root.attrib.get("viewBox", "")
    view_values = view_box.split()
    if len(view_values) != 4 or any(not re.fullmatch(r"-?\d+(?:\.\d+)?", value) for value in view_values):
        raise ValueError(f"Invalid KanjiVG viewBox: {path.name}")
    _, _, width, height = (float(value) for value in view_values)
    if width <= 0 or height <= 0:
        raise ValueError(f"Invalid KanjiVG dimensions: {path.name}")
    strokes: list[dict[str, Any]] = []
    for element in root.iter():
        if element.tag.rsplit("}", 1)[-1] != "path":
            continue
        identifier = element.attrib.get("id", "")
        match = re.search(r"-s(\d+)$", identifier)
        path_data = element.attrib.get("d", "")
        if not match or not path_data or len(path_data) > 8192:
            continue
        if not re.fullmatch(r"[0-9eE+.,\-\sMmLlHhVvCcSsQqTtAaZz]+", path_data):
            raise ValueError(f"Unsafe KanjiVG path data: {path.name}")
        strokes.append({
            "order": int(match.group(1)),
            "path": path_data,
            "type": element.attrib.get("{https://kanjivg.tagaini.net/}type", ""),
        })
    strokes.sort(key=lambda stroke: stroke["order"])
    orders = [stroke["order"] for stroke in strokes]
    if not strokes or len(strokes) > 64 or orders != list(range(1, len(strokes) + 1)):
        raise ValueError(f"Invalid KanjiVG stroke sequence: {path.name}")
    literal = chr(int(path.stem, 16))
    return literal, {
        "literal": literal,
        "viewBox": [float(value) for value in view_values],
        "strokeCount": len(strokes),
        "strokes": strokes,
        "datasetRelease": KANJIVG_RELEASE,
    }


def build(source: Path, target: Path) -> tuple[int, int, int]:
    manifest = verify_manifest(source)
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(prefix=target.name + ".", suffix=".tmp", dir=target.parent)
    os.close(fd)
    temp = Path(temp_name)
    try:
        db = sqlite3.connect(temp)
        try:
            db.execute("PRAGMA foreign_keys=ON")
            db.execute("PRAGMA journal_mode=DELETE")
            db.execute("PRAGMA synchronous=FULL")
            db.executescript("""
                CREATE TABLE metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
                CREATE TABLE words (entry_id TEXT PRIMARY KEY, payload TEXT NOT NULL);
                CREATE TABLE word_forms (term TEXT NOT NULL, reading TEXT, entry_id TEXT NOT NULL REFERENCES words(entry_id), kind TEXT NOT NULL, PRIMARY KEY(term, entry_id, kind));
                CREATE INDEX word_forms_term_idx ON word_forms(term);
                CREATE INDEX word_forms_reading_idx ON word_forms(reading);
                CREATE TABLE kanji (literal TEXT PRIMARY KEY, meanings TEXT NOT NULL, readings TEXT NOT NULL, grade INTEGER, strokes INTEGER, jlpt_level INTEGER, payload TEXT NOT NULL);
                CREATE TABLE kanji_strokes (literal TEXT PRIMARY KEY, payload TEXT NOT NULL, source_release TEXT NOT NULL);
            """)
            word_count = 0
            with db:
                db.executemany("INSERT INTO metadata(key,value) VALUES (?,?)", [
                    ("release", RELEASE), ("source", "scriptin/jmdict-simplified + EDRDG"),
                    ("license", "EDRDG License / CC BY-SA 4.0"), ("manifest", json.dumps(manifest, ensure_ascii=False)),
                ])
                for word in json_array(source / "jmdict-all.json", "words"):
                    entry_id = str(word["id"])
                    payload = json.dumps(word, ensure_ascii=False, separators=(",", ":"))
                    db.execute("INSERT INTO words(entry_id,payload) VALUES (?,?)", (entry_id, payload))
                    forms: list[tuple[str, str | None, str, str]] = []
                    for item in word.get("kanji", []):
                        term = item.get("text")
                        if term:
                            forms.append((term, None, entry_id, "kanji"))
                    kana = [item.get("text") for item in word.get("kana", []) if item.get("text")]
                    for term in kana:
                        forms.append((term, term, entry_id, "kana"))
                    for term in {v[0] for v in forms}:
                        db.executemany("INSERT OR IGNORE INTO word_forms(term,reading,entry_id,kind) VALUES (?,?,?,?)", [f for f in forms if f[0] == term])
                    word_count += 1
                kanji_count = 0
                for item in json_array(source / "kanjidic2-all.json", "characters"):
                    rm = item.get("readingMeaning") or {}
                    meanings: list[dict[str, str]] = []
                    readings: list[dict[str, str]] = []
                    for group in rm.get("groups", []):
                        readings.extend(group.get("readings", []))
                        meanings.extend(group.get("meanings", []))
                    misc = item.get("misc", {})
                    db.execute("INSERT INTO kanji(literal,meanings,readings,grade,strokes,jlpt_level,payload) VALUES (?,?,?,?,?,?,?)", (
                        item["literal"], json.dumps(meanings, ensure_ascii=False), json.dumps(readings, ensure_ascii=False),
                        misc.get("grade"), (misc.get("strokeCounts") or [None])[0], misc.get("jlptLevel"),
                        json.dumps(item, ensure_ascii=False, separators=(",", ":")),
                    ))
                    kanji_count += 1
                stroke_count = 0
                if (source / "kanjivg-main").is_dir():
                    for svg_path in sorted((source / "kanjivg-main").glob("*.svg")):
                        literal, stroke_data = parse_kanjivg_svg(svg_path)
                        db.execute(
                            "INSERT INTO kanji_strokes(literal,payload,source_release) VALUES (?,?,?)",
                            (literal, json.dumps(stroke_data, ensure_ascii=False, separators=(",", ":")), KANJIVG_RELEASE),
                        )
                        stroke_count += 1
            if word_count < 200_000 or kanji_count != 13_108:
                raise ValueError(f"Unexpected imported record counts: words={word_count}, kanji={kanji_count}")
            db.execute("PRAGMA optimize")
        finally:
            db.close()
        os.replace(temp, target)
        return word_count, kanji_count, stroke_count
    except Exception:
        temp.unlink(missing_ok=True)
        raise


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", type=Path, default=Path("data/language"))
    parser.add_argument("--output", type=Path, default=Path.home() / "AppData/Roaming/com.kotobaboy.desktop/language-data.sqlite3")
    args = parser.parse_args()
    words, kanji, strokes = build(args.source.resolve(), args.output.resolve())
    print(f"Imported pinned {RELEASE}: {words} words, {kanji} kanji, {strokes} stroke references -> {args.output.resolve()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
