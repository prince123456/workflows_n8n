# AI Gym Trainer

Live form check with a phone or laptop camera, at [aigymtrainer.dworld.store](https://aigymtrainer.dworld.store).
A mistake turns red with a spoken tip, and good form turns green and counts.

- 20 exercises, 6 guided workouts, sets, rest timers, voice, progress history, and poses people teach it themselves
- Runs fully in the browser. No server, database or API key, and video never leaves the device

| File | What it does |
|---|---|
| `core.js` | Angles, form checks, rep counting and the coach figure |
| `data.js` | Muscles, targets and workout plans |
| `app.js` | Screens, camera, voice and history |
| `pose/` | Google MediaPipe Pose (npm `@mediapipe/pose` 0.5.1675469404, Apache 2.0) |

Run it: `python3 -m http.server 8000` in this folder, then open http://localhost:8000. Test it: `node test/form.test.js`.

To add an exercise, add an entry to `EX` in `core.js`, its coach movement in `figure()`, and its facts in `data.js`.
