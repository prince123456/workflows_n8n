// Dworld portfolio edge: one Cloudflare Worker for every *.dworld.store portfolio host.
//
//   portfolio.dworld.store  hub page (pre-warms the apps behind it)
//   book.dworld.store       real discovery-call booking, stored in D1, emails Dworld on every booking
//   inbox | rag | invoice | tune | whatsapp .dworld.store
//                           reverse proxy to the Python apps on Render, with a
//                           "waking up" screen while a free instance cold-starts
//
// HTML for the hub and booking pages is inlined at build time (see build.py).
import { EmailMessage } from "cloudflare:email";

const APPS = {
  inbox: { origin: "https://dworld-inbox.onrender.com", name: "Support Inbox Autopilot" },
  rag: { origin: "https://dworld-rag.onrender.com", name: "Knowledge Assistant" },
  invoice: { origin: "https://dworld-invoice.onrender.com", name: "Invoice Extraction" },
  tune: { origin: "https://dworld-tune.onrender.com", name: "Brand Voice Studio" },
  whatsapp: { origin: "https://dworld-whatsapp.onrender.com", name: "WhatsApp Order Assistant" },
};

// ---- booking configuration (Dworld's availability, India time) ----
const TZ_OFFSET_MIN = 330;                 // IST = UTC+05:30, no daylight saving
const OPEN_DAYS = [1, 2, 3, 4, 5];         // Mon–Fri
const OPEN_HOUR = 10, CLOSE_HOUR = 18;     // 10:00–18:00 IST
const SLOT_MIN = 30;
const MIN_NOTICE_H = 12, HORIZON_DAYS = 30;
const HOST = "Darshan Kachhadiya";
const NOTIFY = "pdar7103@gmail.com";
const SERVICES = {
  discovery: { name: "Discovery call", minutes: 30, blurb: "Talk through your idea, data and goals. We'll tell you honestly whether AI is the right fit." },
  scoping: { name: "Project scoping session", minutes: 60, blurb: "Go deeper on architecture, timeline and budget for a defined project." },
};

const SEC_HEADERS = {
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const sub = url.hostname.split(".")[0];
    try {
      let res;
      const P = await pages();
      if (url.pathname === "/__dw/kit.css") return secure(new Response(P.css, { headers: { "content-type": "text/css; charset=utf-8", "cache-control": "public, max-age=3600" } }));
      if (url.pathname === "/__dw/kit.js") return secure(new Response(P.js, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "public, max-age=3600" } }));
      if (sub === "portfolio") res = await hub(request, url, env, P);
      else if (sub === "book") res = await booking(request, url, env, ctx, P);
      else if (APPS[sub]) res = await proxy(request, url, APPS[sub], ctx, P);
      else res = new Response("Not found", { status: 404 });
      return secure(res);
    } catch (e) {
      console.error(e && e.stack || e);
      return secure(json({ detail: "Something went wrong on our side. Please try again." }, 500));
    }
  },
};

function secure(res) {
  const r = new Response(res.body, res);
  for (const [k, v] of Object.entries(SEC_HEADERS)) if (!r.headers.has(k)) r.headers.set(k, v);
  return r;
}
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", ...headers } });
const html = (body, status = 200) =>
  new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" } });

// ======================================================================
// Reverse proxy with cold-start handling
// ======================================================================
async function proxy(request, url, app, ctx, P) {
  if (url.pathname === "/__wake") return wake(app);
  const target = app.origin + url.pathname + url.search;
  const isPage = request.method === "GET" && (request.headers.get("accept") || "").includes("text/html");
  const init = { method: request.method, headers: forwardHeaders(request, url), body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body, redirect: "manual" };
  if (isPage) {
    // A sleeping free instance can take ~30–60 s to start. Instead of a blank tab,
    // show a branded wake-up screen that polls /__wake and reloads when ready.
    try {
      const res = await fetch(target, { ...init, signal: AbortSignal.timeout(7000) });
      if (res.status === 502 || res.status === 503 || res.headers.get("x-render-routing") === "no-server") return html(P.wake.replaceAll("{{NAME}}", app.name), 503);
      return passthrough(res);
    } catch {
      ctx.waitUntil(fetch(app.origin + "/health").catch(() => {}));
      return html(P.wake.replaceAll("{{NAME}}", app.name), 503);
    }
  }
  return passthrough(await fetch(target, init));
}

