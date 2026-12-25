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

## Content
- `src/gens.js`: templates that compute the answer and write the solution (maths, reasoning, data sets, physics, chemistry, computer science).
- `src/bank.js`: fact tables, grammar, vocabulary, reading passages. Private: contains answers.
- `src/papers.js`: hand-written full papers (IELTS Academic, IELTS General Training, PTE). Private: contains answers.
- `src/catalog.js`: exam formats. A section source such as `gen:physics*35,physfacts*10` mixes templates and bank questions.
Raise `CONTENT` in `src/worker.js` after changing built-in content; questions added by admin, AI or MCP are kept.
`bank.js` and `papers.js` are left out of the public repository (`content.enc` is an encrypted copy). Keep the zip safe.

## Ads
Set the AdSense publisher ID and slots in Admin > Settings. Slots: home, exam page, result, between solutions, page bottom. No ads show during a test.
