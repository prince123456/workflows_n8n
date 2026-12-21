// Booking tests against the real Worker code, with D1 emulated on node:sqlite.
//   python build.py && node --test test/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";

const here = new URL("..", import.meta.url).pathname;
const src = readFileSync(join(here, "dist/worker.js"), "utf8")
  .replace(/^import .*cloudflare:email.*$/m, "class EmailMessage { constructor(f, t, raw) { this.raw = raw; } }");
const file = join(mkdtempSync(join(tmpdir(), "w-")), "worker.mjs");
writeFileSync(file, src);
const worker = (await import(file)).default;

function d1(db) {  // minimal D1 shim: prepare().bind().first()/all()/run()
  return {
    prepare(sql) {
      let args = [];
      const st = { bind: (...a) => { args = a; return st; },
        first: async () => db.prepare(sql).get(...args) ?? null,
        all: async () => ({ results: db.prepare(sql).all(...args) }),
        run: async () => { const r = db.prepare(sql).run(...args); return { meta: { changes: r.changes, last_row_id: Number(r.lastInsertRowid) } }; } };
      return st;
    },
  };
}
function env() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(join(here, "schema.sql"), "utf8"));
  const sent = [];
  return { DB: d1(db), BOOK_SECRET: "s3cret", ADMIN_KEY: "admin-key", NOTIFY_EMAIL: { send: async m => sent.push(m) }, sent };
}
const ctx = { waitUntil: p => p };
const call = (e, path, init = {}) => worker.fetch(new Request("https://book.dworld.store" + path, init), e, ctx);
const post = (e, path, body, headers = {}) => call(e, path, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", ...headers } });

async function firstSlot(e, service = "discovery") {
  for (let i = 1; i < 30; i++) {
    const day = new Date(Date.now() + i * 86400000 + 330 * 60000).toISOString().slice(0, 10);
    const r = await (await call(e, `/api/slots?day=${day}&service=${service}`)).json();
    if (r.slots.length) return { day, slots: r.slots };
  }
}
const who = { name: "Asha Mehta", email: "asha@acme.in", company: "Acme" };

test("books a slot, removes it from availability, emails Dworld", async () => {
  const e = env();
  const { day, slots } = await firstSlot(e);
  const r = await post(e, "/api/bookings", { service: "discovery", start: slots[0], ...who });
  assert.equal(r.status, 201);
  const body = await r.json();
  assert.match(body.manage_url, /token=[0-9a-f]{32}/);
  const after = await (await call(e, `/api/slots?day=${day}&service=discovery`)).json();
  assert.ok(!after.slots.includes(slots[0]));
  assert.equal(e.sent.length, 1);
  assert.match(e.sent[0].raw, /Asha Mehta/);
});

test("ten simultaneous requests for one slot: exactly one wins", async () => {
  const e = env();
  const { slots } = await firstSlot(e);
  const res = await Promise.all(Array.from({ length: 10 }, (_, i) =>
    post(e, "/api/bookings", { service: "discovery", start: slots[1], ...who, email: `u${i}@acme.in` })));
  assert.deepEqual(res.map(r => r.status).sort(), [201, ...Array(9).fill(409)]);
});

test("a 60-minute session can't overlap an existing 30-minute call", async () => {
  const e = env();
  const { slots } = await firstSlot(e, "scoping");
  assert.equal((await post(e, "/api/bookings", { service: "discovery", start: slots[2], ...who })).status, 201);
  // scoping starting 30 min earlier would run into that call
  const earlier = new Date(new Date(slots[2]).getTime() - 30 * 60000).toISOString().replace(/\.\d{3}Z$/, "Z");
  assert.equal((await post(e, "/api/bookings", { service: "scoping", start: earlier, ...who })).status, 409);
});

test("idempotent retry returns the same booking", async () => {
  const e = env();
  const { slots } = await firstSlot(e);
  const h = { "idempotency-key": "retry-1" };
  const a = await (await post(e, "/api/bookings", { service: "discovery", start: slots[0], ...who }, h)).json();
  const b = await (await post(e, "/api/bookings", { service: "discovery", start: slots[0], ...who }, h)).json();
  assert.equal(a.booking.id, b.booking.id);
});

test("validation: off-grid, outside hours, past, bad email", async () => {
  const e = env();
  const { slots } = await firstSlot(e);
  const off = new Date(new Date(slots[0]).getTime() + 10 * 60000).toISOString();
  assert.equal((await post(e, "/api/bookings", { service: "discovery", start: off, ...who })).status, 422);
  assert.equal((await post(e, "/api/bookings", { service: "discovery", start: "2020-01-06T05:00:00Z", ...who })).status, 422);
  assert.equal((await post(e, "/api/bookings", { service: "discovery", start: slots[0], ...who, email: "nope" })).status, 422);
  assert.equal((await post(e, "/api/bookings", { service: "lunch", start: slots[0], ...who })).status, 422);
});

test("manage link: forged token rejected, real token cancels and frees the slot", async () => {
  const e = env();
  const { day, slots } = await firstSlot(e);
  const { booking, manage_url } = await (await post(e, "/api/bookings", { service: "discovery", start: slots[0], ...who })).json();
  const token = new URL(manage_url).searchParams.get("token");
  assert.equal((await post(e, `/api/bookings/${booking.id}/cancel?token=${"0".repeat(32)}`, {})).status, 403);
  assert.equal((await post(e, `/api/bookings/${booking.id}/cancel?token=${token}`, {})).status, 200);
  const after = await (await call(e, `/api/slots?day=${day}&service=discovery`)).json();
  assert.ok(after.slots.includes(slots[0]));
});

test("admin list needs the key", async () => {
  const e = env();
  assert.equal((await call(e, "/api/admin/bookings")).status, 401);
  assert.equal((await call(e, "/api/admin/bookings", { headers: { "x-admin-key": "admin-key" } })).status, 200);
});

test("security headers on every response", async () => {
  const r = await call(env(), "/");
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  assert.match(r.headers.get("strict-transport-security"), /max-age/);
});
