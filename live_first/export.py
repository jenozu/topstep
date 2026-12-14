"""Local-only synthetic projection of canonical Live First snapshots.
No chart or provider access. The upstream validator and topstep_lines are pinned.
"""
import argparse
import json
import re
import sys
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from pathlib import Path
from vendor.live_contracts import validate_snapshot, topstep_lines, utc, ContractError

MAX_BYTES = 2_000_000
SAFE_ID = re.compile(r"[A-Za-z0-9:_./-]{1,160}", re.ASCII)
SAFE_LABEL = re.compile(r"[A-Za-z0-9][A-Za-z0-9 ._:/()+-]{0,99}", re.ASCII)

def require(ok, reason):
    if not ok:
        raise ContractError(reason)

def project(raw, *, contract_id, contract_name, rollover_id, trading_date, now, max_age_seconds):
    s = validate_snapshot(raw, expected_namespace="synthetic", expected_analysis_origin="manual_example")
    i, f = s["instrument"], s["feed"]
    require((i["contract_id"], i["contract_name"], i["rollover_id"]) ==
            (contract_id, contract_name, rollover_id), "exact chart identity mismatch")
    require(now.tzinfo is not None and now.utcoffset() is not None, "aware clock required")
    require(type(max_age_seconds) is int and 0 < max_age_seconds <= 300, "explicit age bound required")
    require(s["session_et"]["trading_date"] == trading_date, "trading date mismatch")
    require(f["connection"] == "connected" and f["freshness"] == "fresh", "feed not fresh")
    require(s["setup_state"] != "NO ANALYSIS", "analysis unavailable")
    bar = s["last_completed_candle"]
    require(bar is not None and f["max_completed_age_seconds"] is not None, "completed bar or freshness bound missing")
    published = utc(s["analysis_at_utc"], "analysis_at")
    as_of = utc(s["as_of_utc"], "as_of")
    received = utc(f["last_received_utc"], "last_received")
    closed = utc(bar["close_utc"], "completed close")
    age_limit = min(max_age_seconds, f["max_completed_age_seconds"])
    require(all(0 <= (now-t).total_seconds() <= age_limit for t in (published, as_of, received, closed)), "stale or future snapshot")
    invalid = {x["id"] for x in (s["preferred_scenario"], s["alternative_scenario"])
               if x is not None and x["state"] in ("INVALIDATED", "NO ANALYSIS")}
    blocked = {d["id"] for d in s["drawings"] if d["scenario_id"] in invalid}
    if s["setup_state"] == "INVALIDATED":
        blocked.update(d["id"] for d in s["drawings"] if d["scenario_id"] is not None)
    lines = [d for d in topstep_lines(s, contract_id, allow_synthetic=True) if d["id"] not in blocked]
    require(len(lines) <= 200, "too many lines")
    for d in lines:
        require(SAFE_ID.fullmatch(d["id"]) and SAFE_LABEL.fullmatch(d["label"]), "unsupported drawing text")
        require(0 < d["price"] <= 1_000_000 and d["price"] * 4 % 1 == 0, "unsupported price")
    for k in ("snapshot_id", "session_id"):
        require(SAFE_ID.fullmatch(s[k]), "unsupported snapshot identity")
    return {"contract_type": s["contract_type"], "schema_version": s["schema_version"],
            "snapshot_id": s["snapshot_id"], "session_id": s["session_id"],
            "sequence": s["sequence"], "revision": s["revision"], "supersedes_id": s["supersedes_id"],
            "symbol": i["symbol"], "contract_id": contract_id, "contract_name": contract_name,
            "rollover_id": rollover_id, "trading_date": trading_date, "source": "synthetic",
            "as_of_utc": s["as_of_utc"], "analysis_at_utc": s["analysis_at_utc"],
            "expires_utc": (min(published, as_of, received, closed) + __import__("datetime").timedelta(seconds=age_limit)).isoformat(),
            "lines": lines}

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("snapshot", type=Path)
    p.add_argument("--contract-id", required=True)
    p.add_argument("--contract-name", required=True)
    p.add_argument("--rollover-id", required=True)
    p.add_argument("--trading-date", required=True)
    p.add_argument("--now", required=True, help="Explicit synthetic fixture clock")
    p.add_argument("--max-age", required=True, type=int)
    p.add_argument("--manual", action="store_true", help="Print label/price list instead of JSON")
    a = p.parse_args()
    try:
        with a.snapshot.open("rb") as f:
            data = f.read(MAX_BYTES+1)
        require(len(data) <= MAX_BYTES, "input too large")
        def pairs(items):
            out = {}
            for k,v in items:
                require(k not in out, "duplicate JSON key")
                out[k] = v
            return out
        raw = json.loads(data, object_pairs_hook=pairs)
        out = project(raw, contract_id=a.contract_id, contract_name=a.contract_name,
                      rollover_id=a.rollover_id, trading_date=a.trading_date,
                      now=utc(a.now,"clock"), max_age_seconds=a.max_age)
        if a.manual:
            print("\n".join(f'ASSISTANT REF {d["label"]}, {d["price"]:.2f}' for d in out["lines"]))
        else:
            print(json.dumps(out, allow_nan=False))
    except (ValueError, TypeError, OSError, OverflowError) as e:
        print("Export rejected: " + str(e), file=sys.stderr)
        return 1
    return 0

if __name__ == "__main__":
    sys.exit(main())
