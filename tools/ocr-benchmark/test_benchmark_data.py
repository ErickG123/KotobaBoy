import ast
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


class BenchmarkDataTests(unittest.TestCase):
    def test_ground_truth_matches_unicode_fixture_cases(self):
        source = ast.parse((ROOT / "tools/ocr-benchmark/create_fixtures.py").read_text(encoding="utf-8"))
        assignment = next(node for node in source.body if isinstance(node, ast.Assign) and any(isinstance(target, ast.Name) and target.id == "CASES" for target in node.targets))
        cases = ast.literal_eval(assignment.value)
        truth = json.loads((ROOT / "tools/ocr-benchmark/ground_truth.json").read_text(encoding="utf-8"))
        self.assertEqual(cases, truth)
        self.assertEqual(len(truth), 7)
        self.assertEqual(ord(truth["dialog_kanji"][0]), 0x307E)
        self.assertEqual(ord(truth["dialog_kanji"][2]), 0x5192)
        self.assertEqual(truth["blank"], "")


if __name__ == "__main__":
    unittest.main()
