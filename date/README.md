# Raaz (date.dworld.store)
Dating app: blind dates by text or voice, matching with reasons, a nightly question, anonymous 24-hour secrets, cards for two, nearby people, travel dates and plans, chat, voice notes, audio and video calls.

| Folder | What it is |
|---|---|
| `server/` | Node 22 server: API, live connections, public pages. Postgres for storage. |
| `web/` | The app screens (no build step) |
| `mobile/` | Android and iOS projects (Capacitor 8). `npm run sync` copies the screens in. |
| `test/` | `npm test` |

## Run it
`npm install`, then `npm run dev`. Without `DATABASE_URL` it uses an in-memory database.

## Settings (environment variables)
| Name | Needed | For |
|---|---|---|
| `DATABASE_URL`, `SECRET`, `NODE_ENV=production` | yes | Postgres, sign-in and media links |
| `SETUP_CODE` | yes | One-time code that makes the first admin (Settings, "I have an admin code") |
| `PUBLIC_URL` | no | Defaults to https://date.dworld.store |
| `VAPID_PUBLIC`, `VAPID_PRIVATE` | no | Browser notifications |
| `TURN_URL`, `TURN_USER`, `TURN_PASS`, `TURN_ONLY=1` | advised | Calls on strict mobile networks. `TURN_ONLY` also hides members' internet addresses from each other |
| `AI_KEY`, `AI_BASE`, `AI_MODEL` | no | Any OpenAI-compatible service for writing suggestions. Without it, suggestions come from templates |
| `RESEND_KEY`, `MAIL_FROM` | advised | Password reset by email |
| `PLAY_URL`, `IOS_URL`, `APK_URL` | no | Download buttons on the home page |
| `EDGE_KEY` | no | Trust `x-real-ip` from a proxy that sends the same `x-edge-key` |

## Limits to know about
Live connections and the blind date line are kept in memory, so run one instance. To run several, move them to Redis.
Photos and voice notes are in Postgres. Move them to object storage before about 5,000 members.

## Play Store build
Create a key once and keep it safe: `keytool -genkeypair -v -keystore raaz.jks -alias raaz -keyalg RSA -keysize 2048 -validity 10000`.
Add repository secrets `RAAZ_KEYSTORE_B64` (`base64 -w0 raaz.jks`) and `RAAZ_KEYSTORE_PASSWORD`. The workflow then also produces `raaz-play.aab`.
