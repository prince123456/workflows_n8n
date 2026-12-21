import threading
from datetime import date, datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app import db as dbm
from app.main import DEMO_KEYS, app
from app.scheduling import BookingError, available_slots, book

c = TestClient(app)
DAY = (date.today() + timedelta(days=7)).isoformat()


def new(start, staff=1, service=1, key=None, slug="glow-surat", phone="9876543210"):
    h = {"Idempotency-Key": key} if key else {}
    return c.post(f"/t/{slug}/bookings", headers=h,
                  json={"service_id": service, "staff_id": staff, "start": start, "name": "Riya", "phone": phone})


def test_book_and_slot_disappears():
    r = new(f"{DAY}T11:00")
    assert r.status_code == 201
    slots = c.get("/t/glow-surat/availability", params={"service_id": 1, "staff_id": 1, "day": DAY}).json()["slots"]
    assert not any("T11:00" in s for s in slots)


def test_overlapping_booking_rejected():
    assert new(f"{DAY}T14:00", service=2).status_code == 201       # 60-min spa 14:00-15:00
    assert new(f"{DAY}T14:30", service=1).status_code == 409       # 30-min cut inside it
    assert new(f"{DAY}T14:30", service=1, staff=2).status_code == 201  # other stylist is free


def test_concurrent_requests_for_one_slot(tmp_path):
    """10 customers hit 'Book' for the same slot at once, each on its own DB
    connection (like separate server workers). Exactly one must win."""
    path = str(tmp_path / "race.db")
    seed = dbm.connect(path)
    dbm.seed_demo(seed)
    t = dict(seed.execute("SELECT * FROM tenants WHERE id=1").fetchone())
    svc = dict(seed.execute("SELECT * FROM services WHERE id=1").fetchone())
    wins, errors, barrier = [], [], threading.Barrier(10)

    def attempt(i):
        conn = dbm.connect(path)
        barrier.wait()
        try:
            wins.append(book(conn, t, svc, 1, f"{DAY}T16:00", f"user{i}", "9876543210", None))
        except BookingError as e:
            errors.append(e.code)

    threads = [threading.Thread(target=attempt, args=(i,)) for i in range(10)]
    [th.start() for th in threads]
    [th.join() for th in threads]
    assert len(wins) == 1 and errors == [409] * 9
    assert seed.execute("SELECT COUNT(*) FROM bookings").fetchone()[0] == 1


def test_idempotent_retry_returns_same_booking():
    a = new(f"{DAY}T12:00", key="abc-123").json()
    b = new(f"{DAY}T12:00", key="abc-123").json()
    assert a["booking_id"] == b["booking_id"]


def test_validation():
    assert new(f"{DAY}T08:00").status_code == 422                  # before opening
    assert new(f"{DAY}T12:10").status_code == 422                  # not on the slot grid
    assert new("2020-01-01T11:00").status_code == 422              # past
    assert new(f"{DAY}T13:00", phone="12ab").status_code == 422    # bad phone


def test_tenant_isolation():
    # Surat salon's service id 1 / staff id 1 don't exist for the London clinic
    assert new(f"{DAY}T10:00", slug="smile-london", service=1, staff=1).status_code == 404
    london = c.get("/admin/bookings", headers={"X-API-Key": DEMO_KEYS["smile-london"]}).json()
    assert all(b["tenant_id"] == 2 for b in london)
    assert c.get("/admin/bookings", headers={"X-API-Key": "sk_wrong"}).status_code == 401


def test_cancel_needs_signed_link_and_respects_cutoff():
    r = new(f"{DAY}T17:00").json()
    bid, tok = r["booking_id"], r["manage_token"]
    assert c.post(f"/t/glow-surat/bookings/{bid}/cancel", params={"token": "0" * 32}).status_code == 403
    assert c.post(f"/t/glow-surat/bookings/{bid}/cancel", params={"token": tok}).json()["status"] == "cancelled"
    assert new(f"{DAY}T17:00").status_code == 201  # slot is free again


def test_dst_opening_hours_follow_local_time():
    db = dbm.connect(":memory:")
    dbm.seed_demo(db)
    t = dict(db.execute("SELECT * FROM tenants WHERE slug='smile-london'").fetchone())
    svc = dict(db.execute("SELECT * FROM services WHERE tenant_id=?", (t["id"],)).fetchone())
    past = datetime(2020, 1, 1, tzinfo=timezone.utc)
    winter = available_slots(db, t, svc, 3, date(2027, 1, 12), now=past)[0]
    summer = available_slots(db, t, svc, 3, date(2027, 7, 13), now=past)[0]
    assert winter.startswith("2027-01-12T09:00") and winter.endswith("+00:00")   # GMT
    assert summer.startswith("2027-07-13T09:00") and summer.endswith("+01:00")   # BST, still 9am locally
