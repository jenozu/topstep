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
    global runtime, producer, bridge, start
    if cmd == "init":
        value, original, start = canonical_context()
        clock.update(w=start+100, m=1100)
        identity = identity_for(value["bundle"]["snapshot"])
        runtime = Runtime()
        runtime.publication.set(value, original, 1000)
        producer = SyntheticProducer(identity=identity, audience=AUD, port=18765,
            wall=lambda:clock["w"], mono=lambda:clock["m"], fixture_secret=bytes.fromhex(a["secret"]))
        bridge = ContextualProjectionBridge(runtime, producer, clock_ms=lambda:clock["w"])
        if not bridge.attach(): raise ValueError("ATTACH_FAILED")
        return dict(identity=identity, wall=clock["w"], key_id=producer.key_id, event=producer._event)
    if cmd == "offer": return dict(offer=producer.pairing_offer())
    if cmd == "pair": return dict(signed=producer.pair_fixture(**a))
    if cmd == "clock":
        clock["m"] += a["wall"]-clock["w"]
        clock["w"] = a["wall"]
        return dict(wall=clock["w"])
    if cmd == "invalidate":
        with runtime.writer:
            runtime.publication.value = dict(mode="synthetic",status="feed_unhealthy",bundle=None)
            runtime.on_publish(runtime.publication.get())
        return dict(event=producer._event)
    if cmd == "supersede":
        value, original, at = canonical_context("final")
        value["bundle"]["snapshot"]["sequence"] += 1
        clock["m"] += at+100-clock["w"]
        clock["w"] = at+100
        with runtime.writer:
            runtime.publication.set(value, original, clock["m"]-100)
            runtime.on_publish(runtime.publication.get())
        if bridge.snapshot_id != value["bundle"]["snapshot"]["snapshot_id"]: raise ValueError("SUPERSESSION_CAPTURE_FAILED")
        return dict(wall=clock["w"],event=producer._event)
    if cmd == "exchange":
        return dict(response=producer.respond_fixture(peer="127.0.0.1",host="127.0.0.1:18765",
            origin=AUD,method="POST",path="/b06/v1/projection",content_type="application/json",
            body=base64.b64decode(a["body"])))
    if cmd == "stats": return dict(net=len(net),event=producer._event)
    raise ValueError("UNKNOWN_COMMAND")
for line in sys.stdin:
    req=json.loads(line)
    try: out=dict(ok=True,**run(req["cmd"],req.get("args",{})))
    except Exception as e: out=dict(ok=False,error=str(e),type=type(e).__name__)
    print(json.dumps(dict(id=req["id"],**out)),flush=True)
