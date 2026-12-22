# 06 · Booking SaaS MVP, hardened for launch

> **Live:** [book.dworld.store](https://book.dworld.store) · **Case study:** [portfolio.dworld.store/p/booking-system](https://portfolio.dworld.store/p/booking-system)
>
> The production deployment is a Cloudflare Worker + D1 port of this engine (`portfolio/edge/`), used for Dworld's own discovery calls at book.dworld.store: atomic no-overlap insert, idempotency keys, HMAC manage links and an email to Dworld on every booking. This folder keeps the multi-tenant FastAPI version with its tests.

**Service:** AI websites & vibe coding · **Stack:** Python, FastAPI, SQLite (Postgres-ready), vanilla JS, Docker, GitHub Actions

## The business problem

A founder vibe-coded a booking app for salons and clinics in a weekend. The demo looked great, then the pilot customers found the real problems: two customers booked the same 4 pm slot, a London clinic's slots shifted by an hour when the clocks changed, one salon could see another salon's bookings by changing a number in the URL, and a flaky mobile connection created duplicate bookings. This project is the "after": the same product, rebuilt so it survives real users.

## The hard parts (the bugs AI prototypes usually ship with)

| Bug in the prototype | Fix in this build | Proven by |
|---|---|---|
| **Double booking under load** | Overlap check and insert happen inside one `BEGIN IMMEDIATE` transaction, so concurrent requests are serialised. | 10 threads on separate DB connections race for one slot: exactly 1 booking, 9 × HTTP 409 |
| **Overlapping durations** | Overlap is checked by time ranges (`start < other_end AND end > other_start`), not by "same start time". | A 30-min cut can't land inside a 60-min spa |
| **Timezones and daylight saving** | Stored in UTC, generated and displayed in the business's own IANA timezone. | London opens at 09:00 local in both January (UTC+0) and July (UTC+1) |
| **Tenant data leaks (IDOR)** | Every lookup is by id **and** tenant. Another tenant's records return 404. Admin keys are stored hashed and resolve to exactly one tenant. | Cross-tenant booking and admin access tests |
| **Duplicate bookings on retry** | `Idempotency-Key` header: a retried request returns the original booking. | Same key twice → same booking id |
| **Anyone can cancel anything** | Cancel links carry an HMAC token, and a configurable cutoff (default 2 hours) blocks late cancellations. | Forged token → 403; slot frees after a valid cancel |
| **Garbage input** | Phone and name validation, opening hours, slot grid, no past bookings. | Validation tests |

## Architecture

```mermaid
flowchart LR
  U[Customer booking page] -->|public API| A[FastAPI]
  O[Business owner] -->|X-API-Key| A
  A --> S[Scheduling core: slots, overlap, tz]
  S --> D[(SQLite / Postgres)]
  CI[GitHub Actions] -->|pytest on every push| A
```

## Run it

```bash
pip install -r requirements.txt
python -m pytest -q                       # 8 tests
uvicorn app.main:app --reload             # open http://localhost:8000 for the booking page
docker build -t booking-mvp . && docker run -p 8000:8000 booking-mvp
```

Demo admin API keys are printed once at startup (only their hashes are stored).

## What production adds

Postgres with a `tstzrange` exclusion constraint as a second line of defence against overlaps, staff-specific hours and breaks, WhatsApp/SMS reminders (see project 05), payments for no-show protection, and error monitoring (Sentry).
