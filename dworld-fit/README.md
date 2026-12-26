# Dworld Fit
AI gym and yoga trainer with a food plan. Web app at fit.dworld.store.

| Folder | What it is |
|---|---|
| `web/` | The app: `core.js` form checks, `shared.js` plan, food, streak and point rules, `stage.js` camera session, `app.js` pages |
| `server/worker.js` | Accounts, sync, AI coach, rewards, Razorpay, reminders, admin. Bundled into `web/_worker.js` |
| `test/` | `npm test` runs form, rule and server tests |

Deploy: Cloudflare Pages, build `npm run build`, output `web`. Bindings: `STORE` (Durable Object `Store` in the worker `dworld-fit-store`, from `server/store.js`), `AI` (Workers AI). Secrets: `ENC_KEY`, `SETUP_CODE`, `CRON_KEY`, `VAPID_PUBLIC`, `VAPID_PRIVATE`.
`dworld-fit-store` also calls `/api/cron` every 15 minutes. `web/pose/` is Google MediaPipe Pose (Apache 2.0).
