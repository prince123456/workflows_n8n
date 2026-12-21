"""SQLite store: catalog with stock, carts, orders, processed message ids,
opt-outs and a CRM outbox (transactional outbox pattern)."""
from __future__ import annotations

import json
import sqlite3
import time

SCHEMA = """
CREATE TABLE IF NOT EXISTS products (sku TEXT PRIMARY KEY, name TEXT, price INTEGER, stock INTEGER);
CREATE TABLE IF NOT EXISTS sessions (wa_id TEXT PRIMARY KEY, state TEXT, data TEXT, last_inbound REAL);
CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY AUTOINCREMENT, wa_id TEXT, sku TEXT, qty INTEGER,
  amount INTEGER, address TEXT, status TEXT, created REAL);
CREATE TABLE IF NOT EXISTS processed (message_id TEXT PRIMARY KEY, at REAL);
CREATE TABLE IF NOT EXISTS optouts (wa_id TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, payload TEXT,
  attempts INTEGER DEFAULT 0, done INTEGER DEFAULT 0);
"""

CATALOG = [("TEA01", "Assam Gold Tea 500g", 349, 40), ("CHAI2", "Masala Chai Mix 250g", 199, 25),
           ("HONEY", "Wild Forest Honey 1kg", 699, 3)]  # starter catalog; editable per sandbox in the web app


class Store:
    shop_name = "Chai Co."

    def __init__(self, path: str = ":memory:") -> None:
        self.db = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
        self.db.row_factory = sqlite3.Row
        self.db.executescript(SCHEMA)
        self.db.executemany("INSERT OR IGNORE INTO products VALUES (?,?,?,?)", CATALOG)

    # --- idempotency ---------------------------------------------------------
    def first_time(self, message_id: str) -> bool:
        """WhatsApp redelivers webhooks; process each message id exactly once."""
        cur = self.db.execute("INSERT OR IGNORE INTO processed VALUES (?,?)", (message_id, time.time()))
        return cur.rowcount == 1

    # --- sessions --------------------------------------------------------------
    def session(self, wa_id: str) -> dict:
        r = self.db.execute("SELECT * FROM sessions WHERE wa_id=?", (wa_id,)).fetchone()
        if not r:
            return {"state": "start", "data": {}, "last_inbound": 0.0}
        return {"state": r["state"], "data": json.loads(r["data"]), "last_inbound": r["last_inbound"]}

    def save_session(self, wa_id: str, state: str, data: dict, last_inbound: float | None = None) -> None:
        prev = self.session(wa_id)["last_inbound"]
        self.db.execute("INSERT OR REPLACE INTO sessions VALUES (?,?,?,?)",
                        (wa_id, state, json.dumps(data), last_inbound if last_inbound is not None else prev))

    # --- catalog / orders ------------------------------------------------------
    def all_products(self) -> list[dict]:
        return [dict(r) for r in self.db.execute("SELECT * FROM products ORDER BY sku")]

    def upsert_product(self, sku: str, name: str, price: int, stock: int) -> None:
        self.db.execute("INSERT INTO products VALUES (?,?,?,?) ON CONFLICT(sku) DO UPDATE SET name=excluded.name, "
                        "price=excluded.price, stock=excluded.stock", (sku, name, price, stock))

    def delete_product(self, sku: str) -> None:
        self.db.execute("DELETE FROM products WHERE sku=?", (sku,))

    def all_orders(self) -> list[dict]:
        return [dict(r) for r in self.db.execute("SELECT * FROM orders ORDER BY id DESC LIMIT 50")]

    def products(self) -> list[dict]:
        return [dict(r) for r in self.db.execute("SELECT * FROM products WHERE stock > 0 ORDER BY sku")]

    def product(self, sku: str) -> dict | None:
        r = self.db.execute("SELECT * FROM products WHERE sku=?", (sku,)).fetchone()
        return dict(r) if r else None

    def place_order(self, wa_id: str, sku: str, qty: int, address: str) -> int | None:
        """Reserve stock and create the order atomically. Two customers racing
        for the last jar of honey can't both get it."""
        self.db.execute("BEGIN IMMEDIATE")
        try:
            cur = self.db.execute("UPDATE products SET stock = stock - ? WHERE sku=? AND stock >= ?", (qty, sku, qty))
            if cur.rowcount != 1:
                self.db.execute("ROLLBACK")
                return None
            price = self.product(sku)["price"]
            cur = self.db.execute(
                "INSERT INTO orders (wa_id, sku, qty, amount, address, status, created) VALUES (?,?,?,?,?,?,?)",
                (wa_id, sku, qty, price * qty, address, "confirmed", time.time()))
            oid = int(cur.lastrowid)
            # outbox row is written in the SAME transaction as the order, so the CRM
            # can never miss an order even if the CRM is down right now
            self.db.execute("INSERT INTO outbox (kind, payload) VALUES (?,?)",
                            ("order.created", json.dumps({"order_id": oid, "wa_id": wa_id, "sku": sku,
                                                          "qty": qty, "amount": price * qty})))
            self.db.execute("COMMIT")
            return oid
        except Exception:
            self.db.execute("ROLLBACK")
            raise

    def orders_for(self, wa_id: str) -> list[dict]:
        return [dict(r) for r in self.db.execute("SELECT * FROM orders WHERE wa_id=? ORDER BY id DESC", (wa_id,))]

    # --- opt-out & outbox ------------------------------------------------------
    def opt_out(self, wa_id: str) -> None:
        self.db.execute("INSERT OR IGNORE INTO optouts VALUES (?)", (wa_id,))

    def opted_out(self, wa_id: str) -> bool:
        return self.db.execute("SELECT 1 FROM optouts WHERE wa_id=?", (wa_id,)).fetchone() is not None

    def pending_outbox(self) -> list[dict]:
        return [dict(r) for r in self.db.execute("SELECT * FROM outbox WHERE done=0 AND attempts < 8 ORDER BY id")]

    def outbox_result(self, oid: int, ok: bool) -> None:
        self.db.execute("UPDATE outbox SET attempts = attempts + 1, done = ? WHERE id=?", (int(ok), oid))
