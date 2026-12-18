"""Focused B07-A probes against the pinned synthetic runtime_adapter.py.

This is test-only evidence. It imports the exact producer worktree and never opens a
transport, signs a report, or promotes historical data into current authority.
"""
import copy
import os
import sys
import unittest

ROOT = os.environ.get("B07_PRODUCER_ROOT")
if not ROOT:
    raise RuntimeError("B07_PRODUCER_ROOT required")
sys.path.insert(0, ROOT)

from preparation.b06_a.runtime_adapter import project_frozen
from preparation.b06_a.test_runtime_adapter import canonical_context


class B07ARuntimeBindings(unittest.TestCase):
    def projection(self, value):
        _, original, at = canonical_context()
        return project_frozen(value, original=original, now_ms=at + 100)

    def test_a01_historical_and_relabelled_current_are_rejected(self):
        value, _, _ = canonical_context()
        historical = copy.deepcopy(value)
        historical["status"] = "historical"
        with self.assertRaisesRegex(ValueError, "NOT_CURRENT_CONTEXT"):
            self.projection(historical)

        relabelled = copy.deepcopy(value)
        relabelled["display"]["analysis_stage"] = "historical"
        with self.assertRaisesRegex(ValueError, "CONTEXT_REVISION"):
            self.projection(relabelled)

    def test_a02_reconstructed_or_retimestamped_context_cannot_authorize(self):
        value, _, _ = canonical_context()
        reconstructed = copy.deepcopy(value)
        reconstructed["bundle"]["snapshot"]["snapshot_id"] = "reconstructed:snapshot"
        with self.assertRaisesRegex(ValueError, "CONTEXT_MISMATCH|IDENTITY"):
            self.projection(reconstructed)

        restamped = copy.deepcopy(value)
        restamped["publication_issued_utc"] = "2026-12-10T14:29:00+00:00"
        with self.assertRaisesRegex(ValueError, "ORIGINAL_LEASE"):
            self.projection(restamped)

    def test_t09_sidecar_missing_or_inconsistent_coverage_is_rejected(self):
        value, _, _ = canonical_context()
        missing = copy.deepcopy(value)
        del missing["display"]["contextual_levels"]["readiness"]
        with self.assertRaisesRegex(ValueError, "READINESS|COVERAGE"):
            self.projection(missing)

        inconsistent = copy.deepcopy(value)
        inconsistent["display"]["contextual_levels"]["readiness"]["previous_day"]["observed_minutes"] += 1
        with self.assertRaisesRegex(ValueError, "READINESS|COVERAGE"):
            self.projection(inconsistent)


if __name__ == "__main__":
    unittest.main(verbosity=2)
