"""P04 offline contextual projection. No I/O, live activation, or strategy calculation.

The additional publication clock fields are a proposed B06 wire seam, NOT fields
currently exposed by PR40. Only synthetic and provider-shaped mock fixtures enter.
"""
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from copy import deepcopy
import re

from .contracts_pr39 import (validate_snapshot, validate_feed, validate_drawing,
    level, stable_drawing_id, utc, require, object_fields, digest, source_namespace)

PAIRS = {"previous_day": ("pdh", "pdl"), "london": ("london_high", "london_low"),
         "overnight": ("overnight_high", "overnight_low"), "premarket": ("pmh", "pml")}
CATS = {"previous_day": "prior-day", "london": "london", "overnight": "overnight",
        "premarket": "premarket"}
COLORS = {"prior-day": "#d4af37", "london": "#9b59b6", "overnight": "#7f8c8d",
          "premarket": "#3498db", "support": "#27ae60", "resistance": "#e74c3c",
          "liquidity": "#d4af37"}
DRAWABLE = {"active", "final", "developing", "untouched", "approached", "mitigated"}
ALIASES = {"pdh","pdl","pmh","pml","loh","lol","onh","onl","london_high",
           "london_low","overnight_high","overnight_low"}
LABEL = re.compile(r"[A-Za-z0-9][A-Za-z0-9 ._:/()+-]{0,59}", re.ASCII)
ID = re.compile(r"[A-Za-z0-9_.:/-]{1,160}", re.ASCII)

def check(ok, message):
    require(ok, "p04", message)

def time(value):
    return utc(value, "p04.clock")

def ms(t):
    # Never round a sub-millisecond expiration upward.
    epoch = t - datetime(1970, 1, 1, tzinfo=timezone.utc)
    return (epoch.days * 86400 + epoch.seconds) * 1000 + epoch.microseconds // 1000

