"""Webhook service for the WhatsApp Cloud API.

GET  /webhook                Meta's verification handshake
POST /webhook                inbound messages (signature-checked, deduplicated,
                             acknowledged immediately, processed in background)
POST /orders/{id}/shipped    proactive update: free text inside the 24h window,
                             approved template outside it
POST /crm/flush              push queued order events to the CRM with retries
"""
from __future__ import annotations

import os
from pathlib import Path
from typing import Callable

import httpx
from fastapi import BackgroundTasks, FastAPI, HTTPException, Query, Request, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .bot import handle
from .sandbox import router as sandbox_router
from .store import Store
from .whatsapp import WhatsAppClient, in_service_window, parse, valid_signature

VERIFY_TOKEN = os.getenv("WA_VERIFY_TOKEN", "change-me")
APP_SECRET = os.getenv("WA_APP_SECRET", "")
CRM_URL = os.getenv("CRM_WEBHOOK_URL", "")

app = FastAPI(title="WhatsApp Order Assistant", version="1.0.0")
store = Store(os.getenv("DB_PATH", ":memory:"))
client = WhatsAppClient()
app.include_router(sandbox_router)
STATIC = Path(__file__).resolve().parents[1] / "static"
app.mount("/static", StaticFiles(directory=STATIC), name="static")


@app.get("/", include_in_schema=False)
def page():
    return FileResponse(STATIC / "index.html")


@app.get("/health")
def health():
    return {"ok": True, "meta_connected": bool(APP_SECRET and client.token and client.phone_id)}


def deliver(to: str, reply: dict) -> None:
    if reply["type"] == "text":
        client.text(to, reply["body"])
    elif reply["type"] == "buttons":
        client.buttons(to, reply["body"], reply["buttons"])
    elif reply["type"] == "list":
        client.list_menu(to, reply["body"], reply["rows"])


def process(messages: list[dict]) -> None:
    for m in messages:
        if not store.first_time(m["id"]):
            continue  # redelivered webhook: already handled
        for reply in handle(store, m):
            deliver(m["from"], reply)


@app.get("/webhook")
def verify(mode: str = Query(alias="hub.mode"), token: str = Query(alias="hub.verify_token"),
           challenge: str = Query(alias="hub.challenge")):
    if mode == "subscribe" and token == VERIFY_TOKEN:
        return Response(challenge, media_type="text/plain")
    raise HTTPException(403, "verification failed")


@app.post("/webhook")
async def webhook(request: Request, tasks: BackgroundTasks):
    raw = await request.body()
    if not APP_SECRET or not valid_signature(raw, request.headers.get("x-hub-signature-256"), APP_SECRET):
        raise HTTPException(401, "bad signature")
    # Meta retries if we don't answer within a few seconds, so acknowledge now
    # and do the real work after the response is sent.
    tasks.add_task(process, parse(await request.json()))
    return {"ok": True}


@app.post("/orders/{order_id}/shipped")
def shipped(order_id: int, tracking_url: str):
    row = store.db.execute("SELECT * FROM orders WHERE id=?", (order_id,)).fetchone()
    if not row:
        raise HTTPException(404, "order not found")
    store.db.execute("UPDATE orders SET status='shipped' WHERE id=?", (order_id,))
    wa = row["wa_id"]
    if in_service_window(store.session(wa)["last_inbound"]):
        client.text(wa, f"Good news! Order #{order_id} has shipped. Track it here: {tracking_url}")
        return {"sent_as": "text"}
    client.template(wa, "order_shipped", [str(order_id), tracking_url])
    return {"sent_as": "template"}


def flush_outbox(push: Callable[[dict], bool]) -> dict:
    sent = failed = 0
    for row in store.pending_outbox():
        try:
            ok = push({"kind": row["kind"], "payload": row["payload"]})
        except Exception:
            ok = False
        store.outbox_result(row["id"], ok)
        sent, failed = sent + ok, failed + (not ok)
    return {"sent": sent, "failed": failed}


def push_to_crm(event: dict) -> bool:
    r = httpx.post(CRM_URL, json=event, timeout=10)
    return r.status_code < 300


@app.post("/crm/flush")
def crm_flush():
    if not CRM_URL:
        raise HTTPException(400, "CRM_WEBHOOK_URL not set")
    return flush_outbox(push_to_crm)
