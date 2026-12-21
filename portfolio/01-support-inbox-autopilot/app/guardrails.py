"""PII redaction and entity extraction, run before anything leaves our server."""
from __future__ import annotations

import re

ORDER_RE = re.compile(r"\b([A-Z]-\d{4,})\b")
EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
PHONE_RE = re.compile(r"(?<!\d)(?:\+?91[\s-]?)?[6-9]\d{9}(?!\d)")
CARD_RE = re.compile(r"\b(?:\d[ -]?){13,16}\b")

ESCALATION_WORDS = ("legal action", "lawyer", "consumer court", "social media", "unacceptable",
                    "third time", "worst", "fraud", "police")


def redact(text: str) -> str:
    text = CARD_RE.sub("[CARD]", text)
    text = EMAIL_RE.sub("[EMAIL]", text)
    text = PHONE_RE.sub("[PHONE]", text)
    return text


def order_ids(text: str) -> list[str]:
    return ORDER_RE.findall(text.upper())


def risk_flags(text: str) -> list[str]:
    low = text.lower()
    return [w for w in ESCALATION_WORDS if w in low]
