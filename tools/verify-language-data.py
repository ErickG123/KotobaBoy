#!/usr/bin/env python3
"""Check the imported JMdict/KANJIDIC2 SQLite database and known entries."""
from __future__ import annotations

import argparse
import json
import sqlite3
from pathlib import Path

EXPECTED_RELEASE = "3.6.2+20261201004531"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("database", type=Path)
    args = parser.parse_args()
    connection = sqlite3.connect(f"file:{args.database.resolve().as_posix()}?mode=ro", uri=True)
    try:
        metadata = dict(connection.execute("SELECT key, value FROM metadata"))
        if metadata.get("release") != EXPECTED_RELEASE:
            raise ValueError("Unexpected language database release")
        words = connection.execute("SELECT count(*) FROM words").fetchone()[0]
        kanji = connection.execute("SELECT count(*) FROM kanji").fetchone()[0]
        if words < 200_000 or kanji != 13_108:
            raise ValueError(f"Unexpected dataset counts: words={words}, kanji={kanji}")
        cat = connection.execute("SELECT payload FROM kanji WHERE literal=?", ("猫",)).fetchone()
        if cat is None or json.loads(cat[0]).get("literal") != "猫":
            raise ValueError("Known KANJIDIC2 entry 猫 was not found")
        entries = connection.execute(
            "SELECT entry_id FROM word_forms WHERE term=? OR reading=? LIMIT 1", ("猫", "ねこ")
        ).fetchone()
        if entries is None:
            raise ValueError("Known JMdict word 猫/ねこ was not found")
        print(f"Verified release {EXPECTED_RELEASE}: {words} words, {kanji} kanji")
    finally:
        connection.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