function forwardHeaders(request, url) {
  const h = new Headers(request.headers);
  h.set("x-forwarded-host", url.hostname);
  h.set("x-forwarded-proto", "https");
  h.delete("cookie"); // apps are stateless per request; never leak cookies across origins
  return h;
}

function passthrough(res) {
  const r = new Response(res.body, res);
  r.headers.delete("x-render-origin-server");
  return r;
}

async function wake(app) {
  try {
    const r = await fetch(app.origin + "/health", { signal: AbortSignal.timeout(25000), headers: { accept: "application/json" } });
    return json({ ready: r.ok }, 200, { "cache-control": "no-store" });
  } catch {
    return json({ ready: false }, 200, { "cache-control": "no-store" });
  }
}

// ======================================================================
// Hub
// ======================================================================
async function hub(request, url, env, P) {
  if (url.pathname === "/status") {
    const sub = url.searchParams.get("app");
    if (!APPS[sub]) return json({ detail: "unknown app" }, 404);
    return wake(APPS[sub]);
  }
  const all = JSON.stringify(P.cases.map(({ slug, n, host, title, service, tagline }) => ({ slug, n, host, title, service, tagline })));
  if (url.pathname === "/") return html(P.hub.replace("__ALL__", () => all));
  const m = url.pathname.match(/^\/p\/([a-z0-9-]+)\/?$/);
  const c = m && P.cases.find(x => x.slug === m[1]);
  if (c) {
    const attr = s => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
    const data = JSON.stringify(c).replace(/</g, "\\u003c");
    const page = P.case.replace("__CASE__", () => data).replace("__ALL__", () => all)
      .replaceAll("__REPO__", () => attr(c.repo)).replaceAll("__TITLE__", () => attr(c.title)).replaceAll("__DESC__", () => attr(c.tagline));
    return html(page);
  }
  return Response.redirect("https://portfolio.dworld.store/", 302);
}

// ======================================================================
// Booking
// ======================================================================
const enc = new TextEncoder();
async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(msg));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// IST wall-clock <-> UTC
const istToUtc = (y, m, d, hh, mm) => new Date(Date.UTC(y, m - 1, d, hh, mm) - TZ_OFFSET_MIN * 60000);
const utcToIst = date => new Date(date.getTime() + TZ_OFFSET_MIN * 60000);
const iso = d => d.toISOString().replace(/\.\d{3}Z$/, "Z");

function slotsFor(dayStr, minutes, taken, now) {
  const [y, m, d] = dayStr.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  if (!OPEN_DAYS.includes(dow)) return [];
  const out = [];
  for (let t = OPEN_HOUR * 60; t + minutes <= CLOSE_HOUR * 60; t += SLOT_MIN) {
    const start = istToUtc(y, m, d, Math.floor(t / 60), t % 60);
    const end = new Date(start.getTime() + minutes * 60000);
    if (start.getTime() < now + MIN_NOTICE_H * 3600000) continue;
    if (start.getTime() > now + HORIZON_DAYS * 86400000) continue;
    if (taken.some(b => b.start < iso(end) && b.end > iso(start))) continue;
    out.push(iso(start));
  }
  return out;
}

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;

