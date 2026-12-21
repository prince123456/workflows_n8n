"""FastAPI service called by the n8n workflow (or any mail/webhook source).

POST /inbound              classify + decide + store (idempotent on message_id)
GET  /review-queue         tickets waiting for a person
POST /review/{id}/approve  human approves (optionally edits) the draft
POST /review/{id}/reject   human takes over manually
"""
from __future__ import annotations

import os

from fastapi import FastAPI, HTTPException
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
    body: str


class Approve(BaseModel):
    edited_draft: str | None = None


@app.get("/health")
def health():
    return {"ok": True}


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
    decision.reasons.extend(ids_note)
    if ids_note:
        decision.route = "human_review"

    state = "sent" if decision.route == "auto_reply" else "needs_review"
    tid = crm.save_ticket(
        message_id=msg.message_id, sender=msg.sender, body=clean, intent=pred.intent,
        confidence=round(pred.confidence, 3), order_id=ids[0] if ids else None,
        route=decision.route, reasons="; ".join(decision.reasons), draft=decision.draft, state=state,
    )
    return {
        "ticket_id": tid, "duplicate": False, "intent": pred.intent, "confidence": round(pred.confidence, 3),
        "classified_by": tier,
        "route": decision.route, "reasons": decision.reasons, "draft": decision.draft,
    }


@app.get("/review-queue")
def review_queue():
    return crm.queue()


def _pending(ticket_id: int) -> dict:
    t = crm.ticket(ticket_id)
    if not t:
        raise HTTPException(404, "ticket not found")
    if t["state"] != "needs_review":
        raise HTTPException(409, f"ticket is already {t['state']}")
    return t


@app.post("/review/{ticket_id}/approve")
def approve(ticket_id: int, body: Approve):
    t = _pending(ticket_id)
    draft = body.edited_draft or t["draft"]
    crm.set_state(ticket_id, "sent", draft)
    return {"ticket_id": ticket_id, "state": "sent", "reply": draft, "to": t["sender"]}


@app.post("/review/{ticket_id}/reject")
def reject(ticket_id: int):
    _pending(ticket_id)
    crm.set_state(ticket_id, "manual")
    return {"ticket_id": ticket_id, "state": "manual"}
