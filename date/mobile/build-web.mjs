// Copies the app screens into www/. The phone apps carry their own copy and talk to date.dworld.store.
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
rmSync('www', { recursive: true, force: true }); mkdirSync('www');
for (const f of ['app.css', 'base.css', 'app.js', 'silk.js', 'fonts', 'icons']) cpSync('../web/' + f, 'www/' + f, { recursive: true });
writeFileSync('www/index.html', readFileSync('../web/app.html', 'utf8').replace('<link rel="manifest" href="/manifest.webmanifest">', ''));
