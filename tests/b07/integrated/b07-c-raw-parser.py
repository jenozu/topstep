"""Focused A06 probe against the pinned producer's actual raw parser."""
import os
import sys
import unittest

ROOT = os.environ.get("B07_PRODUCER_ROOT")
if not ROOT:
    raise RuntimeError("B07_PRODUCER_ROOT required")
sys.path.insert(0, ROOT)

from preparation.b06_a.producer import parse


class B07CRawParser(unittest.TestCase):
    def rejects(self, raw, expected):
        with self.assertRaisesRegex(ValueError, expected):
            parse(raw)

    def test_duplicate_keys_are_rejected_before_object_authority(self):
        self.rejects(b'{"a":1,"a":2}', "DUPLICATE_KEY")

    def test_over_depth_and_over_size_are_rejected(self):
        self.rejects((b"[" * 10) + (b"]" * 10), "DEPTH")
        self.rejects(b"a" * 65537, "SIZE")

    def test_nonfinite_and_noncanonical_raw_values_are_rejected(self):
        self.rejects(b'{"a":NaN}', "NUMBER")
        self.rejects(b'{"a": 1}', "NONCANONICAL_REQUEST")


if __name__ == "__main__":
    unittest.main(verbosity=2)
