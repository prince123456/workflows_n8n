"""Schema and data access. Every query that touches tenant data takes a
tenant_id, so isolation is enforced in one place rather than in each route."""
from __future__ import annotations

import hashlib
import secrets
import sqlite3

SCHEMA = """
CREATE TABLE IF NOT EXISTS tenants (id INTEGER PRIMARY KEY, name TEXT, slug TEXT UNIQUE, tz TEXT,
  api_key_hash TEXT UNIQUE, open_hour INTEGER, close_hour INTEGER, slot_minutes INTEGER,
  cancel_cutoff_minutes INTEGER);
CREATE TABLE IF NOT EXISTS services (id INTEGER PRIMARY KEY, tenant_id INTEGER, name TEXT, minutes INTEGER, price INTEGER);
CREATE TABLE IF NOT EXISTS staff (id INTEGER PRIMARY KEY, tenant_id INTEGER, name TEXT);
CREATE TABLE IF NOT EXISTS bookings (id INTEGER PRIMARY KEY, tenant_id INTEGER, staff_id INTEGER, service_id INTEGER,
  customer_name TEXT, customer_phone TEXT, start_utc TEXT, end_utc TEXT, status TEXT, idem_key TEXT,
  UNIQUE (tenant_id, idem_key));
CREATE INDEX IF NOT EXISTS bk_staff_time ON bookings (staff_id, start_utc, end_utc);
"""


def hash_key(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()


def connect(path: str = ":memory:") -> sqlite3.Connection:
    db = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
    db.row_factory = sqlite3.Row
    db.executescript(SCHEMA)
    return db


def create_tenant(db, name, slug, tz, open_hour=10, close_hour=19, slot_minutes=30, cancel_cutoff_minutes=120):
    key = "sk_" + secrets.token_urlsafe(24)  # shown once, only the hash is stored
    cur = db.execute("INSERT INTO tenants (name, slug, tz, api_key_hash, open_hour, close_hour, slot_minutes,"
                     " cancel_cutoff_minutes) VALUES (?,?,?,?,?,?,?,?)",
                     (name, slug, tz, hash_key(key), open_hour, close_hour, slot_minutes, cancel_cutoff_minutes))
    return cur.lastrowid, key


def seed_demo(db):
    t1, k1 = create_tenant(db, "Glow Salon Surat", "glow-surat", "Asia/Kolkata")
    db.execute("INSERT INTO services (tenant_id, name, minutes, price) VALUES (?,?,?,?)", (t1, "Haircut", 30, 400))
    db.execute("INSERT INTO services (tenant_id, name, minutes, price) VALUES (?,?,?,?)", (t1, "Hair spa", 60, 1200))
    db.execute("INSERT INTO staff (tenant_id, name) VALUES (?,?)", (t1, "Asha"))
    db.execute("INSERT INTO staff (tenant_id, name) VALUES (?,?)", (t1, "Imran"))
    t2, k2 = create_tenant(db, "Smile Dental London", "smile-london", "Europe/London", open_hour=9, close_hour=17)
    db.execute("INSERT INTO services (tenant_id, name, minutes, price) VALUES (?,?,?,?)", (t2, "Check-up", 30, 60))
    db.execute("INSERT INTO staff (tenant_id, name) VALUES (?,?)", (t2, "Dr Patel"))
    return {"glow-surat": k1, "smile-london": k2}