async function booking(request, url, env, ctx, P) {
  const p = url.pathname;
  if (request.method === "GET" && (p === "/" || p === "/manage" || p === "/admin")) return html(P.book);

  if (p === "/api/config" && request.method === "GET") {
    return json({ host: HOST, timezone: "Asia/Kolkata", open_days: OPEN_DAYS, open_hour: OPEN_HOUR, close_hour: CLOSE_HOUR,
      min_notice_hours: MIN_NOTICE_H, horizon_days: HORIZON_DAYS, services: SERVICES });
  }

  if (p === "/api/slots" && request.method === "GET") {
    const day = url.searchParams.get("day") || "";
    const svc = SERVICES[url.searchParams.get("service")];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !svc) return json({ detail: "day and service are required" }, 422);
    const [y, m, d] = day.split("-").map(Number);
    const from = iso(istToUtc(y, m, d, 0, 0)), to = iso(istToUtc(y, m, d + 1, 0, 0));
    const { results } = await env.DB.prepare("SELECT start_utc AS start, end_utc AS end FROM bookings WHERE status='confirmed' AND start_utc < ? AND end_utc > ?")
      .bind(to, from).all();
    return json({ day, slots: slotsFor(day, svc.minutes, results, Date.now()) }, 200, { "cache-control": "no-store" });
  }

  if (p === "/api/bookings" && request.method === "POST") {
    let b;
    try { b = await request.json(); } catch { return json({ detail: "Invalid JSON" }, 400); }
    const svc = SERVICES[b.service];
    const name = String(b.name || "").trim(), email = String(b.email || "").trim().toLowerCase();
    const company = String(b.company || "").trim().slice(0, 80), phone = String(b.phone || "").replace(/[\s-]/g, "").slice(0, 16);
    const notes = String(b.notes || "").trim().slice(0, 1500);
    if (!svc) return json({ detail: "Choose a meeting type" }, 422);
    if (name.length < 2 || name.length > 60) return json({ detail: "Enter your name (2–60 characters)" }, 422);
    if (!EMAIL_RE.test(email)) return json({ detail: "Enter a valid email address" }, 422);
    if (phone && !/^\+?\d{8,15}$/.test(phone)) return json({ detail: "Enter a valid phone number or leave it empty" }, 422);
    const start = new Date(b.start);
    if (isNaN(start)) return json({ detail: "Choose a time" }, 422);
    const ist = utcToIst(start);
    const dayStr = ist.toISOString().slice(0, 10);
    // the requested start must be one of the generated slots (hours, grid, notice, horizon)
    if (!slotsFor(dayStr, svc.minutes, [], Date.now()).includes(iso(start))) return json({ detail: "That time isn't available. Please pick another slot." }, 422);
    const end = new Date(start.getTime() + svc.minutes * 60000);
    const idem = String(request.headers.get("idempotency-key") || "").slice(0, 80) || null;

    if (idem) {
      const prev = await env.DB.prepare("SELECT id FROM bookings WHERE idem_key = ?").bind(idem).first();
      if (prev) return json(await confirmation(env, prev.id), 200);
    }
    // Atomic "insert only if nothing overlaps": one statement, so two people
    // clicking the same slot at the same moment can never both get it.
    const r = await env.DB.prepare(
      `INSERT INTO bookings (service, name, email, company, phone, notes, start_utc, end_utc, status, idem_key, created_utc)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?
       WHERE NOT EXISTS (SELECT 1 FROM bookings WHERE status='confirmed' AND start_utc < ? AND end_utc > ?)`)
      .bind(b.service, name, email, company, phone, notes, iso(start), iso(end), idem, iso(new Date()), iso(end), iso(start)).run();
    if (!r.meta.changes) return json({ detail: "Someone just booked that slot. Please pick another time." }, 409);
    const id = r.meta.last_row_id;
    const conf = await confirmation(env, id);
    ctx.waitUntil(notify(env, "New booking", conf.booking).catch(e => console.error("email failed", e)));
    return json(conf, 201);
  }

  let m;
  if ((m = p.match(/^\/api\/bookings\/(\d+)$/)) && request.method === "GET") {
    if (!(await validToken(env, m[1], url.searchParams.get("token")))) return json({ detail: "This link is invalid." }, 403);
    return json(await confirmation(env, Number(m[1])));
  }
  if ((m = p.match(/^\/api\/bookings\/(\d+)\/cancel$/)) && request.method === "POST") {
    if (!(await validToken(env, m[1], url.searchParams.get("token")))) return json({ detail: "This link is invalid." }, 403);
    const row = await env.DB.prepare("SELECT * FROM bookings WHERE id = ?").bind(Number(m[1])).first();
    if (!row || row.status !== "confirmed") return json({ detail: "This booking is already cancelled." }, 409);
    if (new Date(row.start_utc).getTime() - Date.now() < 2 * 3600000) return json({ detail: "Bookings can't be cancelled online less than 2 hours before. Please email info@dworld.store." }, 422);
    await env.DB.prepare("UPDATE bookings SET status='cancelled' WHERE id = ? AND status='confirmed'").bind(row.id).run();
    ctx.waitUntil(notify(env, "Booking cancelled", { ...row, service_name: SERVICES[row.service]?.name }).catch(() => {}));
    return json({ id: row.id, status: "cancelled" });
  }

  if (p === "/api/admin/bookings" && request.method === "GET") {
    if (!env.ADMIN_KEY || !safeEqual(request.headers.get("x-admin-key") || "", env.ADMIN_KEY)) return json({ detail: "Invalid admin key" }, 401);
    const { results } = await env.DB.prepare("SELECT * FROM bookings WHERE end_utc > ? ORDER BY start_utc LIMIT 200").bind(iso(new Date(Date.now() - 86400000))).all();
    return json(results.map(r => ({ ...r, service_name: SERVICES[r.service]?.name })));
  }
  return json({ detail: "Not found" }, 404);
}

