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
from preparation.b06_a.producer import SyntheticProducer
clock = {}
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
    global runtime, producers, bridges, start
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
        return dict(response=producers[actor].respond_fixture(
            peer="127.0.0.1", host="127.0.0.1:" + str(18765 + actor),
            origin=AUD, method="POST", path="/b06/v1/projection", content_type="application/json",
            body=base64.b64decode(a["body"])))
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
