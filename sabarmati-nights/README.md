# Sabarmati Nights

An original open-road driving and story game set in India, for [sabarmati.dworld.store](https://sabarmati.dworld.store). It runs in the browser.
The story, characters, brands, interface and music are its own. It is not connected to any other game or publisher.

- 14 km of streamed road: old Ahmedabad, riverfront, West side, highway, Aravalli hills, Udaipur lakeside
- Six story chapters with two endings, plus free roam, delivery jobs, food stops and a garage
- Keyboard, gamepad and touch controls

| File in `public/` | What it does |
|---|---|
| `index.html` | Page, menus and HUD |
| `game.js` | Driving, traffic, police, story, camera |
| `world.js` | Route, textures, buildings, landmarks |
| `models.js` | People, vehicles, animals |
| `sound.js` | Synthesised sound and radio |

Run it: `python3 -m http.server 8000 -d public`, then open http://localhost:8000. Three.js 0.170 (MIT) loads from jsDelivr. There is no build step.

Deploy it: `npx wrangler deploy` in this folder.
