"""Availability and booking logic, timezone-aware.

Times are stored in UTC and shown in the business's own timezone. Slots are
generated in local time, so a London clinic that opens at 9:00 still opens at
9:00 after the clocks change (UTC 09:00 in winter, 08:00 in summer).
"""
from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo


class BookingError(Exception):
    def __init__(self, code: int, msg: str):
        super().__init__(msg)
        self.code, self.msg = code, msg


def utc(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse_utc(s: str) -> datetime:
    return datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)


def overlaps(db, staff_id: int, start: str, end: str) -> bool:
    # ISO-8601 UTC strings sort chronologically, so string compare is exact
    return db.execute("SELECT 1 FROM bookings WHERE staff_id=? AND status='confirmed' AND start_utc < ? AND end_utc > ?",
                      (staff_id, end, start)).fetchone() is not None


def available_slots(db, tenant: dict, service: dict, staff_id: int, day: date, now: datetime | None = None) -> list[str]:
    tz = ZoneInfo(tenant["tz"])
    now = now or datetime.now(timezone.utc)
    cur = datetime.combine(day, time(tenant["open_hour"]), tz)
    close = datetime.combine(day, time(tenant["close_hour"]), tz)
    out = []
    while cur + timedelta(minutes=service["minutes"]) <= close:
        end = cur + timedelta(minutes=service["minutes"])
        if cur > now and not overlaps(db, staff_id, utc(cur), utc(end)):
            out.append(cur.isoformat())
        cur += timedelta(minutes=tenant["slot_minutes"])
    return out


def book(db, tenant: dict, service: dict, staff_id: int, start_local: str, name: str, phone: str,
         idem_key: str | None, now: datetime | None = None) -> int:
    now = now or datetime.now(timezone.utc)
    tz = ZoneInfo(tenant["tz"])
    start = datetime.fromisoformat(start_local)
    start = start.replace(tzinfo=tz) if start.tzinfo is None else start.astimezone(tz)
    end = start + timedelta(minutes=service["minutes"])
    if start <= now:
        raise BookingError(422, "slot is in the past")
    if start.time() < time(tenant["open_hour"]) or end > datetime.combine(start.date(), time(tenant["close_hour"]), tz):
        raise BookingError(422, "outside opening hours")
    if (start.minute + start.hour * 60 - tenant["open_hour"] * 60) % tenant["slot_minutes"]:
        raise BookingError(422, "not a valid slot start")

    # BEGIN IMMEDIATE takes the write lock before checking, so two requests for
    # the same slot are serialised: the second one sees the first booking.
    db.execute("BEGIN IMMEDIATE")
    try:
        if idem_key:
            prev = db.execute("SELECT id FROM bookings WHERE tenant_id=? AND idem_key=?", (tenant["id"], idem_key)).fetchone()
            if prev:
                db.execute("COMMIT")
                return prev["id"]  # client retried after a timeout: same booking, not a new one
        if overlaps(db, staff_id, utc(start), utc(end)):
            raise BookingError(409, "slot already taken")
        cur = db.execute("INSERT INTO bookings (tenant_id, staff_id, service_id, customer_name, customer_phone, start_utc,"
                         " end_utc, status, idem_key) VALUES (?,?,?,?,?,?,?,?,?)",
                         (tenant["id"], staff_id, service["id"], name, phone, utc(start), utc(end), "confirmed", idem_key))
        db.execute("COMMIT")
        return cur.lastrowid
    except Exception:
        db.execute("ROLLBACK")
        raise


def cancel(db, tenant: dict, booking: dict, now: datetime | None = None) -> None:
    now = now or datetime.now(timezone.utc)
    if booking["status"] != "confirmed":
        raise BookingError(409, "booking is not active")
    if parse_utc(booking["start_utc"]) - now < timedelta(minutes=tenant["cancel_cutoff_minutes"]):
        raise BookingError(422, f"bookings can't be cancelled less than {tenant['cancel_cutoff_minutes']} minutes before")
    db.execute("UPDATE bookings SET status='cancelled' WHERE id=? AND tenant_id=?", (booking["id"], tenant["id"]))
