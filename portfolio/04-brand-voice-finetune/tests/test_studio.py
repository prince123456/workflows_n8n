import csv
import io
import json

from fastapi.testclient import TestClient

from app.main import app
from scripts.rulebook import Rulebook

c = TestClient(app)
GOOD = "Hi Riya, sorry about the delay. Your order is with the courier and should reach you by Friday. Want me to share the tracking link?"
BAD = "Dear customer, we regret the inconvenience caused. Refund in 24 hours."


def test_score_endpoint():
    r = c.post("/score", json={"reply": GOOD, "customer_name": "Riya"}).json()
    assert r["pass"]
    r = c.post("/score", json={"reply": BAD, "customer_name": "Riya"}).json()
    failed = {x["rule"] for x in r["checks"] if not x["pass"]}
    assert "No banned phrases" in failed and "No promises outside policy" in failed


def test_custom_required_phrase():
    rb = Rulebook.from_dict({"required_phrases": ["30 days"]})
    assert not rb.passes(GOOD, "Riya")


def make_csv(rows):
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["customer_id", "customer_name", "customer_message", "agent_reply", "csat"])
    w.writerows(rows)
    return buf.getvalue().encode()


def test_curate_pipeline_and_download():
    rows = []
    for i in range(30):
        rows.append([f"u{i % 12}", "Riya", f"Where is order {i}? call me 98765432{i % 10}0", GOOD, 5])
    rows.append(["u99", "Riya", "refund?", BAD, 1])
    rows.append(rows[0])  # exact duplicate
    r = c.post("/curate", files={"file": ("export.csv", make_csv(rows))}, data={"rules": "{}"}).json()
    f = r["funnel"]
    assert f["rows"] == 32 and f["after_dedupe"] <= 31 and f["passed_rules"] == f["train"] + f["validation"]
    assert r["pii_rows_scrubbed"] > 0
    dl = c.get(f"/download/{r['id']}/train.jsonl").text
    first = json.loads(dl.splitlines()[0])
    assert "[PHONE]" in first["messages"][1]["content"]


def test_curate_rejects_bad_upload():
    assert c.post("/curate", files={"file": ("x.pdf", b"%PDF")}).status_code == 415


def test_config():
    r = c.get("/config", params={"model": "Qwen/Qwen2.5-7B-Instruct"}).json()
    assert "Qwen2.5-7B" in r["yaml"] and r["approx_vram_gb"] > 5
