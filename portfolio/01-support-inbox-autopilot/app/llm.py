"""Optional second tier: ask an LLM to classify tickets the cheap model is unsure about.

Enabled only when ANTHROPIC_API_KEY is set. The LLM sees the *redacted* text
and must answer with one label from a closed list; anything else is ignored,
so a bad LLM response can never trigger an automated action on its own.
"""
from __future__ import annotations

import os

import httpx

LABELS = ["refund", "order_status", "cancel", "billing", "technical", "complaint", "sales_lead"]
MODEL = os.getenv("LLM_MODEL", "claude-haiku-4-5")


def enabled() -> bool:
    return bool(os.getenv("ANTHROPIC_API_KEY"))


def classify(text: str, timeout: float = 10.0) -> str | None:
    if not enabled():
        return None
    prompt = (
        "Classify this customer support message into exactly one label from: "
        + ", ".join(LABELS)
        + ". Reply with the label only.\n\nMessage:\n" + text[:4000]
    )
    try:
        r = httpx.post(
            "https://api.anthropic.com/v1/messages",
            headers={"x-api-key": os.environ["ANTHROPIC_API_KEY"], "anthropic-version": "2023-06-01"},
            json={"model": MODEL, "max_tokens": 10, "messages": [{"role": "user", "content": prompt}]},
            timeout=timeout,
        )
        r.raise_for_status()
        label = r.json()["content"][0]["text"].strip().lower()
    except (httpx.HTTPError, KeyError, IndexError):
        return None  # fail closed: ticket stays with a human
    return label if label in LABELS else None
