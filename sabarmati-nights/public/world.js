// Sabarmati Nights: route, procedural textures, streamed city and highway.
import * as THREE from 'three';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* ---------- Route: one long road, addressed by s (metres along) and lat (metres right of centre) ---------- */
export const DS = 4, LEN = 14600, N = LEN / DS;
export const ZONES = [
  { id: 'old', a: 0, b: 900, name: 'Old city, Ahmedabad' },
  { id: 'river', a: 900, b: 2600, name: 'Sabarmati riverfront' },
  { id: 'west', a: 2600, b: 4300, name: 'West side' },
  { id: 'hwy', a: 4300, b: 9400, name: 'Highway north' },
  { id: 'hill', a: 9400, b: 13200, name: 'Aravalli hills' },
  { id: 'lake', a: 13200, b: LEN, name: 'Udaipur lakeside' }
];
export const PLACE = { depot: 70, chai: 330, store: 620, gate: 885, bridge: 1750, drop: 2350, garage: 2700, cafe: 3350, toll: 5200, dhaba: 6800, depotN: 9000, tunnel: 10800, hillStall: 11700, lake: 13900 };
export const zoneAt = s => ZONES.find(z => s < z.b) || ZONES[5];
const hillF = s => ss(9300, 9900, s) * (1 - ss(12900, 13300, s));
const riverF = s => ss(960, 1040, s) * (1 - ss(2500, 2580, s));
const lakeF = s => ss(13250, 13400, s);
export const hw = s => lerp(lerp(lerp(lerp(lerp(5.6, 8, ss(890, 960, s)), 9, ss(2550, 2650, s)), 9, 0), 6, ss(9350, 9500, s)), 7, ss(13200, 13350, s));
const PX = new Float32Array(N + 1), PY = new Float32Array(N + 1), PZ = new Float32Array(N + 1), PH = new Float32Array(N + 1);
const headAt = s => .16 * Math.sin(s / 300) * ss(700, 1300, s) + .1 * Math.sin(s / 118 + 1) * ss(4200, 5000, s) + hillF(s) * .8 * Math.sin((s - 9600) / 128);
const elev = s => 62 * ss(9400, 11500, s) - 46 * ss(11500, 13300, s) + hillF(s) * 4 * Math.sin(s / 120);
{
  let x = 0, z = 0;
  for (let i = 0; i <= N; i++) { const s = i * DS, h = headAt(s); PX[i] = x; PZ[i] = z; PY[i] = elev(s); PH[i] = h; const hm = headAt(s + DS / 2); x += Math.sin(hm) * DS; z += Math.cos(hm) * DS; }
}
export function frame(s) {
  s = clamp(s, 0, LEN - .01); const i = Math.floor(s / DS), t = s / DS - i, h = lerp(PH[i], PH[i + 1], t);
  return { x: lerp(PX[i], PX[i + 1], t), y: lerp(PY[i], PY[i + 1], t), z: lerp(PZ[i], PZ[i + 1], t), h };
}
const n2 = (x, y) => Math.sin(x * .031 + Math.sin(y * .043) * 2) * .5 + Math.sin(y * .057 + x * .017) * .3 + Math.sin(x * .11 + y * .09) * .2;
export function terr(s, lat) {
  const a = Math.abs(lat) - hw(s) - 3; if (a <= 0) return 0;
  const H = hillF(s); let y = 0;
  if (H > 0) y += lat > 0 ? H * (Math.min(a, 70) * .62 + ss(0, 25, a) * n2(s, lat) * 9) : -H * (Math.min(a, 60) * .4 - ss(0, 30, a) * n2(s, lat) * 5 - ss(60, 110, a) * 40);
  if (lat < 0) y -= riverF(s) * 7 * ss(9, 14, a) * (1 - ss(205, 215, a));
  if (lat > 0) y -= lakeF(s) * 7 * ss(6, 11, a);
  const f = ss(4350, 4600, s) * (1 - lakeF(s)) * (1 - H); y += f * ss(40, 110, a) * (n2(s, lat) * 3 + 1);
  return y;
}
export function toWorld(s, lat, up = 0, out = new THREE.Vector3()) {
  const f = frame(s); return out.set(f.x - Math.cos(f.h) * lat, f.y + terr(s, lat) + up, f.z + Math.sin(f.h) * lat);
}
export function project(x, z, guess) {
  let i = clamp(Math.round(guess / DS), 0, N), d = 1e18;
  const D = j => (PX[j] - x) ** 2 + (PZ[j] - z) ** 2; d = D(i);
  for (;;) { if (i < N && D(i + 1) < d) d = D(++i); else if (i > 0 && D(i - 1) < d) d = D(--i); else break; }
  const h = PH[i], dx = x - PX[i], dz = z - PZ[i];
  return { s: clamp(i * DS + dx * Math.sin(h) + dz * Math.cos(h), 0, LEN - 1), lat: -dx * Math.cos(h) + dz * Math.sin(h), h };
}
export const hasDivider = s => (s > 2660 && s < 9250) && (s % 400) > 26 && Math.abs(s - PLACE.toll) > 70;
export function limits(s) { // [left, right] drivable limit
  const z = zoneAt(s).id, w = hw(s);
  if (z === 'old') return s > 870 ? [-5, 5] : [-w - 2.3, w + 2.3];
  if (z === 'river') return [-w - 9, w + 3];
  if (z === 'west') return [-w - 6, w + 6];
  if (z === 'hwy') return [-w - 60, w + 34];
  if (z === 'hill') return Math.abs(s - PLACE.tunnel) < 80 ? [-w - .3, w + .3] : Math.abs(s - PLACE.hillStall) < 22 ? [-w - 1, w + 7] : [-w - 1, w + 1.6];
  return [-w - 16, w + 5];
}

