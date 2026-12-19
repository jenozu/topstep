"""B07 disabled dynamic exchange: actual ContextualProjectionBridge, fixture publication port."""
import sys, json, base64
from copy import deepcopy
from datetime import datetime
from threading import RLock
sys.dont_write_bytecode = True
sys.path.insert(0, sys.argv[1])
net = []
def audit(event, args):
    if event.startswith("socket.") or event in ("urllib.Request", "http.client.connect"):
        net.append(event)
        raise RuntimeError("NETWORK_DENIED")
sys.addaudithook(audit)
from preparation.b06_a.test_runtime_adapter import canonical_context, AUD
from preparation.b06_a.runtime_adapter import ContextualProjectionBridge, identity_for
from preparation.b06_a.producer import SyntheticProducer, signature
clock = {}
variant = None
class Publication:
    def set(self, value, original, mono):
        self.value = deepcopy(value)
        self.issued_utc = datetime.fromisoformat(value["publication_issued_utc"])
        self.expires_utc = datetime.fromisoformat(value["publication_expires_utc"])
        self.at = mono / 1000
        self.lease = 20
    def get(self): return deepcopy(self.value)
class Runtime:
    mode = "synthetic"
    def __init__(self):
        self.writer = RLock()
        self.publication = Publication()
        self.on_publish = lambda value: None

