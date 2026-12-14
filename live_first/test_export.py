import copy
import json
import unittest
from pathlib import Path
from datetime import datetime, timezone
from export import project
from vendor.live_contracts import ContractError

class ExportTests(unittest.TestCase):
    def setUp(self):
        self.raw = json.loads((Path(__file__).parent/"fixtures/ready.json").read_text())
        self.kw = dict(contract_id="SYNTH:MNQ:2026-12", contract_name="MNQZ26",
                       rollover_id="synthetic-2026-12", trading_date="2026-12-10",
                       now=datetime(2026,12,10,14,28,tzinfo=timezone.utc), max_age_seconds=90)
    def test_ready(self):
        out=project(self.raw,**self.kw)
        self.assertEqual(out["lines"],[{"id":"drawing:example:high","label":"Example swing high","price":20029.75}])
    def test_invalidated(self):
        self.raw["drawings"][0]["status"]="invalidated"
        self.assertEqual(project(self.raw,**self.kw)["lines"],[])
    def test_zone_excluded(self):
        self.raw["drawings"][0]["type"]="zone"
        self.assertEqual(project(self.raw,**self.kw)["lines"],[])
    def test_bad_payloads(self):
        for path,value in [("contract_type","legacy"),("unknown",1),("setup_state","NO ANALYSIS")]:
            raw=copy.deepcopy(self.raw);raw[path]=value
            with self.subTest(path=path),self.assertRaises(ContractError):project(raw,**self.kw)
    def test_wrong_chart(self):
        for k in ("contract_id","contract_name","rollover_id","trading_date"):
            with self.subTest(k=k),self.assertRaises(ContractError):project(self.raw,**{**self.kw,k:"wrong"})
    def test_stale(self):
        with self.assertRaises(ContractError):project(self.raw,**{**self.kw,"now":datetime(2026,12,10,14,30,tzinfo=timezone.utc)})
    def test_invalid_scenario(self):
        self.raw["preferred_scenario"]["state"]="INVALIDATED"
        self.raw["setup_state"]="INVALIDATED"
        self.assertEqual(project(self.raw,**self.kw)["lines"],[])
if __name__=="__main__":unittest.main()
