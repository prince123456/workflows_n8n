"""Per-visitor sandboxes for the web simulator.

Each visitor gets an isolated in-memory store (catalog, orders, sessions,
CRM outbox) and talks to the exact same `handle()` engine the real WhatsApp
webhook uses. Sandboxes expire after 2 hours of inactivity.
"""
from __future__ import annotations

import re
import time
import uuid

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from .bot import handle
from .store import Store

router = APIRouter(prefix="/sim")
boxes: dict[str, dict] = {}
TTL, MAX_BOXES = 2 * 3600, 400
CUSTOMERS = {"a": "919800000001", "b": "919800000002"}


def box(sid: str) -> Store:
    if not re.fullmatch(r"[A-Za-z0-9-]{8,64}", sid):
        raise HTTPException(400, "invalid sandbox id")
    now = time.time()
    for k in [k for k, v in boxes.items() if now - v["seen"] > TTL]:
        boxes.pop(k, None)
    b = boxes.get(sid)
    if not b:
        if len(boxes) >= MAX_BOXES:
            raise HTTPException(503, "Simulator is busy, please try again in a minute")
        b = boxes[sid] = {"store": Store(), "seen": now}
    b["seen"] = now
    return b["store"]


class Msg(BaseModel):
    customer: str = "a"
    text: str = Field("", max_length=1000)
    kind: str = "text"            # text | interactive | unsupported


class Product(BaseModel):
    sku: str = Field(..., pattern=r"^[A-Za-z0-9_-]{2,12}$")
    name: str = Field(..., min_length=2, max_length=40)
    price: int = Field(..., ge=1, le=1_000_000)
    stock: int = Field(..., ge=0, le=100_000)


class Shop(BaseModel):
    name: str = Field(..., min_length=2, max_length=30)


@router.post("/{sid}/message")
def message(sid: str, m: Msg):
    s = box(sid)
    wa = CUSTOMERS.get(m.customer, CUSTOMERS["a"])
    msg = {"id": f"sim-{uuid.uuid4().hex}", "from": wa, "name": "", "type": m.kind if m.kind != "interactive" else "interactive",
           "text": m.text.strip(), "ts": time.time()}
    if m.kind == "unsupported":
        msg["type"] = "unsupported"
    if not s.first_time(msg["id"]):
        return {"replies": []}
    t0 = time.perf_counter()
    replies = handle(s, msg)
    return {"replies": replies, "state": s.session(wa)["state"], "ms": round((time.perf_counter() - t0) * 1000, 2)}


@router.get("/{sid}/state")
def state(sid: str):
    s = box(sid)
    return {"shop": s.shop_name, "products": s.all_products(), "orders": s.all_orders(),
            "outbox": [dict(r) for r in s.db.execute("SELECT id, kind, attempts, done FROM outbox ORDER BY id DESC LIMIT 20")],
            "sessions": {k: s.session(v)["state"] for k, v in CUSTOMERS.items()}}


@router.put("/{sid}/products")
def put_product(sid: str, p: Product):
    box(sid).upsert_product(p.sku.upper(), p.name, p.price, p.stock)
    return {"ok": True}


@router.delete("/{sid}/products/{sku}")
def del_product(sid: str, sku: str):
    box(sid).delete_product(sku.upper())
    return {"ok": True}


@router.put("/{sid}/shop")
def put_shop(sid: str, body: Shop):
    box(sid).shop_name = body.name
    return {"ok": True}


@router.post("/{sid}/crm-sync")
def crm_sync(sid: str, crm_up: bool = True):
    s = box(sid)
    sent = failed = 0
    for row in s.pending_outbox():
        s.outbox_result(row["id"], crm_up)
        sent, failed = sent + crm_up, failed + (not crm_up)
    return {"sent": sent, "failed": failed}


@router.post("/{sid}/reset")
def reset(sid: str):
    boxes.pop(sid, None)
    box(sid)
    return {"ok": True}
