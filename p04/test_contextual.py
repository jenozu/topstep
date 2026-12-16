"""Deterministic synthetic P04 envelopes; no actual market data or provider access."""
from copy import deepcopy
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo
import json
import sys
import unittest

from .contextual import PAIRS, project
from .contracts_pr39 import ContractError, stable_drawing_id

UTC = timezone.utc
ET = ZoneInfo("America/New_York")
BASE = Path(__file__).resolve().parents[1] / "live_first/fixtures/ready.json"

def at(s):
    return datetime.fromisoformat(s).replace(tzinfo=ET).astimezone(UTC)

def fixture(*, cutoff="2026-12-10T09:28:00", seq=1, structural=False, mock=False):
    s = json.loads(BASE.read_text(encoding="utf-8"))
    t = at(cutoff)
    inst = dict(s["instrument"], contract_id="SYNTH:MNQ:2027-03",
                contract_name="MNQH27", rollover_id="synthetic-2027-03")
    if mock:
        inst.update(contract_id="CON.F.US.MNQ.H27", data_source="projectx_history",
                    metadata_verified=True, rollover_id="mock-H27")
    stamp = t.isoformat()
    s.update(instrument=inst, as_of_utc=stamp, analysis_at_utc=stamp,
             snapshot_id=f"synthetic:snapshot:{seq}", session_id="synthetic:session:1",
             sequence=seq, revision=0, supersedes_id=None,
             session_et=dict(timezone="America/New_York", timestamp=t.astimezone(ET).isoformat(),
                             trading_date="2026-12-10",phase="premarket" if t<at("2026-12-10T09:30:00") else "rth"),
             setup_state="NO ANALYSIS", drawings=[], observations=[], warnings=[],
             preferred_scenario=None,alternative_scenario=None,
             levels=None,liquidity=None,support_resistance=None,fair_value_gaps=None,
             draw_on_liquidity=None,htf_context=None,ltf_momentum=None,alignment=None,
             provisional_candle=None)
    s["provenance"]["analysis_origin"]="engine_recorded"
    s["last_completed_candle"].update(instrument=deepcopy(inst),open_utc=(t-timedelta(minutes=1)).isoformat(),
        close_utc=stamp,available_at_utc=stamp,received_at_utc=stamp)
    f=dict(s["feed"],last_received_utc=stamp,age_seconds=0,completed_age_seconds=0)
    s["feed"]=dict(f,connection="disconnected",freshness="stale",reason="warmup")
    for slot in s["timeframes"].values():
        slot["structure"]=None
        slot["snr"].update(value=None,direction=None,slope=None,change=None,history=[],
                            candle_utc=None,available_at_utc=None,completed=None,availability="warmup")
    c=dict(version=1,snapshot_id=s["snapshot_id"],session_id=s["session_id"],instrument=deepcopy(inst),
           as_of_utc=stamp,trading_date="2026-12-10",previous_rth_date="2026-12-09",
           market_feed=deepcopy(f),last_completed_utc=stamp,fresh=True,readiness={},entries=[],
           structural_unavailable={"structural":"no_authorized_selection"})
    windows={"previous_day":("2026-12-09T09:30:00","2026-12-09T16:00:00"),
             "london":("2026-12-10T02:00:00","2026-12-10T05:00:00"),
             "overnight":("2026-12-09T18:00:00","2026-12-10T09:30:00"),
             "premarket":("2026-12-10T04:00:00","2026-12-10T09:30:00")}
    def entry(category,l,dtype="horizontal_line"):
        d=dict(id=stable_drawing_id(inst,s["session_id"],l["id"],dtype),type=dtype,
               label=l["label"],zone=deepcopy(l["zone"]),timeframe=l["timeframe"],
               scenario_id=None,source=l["source"],status="active",available_at_utc=l["available_at_utc"])
        c["entries"].append(dict(category=category,level=l,drawing=d))
        return d
    for i,(key,pair) in enumerate(PAIRS.items()):
        start,end=map(at,windows[key])
        count=int((min(end,t)-start).total_seconds()//60)
        state="final" if t>=end else "developing"
        known=(max(end,at("2026-12-09T18:00:00")) if key=="previous_day" else min(t,end)).isoformat()
        c["readiness"][key]=dict(start_utc=start.isoformat(),end_utc=end.isoformat(),status=state,
           reason=None,expected_minutes=count,observed_minutes=count,missing_minutes=0,
           first_missing_utc=None,known_at_utc=known)
        for j,label in enumerate(pair):
            # Only synthetic arbitrary prices; completed values never change.
            value=20000+i*10+(5 if j==0 else 0)+(0.25*(seq-1) if key in ("overnight","premarket") and j==0 else 0)
            entry("levels",dict(id="session:"+label,kind="session_level",label=label,
                 timeframe="session",zone=dict(lower=value,upper=value),source="independent.sessions."+key,
                 status=state,available_at_utc=known))
    if structural:
        c["structural_unavailable"]={}
        s["feed"]=deepcopy(f)
        for category in ("support_resistance","liquidity"):
            s[category]=[]
        for label,category,low,high in (("support","support_resistance",19990,19990),
             ("resistance","support_resistance",20090,20090),("support","support_resistance",19980,19985),
             ("external_swing_high","liquidity",20100,20100)):
            l=dict(id=f"struct:{low}",kind=category,label=label,timeframe="15m",
                   zone=dict(lower=low,upper=high),source="synthetic_selected",status="active",available_at_utc=stamp)
            d=entry(category,l,"horizontal_line" if low==high else "zone")
            s[category].append(deepcopy(l))
            s["drawings"].append(deepcopy(d))
    e=dict(mode="mock" if mock else "synthetic",status="current",bundle={"snapshot":s},
           display=dict(contextual_levels=c,provider_feed=deepcopy(f)),provider_expires_utc=(t+timedelta(seconds=15)).isoformat())
    p=dict(issued_at_utc=stamp,lease_expires_utc=(t+timedelta(seconds=20)).isoformat(),
           response_at_utc=stamp,response_expires_utc=(t+timedelta(seconds=10)).isoformat())
    return dict(source="synthetic-runtime-fixture",envelope=e,publication=p),inst,t

def side(raw):
    return raw["envelope"]["display"]["contextual_levels"]

def snapshot(raw):
    return raw["envelope"]["bundle"]["snapshot"]

class ContextualTests(unittest.TestCase):
    def test_all_eight_during_snr_warmup(self):
        r,i,t=fixture()
        self.assertEqual(snapshot(r)["setup_state"],"NO ANALYSIS")
        self.assertEqual(snapshot(r)["timeframes"]["4h"]["snr"]["availability"],"warmup")
        p=project(r,expected_instrument=i,now=t)
        self.assertEqual(len(p["payload"]["lines"]),8)
        self.assertEqual(list(p["states"].values()).count("final"),4)
        self.assertEqual(list(p["states"].values()).count("developing"),4)
        self.assertEqual(p["unavailable"],["liquidity","resistance","support"])

    def test_developing_finalization_stable_ids_and_completed_values(self):
        r,i,t=fixture()
        q,j,u=fixture(cutoff="2026-12-10T09:30:00",seq=2)
        a=project(r,expected_instrument=i,now=t)
        b=project(q,expected_instrument=j,now=u)
        old={x["id"]:x for x in a["payload"]["lines"]}
        new={x["id"]:x for x in b["payload"]["lines"]}
        self.assertEqual(old.keys(),new.keys())
        for k in old:
            self.assertEqual(b["states"][k],"final")
            if a["states"][k]=="final":
                self.assertEqual(old[k],new[k])
        self.assertNotEqual(a["states"],b["states"])

    def test_unavailable_category_removes_pair_only(self):
        r,i,t=fixture()
        c=side(r)
        w=c["readiness"]["london"]
        w.update(status="unavailable",reason="missing_completed_minutes",known_at_utc=None,
                 missing_minutes=1,observed_minutes=w["expected_minutes"]-1,first_missing_utc=w["start_utc"])
        c["entries"]=[x for x in c["entries"] if x["level"]["label"] not in PAIRS["london"]]
        p=project(r,expected_instrument=i,now=t)
        self.assertEqual(len(p["payload"]["lines"]),6)
        self.assertIn("london",p["unavailable"])

    def test_selected_structural_lines_and_zone_not_converted(self):
        r,i,t=fixture(structural=True,mock=True)
        p=project(r,expected_instrument=i,now=t)
        self.assertEqual(len(p["payload"]["lines"]),11)
        self.assertEqual(len(p["unsupported_zones"]),1)
        self.assertEqual(p["unavailable"],[])
        self.assertEqual({x["category"] for x in p["payload"]["lines"]},{"prior-day","london","overnight","premarket","support","resistance","liquidity"})
        d=next(x for x in side(r)["entries"] if x["category"]=="liquidity")
        d["level"]["zone"]["upper"]+=0.25
        d["drawing"]["zone"]["upper"]+=0.25
        with self.assertRaises(ContractError):project(r,expected_instrument=i,now=t)

    def test_pr39_shortened_session_aligned_4h(self):
        r,i,t=fixture()
        snr=snapshot(r)["timeframes"]["4h"]["snr"]
        snr.update(value=0,direction="neutral",slope=0,change=0,
                   candle_utc="2026-12-09T19:00:00+00:00",available_at_utc="2026-12-09T22:00:00+00:00",
                   completed=True,availability="available")
        self.assertEqual(len(project(r,expected_instrument=i,now=t)["payload"]["lines"]),8)
        snr.update(candle_utc="2026-12-09T16:00:00+00:00",available_at_utc="2026-12-09T20:00:00+00:00")
        with self.assertRaises(ContractError):project(r,expected_instrument=i,now=t)

    def test_deadlines_exact_and_no_refresh_extension(self):
        r,i,t=fixture()
        p=project(r,expected_instrument=i,now=t+timedelta(seconds=9,milliseconds=999))
        self.assertEqual(p["payload"]["expiresAt"],int((t+timedelta(seconds=10)).timestamp()*1000))
        with self.assertRaises(ContractError):project(r,expected_instrument=i,now=t+timedelta(seconds=10))
        r["publication"]["response_expires_utc"]=(t+timedelta(seconds=16)).isoformat()
        with self.assertRaises(ContractError):project(r,expected_instrument=i,now=t)
        r["publication"]["response_expires_utc"]=(t+timedelta(seconds=5)).isoformat()
        for f in (side(r)["market_feed"],r["envelope"]["display"]["provider_feed"],snapshot(r)["feed"]):
            f["max_completed_age_seconds"]=2
        with self.assertRaises(ContractError):project(r,expected_instrument=i,now=t+timedelta(seconds=2))

    def test_wrong_identity_and_historical_origin(self):
        r,i,t=fixture()
        for k,v in (("contract_id","SYNTH:MNQ:other"),("contract_name","MNQM27"),("rollover_id","other")):
            with self.subTest(k=k),self.assertRaises(ContractError):project(r,expected_instrument=dict(i,**{k:v}),now=t)
        snapshot(r)["provenance"]["analysis_origin"]="engine_reconstructed"
        with self.assertRaises(ContractError):project(r,expected_instrument=i,now=t)

    def test_malformed_stale_updating_mismatch(self):
        mutations=[
            lambda r:r["envelope"].update(status="updating"),
            lambda r:r["envelope"].update(mode="live"),
            lambda r:r.update(source="historical_premarket_report"),
            lambda r:r["envelope"]["display"].pop("contextual_levels"),
            lambda r:side(r).update(fresh=False),
            lambda r:side(r).update(version=True),
            lambda r:side(r).update(session_id="wrong"),
            lambda r:side(r).update(snapshot_id="wrong"),
            lambda r:side(r).update(last_completed_utc="2026-12-10T14:27:00Z"),
            lambda r:side(r)["market_feed"].update(connection="disconnected"),
            lambda r:side(r)["market_feed"].update(age_seconds=1),
            lambda r:side(r)["market_feed"].update(completed_age_seconds=1),
            lambda r:side(r)["entries"].append(deepcopy(side(r)["entries"][0])),
            lambda r:side(r)["entries"][0]["drawing"].update(id="drawing:fake"),
            lambda r:side(r)["entries"][0]["drawing"].update(status="stale"),
            lambda r:side(r)["entries"][0]["drawing"]["zone"].update(lower=20000.1,upper=20000.1),
            lambda r:side(r)["entries"].pop(),
            lambda r:side(r)["readiness"]["london"].update(observed_minutes=0),
            lambda r:side(r)["readiness"]["london"].update(start_utc="2026-12-10T08:00:00Z"),
            lambda r:r["publication"].pop("lease_expires_utc"),
            lambda r:r["envelope"].pop("provider_expires_utc")]
        for index,mutate in enumerate(mutations):
            r,i,t=fixture()
            mutate(r)
            with self.subTest(index=index),self.assertRaises(ContractError):project(r,expected_instrument=i,now=t)

if __name__=="__main__":
    if "--emit" in sys.argv:
        r,i,t=fixture(structural=True)
        print(json.dumps(project(r,expected_instrument=i,now=t),allow_nan=False))
    else:
        unittest.main()
