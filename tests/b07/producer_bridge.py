"""B07 trace-adapter bridge: drives the B06-A SyntheticProducer over stdin/stdout pipes only.

Line-delimited JSON requests on stdin, one JSON reply per line on stdout. No socket is created:
an audit hook counts any socket.* / network audit event and reports it through `stats`.
Usage: python -I producer_bridge.py <directory containing producer.py>   (read-only use)
"""
import base64
import json
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, sys.argv[1])

NET = {"count": 0, "events": []}


def audit(event, args):
    if event.startswith("socket.") or event in ("urllib.Request", "http.client.connect", "ssl.wrap_socket"):
        NET["count"] += 1
        if len(NET["events"]) < 20:
            NET["events"].append(event)
        raise RuntimeError("B07_NETWORK_GUARD:" + event)


sys.addaudithook(audit)
import producer as P  # noqa: E402
CLOCK = {"wall": 0, "mono": 0}
PRODUCERS = {}


def make(a):
    p = P.SyntheticProducer(identity=a["identity"], audience=a["audience"], port=a.get("port", 18765),
                            wall=lambda: CLOCK["wall"], mono=lambda: CLOCK["mono"],
                            fixture_secret=bytes.fromhex(a["secret_hex"]), lease_ms=a.get("lease_ms", 20000))
    return p


def run(cmd, a):
    if cmd == "clock":
        for k in ("wall", "mono"):
            if k in a:
                CLOCK[k] = a[k]
        return {}
    if cmd == "init":
        CLOCK.update(wall=a["wall"], mono=a["mono"])
        PRODUCERS[a["name"]] = make(a)
        p = PRODUCERS[a["name"]]
        return {"instance_id": p.instance_id, "key_id": p.key_id}
    p = PRODUCERS[a.get("name", "main")]
    if cmd == "offer":
        return {"offer": p.pairing_offer()}
    if cmd == "pair":
        return {"signed": p.pair_fixture(client_nonce=a["client_nonce"], proof=a["proof"],
                                         independently_pinned_key_id=a["pinned_key_id"])}
    if cmd == "commit":
        p.commit_fixture(a["projection"], a.get("original"))
        return {"event": p._event}
    if cmd == "invalidate":
        p.invalidate(a.get("reason", "invalidated"))
        return {"event": p._event}
    if cmd == "revoke":
        p.revoke()
        return {}
    if cmd == "handle":
        body = base64.b64decode(a["body_b64"])
        args = dict(peer="127.0.0.1", host="127.0.0.1:" + str(a.get("port", 18765)), origin=p._audience, method="POST",
                    path="/b06/v1/projection", content_type="application/json")
        args.update(a.get("overrides") or {})
        return {"response": p.respond_fixture(body=body, **args)}
    if cmd == "stats":
        return {"net": NET["count"], "events": NET["events"], "event": p._event}
    raise ValueError("UNKNOWN_COMMAND")


def main():
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        req = json.loads(line)
        try:
            out = {"ok": True, **run(req["cmd"], req.get("args") or {})}
        except Exception as e:  # reported verbatim to the adapter; never swallowed there
            out = {"ok": False, "error": str(e), "type": type(e).__name__}
        sys.stdout.write(json.dumps({"id": req["id"], **out}) + "\n")
        sys.stdout.flush()


main()
