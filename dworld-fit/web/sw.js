// Offline shell and reminders. Pages come from the network first, big tracking files from the cache first.
const V='fit-5', SHELL=['/','/app.css','/app.js','/core.js','/shared.js','/stage.js','/pointer.js','/figure.js','/sequence.js','/report.js','/metrics.js','/fonts/anybody.woff2','/fonts/instrument.woff2','/icon.svg'];
addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V&&x!=='fit-pose').map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{ const u=new URL(e.request.url); if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/'))return;
  if(u.pathname.startsWith('/pose/'))return e.respondWith(caches.open('fit-pose').then(async c=>await c.match(e.request)||fetch(e.request).then(r=>{if(r.ok)c.put(e.request,r.clone());return r})));
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const k=r.clone();caches.open(V).then(c=>c.put(e.request,k))}return r}).catch(()=>caches.match(e.request).then(r=>r||caches.match('/')))); });
addEventListener('push',e=>e.waitUntil(fetch('/api/nudge').then(r=>r.ok?r.json():0).catch(()=>0).then(n=>registration.showNotification(n?.title||'Time to train',{body:n?.body||'Open Dworld Fit to see your plan.',icon:'/icon-192.png',tag:'daily',data:n?.url||'/#today'}))));
addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window'}).then(w=>w[0]?w[0].focus():clients.openWindow(e.notification.data)))});
