import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from worker import public_error, validate_request


def write_test_png(path: Path) -> None:
    image = Image.new("RGB", (2, 2), "white")
    image.save(path, format="PNG")


class WorkerProtocolTests(unittest.TestCase):
    def test_public_errors_do_not_include_private_paths(self):
        error = FileNotFoundError(r"C:\Users\private\capture.png")
        visible = public_error(error)
        self.assertNotIn("C:\\Users", visible)
        self.assertIn("FileNotFoundError", visible)
        self.assertEqual(
            public_error(ValueError("image size is outside the allowed limit")),
            "image size is outside the allowed limit",
        )

    def test_accepts_only_files_under_private_temp_root(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            image = root / "crop.png"
            write_test_png(image)
            request_id, resolved = validate_request(
                {"version": 1, "id": "capture-1", "imagePath": str(image)}, root
            )
            self.assertEqual(request_id, "capture-1")
            self.assertEqual(resolved, image.resolve())

    def test_rejects_paths_outside_temp_root(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary) / "private"
            root.mkdir()
            outside = Path(temporary) / "outside.png"
            outside.write_bytes(b"PNG")
            with self.assertRaises(ValueError):
                validate_request({"version": 1, "id": "x", "imagePath": str(outside)}, root)

    def test_rejects_unknown_protocol_and_oversized_crop(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            image = root / "crop.png"
            image.write_bytes(b"x" * (8 * 1024 * 1024 + 1))
            with self.assertRaises(ValueError):
                validate_request({"version": 2, "id": "x", "imagePath": str(image)}, root)
            with self.assertRaises(ValueError):
                validate_request({"version": 1, "id": "x", "imagePath": str(image)}, root)


if __name__ == "__main__":
    unittest.main()
