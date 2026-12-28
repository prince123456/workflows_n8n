# Dworld Fit
AI gym and yoga trainer with a food plan. Web app at fit.dworld.store.

| Folder | What it is |
|---|---|
| `web/` | The app: `core.js` form checks, `shared.js` plan, food, streak and point rules, `stage.js` camera session, `app.js` pages |
| `server/worker.js` | Accounts, sync, AI coach, rewards, Razorpay, reminders, admin. Bundled into `web/_worker.js` |
| `test/` | `npm test` runs form, rule and server tests |

Deploy: Cloudflare Pages, build `npm run build`, output `web`. Bindings: `STORE` (Durable Object `Store` in the worker `dworld-fit-store`, from `server/store.js`), `AI` (Workers AI). Secrets: `ENC_KEY`, `SETUP_CODE`, `CRON_KEY`, `VAPID_PUBLIC`, `VAPID_PRIVATE`.
`dworld-fit-store` also calls `/api/cron` every 15 minutes. `web/pose/` is Google MediaPipe Pose (Apache 2.0).

## Android app
`android/` is a native Kotlin app (Jetpack Compose, CameraX, MediaPipe). It runs the same rules as the website through `mobile/bridge.js`. GitHub Actions builds the test APK and the Play Store bundle and tests them on an Android emulator. The bundle must be signed with your own upload key before it goes to Google Play.

### Direct download
Every push that passes the emulator tests replaces `dworld-fit.apk` on the `dworld-fit-android` release, linked from https://fit.dworld.store/android. It is signed with a test key kept in the build cache. Google Play needs your own upload key and the `.aab` file.

## iPhone app (paused)
`ios/` holds the SwiftUI app. It uses the same rules script. It has not been compiled yet, because that needs a Mac. On a Mac, run `ios/setup.sh`, then open `DworldFit.xcodeproj` in Xcode.
