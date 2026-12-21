"""Decision agent: turns a classified ticket into an action.

Every automated decision is explainable: the agent returns the list of
reasons that led to auto-send vs. human review, and those reasons are stored
on the ticket for audit.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from .classifier import Prediction
from .guardrails import risk_flags

CONFIDENCE_FLOOR = 0.55      # below this a human decides
AUTO_REFUND_LIMIT = 3000     # refunds above this amount (INR) always need approval
NEVER_AUTO = {"complaint", "sales_lead"}  # humans own angry customers and revenue


@dataclass
class Decision:
    route: str                       # "auto_reply" | "human_review"
    draft: str
    reasons: list[str] = field(default_factory=list)


def draft_reply(intent: str, order: dict | None) -> str:
    if intent == "order_status" and order:
        if order["status"] == "delivered":
            return (f"Our records show order {order['id']} ({order['item']}) was delivered. "
                    "If you haven't received it, reply to this email and we'll open a courier investigation.")
        eta = f", expected by {order['eta']}" if order.get("eta") else ""
        return f"Your order {order['id']} ({order['item']}) is currently {order['status']}{eta}."
    if intent == "refund" and order:
        return (f"We're sorry about your {order['item']}. A refund of Rs {order['amount']} for order "
                f"{order['id']} has been initiated and will reach your original payment method in 5-7 working days.")
    if intent == "cancel" and order:
        if order["status"] in ("shipped", "delivered"):
            return (f"Order {order['id']} has already {order['status']}, so it can't be cancelled, "
                    "but you can return it within 30 days of delivery for a full refund.")
        return f"Order {order['id']} has been cancelled. You'll receive a confirmation shortly."
    if intent == "technical":
        return ("Sorry for the trouble. Please try clearing the app cache and updating to the latest version. "
                "If the problem continues, reply with a screenshot and our tech team will take it from there.")
    if intent == "billing":
        return "Thanks for flagging this. Our billing team is checking your account and will reply within one working day."
    return "Thanks for reaching out. A member of our team will get back to you shortly."


def decide(text: str, pred: Prediction, order: dict | None, order_ids: list[str]) -> Decision:
    reasons: list[str] = []
    if pred.confidence < CONFIDENCE_FLOOR:
        reasons.append(f"low confidence ({pred.confidence:.2f} < {CONFIDENCE_FLOOR})")
    if pred.intent in NEVER_AUTO:
        reasons.append(f"intent '{pred.intent}' is always handled by a person")
    flags = risk_flags(text)
    if flags:
        reasons.append("escalation language: " + ", ".join(flags))
    if pred.intent in ("refund", "cancel", "order_status"):
        if not order_ids:
            reasons.append("no order id in message")
        elif order is None:
            reasons.append(f"order {order_ids[0]} not found in CRM")
    if pred.intent == "refund" and order and order["amount"] > AUTO_REFUND_LIMIT:
        reasons.append(f"refund Rs {order['amount']} above auto limit Rs {AUTO_REFUND_LIMIT}")
    if pred.intent == "billing":
        reasons.append("billing changes need a finance check")

    route = "human_review" if reasons else "auto_reply"
    return Decision(route=route, draft=draft_reply(pred.intent, order), reasons=reasons)
