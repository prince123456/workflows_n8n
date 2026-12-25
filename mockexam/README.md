# MockExam (mockexam.dworld.store)
Cloudflare Worker + SQLite Durable Object. No build step.

## Deploy
1. `npx wrangler secret put SETUP_CODE` and `npx wrangler secret put ENC_KEY` (long random strings; never change ENC_KEY later)
2. `npx wrangler deploy`

## First-time admin
Register on the site, open `#/admin`, enter SETUP_CODE. Works only while no admin exists.

## Admin
Settings: quota, price, Razorpay keys, AdSense IDs, AI key. Agent: generate questions, check format changes.
MCP: create a token, connect to `/mcp` with `Authorization: Bearer <token>`.

## Local
Create `.dev.vars` with SETUP_CODE and ENC_KEY, then
`npx wrangler dev --local-upstream 127.0.0.1:8787 --upstream-protocol http`
