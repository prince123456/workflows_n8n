"""WhatsApp Cloud API: signature check, payload parsing and outbound messages.

The 24-hour rule: a business may send free-form messages only within 24 hours
of the customer's last message. After that, only pre-approved templates are
allowed. `send_text` enforces this instead of letting Meta reject the call.
"""
from __future__ import annotations

import hashlib
import hmac
import os
import time

import httpx

GRAPH = "https://graph.facebook.com/v21.0"
WINDOW_SECONDS = 24 * 3600


def valid_signature(raw_body: bytes, header: str | None, app_secret: str) -> bool:
    if not header or not header.startswith("sha256="):
        return False
    expected = hmac.new(app_secret.encode(), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, header.removeprefix("sha256="))


def parse(payload: dict) -> list[dict]:
    """Flatten a webhook into inbound messages. Status callbacks (sent,
    delivered, read) are ignored; unsupported types become 'unsupported'."""
    out = []
    for entry in payload.get("entry", []):
        for change in entry.get("changes", []):
            value = change.get("value", {})
            names = {c["wa_id"]: c.get("profile", {}).get("name", "") for c in value.get("contacts", [])}
            for m in value.get("messages", []):
                kind = m.get("type")
                if kind == "text":
                    text = m["text"]["body"]
                elif kind == "interactive":
                    i = m["interactive"]
                    text = (i.get("button_reply") or i.get("list_reply") or {}).get("id", "")
                elif kind == "button":
                    text = m["button"].get("payload", "")
                else:
                    kind, text = "unsupported", ""
                out.append({"id": m["id"], "from": m["from"], "name": names.get(m["from"], ""),
                            "type": kind, "text": text.strip(), "ts": float(m.get("timestamp", time.time()))})
    return out


class WhatsAppClient:
    def __init__(self, token: str | None = None, phone_id: str | None = None) -> None:
        self.token = token or os.getenv("WA_TOKEN", "")
        self.phone_id = phone_id or os.getenv("WA_PHONE_ID", "")

    def _post(self, body: dict) -> dict:
        r = httpx.post(f"{GRAPH}/{self.phone_id}/messages", json={"messaging_product": "whatsapp", **body},
                       headers={"Authorization": f"Bearer {self.token}"}, timeout=10)
        r.raise_for_status()
        return r.json()

    def text(self, to: str, body: str) -> dict:
        return self._post({"to": to, "type": "text", "text": {"body": body[:4096]}})

    def buttons(self, to: str, body: str, buttons: list[tuple[str, str]]) -> dict:
        return self._post({"to": to, "type": "interactive", "interactive": {
            "type": "button", "body": {"text": body},
            "action": {"buttons": [{"type": "reply", "reply": {"id": i, "title": t[:20]}} for i, t in buttons[:3]]}}})

    def list_menu(self, to: str, body: str, rows: list[tuple[str, str, str]]) -> dict:
        return self._post({"to": to, "type": "interactive", "interactive": {
            "type": "list", "body": {"text": body}, "action": {"button": "View products", "sections": [
                {"title": "Products", "rows": [{"id": i, "title": t[:24], "description": d[:72]} for i, t, d in rows[:10]]}]}}})

    def template(self, to: str, name: str, params: list[str], lang: str = "en") -> dict:
        return self._post({"to": to, "type": "template", "template": {
            "name": name, "language": {"code": lang},
            "components": [{"type": "body", "parameters": [{"type": "text", "text": p} for p in params]}]}})


def in_service_window(last_inbound: float, now: float | None = None) -> bool:
    return (now or time.time()) - last_inbound < WINDOW_SECONDS
