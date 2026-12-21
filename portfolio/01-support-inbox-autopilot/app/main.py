"""FastAPI service called by the n8n workflow (or any mail/webhook source).

POST /inbound              classify + decide + store (idempotent on message_id)
GET  /review-queue         tickets waiting for a person
POST /review/{id}/approve  human approves (optionally edits) the draft
POST /review/{id}/reject   human takes over manually
"""
from __future__ import annotations

import os
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import llm
from .agent import CONFIDENCE_FLOOR, decide
from .classifier import IntentClassifier, Prediction
from .crm import CRM
from .guardrails import order_ids, redact

app = FastAPI(title="Support Inbox Autopilot", version="1.0.0")
crm = CRM(os.getenv("CRM_DB", ":memory:"))
classifier = IntentClassifier()


class Inbound(BaseModel):
    message_id: str = Field(..., description="Mail server Message-ID, used for idempotency")
    sender: str
    subject: str = ""
    body: str = Field(..., min_length=1, max_length=10_000)
    workspace: str = Field("", max_length=64)


class Approve(BaseModel):
    edited_draft: str | None = Field(None, max_length=5000)
    workspace: str = Field("", max_length=64)


STATIC = Path(__file__).resolve().parents[1] / "static"
app.mount("/static", StaticFiles(directory=STATIC), name="static")


@app.get("/", include_in_schema=False)
def page():
    return FileResponse(STATIC / "index.html")


@app.get("/health")
def health():
    return {"ok": True}


@app.get("/orders")
def orders():
    """The connected test CRM, so visitors know which orders exist."""
    return [dict(r) for r in crm.db.execute("SELECT id, customer_email, item, amount, status, eta FROM orders")]


@app.get("/stats")
def stats(workspace: str = ""):
    rows = crm.db.execute("SELECT route, state, COUNT(*) n FROM tickets WHERE workspace=? GROUP BY route, state",
                          (workspace,)).fetchall()
    total = sum(r["n"] for r in rows)
    auto = sum(r["n"] for r in rows if r["route"] == "auto_reply")
    review = sum(r["n"] for r in rows if r["state"] == "needs_review")
    return {"total": total, "auto": auto, "in_review": review, "llm": llm.enabled()}


@app.post("/inbound")
def inbound(msg: Inbound):
    existing = crm.ticket_by_message(msg.message_id)
    if existing:  # n8n retries / duplicate webhooks must not double-reply
        return {"ticket_id": existing["id"], "duplicate": True, "route": existing["route"], "draft": existing["draft"]}

    text = f"{msg.subject}\n{msg.body}".strip()
    clean = redact(text)
    pred = classifier.predict(clean)
    tier = "classifier"
    if pred.confidence < CONFIDENCE_FLOOR:
        label = llm.classify(clean)
        if label:  # LLM opinion counts as moderately confident, never as certain
            pred, tier = Prediction(label, 0.7), "llm"
    ids = order_ids(text)
    order = crm.order(ids[0]) if ids else None
    # A customer may only see their own order details.
    if order and order["customer_email"].lower() != msg.sender.lower():
        order = None
        ids_note = ["order email does not match sender"]
    else:
        ids_note = []
    decision = decide(clean, pred, order, ids)
    if ids_note:  # the order exists but belongs to someone else: say that, not "not found"
        decision.reasons = [r for r in decision.reasons if "not found in CRM" not in r] + ids_note
        decision.route = "human_review"

    state = "sent" if decision.route == "auto_reply" else "needs_review"
    tid = crm.save_ticket(
        message_id=msg.message_id, sender=msg.sender, body=clean, intent=pred.intent,
        confidence=round(pred.confidence, 3), order_id=ids[0] if ids else None,
        route=decision.route, reasons="; ".join(decision.reasons), draft=decision.draft, state=state,
        workspace=msg.workspace,
    )
    return {
        "ticket_id": tid, "duplicate": False, "intent": pred.intent, "confidence": round(pred.confidence, 3),
        "classified_by": tier,
        "route": decision.route, "reasons": decision.reasons, "draft": decision.draft,
    }


@app.get("/review-queue")
def review_queue(workspace: str = ""):
    return crm.queue(workspace)


def _pending(ticket_id: int, workspace: str = "") -> dict:
    t = crm.ticket(ticket_id)
    if not t or (t.get("workspace") or "") != workspace:
        raise HTTPException(404, "ticket not found")
    if t["state"] != "needs_review":
        raise HTTPException(409, f"ticket is already {t['state']}")
    return t


@app.post("/review/{ticket_id}/approve")
def approve(ticket_id: int, body: Approve):
    t = _pending(ticket_id, body.workspace)
    draft = body.edited_draft or t["draft"]
    crm.set_state(ticket_id, "sent", draft)
    return {"ticket_id": ticket_id, "state": "sent", "reply": draft, "to": t["sender"]}


@app.post("/review/{ticket_id}/reject")
def reject(ticket_id: int, workspace: str = ""):
    _pending(ticket_id, workspace)
    crm.set_state(ticket_id, "manual")
    return {"ticket_id": ticket_id, "state": "manual"}


@app.get("/tickets")
def tickets(workspace: str = "", limit: int = 20):
    rows = crm.db.execute("SELECT id, sender, intent, confidence, route, state, reasons, created_at FROM tickets "
                          "WHERE workspace=? ORDER BY id DESC LIMIT ?", (workspace, min(limit, 100))).fetchall()
    return [dict(r) for r in rows]
