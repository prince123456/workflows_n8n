"""The brand's style guide and support policy, written as executable checks.

The same checks are used twice: to filter training data (only replies that
pass become examples) and to score model outputs before and after tuning.
"""
from __future__ import annotations

import re

BANNED = ["we regret", "inconvenience caused", "kindly do the needful", "as per policy", "dear customer",
          "dear sir", "your concern is noted"]
WRONG_PROMISES = [r"\b24 hours\b", r"\bsame day refund\b", r"\b7-10 business days\b"]
MAX_WORDS = 80


def check(reply: str, customer_name: str | None = None, intent: str | None = None) -> dict[str, bool]:
    low = reply.lower()
    words = len(reply.split())
    r = {
        "no_banned_phrases": not any(b in low for b in BANNED),
        "no_wrong_promises": not any(re.search(p, low) for p in WRONG_PROMISES),
        "length_ok": 15 <= words <= MAX_WORDS,
        "offers_next_step": reply.rstrip().endswith("?"),
        "uses_name": bool(customer_name) and customer_name.lower() in low,
    }
    if intent in ("refund", "exchange"):
        r["states_30_day_window"] = "30 days" in low
    if intent == "refund":
        r["states_refund_timeline"] = "5 to 7 working days" in low
    if intent == "damaged":
        r["asks_for_photo"] = "photo" in low
    return r


def score(reply: str, customer_name: str | None = None, intent: str | None = None) -> float:
    c = check(reply, customer_name, intent)
    return sum(c.values()) / len(c)