def run(cmd, a):
    global runtime, producers, bridges, start, variant
    def actor_index(value):
        if value in (None, "candidate", 0, "0"):
            return 0
        if value in ("loser", 1, "1"):
            return 1
        raise ValueError("UNKNOWN_ACTOR")
    if cmd == "init":
        value, original, start = canonical_context()
        clock.update(w=start+100, m=1100)
        identity = identity_for(value["bundle"]["snapshot"])
        runtime = Runtime()
        runtime.publication.set(value, original, 1000)
        secret = bytes.fromhex(a["secret"])
        producers = [
            SyntheticProducer(identity=identity, audience=AUD, port=18765,
                wall=lambda: clock["w"], mono=lambda: clock["m"], fixture_secret=secret),
            SyntheticProducer(identity=identity, audience=AUD, port=18766,
                wall=lambda: clock["w"], mono=lambda: clock["m"], fixture_secret=secret),
        ]
        bridges = [ContextualProjectionBridge(runtime, p, clock_ms=lambda: clock["w"]) for p in producers]
        for bridge in bridges:
            if not bridge.attach():
                raise ValueError("ATTACH_FAILED")
        return dict(identity=identity, wall=clock["w"], key_id=producers[0].key_id, event=producers[0]._event)
    if cmd == "offer":
        return dict(offer=producers[actor_index(a.get("actor"))].pairing_offer())
    if cmd == "pair":
        actor = actor_index(a.get("actor"))
        args = {k: v for k, v in a.items() if k != "actor"}
        return dict(signed=producers[actor].pair_fixture(**args))
    if cmd == "clock":
        clock["m"] += a["wall"] - clock["w"]
        clock["w"] = a["wall"]
        return dict(wall=clock["w"])
    if cmd == "set_variant":
        value = a.get("variant")
        allowed = {
            "A01.historical_signing_request", "A01.relabel_historical_as_current", "A01.retimestamp_historical_as_current",
            "A02.historical_signed_replay", "A02.reconstructed_envelope_replay", "A02.manual_envelope_replay",
            "A06.duplicate_json_keys", "A06.unknown_schema_version", "A06.unknown_field", "A06.nonfinite_price",
            "A06.oversized_depth", "A06.oversized_bytes",
            "A13.original_lease_extension", "A13.provider_bound_extension", "A13.completed_bound_extension", "A13.response_after_prior_expiry",
            "A15.other_publication", "A15.other_session", "A15.other_contract", "A15.other_chart_scope", "A15.other_request",
            "T09.missing_sidecar", "T09.mismatched_sidecar", "T09.unverified_coverage", "T09.historical_analysis_visible",
            "T14.changed_final_value_after_restart",
        }
        if value is not None and value not in allowed:
            raise ValueError("UNKNOWN_VARIANT")
        variant = value
        return dict(variant=variant)
    if cmd == "invalidate":
        with runtime.writer:
            runtime.publication.value = dict(mode="synthetic", status="feed_unhealthy", bundle=None)
            runtime.on_publish(runtime.publication.get())
        return dict(event=max(p._event for p in producers))
    if cmd == "supersede":
        value, original, at = canonical_context("final")
        value["bundle"]["snapshot"]["sequence"] += 1
        clock["m"] += at + 100 - clock["w"]
        clock["w"] = at + 100
        with runtime.writer:
            runtime.publication.set(value, original, clock["m"] - 100)
            runtime.on_publish(runtime.publication.get())
        if any(bridge.snapshot_id != value["bundle"]["snapshot"]["snapshot_id"] for bridge in bridges):
            raise ValueError("SUPERSESSION_CAPTURE_FAILED")
        return dict(wall=clock["w"], event=max(p._event for p in producers))
    if cmd == "exchange":
        actor = actor_index(a.get("actor"))
        raw = base64.b64decode(a["body"])
        if variant and variant.startswith("A06."):
            if variant == "A06.duplicate_json_keys": raw = b'{"a":1,"a":2}'
            elif variant == "A06.unknown_schema_version": raw = raw.replace(b'b06-fixture-request-v1', b'b06-fixture-request-v999')
            elif variant == "A06.unknown_field": raw = raw[:-1] + b',"extra":1}'
            elif variant == "A06.nonfinite_price": raw = raw[:-1] + b',"price":NaN}'
            elif variant == "A06.oversized_depth": raw = (b'[' * 10) + (b']' * 10)
            elif variant == "A06.oversized_bytes": raw = b'a' * 65537
        response = producers[actor].respond_fixture(
            peer="127.0.0.1", host="127.0.0.1:" + str(18765 + actor),
            origin=AUD, method="POST", path="/b06/v1/projection", content_type="application/json",
            body=raw)
        if variant and not variant.startswith("A06."):
            response = deepcopy(response)
            if variant in ("A01.historical_signing_request", "T09.historical_analysis_visible"):
                response["purpose"] = "historical_report"
            elif variant in ("A01.relabel_historical_as_current", "A02.historical_signed_replay"):
                response["response"]["expiresAt"] = 0
                if response.get("meta"): response["meta"]["originalExpiresAt"] = 0
            elif variant == "A01.retimestamp_historical_as_current":
                response["response"]["at"] = response["response"]["expiresAt"] + 1
            elif variant == "A02.reconstructed_envelope_replay":
                response.pop("signature", None)
            elif variant == "A02.manual_envelope_replay":
                response["meta"]["snapshot_id"] = "manual:snapshot"
            elif variant == "A13.original_lease_extension":
                response["meta"]["serverLeaseExpiresAt"] += 40000
                response["meta"]["originalExpiresAt"] += 30000
            elif variant == "A13.provider_bound_extension":
                response["meta"]["providerExpiresAt"] += 30000
                response["meta"]["originalExpiresAt"] += 10000
            elif variant == "A13.completed_bound_extension":
                response["meta"]["completedExpiresAt"] += 120000
                response["meta"]["originalExpiresAt"] += 30000
            elif variant == "A13.response_after_prior_expiry":
                response["response"]["at"] += 10000
                response["response"]["expiresAt"] = response["response"]["at"] + 1
            elif variant == "A15.other_publication":
                response["meta"]["snapshot_id"] = "snapshot:other"
            elif variant == "A15.other_session":
                response["meta"]["session"] = "session:other"
            elif variant == "A15.other_contract":
                response["meta"]["contract"] = "MNQU27"
            elif variant == "A15.other_chart_scope":
                response["audience"] = "extension:other"
            elif variant == "A15.other_request":
                response["request_nonce"] = "B" * 32
            elif variant == "T09.missing_sidecar":
                response.pop("readiness", None)
            elif variant == "T09.mismatched_sidecar":
                response["readiness"] = "historical"
            elif variant == "T09.unverified_coverage":
                response["readiness"] = "context_ready_analysis_pending"
            elif variant == "T14.changed_final_value_after_restart":
                if response.get("payload", {}).get("lines"):
                    response["payload"]["lines"][0]["price"] += 0.25
            if "signature" in response:
                response.pop("signature")
                response["signature"] = signature(producers[actor]._key, response)
        return dict(response=response)
    if cmd == "stats":
        return dict(net=len(net), event=max(p._event for p in producers))
    raise ValueError("UNKNOWN_COMMAND")

for line in sys.stdin:
    req = json.loads(line)
    try:
        out = dict(ok=True, **run(req["cmd"], req.get("args", {})))
    except Exception as e:
        out = dict(ok=False, error=str(e), type=type(e).__name__)
    print(json.dumps(dict(id=req["id"], **out)), flush=True)
