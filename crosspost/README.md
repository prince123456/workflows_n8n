# Crosspost

Research, write and publish videos to YouTube, Instagram and Facebook. Includes customer accounts, plans, credits, an MCP server and a browser extension.

## Try it now
Needs Node.js 22.18 or newer.

    npm install
    npm run demo

Open http://localhost:8080 and choose **Open the demo**. Demo data is invented and nothing is posted.

Run the tests with `npm test`.

## What customers do
They choose **Continue with Google** once. That signs them in and connects their YouTube channel. They never need an API key: AI assistants and the browser extension use the same sign-in.

Only `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ENCRYPTION_KEY`, `DATABASE_URL` and `APP_URL` are required. AI, Meta and Razorpay features stay hidden until their settings are added.

## Go live
1. Copy `.env.example` to `.env`. Generate `ENCRYPTION_KEY` with `openssl rand -hex 32` and keep a backup: without it, customers must reconnect their accounts.
2. **Database:** create a Postgres database (Neon works) and set `DATABASE_URL`. Tables are created on first start.
3. **Google Cloud:** enable YouTube Data API v3 and YouTube Analytics API. Create a web OAuth client with the redirect `{APP_URL}/auth/google/callback`. An API key is optional.
4. **Meta:** create an app with Facebook Login and the redirect `{APP_URL}/auth/meta/callback`. Request the permissions listed in `server/app.ts`.
5. **AI:** set `AI_API_KEY` and `AI_MODEL`. For an OpenAI-compatible service, set `AI_PROVIDER=openai` and `AI_BASE_URL`.
6. **Razorpay:** create two monthly plans that match the prices in `server/config.ts`. Add their IDs, then a webhook to `{APP_URL}/api/webhooks/razorpay` for the `subscription.*` events.
7. Deploy the Dockerfile with a persistent disk at `/data`. Run **one** server: uploaded files live on its disk. To run several, move uploads to shared storage first.

Before charging anyone, read `docs/COMPLIANCE.md`.

## Connect an AI assistant
Add `{APP_URL}/mcp` as a custom connector and sign in when asked. No key is needed.

## Browser extension
In Chrome, open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick the `extension` folder. It signs in at https://vidz.dworld.store; change that address in `background.js` and `manifest.json` if you host it elsewhere.

## Where things are
| Folder | Contents |
|---|---|
| `server` | API, publishing worker, billing, MCP |
| `web` | Web app |
| `extension` | Chrome extension |
| `openapi.yaml` | API contract, checked by the tests |
| `server/config.ts` | Prices, credits and plan limits |
