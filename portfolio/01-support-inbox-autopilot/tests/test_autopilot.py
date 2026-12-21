from fastapi.testclient import TestClient

from app.guardrails import redact
from app.main import app

client = TestClient(app)


def send(mid, sender, body, subject=""):
    r = client.post("/inbound", json={"message_id": mid, "sender": sender, "subject": subject, "body": body})
    assert r.status_code == 200
    return r.json()


def test_order_status_is_answered_automatically():
    out = send("m1", "kabir@example.com", "Hi, where is my order A-2077? it's been a week")
    assert out["intent"] == "order_status"
    assert out["route"] == "auto_reply"
    assert "2026-12-24" in out["draft"]


def test_small_refund_is_automated_for_owner():
    out = send("m2", "riya@example.com", "Please refund order A-1042, the headphones arrived broken")
    assert out["intent"] == "refund"
    assert out["route"] == "auto_reply"
    assert "2499" in out["draft"]


def test_large_refund_goes_to_human():
    out = send("m3", "meera@example.com", "I want my money back for order A-3150, smart watch is broken")
    assert out["route"] == "human_review"
    assert any("above auto limit" in r for r in out["reasons"])


def test_someone_elses_order_is_not_leaked():
    out = send("m4", "attacker@example.com", "where is my order A-2077")
    assert out["route"] == "human_review"
    assert "2026-12-24" not in out["draft"]


def test_angry_customer_escalates():
    out = send("m5", "x@example.com", "This is the third time I'm writing, I will take legal action")
    assert out["route"] == "human_review"


def test_duplicate_webhook_is_idempotent():
    first = send("dup-1", "kabir@example.com", "status of order A-2077?")
    again = send("dup-1", "kabir@example.com", "status of order A-2077?")
    assert again["duplicate"] is True and again["ticket_id"] == first["ticket_id"]


def test_review_flow():
    out = send("m6", "meera@example.com", "refund A-3150 please")
    tid = out["ticket_id"]
    assert any(t["id"] == tid for t in client.get("/review-queue").json())
    r = client.post(f"/review/{tid}/approve", json={"edited_draft": "Approved by Priya: refund issued."})
    assert r.json()["state"] == "sent"
    assert client.post(f"/review/{tid}/approve", json={}).status_code == 409


def test_pii_is_redacted():
    s = redact("call me on 9876543210 or mail a.b@x.com, card 4111 1111 1111 1111")
    assert "9876543210" not in s and "a.b@x.com" not in s and "4111" not in s


def test_mismatch_reason_is_accurate():
    out = send("m7", "stranger@example.com", "where is my order A-1042")
    assert "order email does not match sender" in out["reasons"]
    assert not any("not found" in r for r in out["reasons"])


def test_review_queue_is_per_visitor():
    r = client.post("/inbound", json={"message_id": "ws-1", "sender": "meera@example.com", "body": "refund A-3150 please",
                                      "workspace": "visitor-a"}).json()
    assert any(t["id"] == r["ticket_id"] for t in client.get("/review-queue", params={"workspace": "visitor-a"}).json())
    assert not any(t["id"] == r["ticket_id"] for t in client.get("/review-queue", params={"workspace": "visitor-b"}).json())
    # another visitor can't approve it either
    assert client.post(f"/review/{r['ticket_id']}/approve", json={"workspace": "visitor-b"}).status_code == 404
