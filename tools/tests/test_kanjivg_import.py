import importlib.util
import tempfile
import unittest
from pathlib import Path


MODULE_PATH = Path(__file__).resolve().parents[1] / "import-language-data.py"
SPEC = importlib.util.spec_from_file_location("language_import", MODULE_PATH)
assert SPEC is not None and SPEC.loader is not None
language_import = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(language_import)


class KanjiVgImportTests(unittest.TestCase):
    def parse(self, filename: str, content: str) -> tuple[str, dict[str, object]]:
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / filename
            path.write_text(content, encoding="utf-8")
            return language_import.parse_kanjivg_svg(path)

    def test_extracts_numbered_strokes_without_preserving_doctype(self) -> None:
        literal, data = self.parse(
            "065e5.svg",
            '''<?xml version="1.0"?>
            <!DOCTYPE svg [<!ENTITY x SYSTEM "file:///private.txt">]>
            <svg xmlns="http://www.w3.org/2000/svg" xmlns:kvg="https://kanjivg.tagaini.net/" viewBox="0 0 109 109">
              <g id="kvg:StrokePaths_065e5">
                <path id="kvg:065e5-s2" kvg:type="㇕a" d="M 2 3 L 4 5" />
                <path id="kvg:065e5-s1" kvg:type="㇑" d="M1 1L2 2" />
              </g><text>labels are not imported</text></svg>''',
        )
        self.assertEqual(literal, "日")
        self.assertEqual(data["strokeCount"], 2)
        self.assertEqual([stroke["order"] for stroke in data["strokes"]], [1, 2])
        self.assertEqual(data["strokes"][1]["type"], "㇕a")

    def test_rejects_unsafe_path_data(self) -> None:
        with self.assertRaises(ValueError):
            self.parse(
                "065e5.svg",
                '<svg viewBox="0 0 109 109"><path id="x-s1" d="M1 2<script>" /></svg>',
            )

    def test_rejects_missing_and_nonsequential_strokes(self) -> None:
        for content in (
            '<svg viewBox="0 0 109 109"></svg>',
            '<svg viewBox="0 0 109 109"><path id="x-s2" d="M1 2L3 4" /></svg>',
        ):
            with self.subTest(content=content), self.assertRaises(ValueError):
                self.parse("065e5.svg", content)


if __name__ == "__main__":
    unittest.main()