/* ---------- Textures ---------- */
const cv = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
let ANISO = 8;
const tex = (c, srgb = true, rep = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO; return t; };
function noiseCanvas(size, base, amp, seed, blotch = .5) {
  const [c, g] = cv(size), R = rng(seed), im = g.createImageData(size, size), d = im.data, G = 16, grid = [];
  for (let k = 0; k < 3; k++) { const m = G << k; grid.push([m, Float32Array.from({ length: m * m }, R)]); }
  const smp = (gr, u, v) => { const [m, a] = gr, x = u * m, y = v * m, x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, A = (i, j) => a[(j % m) * m + (i % m)]; return lerp(lerp(A(x0, y0), A(x0 + 1, y0), fx), lerp(A(x0, y0 + 1), A(x0 + 1, y0 + 1), fx), fy); };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, b = (smp(grid[0], u, v) * .5 + smp(grid[1], u, v) * .3 + smp(grid[2], u, v) * .2 - .5) * 2 * blotch + (R() - .5) * (1 - blotch) * 2, i = (y * size + x) * 4;
    for (let k = 0; k < 3; k++) d[i + k] = clamp(base[k] + b * amp, 0, 255); d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); return [c, g, R];
}
const SIGNS = [ // invented shops only
  ['સોલંકી કિરાણા', 'Solanki Kirana Store', '#c8231f', '#fff3d6'], ['ચા ની ટપરી', 'Tapri No. 9 Chai', '#17457a', '#ffd34a'],
  ['', 'NETRA instant', '#0c1c1e', '#4df0d0'], ['ફાફડા હાઉસ', 'Fafda Junction', '#f2a516', '#6b1010'],
  ['', 'Bijli Mobile World', '#1c2f9c', '#ffffff'], ['સાડી', 'Rangeela Sarees', '#a3124f', '#ffe6b0'],
  ['', 'Patang Petroleum', '#e4452a', '#ffffff'], ['', 'Cafe Chakdol', '#26352b', '#f3e4c4'],
  ['ઢાબો', 'Bapu no Dhabo', '#8a1414', '#ffd84d'], ['', 'Ghoda Motors', '#eeeae0', '#1b2a6b'],
  ['દવા', 'Tulsi Medicos', '#f4f4ee', '#0d7a43'], ['', 'Paisa Bank ATM', '#4a2080', '#ffd84d'],
  ['પાન', 'Raja Paan Centre', '#0f6b3c', '#fff1c0'], ['', 'Jugaad Garage', '#22262b', '#ff8a1f'],
  ['', 'Zoomzaika food in 7 min', '#d4145a', '#ffffff'], ['જ્યુસ', 'Thanda Matlab Limbu', '#e7d41c', '#115c2c']
];
export const TX = {};
function buildTextures() {
  { const [c, g, R] = noiseCanvas(512, [74, 73, 74], 30, 5, .35);
    g.strokeStyle = 'rgba(20,20,22,.5)'; for (let k = 0; k < 9; k++) { g.lineWidth = .8 + R(); g.beginPath(); let x = R() * 512, y = R() * 512; g.moveTo(x, y); for (let j = 0; j < 14; j++) g.lineTo(x += (R() - .5) * 46, y += R() * 30); g.stroke(); }
    for (let k = 0; k < 4; k++) { g.fillStyle = 'rgba(38,38,42,.4)'; g.fillRect(R() * 400, R() * 400, 40 + R() * 90, 50 + R() * 100); } TX.asphalt = tex(c); }
  { const [c, g, R] = noiseCanvas(512, [205, 200, 190], 70, 9, .55); for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(${90 + R() * 90},${80 + R() * 70},50,.35)`; g.fillRect(R() * 512, R() * 512, 1 + R() * 3, 1 + R() * 3); } TX.ground = tex(c); }
  { const [c] = noiseCanvas(256, [222, 220, 216], 34, 12, .6); TX.conc = tex(c); }
  const fac = (kind, seed) => {
    const S = 1024, C = S / 4, R = rng(seed), [c, g] = cv(S), [e, q] = cv(S); q.fillStyle = '#000'; q.fillRect(0, 0, S, S);
    const [nz] = noiseCanvas(256, [226, 222, 214], 36, seed, .7); g.drawImage(nz, 0, 0, S, S);
    for (let k = 0; k < 60; k++) { const x = R() * S, y = R() * S, h = 60 + R() * 220, gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, `rgba(60,50,40,${.1 + R() * .15})`); gr.addColorStop(1, 'rgba(60,50,40,0)'); g.fillStyle = gr; g.fillRect(x, y, 3 + R() * 18, h); }
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const x = i * C, y = j * C, lit = R() < .5, warm = R() < .75 ? `hsl(${32 + R() * 14},85%,${58 + R() * 14}%)` : `hsl(${180 + R() * 30},40%,72%)`;
      if (kind === 'old') {
        const w = 104, h = 150, a = x + 76, b = y + 50; g.fillStyle = '#8d8172'; g.fillRect(x, y + C - 14, C, 10); g.fillStyle = '#5a3a22'; g.fillRect(a - 14, b - 16, w + 28, h + 30); g.fillStyle = '#3d2614'; g.fillRect(a - 18, b - 22, w + 36, 9);
        g.fillStyle = '#171310'; g.fillRect(a, b, w, h);
        const sh = ['#2d6b6a', '#3f6e9c', '#7a4322', '#4c7a48', '#94502b'][R() * 5 | 0], op = R() < .5; g.fillStyle = sh; if (op) { g.fillRect(a - 40, b, 36, h); g.fillRect(a + w + 4, b, 36, h); } else { g.fillRect(a, b, w / 2 - 2, h); g.fillRect(a + w / 2 + 2, b, w / 2 - 2, h); }
        g.fillStyle = 'rgba(0,0,0,.28)'; for (let k = 0; k < 11; k++) { if (op) { g.fillRect(a - 38, b + 8 + k * 13, 32, 4); g.fillRect(a + w + 6, b + 8 + k * 13, 32, 4); } else g.fillRect(a + 4, b + 8 + k * 13, w - 8, 4); }
        if (op) { if (lit) { q.fillStyle = warm; q.fillRect(a, b, w, h); q.fillStyle = 'rgba(0,0,0,.45)'; q.fillRect(a, b, w * R() * .6, h); } g.fillStyle = q.fillStyle = '#20150c'; for (let k = 1; k < 5; k++) { g.fillRect(a + k * w / 5, b, 4, h); q.fillRect(a + k * w / 5, b, 4, h); } }
        g.fillStyle = '#6b4a2e'; for (let k = 0; k < 8; k++) { g.beginPath(); g.arc(a - 6 + k * 17, b - 27, 6, 0, 7); g.fill(); }
      } else if (kind === 'flat') {
        const w = 150, h = 120, a = x + 50, b = y + 70; g.fillStyle = '#b9b2a5'; g.fillRect(x, y + C - 22, C, 16); g.fillStyle = '#3a3f45'; g.fillRect(a - 6, b - 6, w + 12, h + 12); const gl = g.createLinearGradient(a, b, a + w, b + h); gl.addColorStop(0, '#5d7588'); gl.addColorStop(1, '#1e2a34'); g.fillStyle = gl; g.fillRect(a, b, w, h);
        if (lit) { q.fillStyle = warm; q.fillRect(a, b, w, h); q.fillStyle = `rgba(20,10,0,${.2 + R() * .5})`; q.fillRect(a, b, w * .3, h); } g.fillStyle = q.fillStyle = '#23272b'; g.fillRect(a + w / 2 - 3, b, 6, h); q.fillRect(a + w / 2 - 3, b, 6, h);
        if (R() < .45) { g.fillStyle = '#dedcd4'; g.fillRect(x + 6, b + 60, 38, 30); g.fillStyle = '#777'; g.beginPath(); g.arc(x + 25, b + 75, 11, 0, 7); g.fill(); }
        if (R() < .4) for (let k = 0; k < 5; k++) { g.fillStyle = `hsl(${R() * 360},55%,50%)`; g.fillRect(a + 6 + k * 28, b + h + 12, 20, 24); }
      } else {
        const gl = g.createLinearGradient(x, y, x + C, y + C); gl.addColorStop(0, '#8fb0c4'); gl.addColorStop(1, '#3b5568'); g.fillStyle = gl; g.fillRect(x, y, C, C); if (lit) { q.fillStyle = R() < .6 ? '#cfe2ee' : '#ffd9a0'; q.globalAlpha = .35 + R() * .6; q.fillRect(x, y + 20, C, C - 70); q.globalAlpha = 1; }
        g.fillStyle = q.fillStyle = '#20282e'; for (let k = 0; k < 4; k++) { g.fillRect(x + k * 64, y, 5, C); q.fillRect(x + k * 64, y, 5, C); } g.fillRect(x, y + C - 40, C, 40); q.fillRect(x, y + C - 40, C, 40);
      }
    }
    return [tex(c), tex(e)];
  };
  TX.old = fac('old', 21); TX.flat = fac('flat', 33); TX.glass = fac('glass', 47);
  { const [c, g] = cv(1024, 2048); // 2 x 8 sign atlas
    SIGNS.forEach(([a, b, bg, fg], i) => {
      const x = (i % 2) * 512, y = (i >> 1) * 256; g.fillStyle = bg; g.fillRect(x, y, 512, 256); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(x + 12, y + 12, 488, 232); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      const put = (t, yy, sz) => { do g.font = `800 ${sz--}px "Baloo Bhai 2","Noto Sans Gujarati",sans-serif`; while (g.measureText(t).width > 450); g.fillText(t, x + 256, yy); };
      if (a) { put(a, y + 92, 96); put(b, y + 186, 54); } else put(b, y + 132, 84);
    }); TX.sign = tex(c, true, false); }
  { const [c, g] = cv(512); g.fillStyle = '#b3201f'; g.fillRect(0, 0, 512, 512); // truck art, original
    g.fillStyle = '#f3b81f'; g.fillRect(0, 0, 512, 60); g.fillRect(0, 452, 512, 60); g.fillStyle = '#0d5e80'; g.fillRect(30, 90, 452, 332);
    for (let k = 0; k < 2; k++) for (let i = 0; i < 14; i++) { g.save(); g.translate(k ? 385 : 127, 250); g.rotate(i * Math.PI / 7); g.fillStyle = i % 2 ? '#ff5b7f' : '#ffd84d'; g.beginPath(); g.ellipse(0, -52, 14, 36, 0, 0, 7); g.fill(); g.restore(); }
    g.fillStyle = '#fff6dc'; for (let i = 0; i < 16; i++) { g.beginPath(); g.moveTo(i * 32, 60); g.lineTo(i * 32 + 16, 88); g.lineTo(i * 32 + 32, 60); g.fill(); } g.fillStyle = '#7a1010'; g.font = '800 42px "Baloo Bhai 2",sans-serif'; g.textAlign = 'center'; g.fillText('સફર ચાલુ છે', 256, 46); g.fillText('Dheere chalo, ghar jao', 256, 496); TX.truck = tex(c); }
  { const [c, g] = cv(512), R = rng(77); // leaf cluster card
    for (let k = 0; k < 420; k++) { const a = R() * 7, r = Math.sqrt(R()) * 215, x = 256 + Math.cos(a) * r, y = 256 + Math.sin(a) * r * .9; g.save(); g.translate(x, y); g.rotate(R() * 7); g.fillStyle = `hsl(${72 + R() * 36},${34 + R() * 22}%,${24 + R() * 30}%)`; g.beginPath(); g.ellipse(0, 0, 7 + R() * 5, 17 + R() * 13, 0, 0, 7); g.fill(); g.restore(); } TX.leaf = tex(c, true, false); }
  { const [c, g] = cv(256, 512); g.strokeStyle = '#4f6b2c'; for (let k = 0; k < 44; k++) { const y = 20 + k * 11; g.lineWidth = 5; g.strokeStyle = k % 2 ? '#5c7a33' : '#46602a'; for (const d of [-1, 1]) { g.beginPath(); g.moveTo(128, y); g.quadraticCurveTo(128 + d * 60, y + 6, 128 + d * (118 - k * 1.2), y + 44); g.stroke(); } } g.fillStyle = '#7a6a3a'; g.fillRect(125, 0, 6, 512); TX.palm = tex(c, true, false); }
  { const [c, g] = cv(128), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.38)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); TX.glow = tex(c, true, false); }
  { const [c, g] = cv(256), im = g.createImageData(256, 256), T = Math.PI * 2 / 256; const H = (x, y) => Math.sin(x * T * 3 + Math.sin(y * T * 2) * 1.5) + Math.sin(y * T * 5 + x * T * 2) * .7 + Math.sin((x * 7 - y * 4) * T) * .4 + Math.sin((x * 11 + y * 13) * T) * .25; for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const i = (y * 256 + x) * 4; im.data[i] = 128 + (H(x - 1, y) - H(x + 1, y)) * 130; im.data[i + 1] = 128 + (H(x, y - 1) - H(x, y + 1)) * 130; im.data[i + 2] = 255; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); TX.wave = tex(c, false); }
}

/* ---------- Materials ---------- */
export const M = {};
function buildMaterials() {
  const S = o => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, ...o });
  M.road = S({ map: TX.asphalt, bumpMap: TX.asphalt, bumpScale: .7, roughness: .82 });
  M.mark = S({ roughness: .6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  M.ground = S({ map: TX.ground, bumpMap: TX.ground, bumpScale: 1.5, roughness: 1 });
  M.conc = S({ map: TX.conc, roughness: .88 });
  for (const k of ['old', 'flat', 'glass']) M[k] = S({ map: TX[k][0], bumpMap: TX[k][0], bumpScale: k === 'glass' ? .1 : 2.5, emissive: 0xffffff, emissiveMap: TX[k][1], roughness: k === 'glass' ? .16 : .88, metalness: k === 'glass' ? .55 : 0 });
  M.sign = S({ map: TX.sign, emissive: 0xffffff, emissiveMap: TX.sign, roughness: .5 });
  M.truck = S({ map: TX.truck, roughness: .55 });
  M.leaf = S({ map: TX.leaf, alphaTest: .45, side: THREE.DoubleSide, roughness: .8 });
  M.palm = S({ map: TX.palm, alphaTest: .4, side: THREE.DoubleSide });
  M.bulb = new THREE.MeshBasicMaterial({ vertexColors: true });
  M.glow = new THREE.MeshBasicMaterial({ map: TX.glow, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  M.water = new THREE.MeshStandardMaterial({ color: 0x223a44, roughness: .13, metalness: .35, normalMap: TX.wave, normalScale: new THREE.Vector2(.13, .13) });
}

/* ---------- Geometry batcher: one mesh per material per chunk ---------- */
const COL = new THREE.Color(), colCache = new Map();
const rgb = c => { if (Array.isArray(c)) return c; let v = colCache.get(c); if (!v) { COL.set(c); v = [COL.r, COL.g, COL.b]; colCache.set(c, v); } return v; };
class Batch {
  constructor(o) { this.o = o; this.m = {}; }
  k(n) { return this.m[n] || (this.m[n] = { p: [], n: [], u: [], c: [], i: [] }); }
  quad(key, a, b, c, d, nrm, col, uv = [0, 0, 1, 0, 1, 1, 0, 1]) { // a,b,c,d counter-clockwise
    const q = this.k(key), i = q.p.length / 3, o = this.o, k = rgb(col); for (const v of [a, b, c, d]) q.p.push(v[0] - o.x, v[1] - o.y, v[2] - o.z);
    if (!nrm) { const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; nrm = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...nrm) || 1; nrm = nrm.map(v => v / l); }
    for (let j = 0; j < 4; j++) { q.n.push(...nrm); q.c.push(...k); } q.u.push(...uv); q.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  up(key, a, b, c, d, n, col, u = [0, 0, 1, 0, 1, 1, 0, 1]) { this.quad(key, a, d, c, b, n, col, [u[0], u[1], u[6], u[7], u[4], u[5], u[2], u[3]]); }
  // box: centre-bottom (x,y,z), w along local x, d along local z, turned by r
  box(key, x, y, z, w, h, d, r = 0, col = '#fff', o = {}) {
    const c = Math.cos(r), s = Math.sin(r), P = (a, b, e) => [x + a * c + e * s, y + b, z - a * s + e * c], X = w / 2, Z = d / 2, us = o.us || 3, vs = o.vs || us, u0 = o.u0 || 0, v0 = o.v0 || 0, t = o.tex;
    const f = (a, b, e, g, len, n) => { const uv = t ? [0, 0, 1, 0, 1, 1, 0, 1] : [u0, v0, u0 + len / us, v0, u0 + len / us, v0 + h / vs, u0, v0 + h / vs]; this.quad(key, a, b, e, g, [n[0] * c + n[1] * s, 0, -n[0] * s + n[1] * c], col, uv); };
    f(P(-X, 0, Z), P(X, 0, Z), P(X, h, Z), P(-X, h, Z), w, [0, 1]); f(P(X, 0, -Z), P(-X, 0, -Z), P(-X, h, -Z), P(X, h, -Z), w, [0, -1]);
    f(P(X, 0, Z), P(X, 0, -Z), P(X, h, -Z), P(X, h, Z), d, [1, 0]); f(P(-X, 0, -Z), P(-X, 0, Z), P(-X, h, Z), P(-X, h, -Z), d, [-1, 0]);
    const tk = o.top || key; this.quad(tk, P(-X, h, Z), P(X, h, Z), P(X, h, -Z), P(-X, h, -Z), [0, 1, 0], o.topCol || col, [0, 0, w / 3, 0, w / 3, d / 3, 0, d / 3]);
    if (o.under) this.quad(tk, P(-X, 0, -Z), P(X, 0, -Z), P(X, 0, Z), P(-X, 0, Z), [0, -1, 0], o.topCol || col, [0, 0, w / 3, 0, w / 3, d / 3, 0, d / 3]);
  }
  geo(key, g, mat, col) {
    const q = this.k(key), base = q.p.length / 3, P = g.attributes.position, Nn = g.attributes.normal, U = g.attributes.uv, v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(mat), k = rgb(col);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(mat); q.p.push(v.x - this.o.x, v.y - this.o.y, v.z - this.o.z); v.fromBufferAttribute(Nn, i).applyMatrix3(nm).normalize(); q.n.push(v.x, v.y, v.z); q.u.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); q.c.push(...k); }
    if (g.index) for (const i of g.index.array) q.i.push(base + i); else for (let i = 0; i < P.count; i++) q.i.push(base + i);
  }
  build() {
    const G = new THREE.Group(); G.position.copy(this.o);
    for (const key in this.m) { const q = this.m[key], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(q.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(q.c, 3)); g.setIndex(q.i);
      const m = new THREE.Mesh(g, M[key]); const flat = key === 'glow' || key === 'bulb' || key === 'water' || key === 'mark'; m.castShadow = !flat && key !== 'road' && key !== 'ground'; m.receiveShadow = !flat || key === 'mark'; if (key === 'glow') { m.renderOrder = 5; G.userData.glow = m; } m.matrixAutoUpdate = false; m.updateMatrix(); G.add(m); }
    return G;
  }
}

/* ---------- Chunk content ---------- */
export const CH = 200;
const cylG = new THREE.CylinderGeometry(1, 1, 1, 8), domeG = new THREE.SphereGeometry(1, 16, 8, 0, 7, 0, Math.PI / 2), rockG = new THREE.IcosahedronGeometry(1, 1), ballG = new THREE.IcosahedronGeometry(1, 1);
{ const p = rockG.attributes.position; for (let i = 0; i < p.count; i++) { const k = .8 + .3 * Math.sin(p.getX(i) * 5 + p.getY(i) * 7 + p.getZ(i) * 3); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * .8, p.getZ(i) * k); } rockG.computeVertexNormals(); }
const mt = (v, sx, sy, sz, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(v, new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function signQuad(B, id, s, lat, y, w, h, face) { // face: road-heading offset the sign looks towards
  const p = toWorld(s, lat), r = frame(s).h + face, c = Math.cos(r), n = Math.sin(r), base = frame(s).y + y, X = w / 2, u = (id % 2) / 2, v = 1 - ((id >> 1) + 1) / 8;
  const P = (a, b, e) => [p.x + a * c + e * n, base + b, p.z - a * n + e * c];
  B.quad('sign', P(-X, 0, .09), P(X, 0, .09), P(X, h, .09), P(-X, h, .09), null, '#fff', [u + .004, v + .002, u + .496, v + .002, u + .496, v + .123, u + .004, v + .123]);
  B.box('conc', p.x, base - .04, p.z, w + .1, h + .08, .12, r, '#3a3432');
}
function buildChunk(ci) {
  const s0 = ci * CH, s1 = Math.min(LEN - 8, s0 + CH), R = rng(ci * 7919 + 3), z = zoneAt(s0 + 100).id, o = toWorld(s0, 0), B = new Batch(o), cols = [];
  const col = (s, lat, r) => cols.push({ s, lat, r }), W = (s, lat, up = 0) => toWorld(s, lat, up), A = v => [v.x, v.y, v.z], H = s => frame(s).h;
  const at = (key, s, lat, y, w, h, d, c, op, turn = 0) => { const p = W(s, lat); B.box(key, p.x, p.y + y, p.z, w, h, d, H(s) + turn, c, op); };
  const cyl = (key, s, lat, y, r, h, c) => { const p = W(s, lat, y + h / 2); B.geo(key, cylG, mt(p, r, h, r), c); };
  // ribbon: ground, pavement, road
  const lats = [-1, -.62, -.42, -.27, -.17, -.1], ext = s => lerp(270, 105, hillF(s));
  const row = s => { const w = hw(s), e = ext(s), inn = [-w - 26, -w - 17, -w - 12, -w - 7, -w - 3, -w]; const L = lats.slice(0, 4).map(k => k * (e - w - 26) - w - 26).filter(v => v < -w - 27); const left = [...L, ...inn]; return [...left, ...left.map(v => -v).reverse()]; };
  const tint = (s, lat) => { const id = zoneAt(s).id, a = Math.abs(lat) - hw(s), k = .5 + .5 * n2(s * 3, lat * 3); if (id === 'old' || id === 'river' || id === 'west') return a < 9 && id !== 'old' ? [.5, .44, .38] : [.44, .37, .28];
    if (id === 'hwy') { const f = Math.floor(s / 90) + (lat > 0 ? 3 : 0), g = [[.3, .36, .13], [.42, .34, .16], [.22, .32, .1], [.46, .38, .2]][f % 4]; return a < 14 ? [.45, .36, .24] : g.map(v => v * (.8 + k * .4)); }
    return a < 4 ? [.42, .35, .26] : [lerp(.3, .42, k), lerp(.29, .34, k), lerp(.14, .23, k)]; };
  const step = 10; let prev = null, ps = 0;
  for (let s = s0; s <= s1 + .1; s += step) {
    const sr = Math.min(s, s1), L = row(sr), pts = L.map(l => A(W(sr, l)));
    if (prev && prev.p.length === pts.length) for (let j = 0; j < L.length - 1; j++) {
      const mid = (L[j] + L[j + 1]) / 2, road = Math.abs(mid) < 1, pave = !road && Math.abs(mid) < hw(sr) + 3.01, key = road ? 'road' : (pave && z !== 'hwy' && z !== 'hill') ? 'conc' : 'ground', sc = road ? 7 : key === 'conc' ? 2 : 11, up = key === 'conc' ? .14 : 0;
      const c = road ? (z === 'hwy' ? [1.12, 1.12, 1.14] : [1.25, 1.2, 1.16]) : key === 'conc' ? [.42, .37, .33] : tint(sr, mid), lift = p => [p[0], p[1] + up, p[2]];
      if (up) { const e = mid < 0 ? j + 1 : j, a = prev.p[e], b = pts[e]; if (Math.abs(Math.abs(L[e]) - hw(sr)) < .1) mid < 0 ? B.quad('conc', a, b, lift(b), lift(a), null, '#c9b48a') : B.quad('conc', b, a, lift(a), lift(b), null, '#c9b48a'); }
      B.up(key, lift(prev.p[j]), lift(pts[j]), lift(pts[j + 1]), lift(prev.p[j + 1]), key === 'ground' ? null : [0, 1, 0], c, [prev.L[j] / sc, ps / sc, L[j] / sc, sr / sc, L[j + 1] / sc, sr / sc, prev.L[j + 1] / sc, ps / sc]);
    }
    prev = { p: pts, L }; ps = sr;
  }
  // smooth ground normals upward on flats
  const strip = (a, b, la, lb, c, up = .03) => B.up('mark', A(W(a, la, up)), A(W(b, la, up)), A(W(b, lb, up)), A(W(a, lb, up)), [0, 1, 0], c);
  for (let s = s0; s < s1; s += 10) {
    const w = hw(s); strip(s, s + 10, -w + .25, -w + .4, '#d8d2c2'); strip(s, s + 10, w - .4, w - .25, '#d8d2c2');
    if (hasDivider(s) && hasDivider(s + 9)) { at('conc', s + 5, 0, 0, .5, .75, 10.2, '#b9b3a6'); at('conc', s + 5, 0, .5, .54, .18, 5, (s / 10 | 0) % 2 ? '#e0b01c' : '#26221f'); if (z === 'hwy' && R() < .6) shrub(s + 5, 0, .55, .7); }
    else if ((s / 10 | 0) % 2 || z === 'hill') strip(s, s + (z === 'hill' ? 10 : 5), -.08, .08, z === 'hill' ? '#d9a522' : '#e8e2d2');
    if (w > 8 && (s / 10 | 0) % 2) { strip(s, s + 4, -w / 2 - .07, -w / 2 + .07, '#e8e2d2'); strip(s, s + 4, w / 2 - .07, w / 2 + .07, '#e8e2d2'); }
  }
  function glow(s, lat, size, c, long = 1) { const a = size, b = size * long; const q = [[-b, -a], [b, -a], [b, a], [-b, a]].map(([x, y]) => A(W(s + x, clamp(lat + y, lat - a, lat + a), .05))); B.up('glow', q[0], q[1], q[2], q[3], [0, 1, 0], c); }
  function shrub(s, lat, y, k) { const p = W(s, lat, y); for (let j = 0; j < 3; j++) leafCard(p, V((R() - .5) * k * .5, k * .35, (R() - .5) * k * .5), k * 1.3, '#a9b47c'); }
  function leafCard(p, off, size, c) { const n = off.clone().add(V((R() - .5) * .6, .3 + R() * .5, (R() - .5) * .6)).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), R() * 6)), e = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => { const v = V(x * size / 2, y * size / 2, 0).applyQuaternion(q).add(p).add(off); return [v.x, v.y, v.z]; }), nn = off.clone().normalize(); B.quad('leaf', e[0], e[1], e[2], e[3], [nn.x, Math.max(.25, nn.y), nn.z], c); }
  function tree(s, lat, k = 1) { const p = W(s, lat), h = (2 + R() * 1.6) * k, wide = 1.7 + R() * 1.3; B.geo('conc', cylG, mt(V(p.x, p.y + h / 2, p.z), .17 * k, h * 1.25, .17 * k, 0, (R() - .5) * .12, (R() - .5) * .12), '#5b4632'); const c = ['#ffffff', '#dfe6c0', '#cfd9a8'][R() * 3 | 0], q = V(p.x, p.y + h + 1.1 * k, p.z);
    for (let j = 0; j < 15; j++) { const a = j * 2.4 + R(), y = 1 - 1.7 * (j + .5) / 15, r = Math.sqrt(Math.max(0, 1 - y * y)); leafCard(q, V(Math.cos(a) * r * wide * k + (R() - .5) * 1.1 * k, (y * 1.15 + (R() - .5) * .7) * k, Math.sin(a) * r * wide * k + (R() - .5) * 1.1 * k), (2 + R()) * k, c); } col(s, lat, .4); }
  function palm(s, lat) { const p = W(s, lat), h = 6 + R() * 3; B.geo('conc', cylG, mt(V(p.x, p.y + h / 2, p.z), .16, h, .16, 0, .03, .03), '#7b6a55'); for (let j = 0; j < 10; j++) { const a = j * .63 + R() * .2, d = V(Math.cos(a), 0, Math.sin(a)), t = V(-d.z, 0, d.x).multiplyScalar(.65), b = V(p.x, p.y + h, p.z), m = b.clone().addScaledVector(d, 1.7).add(V(0, .55, 0)), e = b.clone().addScaledVector(d, 3.2).add(V(0, -.9, 0)), Q = (x, y, v0, v1) => B.quad('palm', A(x.clone().sub(t)), A(y.clone().sub(t)), A(y.clone().add(t)), A(x.clone().add(t)), [0, 1, 0], '#fff', [0, v0, 0, v1, 1, v1, 1, v0]); Q(b, m, 1, .5); Q(m, e, .5, 0); } }
  function lamp(s, lat, side) { cyl('conc', s, lat, 0, .07, 7, '#4b4f55'); const l2 = lat - side * 1.6; at('conc', s, (lat + l2) / 2, 7, 1.7, .07, .07, '#4b4f55'); at('bulb', s, l2, 6.93, .55, .06, .2, [3.2, 2.1, 1.05]); glow(s, l2, 7, [.5, .31, .13], 1.25); }
  function shop(s, lat, side, w, id) { const f = side > 0 ? -Math.PI / 2 : Math.PI / 2; const front = lat; signQuad(B, id, s, front - side * .15, 2.95, w * .86, .95, -f); const open = R() < .7; at(open ? 'bulb' : 'conc', s, front - side * .02, .1, .1, 2.6, w * .74, open ? [.4, .25, .12] : '#7e8286');
    if (open) { for (let k = 0; k < 7; k++) at('conc', s - w * .33 + k * w * .11, front - side * (.35 + R() * .3), .14, .45, .35 + R() * .5, .45, ['#b5402a', '#d79a2b', '#4d7d3a', '#2f5c88', '#d8cdb0'][R() * 5 | 0]); for (let k = 0; k < 3; k++) at('conc', s, front - side * .08, .8 + k * .65, .12, .06, w * .72, '#6a4a30'); glow(s, front - side * 2.2, 2.8, [.34, .2, .08], 1); }
    const ac = ['#b32a2a', '#205f8a', '#d98f1b', '#3a7a44'][R() * 4 | 0]; for (let k = 0; k < 6; k++) { const a = s - w * .43 + k * w * .143, y0 = 2.95, q = (ds, dl, yy) => { const v = W(a + ds, front - side * dl); return [v.x, frame(a).y + yy, v.z]; }, dd = w * .143, cc = k % 2 ? ac : '#eee3c8'; const P = [q(0, .1, y0), q(dd, .1, y0), q(dd, 1.5, y0 - .55), q(0, 1.5, y0 - .55)]; side > 0 ? B.quad('conc', P[0], P[1], P[2], P[3], [0, 1, 0], cc) : B.quad('conc', P[3], P[2], P[1], P[0], [0, 1, 0], cc); side > 0 ? B.quad('conc', P[3], P[2], P[1], P[0], [0, -1, 0], cc) : B.quad('conc', P[0], P[1], P[2], P[3], [0, -1, 0], cc); } }
  function building(s, side, gap, w, h, d, key, c, us = 12, vs = 13) { const lat = side * (hw(s) + gap + d / 2); at(key, s, lat, 0, d, h, w, c, { us, vs, u0: (R() * 4 | 0) / 4, v0: (R() * 4 | 0) / 4, top: 'conc', topCol: '#8d857a' }); at('conc', s, lat, h, d + .3, .5, w + .1, '#a59a8a'); if (R() < .6) cyl('conc', s + (R() - .5) * w * .5, lat, h + .4, .8, 1.5, R() < .6 ? '#1f1f22' : '#d9d4c8'); return lat; }

  const pastel = ['#e9c9a0', '#d9a58a', '#9fc0b8', '#e6d9b8', '#c98f6c', '#b8c9d6', '#dcb7c0', '#cdbb8c'];
  if (z === 'old') for (const side of [-1, 1]) {
    let s = s0 + 1; while (s < s1 - 4 && s < 868) { let w = 6 + R() * 4.5; if (s + w > s1) w = s1 - s; const m = s + w / 2, h = 7 + R() * 7; const isStore = side < 0 && Math.abs(m - PLACE.store) < 6; building(m, side, 2.6, w - .12, h, 11, 'old', pastel[R() * 8 | 0], 12, 13);
      const fl = side * (hw(m) + 2.6); shop(m, fl, side, w, isStore ? 0 : side < 0 && Math.abs(m - PLACE.chai) < 6 ? 1 : [3, 4, 5, 10, 12, 14, 15, 9, 1, 11][R() * 10 | 0]);
      for (let y = 4.2; y < h - 2.5; y += 3.25) if (R() < .6) { const bw = w * (.4 + R() * .4); at('conc', m, fl - side * .55, y, 1.1, .12, bw, '#6d4a2d', { under: 1 }); for (let k = 0; k <= bw / .28; k++) at('conc', m - bw / 2 + k * .28, fl - side * 1.05, y + .1, .04, .8, .04, '#50341f'); at('conc', m, fl - side * 1.05, y + .88, .08, .07, bw, '#50341f'); }
      s += w; if (R() < .1) s += 3; }
    for (let s = s0 + 20; s < s1 && s < 860; s += 40) { lamp(s, side * (hw(s) + .5) * (side > 0 ? 1 : 1), side); }
  }
  if (z === 'old') { // festoon lights, cables, kites
    for (let s = s0 + 10; s < Math.min(s1, 860); s += 20) { const n = 18; for (let k = 0; k <= n; k++) { const t = k / n, lat = lerp(-8, 8, t), y = 7.2 - Math.sin(t * Math.PI) * 1.2; const p = W(s, clamp(lat, -7.9, 7.9)); B.box('bulb', p.x, frame(s).y + y, p.z, .09, .12, .09, 0, [[3, 1.5, .4], [3, .4, .8], [.5, 1.7, 3], [2.4, 2.2, .7]][k % 4]); } if (R() < .8) { const p = W(s, (R() - .5) * 9), r = R() * 6, y = p.y + 8.5 + R() * 5, a = .55, cc = ['#e8327c', '#f2b01e', '#3aa0d8', '#f4efe2'][R() * 4 | 0], dx = Math.cos(r) * a, dz = Math.sin(r) * a; B.quad('conc', [p.x, y - a, p.z], [p.x + dx, y, p.z + dz], [p.x, y + a, p.z], [p.x - dx, y, p.z - dz], null, cc); B.quad('conc', [p.x, y - a, p.z], [p.x - dx, y, p.z - dz], [p.x, y + a, p.z], [p.x + dx, y, p.z + dz], null, cc); } }
    for (const l of [-7.4, 7.4]) for (let s = s0; s < Math.min(s1, 860); s += 20) for (let k = 0; k < 3; k++) { const p = W(s + 10, l); B.box('conc', p.x, frame(s).y + 6.4 + k * .3, p.z, .035, .035, 20, H(s + 10), '#111'); }
    for (let k = 0; k < 4; k++) { const side = R() < .5 ? -1 : 1, s = s0 + 20 + R() * 160, lat = side * (hw(s) + 1); if (Math.abs(s - PLACE.store) < 14 || Math.abs(s - PLACE.depot) < 20) continue; at('conc', s, lat, .75, 1, .1, 1.9, '#6d4c2f'); for (const q of [-.6, .6]) cylW(s + q, lat); for (let j = 0; j < 24; j++) { const p = W(s + (R() - .5) * 1.7, lat + (R() - .5) * .8, .95 + R() * .12); B.geo('conc', ballG, mt(p, .09, .09, .09), k % 2 ? '#e07b1a' : ['#c5281c', '#d9c02a', '#5a8a2c'][j % 3]); } at('conc', s, lat, 2.2, 1.5, .05, 2.3, k % 2 ? '#2b6ea3' : '#b3392d', { under: 1 }); for (const q of [-.9, .9]) cyl('conc', s + q, lat + side * .5, 0, .03, 2.2, '#4b3826'); }
    function cylW(s, lat) { const p = W(s, lat, .36); B.geo('conc', cylG, new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, H(s), Math.PI / 2, 'YXZ')), V(.36, 1.05, .36)), '#2b2119'); }
  }
  if (s0 <= PLACE.gate && s1 > PLACE.gate) { // three-arch stone gate
    const s = PLACE.gate, stone = '#c79c6b', p0 = W(s, 0), r = H(s); const sh = new THREE.Shape(); sh.moveTo(-17, 0); sh.lineTo(17, 0); sh.lineTo(17, 12.5); sh.lineTo(-17, 12.5); sh.closePath();
    const arch = (x, w, h) => { const q = new THREE.Path(); q.moveTo(x - w / 2, 0); q.lineTo(x + w / 2, 0); q.lineTo(x + w / 2, h * .62); q.quadraticCurveTo(x + w / 2, h * .9, x, h); q.quadraticCurveTo(x - w / 2, h * .9, x - w / 2, h * .62); q.closePath(); sh.holes.push(q); }; arch(0, 11.4, 9.6); arch(-11.4, 5.6, 7); arch(11.4, 5.6, 7);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 5, bevelEnabled: false }); g.translate(0, 0, -2.5); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4, uv.getY(i) / 4); B.geo('conc', g, mt(p0, 1, 1, 1, r), stone);
    for (let k = -8; k <= 8; k++) at('conc', s, k * 2, 12.5, 1.1, 1.1, 5, stone); for (const l of [-17, 17, -6.6, 6.6]) { at('conc', s, l, 0, 1.2, 14.2, 5.8, '#b98d5d'); const p = W(s, l, 14.2); B.geo('conc', domeG, mt(p, .9, 1.1, .9), '#d4ac7c'); } for (const l of [-7, 7]) glow(s - 5, l, 5, [.6, .32, .1]);
  }
  if (z === 'river') {
    const y0 = -3.6; const wl = (a, b) => { for (let s = a; s < b; s += 20) { const e = Math.min(b, s + 20), q = (ss_, l) => { const f = frame(ss_), v = W(ss_, l); return [v.x, f.y + y0, v.z]; }; if (riverF(s) > .2 || riverF(e) > .2) B.up('water', q(s, -228), q(e, -228), q(e, -hw(s) - 12), q(s, -hw(s) - 12), [0, 1, 0], '#fff', [0, s / 14, 0, e / 14, 14, e / 14, 14, s / 14]); } }; wl(s0, s1);
    for (let s = s0; s < s1; s += 2.5) if (riverF(s) > .5) { at('conc', s, -hw(s) - 10.4, 0, .08, 1, .08, '#e7e2d6'); } for (let s = s0; s < s1; s += 10) if (riverF(s) > .5) for (const y of [.5, .98]) at('conc', s + 5, -hw(s) - 10.4, y, .06, .06, 10.1, '#e7e2d6');
    for (let s = s0 + 15; s < s1; s += 40) { if (s > 940) { lamp(s, -hw(s) - .6, -1); lamp(s + 20, hw(s) + .6, 1); palm(s + 10, -hw(s) - 7); if (R() < .7) palm(s + 28, -hw(s) - 7.4); at('conc', s + 22, -hw(s) - 8, 0, .5, .45, 2, '#8a7a66'); } }
    let s = s0 + 2; while (s < s1 - 8) { const w = 14 + R() * 14; if (s > 910) { const h = 13 + R() * 26; building(s + w / 2, 1, 5, w - 2, h, 14, R() < .3 ? 'glass' : 'flat', pastel[R() * 8 | 0], 12, 13); if (R() < .6 && s > 930) shop(s + w / 2, hw(s) + 5, 1, 8, [7, 11, 14, 4, 10][R() * 5 | 0]); } s += w + (R() < .3 ? 6 : 0); }
    for (let s = s0; s < s1; s += 16 + R() * 10) { const h = 14 + R() * 45, w = 12 + R() * 12, p = W(s, -240 - R() * 12), f = frame(s); if (s > 1000 && s < 2540) { B.box(R() < .4 ? 'glass' : 'flat', p.x, f.y - 2, p.z, 14, h, w, H(s), pastel[R() * 8 | 0], { us: 12, vs: 13, top: 'conc' }); } }
  }
  if (s0 <= PLACE.bridge && s1 > PLACE.bridge) { // coloured pedestrian bridge over the river
    const s = PLACE.bridge, f = frame(s), cs = ['#e8327c', '#f2a51e', '#2f9fd0', '#f1ede0', '#7b3fa8']; for (let k = 0; k < 54; k++) { const lat = -20 - k * 4, p = W(s, lat), y = f.y + 1.2 + Math.sin(k / 53 * Math.PI) * 5; B.box('conc', p.x, y, p.z, 4.1, .3, 7, f.h, '#d7d2c6', { under: 1 }); const hh = 3.4 + Math.sin(k * .55) * 1.3; for (const e of [-1, 1]) { const q = W(s + e * 3.4, lat); B.box('conc', q.x, y, q.z, .25, hh, .25, f.h + .78, '#f1ede0'); B.box('conc', q.x, y + hh * .35, q.z, 3.3, hh * .5, .07, f.h, cs[(k + (e > 0 ? 2 : 0)) % 5]); } B.box('bulb', p.x, y + .32, p.z, 4, .05, .1, f.h, [[2.6, .4, 1.1], [2.6, 1.3, .2], [.3, 1.4, 2.6]][k % 3]); if (k % 9 === 4) B.box('conc', p.x, f.y - 9, p.z, 1.4, 10 + y - f.y, 3, f.h, '#a9a296'); }
  }
  if (z === 'west') {
    for (const side of [-1, 1]) { let s = s0 + 2; while (s < s1 - 10) { const w = 20 + R() * 22, m = s + w / 2, special = Math.abs(m - PLACE.cafe) < 24 && side < 0, gar = Math.abs(m - PLACE.garage) < 26 && side < 0; if (!special && !gar) { const h = 18 + R() * R() * 62; building(m, side, 9, Math.min(w, s1 - s) - 3, h, 20, R() < .55 ? 'glass' : 'flat', R() < .5 ? '#fff' : pastel[R() * 8 | 0]); if (R() < .7) shop(m, side * (hw(m) + 9), side, 10, [2, 4, 7, 11, 14, 9, 6][R() * 7 | 0]); } s += w; } for (let s = s0 + 10 + (side > 0 ? 20 : 0); s < s1; s += 40) { lamp(s, side * (hw(s) + .7), side); tree(s + 12, side * (hw(s) + 5.8), .85 + R() * .4); } }
    for (let s = s0; s < s1; s += 10) if (s > 2700 && s < 4260) { const f = frame(s + 5); at('conc', s + 5, 0, 9.6, 8.4, .7, 10.2, '#b3ada2', { under: 1 }); for (const e of [-4.1, 4.1]) at('conc', s + 5, e, 10.3, .2, 1, 10.2, '#c9c3b6'); } for (let s = s0 + 20; s < s1; s += 40) if (s > 2700 && s < 4260) { cyl('conc', s, 0, 0, 1, 9, '#aaa397'); at('conc', s, 0, 8.4, 6, 1.2, 2, '#aaa397', { under: 1 }); col(s, 0, 1.2); at('conc', s, 0, 0, 2.2, 1.1, 2.2, '#e0b01c'); }
    if (R() < .7) { const s = s0 + 120, l = hw(s) + 7.4; cyl('conc', s, l, 0, .25, 10, '#555'); signQuad(B, [2, 14, 9, 7][R() * 4 | 0], s, l, 9, 9, 4.5, Math.PI); glow(s - 6, l - 3, 6, [.2, .22, .25]); }
  }
  const kiosk = (s, id, c, big = 1) => { const l = -hw(s) - 13; at('conc', s, l - 3 * big, 0, 6 * big, 3.6, 13 * big, c, { topCol: '#7a4b34' }); at('bulb', s, l + .04, .3, .1, 2.3, 10 * big, [.8, .52, .25]); at('conc', s, l + 1.5, 3.1, 4.6, .12, 13.5 * big, '#a2432e', { under: 1 }); signQuad(B, id, s, l + 3.7, 3.25, 9, 1.5, -Math.PI / 2); at('conc', s, l + .7, 0, .8, 1.05, 7, '#6d4527'); glow(s, l + 4, 9, [.5, .3, .12]); cols.push({ s0: s - 6.6 * big, s1: s + 6.6 * big, l0: l - 7 * big, l1: l + 1.2 }); };
  const inC = p => p >= s0 && p < s1;
  if (inC(PLACE.garage)) kiosk(PLACE.garage, 13, '#59616b'); if (inC(PLACE.cafe)) kiosk(PLACE.cafe, 7, '#c9b797');
  if (z === 'hwy') {
    const near = s => Math.abs(s - PLACE.dhaba) < 60 || Math.abs(s - PLACE.depotN) < 75 || Math.abs(s - PLACE.toll) < 60;
    for (const side of [-1, 1]) { for (let s = s0 + 5; s < s1; s += 13 + R() * 14) if (!near(s) || side > 0) { tree(s, side * (hw(s) + 12 + R() * 26), .9 + R() * .7); if (R() < .4) shrub(s + 4, side * (hw(s) + 7 + R() * 5), 0, 1.6); } for (let s = s0 + 30; s < s1; s += 50) { cyl('conc', s, side * (hw(s) + 9), 0, .11, 8, '#8f887c'); at('conc', s, side * (hw(s) + 9), 7.5, 1.8, .1, .1, '#777'); } for (let s = s0 + 5; s < s1; s += 50) for (const e of [-.7, .7]) { const p = W(s, side * (hw(s) + 9) + e); B.box('conc', p.x, p.y + 7.55, p.z, .03, .03, 50, H(s), '#161616'); } }
    if (R() < .5 && !near(s0 + 100)) { const s = s0 + 100, side = R() < .5 ? -1 : 1, l = side * (hw(s) + 24); for (let k = 0; k < 3; k++) { const q = s + k * 11; at('flat', q, l + side * R() * 5, 0, 8, 3.6 + R() * 3.5, 9, pastel[R() * 8 | 0], { us: 12, vs: 13, top: 'conc' }); cols.push({ s0: q - 5, s1: q + 5, l0: Math.min(l, l + side * 5) - 5, l1: Math.max(l, l + side * 5) + 5 }); } signQuad(B, [6, 10, 12, 4, 14][R() * 5 | 0], s, side * (hw(s) + 19), 2.8, 7, 1.3, side * Math.PI / 2); }
    if (ci % 3 === 0) { const s = s0 + 60, l = -hw(s) - 6; for (const e of [-3, 3]) cyl('conc', s, l + e, 0, .16, 9, '#555'); signQuad(B, [2, 6, 14, 5][R() * 4 | 0], s, l, 5, 9, 4.2, Math.PI); }
    for (let s = s0; s < s1; s += 100) { at('conc', s + 50, -hw(s) - 1.6, 0, .5, .8, .25, '#f0ead9'); at('conc', s + 50, -hw(s) - 1.6, .8, .5, .22, .25, '#e0a51c'); }
  }
  if (inC(PLACE.toll)) { const s = PLACE.toll; at('conc', s, 0, 6, 32, 1, 12, '#e4ded0', { under: 1 }); at('bulb', s, 0, 5.95, 28, .05, .4, [2, 2, 1.8]); for (const l of [-14, -4.6, 0, 4.6, 14]) { at('conc', s, l, 0, .7, 6, .7, '#2f6f8f'); if (Math.abs(l) < 10) { at('conc', s, l, 0, 1, 2.4, 3, '#efe6cf'); at('conc', s - 6, l, 0, 1, .7, 4, '#e0b01c'); cols.push({ s0: s - 8, s1: s + 3, l0: l - .55, l1: l + .55 }); } } glow(s, 0, 9, [.5, .5, .45]); }
  if (inC(PLACE.dhaba)) { const s = PLACE.dhaba, l = -hw(s) - 30; at('conc', s, l - 6, 0, 10, 4, 26, '#d9b98a', { topCol: '#a5533a' }); at('bulb', s, l - .95, .3, .1, 2.7, 20, [.85, .52, .22]); at('conc', s, l + 3, 3.6, 9, .15, 27, '#9c4a2c', { under: 1 }); for (let k = -2; k <= 2; k++) cyl('conc', s + k * 6.4, l + 7, 0, .12, 3.6, '#5a3820'); signQuad(B, 8, s, l + 7.6, 3.8, 15, 2.6, -Math.PI / 2); at('conc', s, l + .1, 0, 1, 1.1, 12, '#704628'); cols.push({ s0: s - 13, s1: s + 13, l0: l - 12, l1: l + .8 });
    for (let k = 0; k < 6; k++) { const a = s - 10 + (k % 3) * 10, b = l + 10.5 + (k / 3 | 0) * 6; at('conc', a, b, .7, 1.1, .08, 1.7, '#7e5733'); for (const [i, j] of [[-.4, -.7], [.4, -.7], [-.4, .7], [.4, .7]]) cyl('conc', a + j, b + i, 0, .04, .7, '#4d3420'); for (const e of [-1.15, 1.15]) at('conc', a, b + e, .42, .5, .07, 1.7, '#8d6238'); for (let q = 0; q < 2; q++) cyl('conc', a - .4 + q * .8, b, .78, .19, .03, '#c9cbcc'); col(a, b, 1); }
    for (let r = 0; r < 4; r++) for (let k = 0; k < 26; k++) { const t = k / 25, a = lerp(s - 16, s + 16, t), p = W(a, l + 9 + r * 4); B.box('bulb', p.x, p.y + 4.3 - Math.sin(t * Math.PI * 3 % Math.PI) * .7, p.z, .1, .13, .1, 0, [3, 1.7, .6]); } for (const a of [-16, 16]) for (const b of [9, 21]) cyl('conc', s + a, l + b, 0, .07, 4.6, '#3c3c3c'); glow(s, l + 12, 13, [.5, .27, .09], 1.3); signQuad(B, 8, s - 45, -hw(s) - 5, 4, 7, 3, Math.PI); cyl('conc', s - 45, -hw(s) - 5, 0, .2, 4, '#555'); }
  if (inC(PLACE.depotN)) { const s = PLACE.depotN, l = -hw(s) - 15, c1 = '#dfe4e2'; // NETRA robot warehouse yard
    for (const [a, w] of [[-41, .3], [41, .3]]) at('conc', s + a, l - 23, 0, 46, 3.2, w, '#8e9896'); at('conc', s, l - 46, 0, 12, 13, 82, c1); for (let k = 0; k < 8; k++) at('bulb', s - 35 + k * 10, l - 39.9, 9.5, .1, .35, 8, [.3, 2.2, 1.8]); signQuad(B, 2, s, l - 39.8, 5.4, 16, 4, -Math.PI / 2); for (const a of [-24, 24]) at('conc', s + a, l, 0, .3, 3.2, 34, '#8e9896');
    cols.push({ s0: s - 41.5, s1: s - 40.5, l0: l - 46, l1: l }, { s0: s + 40.5, s1: s + 41.5, l0: l - 46, l1: l }, { s0: s - 41, s1: s - 7, l0: l - .5, l1: l + .5 }, { s0: s + 7, s1: s + 41, l0: l - .5, l1: l + .5 }, { s0: s - 42, s1: s + 42, l0: l - 60, l1: l - 39.7 });
    for (const [a, b, w, d] of SHELVES) { const p = l - b; for (let y = 0; y < 3; y++) { at('conc', s + a, p, y * 1.25, d, .1, w, '#d9762b', { under: 1 }); for (let q = -w / 2 + .6; q < w / 2 - .4; q += 1.15) at('conc', s + a + q, p, y * 1.25 + .1, d * .75, .5 + R() * .5, .9, ['#b98f5e', '#a57c4e', '#1f3a3a', '#c9a878'][R() * 4 | 0]); } for (const q of [-w / 2, w / 2]) at('conc', s + a + q, p, 0, d, 3.9, .1, '#2f6e9a'); cols.push({ s0: s + a - w / 2 - .3, s1: s + a + w / 2 + .3, l0: p - d / 2 - .3, l1: p + d / 2 + .3 }); }
    for (const [a, b] of [[-25, 8], [25, 8], [0, 20], [-25, 32], [25, 32]]) { cyl('conc', s + a, l - b, 0, .08, 7, '#444'); at('bulb', s + a, l - b, 7, .6, .12, .6, [.7, 2.4, 2.2]); glow(s + a, l - b, 10, [.12, .34, .32]); } }
  if (z === 'hill') {
    const tun = s => Math.abs(s - PLACE.tunnel) < 78; for (let s = s0; s < s1; s += 4) if (!tun(s) && Math.abs(s - PLACE.hillStall) > 24) { at('conc', s + 1, -hw(s) - 1.5, 0, .4, .8, 2.4, (s / 4 | 0) % 2 ? '#ece6d8' : '#26221f'); }
    for (let k = 0; k < 34; k++) { const s = s0 + R() * CH, side = R() < .6 ? 1 : -1, lat = side * (hw(s) + 5 + R() * 55), e = .6 + R() * 2.4; if (tun(s) || Math.abs(s - PLACE.hillStall) < 25) continue; if (R() < .55) B.geo('conc', rockG, mt(W(s, lat, e * .15), e * 1.3, e, e * 1.1, R() * 6), ['#8b7a66', '#9c8a73', '#76695a'][R() * 3 | 0]); else tree(s, lat, .7 + R() * .6); if (R() < .5) shrub(s + 2, lat + 2, 0, 1.5); }
    if (inC(PLACE.tunnel) || inC(PLACE.tunnel - 75) || inC(PLACE.tunnel + 74)) for (let s = Math.max(s0, PLACE.tunnel - 75); s < Math.min(s1, PLACE.tunnel + 75); s += 5) { const w = hw(s) + 1.6; for (let k = 0; k < 10; k++) { const a0 = k * Math.PI / 10, a1 = (k + 1) * Math.PI / 10, q = (ss_, a, r) => { const f = frame(ss_), v = W(ss_, clamp(Math.cos(a) * r, -w - 2, w + 2)); return [f.x - Math.cos(f.h) * Math.cos(a) * r, f.y + Math.sin(a) * r * .95, f.z + Math.sin(f.h) * Math.cos(a) * r]; }; B.quad('conc', q(s, a0, w), q(s, a1, w), q(s + 5, a1, w), q(s + 5, a0, w), null, '#8b8378'); B.quad('conc', q(s, a0, w + 3), q(s + 5, a0, w + 3), q(s + 5, a1, w + 3), q(s, a1, w + 3), null, '#8a7a63'); if (s < PLACE.tunnel - 74) B.quad('conc', q(s, a0, w), q(s, a0, w + 3), q(s, a1, w + 3), q(s, a1, w), null, '#c2ae8c'); if (s > PLACE.tunnel + 69) B.quad('conc', q(s + 5, a0, w), q(s + 5, a1, w), q(s + 5, a1, w + 3), q(s + 5, a0, w + 3), null, '#c2ae8c'); } if ((s / 5 | 0) % 2) { at('bulb', s, 0, hw(s) * .95 + .9, .5, .08, 2, [3, 1.8, .7]); glow(s, 0, 6, [.6, .33, .1]); } }
    if (inC(PLACE.hillStall)) { const s = PLACE.hillStall, l = hw(s) + 6; const p = W(s, hw(s) + 2.5); B.box('conc', p.x - Math.cos(H(s)) * 4, p.y, p.z + Math.sin(H(s)) * 4, 3, 2.6, 6, H(s), '#8f6b44'); signQuad(B, 1, s, hw(s) + 2.4, 2.5, 5, 1, Math.PI / 2); at('bulb', s, hw(s) + 2.9, .3, .1, 1.8, 4.6, [.8, .5, .2]); glow(s, hw(s) + 1.5, 4, [.5, .3, .1]); }
  }
  if (z === 'lake') {
    for (let s = s0; s < s1; s += 20) { const e = Math.min(s + 20, s1), q = (a, l) => { const f = frame(a), v = W(a, l); return [v.x, f.y - 3.4, v.z]; }; if (lakeF(s) > .2) B.up('water', q(s, hw(s) + 9), q(e, hw(s) + 9), q(e, 268), q(s, 268), [0, 1, 0], '#fff', [0, s / 14, 0, e / 14, 17, e / 14, 17, s / 14]); }
    for (let s = s0; s < s1; s += 5) if (lakeF(s) > .6) { at('conc', s, hw(s) + 5.6, 0, .5, 1, 4.2, '#e9e1cf'); }
    for (let s = s0 + 15; s < s1; s += 40) { lamp(s, -hw(s) - .6, -1); if (lakeF(s) > .6) lamp(s + 20, hw(s) + .7, 1); if (R() < .8) palm(s + 9, -hw(s) - 4); }
    for (let s = s0 + 10; s < s1 - 14; s += 16 + R() * 8) { const w = 13, h = 7 + R() * 9, l = building(s + 7, -1, 18, w, h, 13, 'old', R() < .7 ? '#fff4e2' : '#efd4ae'); const p = W(s + 7, l + 4, h); B.geo('conc', domeG, mt(p, 1.7, 1.9, 1.7), '#f2e6cf'); }
    for (const [a, l, k] of [[PLACE.lake - 40, 90, 1], [PLACE.lake + 120, 150, 1.4]]) if (inC(a)) { const f = frame(a); const bx = (da, dl, y, w, h, d, c, key = 'conc') => { const p = W(a + da * k, l + dl * k); B.box(key, p.x, f.y - 3.6 + y * k, p.z, w * k, h * k, d * k, f.h, c, { us: 12, vs: 13, top: 'conc' }); return p; }; bx(0, 0, 0, 34, 2, 52, '#d8c9ac'); bx(0, 2, 2, 22, 9, 38, '#fff2dc', 'old'); bx(0, 4, 11, 12, 6, 18, '#fff2dc', 'old'); for (const [i, j, y, r] of [[0, 4, 17, 4], [-17, -7, 11, 2.2], [17, -7, 11, 2.2], [-17, 10, 11, 2.2], [17, 10, 11, 2.2], [-24, -14, 2, 2.4], [24, -14, 2, 2.4]]) { const p = bx(i, j, y, r * 1.9, 2.6, r * 1.9, '#f7e9cc'); B.geo('conc', domeG, mt(V(p.x, f.y - 3.6 + (y + 2.6) * k, p.z), r * k, r * 1.15 * k, r * k), '#f3dcb0'); } for (let i = -24; i <= 24; i += 4) { const p = W(a + i * k, l - 16.8 * k); B.box('bulb', p.x, f.y - 3.6 + 2.1 * k, p.z, .5, .5, .5, 0, [3, 1.7, .6]); } }
  }
  const G = B.build(); G.userData.cols = cols; return G;
}
export const SHELVES = [[-22, 10, 18, 1.6], [16, 10, 20, 1.6], [-14, 19, 20, 1.6], [24, 19, 18, 1.6], [-26, 29, 16, 1.6], [6, 29, 22, 1.6]];

/* ---------- Streaming ---------- */
export class World {
  constructor(scene, aniso) { ANISO = aniso; buildTextures(); buildMaterials(); this.scene = scene; this.map = new Map(); this.ahead = 4;
    const far = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshStandardMaterial({ color: 0x5c4d38, roughness: 1 })); far.rotation.x = -Math.PI / 2; scene.add(this.far = far); }
  update(s, all) {
    const c = clamp(Math.floor(s / CH), 0, Math.floor((LEN - 9) / CH)); let made = 0;
    for (const k of [0, 1, -1, 2, 3, -2, 4].filter(k => k <= this.ahead)) { const i = c + k; if (i < 0 || i * CH >= LEN - 9 || this.map.has(i)) continue; if (made && !all) break; const g = buildChunk(i); this.scene.add(g); this.map.set(i, g); made++; if (g.userData.glow) g.userData.glow.visible = this.night > .15; }
    for (const [i, g] of this.map) if (i < c - 2 || i > c + this.ahead + 1) { this.scene.remove(g); g.traverse(m => m.geometry?.dispose()); this.map.delete(i); }
    const f = frame(s); this.far.position.set(f.x, Math.min(f.y, 0) - 9.5, f.z);
  }
  setNight(n) { this.night = n; M.old.emissiveIntensity = n * 1.1; M.flat.emissiveIntensity = n * 1.15; M.glass.emissiveIntensity = n * .95; M.sign.emissiveIntensity = .06 + n * .75; M.glow.color.setScalar(n * .8); M.bulb.color.setScalar(.35 + n * .75); for (const g of this.map.values()) if (g.userData.glow) g.userData.glow.visible = n > .15; }
  setWet(w) { M.road.roughness = lerp(.82, .3, w); M.road.bumpScale = lerp(.7, .25, w); M.road.color.setScalar(lerp(1, .55, w)); }
  // push a circle out of static colliders, in road space
  solve(s, lat, r) {
    const c = Math.floor(s / CH); let hit = 0;
    for (const i of [c - 1, c, c + 1]) { const g = this.map.get(i); if (!g) continue; for (const o of g.userData.cols) {
      if (o.r) { const ds = s - o.s, dl = lat - o.lat, d = Math.hypot(ds, dl), m = o.r + r; if (d < m && d > .001) { s = o.s + ds / d * m; lat = o.lat + dl / d * m; hit = 1; } }
      else if (s > o.s0 - r && s < o.s1 + r && lat > o.l0 - r && lat < o.l1 + r) { const p = [s - o.s0 + r, o.s1 + r - s, lat - o.l0 + r, o.l1 + r - lat], k = p.indexOf(Math.min(...p)); if (k === 0) s = o.s0 - r; else if (k === 1) s = o.s1 + r; else if (k === 2) lat = o.l0 - r; else lat = o.l1 + r; hit = 1; } } }
    const [a, b] = limits(s); if (lat < a + r) { lat = a + r; hit = 2; } if (lat > b - r) { lat = b - r; hit = 2; }
    if (hasDivider(s) && Math.abs(lat) < .35 + r) { lat = (lat < 0 ? -1 : 1) * (.35 + r); hit = 2; }
    if (s < 12) { s = 12; hit = 1; } if (s > LEN - 40) { s = LEN - 40; hit = 1; }
    return { s, lat, hit };
  }
}
