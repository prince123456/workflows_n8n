"""Multi-tenant booking API + a minimal booking page.

Public (customers):
  GET  /t/{slug}/services
  GET  /t/{slug}/availability?service_id=&staff_id=&day=YYYY-MM-DD
  POST /t/{slug}/bookings                (Idempotency-Key header supported)
  POST /t/{slug}/bookings/{id}/cancel?token=   (signed link sent to the customer)
Admin (business owner, X-API-Key header):
  GET  /admin/bookings?day=YYYY-MM-DD
"""
from __future__ import annotations

import hashlib
import hmac
import os
import re
from datetime import date, datetime, time, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, field_validator

from . import db as dbm
from .scheduling import BookingError, available_slots, book, cancel, utc

SECRET = os.getenv("APP_SECRET", "dev-only-secret-change-me").encode()
app = FastAPI(title="Booking SaaS MVP", version="1.0.0")
db = dbm.connect(os.getenv("DB_PATH", ":memory:"))
DEMO_KEYS = dbm.seed_demo(db) if not db.execute("SELECT 1 FROM tenants").fetchone() else {}
for _slug, _key in DEMO_KEYS.items():  # API keys are only ever shown once, at creation
    print(f"demo admin key for {_slug}: {_key}")


@app.exception_handler(BookingError)
def booking_error(_: Request, e: BookingError):
    return JSONResponse({"detail": e.msg}, status_code=e.code)


def tenant_by_slug(slug: str) -> dict:
    t = db.execute("SELECT * FROM tenants WHERE slug=?", (slug,)).fetchone()
    if not t:
        raise HTTPException(404, "business not found")
    return dict(t)


def tenant_by_key(key: str | None) -> dict:
    t = db.execute("SELECT * FROM tenants WHERE api_key_hash=?", (dbm.hash_key(key or ""),)).fetchone()
    if not t:
        raise HTTPException(401, "invalid API key")
    return dict(t)


def owned(table: str, row_id: int, tenant_id: int) -> dict:
    # Looking up by id AND tenant means another tenant's ids simply don't exist (404, not 403)
    r = db.execute(f"SELECT * FROM {table} WHERE id=? AND tenant_id=?", (row_id, tenant_id)).fetchone()
    if not r:
        raise HTTPException(404, f"{table[:-1]} not found")
    return dict(r)


def manage_token(tenant_id: int, booking_id: int) -> str:
    return hmac.new(SECRET, f"{tenant_id}:{booking_id}".encode(), hashlib.sha256).hexdigest()[:32]


class NewBooking(BaseModel):
    service_id: int
    staff_id: int
    start: str               # local time at the business, e.g. 2027-01-05T10:30
    name: str
    phone: str

    @field_validator("phone")
    @classmethod
    def phone_ok(cls, v: str) -> str:
        digits = re.sub(r"[\s-]", "", v)
        if not re.fullmatch(r"\+?\d{10,13}", digits):
            raise ValueError("enter a valid phone number")
        return digits

    @field_validator("name")
    @classmethod
    def name_ok(cls, v: str) -> str:
        v = v.strip()
        if not 2 <= len(v) <= 60:
            raise ValueError("name must be 2-60 characters")
        return v


@app.get("/")
def page():
    return FileResponse(Path(__file__).resolve().parents[1] / "static" / "index.html")


@app.get("/t/{slug}/services")
def services(slug: str):
    t = tenant_by_slug(slug)
    svc = [dict(r) for r in db.execute("SELECT id, name, minutes, price FROM services WHERE tenant_id=?", (t["id"],))]
    staff = [dict(r) for r in db.execute("SELECT id, name FROM staff WHERE tenant_id=?", (t["id"],))]
    return {"business": t["name"], "timezone": t["tz"], "services": svc, "staff": staff}


@app.get("/t/{slug}/availability")
def availability(slug: str, service_id: int, staff_id: int, day: date):
    t = tenant_by_slug(slug)
    svc, _ = owned("services", service_id, t["id"]), owned("staff", staff_id, t["id"])
    return {"timezone": t["tz"], "slots": available_slots(db, t, svc, staff_id, day)}


@app.post("/t/{slug}/bookings", status_code=201)
def create(slug: str, body: NewBooking, idempotency_key: str | None = Header(default=None)):
    t = tenant_by_slug(slug)
    svc, _ = owned("services", body.service_id, t["id"]), owned("staff", body.staff_id, t["id"])
    bid = book(db, t, svc, body.staff_id, body.start, body.name, body.phone, idempotency_key)
    return {"booking_id": bid, "manage_token": manage_token(t["id"], bid)}


@app.post("/t/{slug}/bookings/{booking_id}/cancel")
def cancel_booking(slug: str, booking_id: int, token: str):
    t = tenant_by_slug(slug)
    if not hmac.compare_digest(token, manage_token(t["id"], booking_id)):
        raise HTTPException(403, "invalid link")
    cancel(db, t, owned("bookings", booking_id, t["id"]))
    return {"booking_id": booking_id, "status": "cancelled"}


@app.get("/admin/bookings")
def admin_bookings(day: date | None = None, x_api_key: str | None = Header(default=None)):
    t = tenant_by_key(x_api_key)
    q = "SELECT * FROM bookings WHERE tenant_id=?"
    args: list = [t["id"]]
    if day:
        # "today" means the business's local day, converted to a UTC range
        start = datetime.combine(day, time(0), ZoneInfo(t["tz"]))
        q += " AND start_utc >= ? AND start_utc < ?"
        args += [utc(start), utc(start + timedelta(days=1))]
    return [dict(r) for r in db.execute(q + " ORDER BY start_utc", args)]