def _project(raw, *, expected_instrument, now):
    """Validate one detached current envelope; output an in-memory mock-only plan."""
    object_fields(raw, ("source", "envelope", "publication"), "p04.input")
    check(raw["source"] == "synthetic-runtime-fixture", "offline fixture required")
    e, p = raw["envelope"], raw["publication"]
    check(isinstance(e, dict) and e.get("mode") in ("synthetic", "mock")
          and e.get("status") == "current", "current offline runtime required")
    object_fields(p, ("issued_at_utc", "lease_expires_utc", "response_at_utc",
                      "response_expires_utc"), "p04.publication")
    check(now.tzinfo is not None and now.utcoffset() == timedelta(0), "UTC clock required")
    issued, lease, response, response_end = (time(p[k]) for k in
        ("issued_at_utc", "lease_expires_utc", "response_at_utc", "response_expires_utc"))
    provider_end = time(e.get("provider_expires_utc"))
    check(issued <= response <= now < min(lease, response_end, provider_end),
          "expired or future publication")
    check(response_end <= lease and response_end <= provider_end, "response extends original deadline")
    s = validate_snapshot(e["bundle"]["snapshot"], expected_analysis_origin="engine_recorded")
    inst = s["instrument"]
    check(inst == expected_instrument and re.fullmatch(r"MNQ[HMUZ]\d{2}", inst["contract_name"]),
          "exact quarterly identity mismatch")
    check((e["mode"] == "synthetic" and inst["data_source"] == "synthetic") or
          (e["mode"] == "mock" and inst["data_source"] in ("projectx_history", "projectx_live")
           and inst["metadata_verified"] is True), "fixture namespace mismatch")
    if e['mode'] == 'mock':
        check(inst['contract_id'] == 'CON.F.US.MNQ.'+inst['contract_name'][3:], 'provider ID/name mismatch')
    cutoff, analysis = time(s["as_of_utc"]), time(s["analysis_at_utc"])
    check(cutoff <= analysis <= issued, "publication precedes analysis")
    check(all(ID.fullmatch(s[k]) for k in ("session_id", "snapshot_id")), "unsupported identity")
    c = e["display"]["contextual_levels"]
    object_fields(c, ("version", "snapshot_id", "session_id", "instrument", "as_of_utc",
        "trading_date", "previous_rth_date", "market_feed", "last_completed_utc",
        "fresh", "readiness", "entries", "structural_unavailable"), "p04.sidecar")
    check(type(c["version"]) is int and c["version"] == 1 and c["fresh"] is True,
          "unsupported or stale context")
    check(all(c[k] == s[k] for k in ("snapshot_id", "session_id", "instrument", "as_of_utc"))
          and c["trading_date"] == s["session_et"]["trading_date"], "sidecar snapshot mismatch")
    f = validate_feed(c["market_feed"], c["as_of_utc"])
    check(f == e["display"]["provider_feed"] and f["connection"] == "connected"
          and f["freshness"] == "fresh", "provider observation not fresh")
    b = s["last_completed_candle"]
    check(b is not None and c["last_completed_utc"] == b["close_utc"], "completed bar mismatch")
    close, received = time(b["close_utc"]), time(f["last_received_utc"])
    bound = f["max_completed_age_seconds"]
    check(type(bound) in (int, float) and 0 < bound and bound == s["feed"]["max_completed_age_seconds"]
          and f["completed_age_seconds"] == (cutoff-close).total_seconds()
          and close <= time(b["received_at_utc"]) <= received <= cutoff
          and f["completed_age_seconds"] <= bound, "invalid completed age or receipt")
    completed_end = close + timedelta(seconds=bound)
    expires = min(lease, provider_end, response_end, completed_end)
    check(now < expires and ms(now) < ms(expires), "expired completed candle or lease")
    object_fields(c["readiness"], tuple(PAIRS), "p04.readiness")
    day = date.fromisoformat(c['trading_date'])
    prior = date.fromisoformat(c['previous_rth_date'])
    check(prior < day and prior.weekday() < 5 and day.weekday() < 5, 'invalid session dates')
    et = ZoneInfo('America/New_York')
    def boundary(d, hhmm):
        return datetime.fromisoformat(d.isoformat()+'T'+hhmm).replace(tzinfo=et)
    # Approved fixed-ET windows from PR38; no holiday or omission inference.
    windows = {'previous_day': (boundary(prior,'09:30'),boundary(prior,'16:00')),
               'london': (boundary(day,'02:00'),boundary(day,'05:00')),
               'overnight': (boundary(day-timedelta(days=1),'18:00'),boundary(day,'09:30')),
               'premarket': (boundary(day,'04:00'),boundary(day,'09:30'))}
    reports, unavailable = {}, []
    for key, pair in PAIRS.items():
        r = c["readiness"][key]
        object_fields(r, ("start_utc", "end_utc", "status", "reason", "expected_minutes",
            "observed_minutes", "missing_minutes", "first_missing_utc", "known_at_utc"), "p04.window")
        start, end = time(r["start_utc"]), time(r["end_utc"])
        check((start,end) == windows[key] and r["status"] in ("final", "developing", "unavailable"), "invalid window")
        n, seen, missing = (r[k] for k in ("expected_minutes","observed_minutes","missing_minutes"))
        check(all(type(x) is int and x >= 0 for x in (n,seen,missing)) and seen+missing == n,
              "window coverage inconsistent")
        if missing:
            check(r['first_missing_utc'] is not None and start <= time(r['first_missing_utc']) < min(end,cutoff), 'invalid first missing minute')
        else:
            check(r['first_missing_utc'] is None, 'unexpected missing timestamp')
        stop = min(end,cutoff.replace(second=0,microsecond=0))
        count = max(0,int((stop-start).total_seconds()//60))
        check(n in (0,count), 'unexpected coverage count')
        if r["status"] == "unavailable":
            check(isinstance(r["reason"],str) and r["reason"] and r["known_at_utc"] is None,
                  "unavailable window reason required")
            unavailable.append(CATS[key])
        else:
            check(n > 0 and missing == 0 and r["first_missing_utc"] is None and r["reason"] is None
                  and stop <= time(r["known_at_utc"]) <= cutoff
                  and (key != 'previous_day' or time(r['known_at_utc']) >= windows['overnight'][0])
                  and (r["status"] == "final") == (cutoff >= end)
                  and n == int((min(end,cutoff)-start).total_seconds()//60),
                  "incomplete or inconsistent ready window")
        reports[key] = r
    reasons = c["structural_unavailable"]
    check(isinstance(reasons,dict) and set(reasons) <= {"structural","support_resistance","liquidity"}
          and all(isinstance(x,str) and x for x in reasons.values()), "invalid structural availability")
    check('structural' not in reasons or len(reasons)==1, 'ambiguous structural availability')
    if "structural" in reasons or "support_resistance" in reasons:
        unavailable.extend(("support","resistance"))
    if "structural" in reasons or "liquidity" in reasons:
        unavailable.append("liquidity")
    check(isinstance(c["entries"],list) and len(c["entries"]) <= 100, "invalid contextual entries")
    ids, pairs, lines, zones, states = set(), {}, [], [], {}
    structural_ids = {'support_resistance':set(), 'liquidity':set()}
    for item in c["entries"]:
        object_fields(item, ("category","level","drawing"), "p04.entry")
        category, l, d = item["category"], item["level"], item["drawing"]
        level(l, inst, c["as_of_utc"], "p04.level")
        validate_drawing(d, inst, c["as_of_utc"])
        check(d["status"] == "active" and d["scenario_id"] is None and l["status"] in DRAWABLE
              and all(d[k] == l[k] for k in ("label","zone","timeframe","source","available_at_utc"))
              and d["id"] == stable_drawing_id(inst,s["session_id"],l["id"],d["type"])
              and d["id"] not in ids, "drawing mismatch, inactive or duplicate")
        ids.add(d["id"])
        if category == "levels":
            key = next((k for k,pair in PAIRS.items() if l["label"] in pair), None)
            check(key is not None and l["id"] == "session:"+l["label"] and l["kind"] == "session_level"
                  and l["timeframe"] == "session" and l["source"] == "independent.sessions."+key
                  and reports[key]["status"] in ("final","developing")
                  and l["status"] == reports[key]["status"]
                  and l["available_at_utc"] == reports[key]["known_at_utc"]
                  and d["type"] == "horizontal_line" and l["label"] not in pairs,
                  "session pair mismatch")
            pairs[l["label"]] = l["zone"]["lower"]
            cat = CATS[key]
        else:
            check(category in ("support_resistance","liquidity") and "structural" not in reasons
                  and category not in reasons and s["feed"]["freshness"] == "fresh"
                  and l in (s[category] or []) and d in s["drawings"]
                  and l["kind"] == category, "structural selection not canonical")
            if category == "liquidity":
                check(not (l["source"] == "legacy.liquidity_registry" and l["label"] in ALIASES), "duplicate session alias")
                cat = "liquidity"
            else:
                check(l["label"] in ("support","resistance"), "unknown structural side")
                cat = l["label"]
        if category in structural_ids:
            structural_ids[category].add(d['id'])
        if d["type"] == "zone":
            check(l["zone"]["lower"] < l["zone"]["upper"], "degenerate zone")
            zones.append(d["id"])
            continue
        price = d["zone"]["lower"]
        check(0 < price <= 1000000 and price*4 % 1 == 0 and LABEL.fullmatch(l["label"]),
              "unsupported line price or label")
        states[d['id']] = l['status']
        lines.append(dict(id=d["id"],category=cat,label=l["label"] + (" developing" if l["status"]=="developing" else ""),
                          price=price,color=COLORS[cat],width=2,style=2 if l["status"]=="developing" else 0))
        check(LABEL.fullmatch(lines[-1]["label"]), "unsupported lifecycle label")
    for key,(hi,lo) in PAIRS.items():
        ready = reports[key]["status"] != "unavailable"
        check((hi in pairs) == ready and (lo in pairs) == ready
              and (not ready or pairs[hi] >= pairs[lo]), "missing, extra or inverted pair")
    # PR40's explicit selection consists of active canonical context drawings,
    # not every raw structural object and not an independently ranked subset.
    active = {d['id'] for d in s['drawings'] if d['status']=='active' and d['scenario_id'] is None}
    for cat, actual in structural_ids.items():
        if 'structural' in reasons or cat in reasons:
            check(not actual, 'unavailable structural category has entries')
            continue
        check(s['feed']['freshness']=='fresh' and isinstance(s[cat],list), 'missing explicit structural availability')
        selected = {stable_drawing_id(inst,s['session_id'],l['id'],
            'horizontal_line' if l['zone']['lower']==l['zone']['upper'] else 'zone')
            for l in s[cat] if l['status'] in DRAWABLE and not (cat=='liquidity' and
                l['source']=='legacy.liquidity_registry' and l['label'] in ALIASES)} & active
        check(actual==selected, 'structural selection inconsistent with canonical snapshot')
    # Same snapshot duplicate may not extend any original deadline. Response
    # timestamps are not part of the drawing digest; original lease is.
    meta = dict(snapshot_id=s["snapshot_id"],session_id=s["session_id"],
        contract_id=inst["contract_id"],contract=inst["contract_name"],symbol=inst['symbol'],
        namespace=source_namespace(inst),data_source=inst['data_source'],metadata_verified=inst['metadata_verified'],
        rollover_id=inst["rollover_id"],trading_date=c["trading_date"],
        asOf=ms(cutoff),analysisAt=ms(analysis),sequence=s["sequence"],revision=s["revision"],
        supersedes_id=s["supersedes_id"],issuedAt=ms(issued),
        providerObservedAt=ms(received),completedAt=ms(close),providerExpiresAt=ms(provider_end),
        serverLeaseExpiresAt=ms(lease),completedExpiresAt=ms(completed_end),
        originalExpiresAt=ms(min(lease,provider_end,completed_end)))
    meta["digest"] = digest([meta, c])
    # P03's independent maximum lease remains intact, even in a mock.
    check(ms(expires)-ms(issued) <= 300000 and ms(expires)>ms(issued), "unsupported P03 lease")
    return deepcopy(dict(meta=meta, payload=dict(version=1,source="synthetic",
        contract=inst["contract_name"],issuedAt=ms(issued),expiresAt=ms(expires),lines=lines),
        unavailable=sorted(set(unavailable)),unsupported_zones=zones,states=states,
        response=dict(at=ms(response),expiresAt=ms(response_end))))


def project(raw, *, expected_instrument, now):
    """Normalize missing or malformed fixture fields to one rejection class."""
    from .contracts_pr39 import ContractError
    try:
        return _project(raw, expected_instrument=expected_instrument, now=now)
    except (KeyError, TypeError, AttributeError, OverflowError, ValueError) as exc:
        if isinstance(exc, ContractError):
            raise
        raise ContractError('p04: malformed contextual publication') from exc

