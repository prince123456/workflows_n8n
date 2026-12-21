import hashlib
import hmac
import json
import time

import pytest
from fastapi.testclient import TestClient

import app.main as main
from app.bot import handle
from app.store import Store
from app.whatsapp import in_service_window

SECRET = "test-secret"


class FakeClient:
    def __init__(self):
        self.sent = []

    def text(self, to, body): self.sent.append(("text", to, body))
    def buttons(self, to, body, b): self.sent.append(("buttons", to, body))
    def list_menu(self, to, body, rows): self.sent.append(("list", to, body))
    def template(self, to, name, params): self.sent.append(("template", to, name))


@pytest.fixture
def svc(monkeypatch):
    monkeypatch.setattr(main, "APP_SECRET", SECRET)
    monkeypatch.setattr(main, "store", Store())
    fake = FakeClient()
    monkeypatch.setattr(main, "client", fake)
    return TestClient(main.app), fake


def payload(mid, frm, body=None, button=None, kind="text"):
    m = {"id": mid, "from": frm, "timestamp": str(int(time.time())), "type": kind}
    if kind == "text":
        m["text"] = {"body": body}
    elif kind == "interactive":
        m["interactive"] = {"type": "button_reply", "button_reply": {"id": button, "title": button}}
    return {"object": "whatsapp_business_account", "entry": [{"changes": [{"value": {
        "contacts": [{"wa_id": frm, "profile": {"name": "Riya"}}], "messages": [m]}}]}]}


def post(c, data):
    raw = json.dumps(data).encode()
    sig = "sha256=" + hmac.new(SECRET.encode(), raw, hashlib.sha256).hexdigest()
    return c.post("/webhook", content=raw, headers={"x-hub-signature-256": sig, "content-type": "application/json"})


def msg(frm, t, i=[0]):
    i[0] += 1
    return {"id": f"w{i[0]}", "from": frm, "name": "", "type": "text", "text": t, "ts": time.time()}


def test_verification_handshake(svc):
    c, _ = svc
    ok = c.get("/webhook", params={"hub.mode": "subscribe", "hub.verify_token": main.VERIFY_TOKEN, "hub.challenge": "42"})
    assert ok.text == "42"
    assert c.get("/webhook", params={"hub.mode": "subscribe", "hub.verify_token": "x", "hub.challenge": "1"}).status_code == 403


def test_forged_webhook_rejected(svc):
    c, fake = svc
    r = c.post("/webhook", json=payload("a", "919800000001", "hi"), headers={"x-hub-signature-256": "sha256=deadbeef"})
    assert r.status_code == 401 and fake.sent == []


def test_redelivered_message_processed_once(svc):
    c, fake = svc
    p = payload("wamid.1", "919800000001", "hi")
    post(c, p)
    post(c, p)
    assert len(fake.sent) == 1


def test_full_order_flow_over_webhook(svc):
    c, fake = svc
    u = "919800000002"
    post(c, payload("m1", u, "hi"))
    post(c, payload("m2", u, button="BROWSE", kind="interactive"))
    post(c, payload("m3", u, "TEA01"))
    post(c, payload("m4", u, "two"))
    post(c, payload("m5", u, "12 Ring Road, Adajan, Surat 395009"))
    post(c, payload("m6", u, button="CONFIRM", kind="interactive"))
    assert "Order #1 confirmed" in fake.sent[-1][2]
    assert main.store.product("TEA01")["stock"] == 38
    assert len(main.store.pending_outbox()) == 1  # CRM event queued with the order


def test_last_item_cannot_be_sold_twice():
    s = Store()
    a, b = "91980000000a", "91980000000b"
    for u in (a, b):  # both reach the confirm step for all 3 jars of honey
        for t in ("hi", "BROWSE", "HONEY", "3", "5 MG Road, Ahmedabad 380001"):
            handle(s, msg(u, t))
    first = handle(s, msg(a, "CONFIRM"))
    second = handle(s, msg(b, "CONFIRM"))
    assert "confirmed" in first[0]["body"]
    assert "sold out" in second[0]["body"]
    assert s.product("HONEY")["stock"] == 0


def test_bad_inputs_are_reprompted():
    s = Store()
    u = "919800000003"
    for t in ("hi", "BROWSE", "CHAI2"):
        handle(s, msg(u, t))
    assert "1 to 10" in handle(s, msg(u, "fifty"))[0]["body"]
    handle(s, msg(u, "1"))
    assert "pincode" in handle(s, msg(u, "Surat"))[0]["body"]


def test_human_handoff_silences_bot():
    s = Store()
    u = "919800000004"
    handle(s, msg(u, "AGENT"))
    assert handle(s, msg(u, "hello??")) == []
    assert handle(s, msg(u, "where is it")) == []
    assert handle(s, msg(u, "MENU"))[0]["type"] == "buttons"  # customer can come back to the bot


def test_stop_opts_out():
    s = Store()
    handle(s, msg("919800000005", "STOP"))
    assert s.opted_out("919800000005")


def test_shipping_update_uses_template_outside_24h(svc):
    c, fake = svc
    s = main.store
    oid = s.place_order("919800000006", "TEA01", 1, "addr 395009")
    s.save_session("919800000006", "start", {}, last_inbound=time.time() - 25 * 3600)
    r = c.post(f"/orders/{oid}/shipped", params={"tracking_url": "https://t.example/1"})
    assert r.json()["sent_as"] == "template" and fake.sent[-1][0] == "template"
    s.save_session("919800000006", "start", {}, last_inbound=time.time())
    assert c.post(f"/orders/{oid}/shipped", params={"tracking_url": "https://t.example/1"}).json()["sent_as"] == "text"


def test_crm_outbox_retries_until_success(svc):
    main.store.place_order("919800000007", "CHAI2", 1, "addr 395009")
    assert main.flush_outbox(lambda e: False) == {"sent": 0, "failed": 1}  # CRM down
    assert main.flush_outbox(lambda e: True) == {"sent": 1, "failed": 0}   # CRM back
    assert main.store.pending_outbox() == []


def test_window_helper():
    assert in_service_window(time.time() - 3600)
    assert not in_service_window(time.time() - 25 * 3600)


def test_simulator_sandbox_isolated(svc):
    c, _ = svc
    sid = "sandbox-test-0001"
    for t in ("hi", "BROWSE", "HONEY", "3", "5 MG Road, Ahmedabad 380001", "CONFIRM"):
        r = c.post(f"/sim/{sid}/message", json={"customer": "a", "text": t}).json()
    assert "confirmed" in r["replies"][0]["body"]
    st = c.get(f"/sim/{sid}/state").json()
    assert st["orders"][0]["sku"] == "HONEY" and len(st["outbox"]) == 1
    other = c.get("/sim/sandbox-test-0002/state").json()
    assert other["orders"] == []                       # another visitor's sandbox is untouched
    c.put(f"/sim/{sid}/products", json={"sku": "MUG1", "name": "Steel Mug", "price": 250, "stock": 5})
    assert any(p["sku"] == "MUG1" for p in c.get(f"/sim/{sid}/state").json()["products"])
    assert c.post(f"/sim/{sid}/crm-sync", params={"crm_up": False}).json()["failed"] == 1
    assert c.post(f"/sim/{sid}/crm-sync").json()["sent"] == 1