async function validToken(env, id, token) {
  return safeEqual(token || "", await hmac(env.BOOK_SECRET, `booking:${id}`));
}

async function confirmation(env, id) {
  const row = await env.DB.prepare("SELECT * FROM bookings WHERE id = ?").bind(id).first();
  const token = await hmac(env.BOOK_SECRET, `booking:${id}`);
  return { booking: { id: row.id, service: row.service, service_name: SERVICES[row.service]?.name, name: row.name, email: row.email,
    company: row.company, start_utc: row.start_utc, end_utc: row.end_utc, status: row.status },
    manage_url: `https://book.dworld.store/manage?id=${row.id}&token=${token}` };
}

async function notify(env, subject, b) {
  if (!env.NOTIFY_EMAIL) return;
  const when = utcToIst(new Date(b.start_utc)).toISOString().slice(0, 16).replace("T", " ") + " IST";
  const lines = [`${subject}: ${b.service_name || b.service}`, `When: ${when}`, `Name: ${b.name}`, `Email: ${b.email}`,
    `Company: ${b.company || "-"}`, `Phone: ${b.phone || "-"}`, "", `Notes:`, b.notes || "-", "", `Booking #${b.id} · https://book.dworld.store/admin`];
  const clean = s => String(s).replace(/[\r\n]+/g, " ").slice(0, 200);
  const raw = [
    `From: Dworld Bookings <bookings@dworld.store>`, `To: ${NOTIFY}`, `Reply-To: ${clean(b.email)}`,
    `Subject: ${clean(`${subject}: ${b.name} · ${when}`)}`, `Message-ID: <booking-${b.id}-${Date.now()}@dworld.store>`,
    `Date: ${new Date().toUTCString()}`, "MIME-Version: 1.0", "Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: 8bit", "", lines.join("\r\n"),
  ].join("\r\n");
  await env.NOTIFY_EMAIL.send(new EmailMessage("bookings@dworld.store", NOTIFY, raw));
}

// ---- pages: gzip+base64 bundle inlined by build.py, decompressed once per isolate ----
const PAGES_GZ = "__PAGES_GZ__";
let PAGES = null;
async function pages() {
  if (!PAGES) {
    const bytes = Uint8Array.from(atob(PAGES_GZ), c => c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    PAGES = JSON.parse(await new Response(stream).text());
  }
  return PAGES;
}
