"""Tiny CRM backed by SQLite. In client projects this adapter wraps
HubSpot / Zoho / Freshdesk; the interface stays the same."""
from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone

SCHEMA = """
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, customer_email TEXT, item TEXT, amount INTEGER,
  status TEXT, eta TEXT
);
CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id TEXT UNIQUE,          -- idempotency key from the mail server
  workspace TEXT DEFAULT '',       -- web demo: each visitor sees only their own tickets
  sender TEXT, body TEXT, intent TEXT, confidence REAL,
  order_id TEXT, route TEXT, reasons TEXT, draft TEXT,
  state TEXT, created_at TEXT
);
"""

SEED = [
    ("A-1042", "riya@example.com", "headphones", 2499, "delivered", None),
    ("A-2077", "kabir@example.com", "air fryer", 6999, "shipped", "2026-12-24"),
    ("A-3150", "meera@example.com", "smart watch", 12999, "processing", "2026-12-28"),
]


class CRM:
    def __init__(self, path: str = ":memory:") -> None:
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.executescript(SCHEMA)
        self.db.executemany("INSERT OR IGNORE INTO orders VALUES (?,?,?,?,?,?)", SEED)
        self.db.commit()

    @contextmanager
    def tx(self):
        try:
            yield self.db
            self.db.commit()
        except Exception:
            self.db.rollback()
            raise

    def order(self, order_id: str) -> dict | None:
        row = self.db.execute("SELECT * FROM orders WHERE id=?", (order_id,)).fetchone()
        return dict(row) if row else None

    def ticket_by_message(self, message_id: str) -> dict | None:
        row = self.db.execute("SELECT * FROM tickets WHERE message_id=?", (message_id,)).fetchone()
        return dict(row) if row else None

    def ticket(self, ticket_id: int) -> dict | None:
        row = self.db.execute("SELECT * FROM tickets WHERE id=?", (ticket_id,)).fetchone()
        return dict(row) if row else None

    def save_ticket(self, **t) -> int:
        t.setdefault("created_at", datetime.now(timezone.utc).isoformat())
        cols = ",".join(t)
        with self.tx() as db:
            cur = db.execute(f"INSERT INTO tickets ({cols}) VALUES ({','.join('?' * len(t))})", tuple(t.values()))
        return int(cur.lastrowid)

    def set_state(self, ticket_id: int, state: str, draft: str | None = None) -> None:
        with self.tx() as db:
            if draft is None:
                db.execute("UPDATE tickets SET state=? WHERE id=?", (state, ticket_id))
            else:
                db.execute("UPDATE tickets SET state=?, draft=? WHERE id=?", (state, draft, ticket_id))

    def queue(self, workspace: str = "") -> list[dict]:
        rows = self.db.execute("SELECT * FROM tickets WHERE state='needs_review' AND workspace=? ORDER BY id",
                               (workspace,)).fetchall()
        return [dict(r) for r in rows]
