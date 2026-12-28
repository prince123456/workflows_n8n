// Sabarmati Nights: original people, vehicles and animals, all built in code.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TX } from './world.js';

const C = new THREE.Color();
const T = (x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
function part(g, color, m) {
  g = g.index ? g.toNonIndexed() : g.clone(); if (m) g.applyMatrix4(m); const n = g.attributes.position.count, c = new Float32Array(n * 3);
  if (Array.isArray(color)) C.setRGB(...color); else C.set(color); for (let i = 0; i < n; i++) c.set([C.r, C.g, C.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
const box = (w, h, d, c, m) => part(new THREE.BoxGeometry(w, h, d), c, m), sph = (c, m, k = 14) => part(new THREE.SphereGeometry(1, k, Math.ceil(k * .7)), c, m), cap = (r, l, c, m) => part(new THREE.CapsuleGeometry(r, l, 5, 12), c, m), cyl = (a, b, h, c, m, k = 18) => part(new THREE.CylinderGeometry(a, b, h, k), c, m);
const merge = a => mergeGeometries(a);

let MAT;
export function initModels() {
  MAT = {
    cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82 }),
    misc: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .15 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0d1418, roughness: .06, metalness: .2, transparent: true, opacity: .72, clearcoat: 1 }),
    light: new THREE.MeshBasicMaterial({ vertexColors: true }),
    truck: new THREE.MeshStandardMaterial({ map: TX.truck, roughness: .5 }),
    paint: {}
  };
  return MAT;
}
const paint = c => MAT.paint[c] || (MAT.paint[c] = new THREE.MeshPhysicalMaterial({ color: c, roughness: .34, metalness: .35, clearcoat: 1, clearcoatRoughness: .08 }));

/* ---------- People ---------- */
export function makePerson(o = {}) {
  const skin = o.skin || '#9a6544', top = o.top || '#2d4a63', bot = o.bottom || '#2a2d35', hair = o.hair || '#17110d', f = o.female, shoe = o.shoe || '#1b1a1a';
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body); body.position.y = .93;
  const mk = (a, p, x, y, z) => { const m = new THREE.Mesh(merge(a), MAT.cloth); m.castShadow = true; m.position.set(x, y, z); p.add(m); return m; };
  const w = f ? .9 : 1, tor = [cap(.155, .27, top, T(0, .3, 0, 1.18 * w, 1, .74)), sph(top, T(0, .47, 0, .215 * w, .1, .115)), cap(.13, .06, f ? top : bot, T(0, .02, 0, 1.2 * w, 1, .85))];
  if (f) tor.push(cyl(.17, .25, .42, top, T(0, -.12, 0, 1, 1, .72)), sph(top, T(-.07, .36, .085, .075, .075, .06)), sph(top, T(.07, .36, .085, .075, .075, .06)));
  if (o.jacket) tor.push(cap(.165, .27, o.jacket, T(0, .295, -.012, 1.2 * w, 1.02, .74)), box(.1, .42, .02, top, T(0, .3, .122)));
  if (o.dupatta) tor.push(box(.09, .62, .03, o.dupatta, T(-.1, .22, .13, 1, 1, 1, 0, 0, .12)), box(.09, .6, .03, o.dupatta, T(-.12, .22, -.13)));
  if (o.belly) tor.push(sph(top, T(0, .16, .07, .19, .2, .16)));
  mk(tor, body, 0, 0, 0);
  const hd = [cyl(.05, .06, .13, skin, T(0, -.02, 0)), sph(skin, T(0, .14, .005, .092, .125, .108), 20), sph(skin, T(0, .07, .03, .066, .062, .07)), sph(skin, T(0, .125, .112, .015, .024, .018)), sph(skin, T(-.093, .13, 0, .014, .028, .02)), sph(skin, T(.093, .13, 0, .014, .028, .02)), box(.045, .009, .01, '#7a3f35', T(0, .073, .097))];
  for (const s of [-1, 1]) hd.push(sph('#efe9e0', T(s * .036, .155, .094, .016, .01, .01)), sph('#1a100a', T(s * .036, .155, .101, .0075, .0085, .006)), box(.036, .008, .012, hair, T(s * .037, .178, .102, 1, 1, 1, 0, 0, -s * .1)));
  hd.push(sph(hair, T(0, .19, -.022, .102, .098, .112), 18)); if (!f) { hd.push(sph(hair, T(0, .235, .035, .088, .045, .08))); if (o.beard !== false) hd.push(sph(hair, T(0, .05, .038, .064, .04, .066))); if (o.mustache) hd.push(box(.07, .016, .014, hair, T(0, .088, .104))); }
  if (f) hd.push(cap(.055, .3, hair, T(0, .02, -.105, 1.35, 1, .7)), sph(hair, T(0, .2, -.03, .108, .1, .115), 18)); if (o.cap) hd.push(sph(o.cap, T(0, .215, -.005, .11, .085, .122)), box(.14, .012, .1, o.cap, T(0, .21, .13)));
  const head = mk(hd, body, 0, .57, 0), sl = o.jacket || top;
  const arm = s => { const u = mk([cap(.05, .2, sl, T(0, -.13, 0))], body, s * .225 * w, .47, 0), l = mk([cap(.041, .19, o.sleeve ? sl : skin, T(0, -.12, 0)), sph(o.sleeve ? sl : skin, T(0, .005, 0, .048, .055, .048)), sph(skin, T(0, -.27, .01, .038, .058, .028))], u, 0, -.27, 0); return [u, l]; };
  const leg = s => { const u = mk([cap(.078, .29, bot, T(0, -.2, 0))], body, s * .092, -.02, 0), l = mk([cap(.06, .29, bot, T(0, -.2, 0)), sph(bot, T(0, .005, 0, .075, .085, .078)), box(.09, .07, .25, shoe, T(0, -.435, .055)), sph(shoe, T(0, -.43, .17, .046, .038, .05))], u, 0, -.43, 0); return [u, l]; };
  const [aL, eL] = arm(-1), [aR, eR] = arm(1), [lL, kL] = leg(-1), [lR, kR] = leg(1); let ph = Math.random() * 6;
  const api = {
    g, head, o, body, pose: 'stand',
    anim(dt, v, talk) {
      const t = performance.now() / 1000; body.position.y = .93; body.rotation.set(0, 0, 0); eL.rotation.x = eR.rotation.x = -.15; kL.rotation.x = kR.rotation.x = .04; aL.rotation.z = -.09; aR.rotation.z = .09;
      if (api.pose === 'sit' || api.pose === 'eat' || api.pose === 'drive' || api.pose === 'ride') {
        const rd = api.pose === 'ride'; lL.rotation.set(-1.45, 0, rd ? -.28 : -.06); lR.rotation.set(-1.45, 0, rd ? .28 : .06); kL.rotation.x = kR.rotation.x = rd ? 1.35 : 1.45; aL.rotation.x = aR.rotation.x = -.5; eL.rotation.x = eR.rotation.x = -.7; body.position.y = .52;
        if (api.pose === 'eat') { const k = Math.max(0, Math.sin(t * 2.6)); aR.rotation.x = -.6 - k * .5; eR.rotation.x = -.9 - k * 1.25; head.rotation.x = .18 - k * .12; } else if (api.pose !== 'sit') { aL.rotation.x = aR.rotation.x = -1.05; eL.rotation.x = eR.rotation.x = -.45; head.rotation.x = 0; body.rotation.x = rd ? .1 : -.12; } return;
      }
      head.rotation.set(0, 0, 0);
      if (v > .2) { ph += dt * (v < 3 ? 6.5 : 9.5) * Math.min(1.25, .55 + v / 8); const k = v < 3 ? .5 : .88, s = Math.sin(ph); lL.rotation.set(s * -k, 0, 0); lR.rotation.set(s * k, 0, 0); kL.rotation.x = Math.max(0, Math.cos(ph)) * k * 1.5 + .06; kR.rotation.x = Math.max(0, -Math.cos(ph)) * k * 1.5 + .06; aL.rotation.x = s * k * .85; aR.rotation.x = -s * k * .85; eL.rotation.x = eR.rotation.x = v < 3 ? -.3 : -1.25; body.rotation.x = v < 3 ? .02 : .17; body.position.y = .92 + Math.abs(Math.cos(ph)) * .035; }
      else { lL.rotation.set(0, 0, -.03); lR.rotation.set(0, 0, .03); const b = Math.sin(t * 1.7 + ph) * .02; aL.rotation.x = b; aR.rotation.x = -b; if (talk) { aR.rotation.x = -.55 + Math.sin(t * 3.1) * .2; eR.rotation.x = -1.1 + Math.sin(t * 4.3) * .3; head.rotation.y = Math.sin(t * 1.3) * .12; head.rotation.x = Math.sin(t * 5) * .04; } }
    }
  };
  api.anim(0, 0); return api;
}
function bakePerson(o, pose, x, y, z) { const p = makePerson(o); p.pose = pose; p.anim(0, 0); p.g.position.set(x, y, z); p.g.updateMatrixWorld(true); const a = []; p.g.traverse(m => { if (m.isMesh) a.push(m.geometry.clone().applyMatrix4(m.matrixWorld)); }); return merge(a); }

/* ---------- Vehicles: local +z is forward, origin on the ground ---------- */
function extr(pts, w, bevel = .06, holes) { // pts: [z,y,(cz,cy)] outline
  const s = new THREE.Shape(); pts.forEach((p, i) => p === 0 ? 0 : i === 0 ? s.moveTo(p[0], p[1]) : p.length === 5 ? s.absarc(p[0], p[1], p[2], p[3], p[4], true) : p.length === 4 ? s.quadraticCurveTo(p[2], p[3], p[0], p[1]) : s.lineTo(p[0], p[1])); s.closePath();
  const d = w - bevel * 2, g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10 }); g.translate(0, 0, -d / 2); g.rotateY(-Math.PI / 2); return g;
}
function wheel(r, w) { const a = [part(new THREE.TorusGeometry(r - w * .28, w * .34, 8, 22), '#151515', T(0, 0, 0, 1, 1, 1.35, 0, Math.PI / 2)), cyl(r * .7, r * .7, w * .7, '#1c1d1f', T(0, 0, 0, 1, 1, 1, 0, 0, Math.PI / 2)), cyl(r * .2, r * .2, w * .86, '#a4a8ad', T(0, 0, 0, 1, 1, 1, 0, 0, Math.PI / 2))]; for (let k = 0; k < 5; k++) a.push(box(w * .8, r * .58, r * .17, '#b7bbc0', T(0, 0, 0, 1, 1, 1, k * Math.PI * .4, 0, 0).multiply(T(0, r * .36, 0)))); return merge(a); }
export const SPEC = {
  hatch: { L: 3.9, W: 1.72, wb: 2.42, wr: .31, max: 41, acc: 8.5, grip: 7.5, turn: .56, paint: '#b8c4c9' },
  sport: { L: 4.3, W: 1.84, wb: 2.6, wr: .34, max: 53, acc: 12.5, grip: 8.2, turn: .54, paint: '#d11f63' },
  sedan: { L: 4.4, W: 1.76, wb: 2.6, wr: .32, max: 42, acc: 8, grip: 7, turn: .52, paint: '#e8e6df' },
  suv: { L: 4.4, W: 1.86, wb: 2.6, wr: .39, max: 43, acc: 8.5, grip: 6.4, turn: .5, paint: '#14161a' },
  police: { L: 4.4, W: 1.86, wb: 2.6, wr: .39, max: 43, acc: 9, grip: 7, turn: .5, paint: '#f1efe8' },
  auto: { L: 2.7, W: 1.35, wb: 1.9, wr: .22, max: 20, acc: 4.6, grip: 5, turn: .68, paint: '#2f7a3b' },
  scooter: { L: 1.8, W: .7, wb: 1.25, wr: .23, max: 25, acc: 6.5, grip: 7, turn: .62, paint: '#d8772a', bike: 1 },
  bike: { L: 2, W: .75, wb: 1.3, wr: .3, max: 30, acc: 7, grip: 7, turn: .6, paint: '#1d2b52', bike: 1 },
  truck: { L: 8, W: 2.5, wb: 5, wr: .5, max: 22, acc: 2.5, grip: 5, turn: .4, paint: '#cf6a17' },
  bus: { L: 10, W: 2.55, wb: 6, wr: .48, max: 24, acc: 3, grip: 5, turn: .4, paint: '#b42a24' }
};
const GEO = {}, HEAD = [4.2, 3.7, 2.8], TAIL = [2.4, .1, .07], AMB = [2.2, 1, .1];
function carGeo(t) {
  if (GEO[t]) return GEO[t]; const S = SPEC[t], L = S.L, W = S.W, r = S.wr, zf = S.wb / 2, zb = -S.wb / 2, P = [], X = [], G = [], E = [], wheels = [];
  const four = () => { for (const z of [zf, zb]) for (const x of [-1, 1]) wheels.push([x * (W / 2 - .11), r, z]); };
  if (t === 'hatch' || t === 'sport' || t === 'sedan' || t === 'suv' || t === 'police') {
    const big = t === 'suv' || t === 'police', b0 = big ? .42 : t === 'sport' ? .22 : .27, belt = big ? 1.12 : t === 'sport' ? .8 : .9, hood = big ? 1.06 : t === 'sport' ? .68 : .8, top = big ? 1.78 : t === 'sport' ? 1.24 : 1.46, F = L / 2 - .06, a = r + .06;
    P.push(part(extr([[F, b0 + .08], [F, hood - .22, F + .04, hood - .4], [F - .35, hood, F - .03, hood - .02], [zf - .32, belt - .02, zf + .2, hood + .05], [-F + .12, belt + .04], [-F, belt - .2, -F, belt + .02], [-F + .02, b0 + .06], [zb - a, b0], [zb, r, a, Math.PI, 0], [zb + a, b0], [zf - a, b0], [zf, r, a, Math.PI, 0], [zf + a, b0]], W, .07), '#fff'));
    const c0 = zf - .34, c1 = zf - (t === 'sport' ? 1.25 : big ? .95 : 1.02), c2 = t === 'sedan' || t === 'sport' ? zb + .28 : -F + .42, c3 = t === 'sedan' ? zb - .36 : t === 'sport' ? -F + .3 : -F + .14;
    G.push(part(extr([[c0, belt - .03], [c1, top - .05, c1 + .15, top - .1], [c2, top - .05, (c1 + c2) / 2, top + .03], [c3, belt - .02]], W - .2, .05), '#fff'));
    P.push(part(extr([[c1 + .06, top - .07], [c1, top - .015], [c2, top - .015, (c1 + c2) / 2, top + .06], [c2 - .08, top - .07]], W - .22, .05), '#fff'));
    const pil = (z0, y0, z1, y1, w) => { const l = Math.hypot(z1 - z0, y1 - y0), an = Math.atan2(z1 - z0, y1 - y0); for (const x of [-1, 1]) P.push(box(.05, l, w, '#fff', T(x * (W / 2 - .085), (y0 + y1) / 2, (z0 + z1) / 2, 1, 1, 1, an))); }; pil(c0, belt, c1, top - .04, .08); pil((c0 + c2) / 2 - .12, belt, (c0 + c2) / 2 - .16, top - .02, .1); pil(c3 + .06, belt, c2, top - .04, .14);
    X.push(box(W - .3, .16, .1, '#101214', T(0, b0 + .14, F + .05)), box(W * .5, .13, .05, '#16181b', T(0, hood - .26, F + .075)), box(W - .1, .2, .1, '#17181a', T(0, b0 + .12, -F - .05)), box(W - .5, .02, .02, '#c9cdd0', T(0, belt - .23, -F - .075)), box(.5, .13, .02, '#f4f1e4', T(0, b0 + .2, F + .1)), box(.5, .13, .02, '#f4f1e4', T(0, b0 + .34, -F - .08)), box(W - .16, .12, L - 1, '#0c0c0d', T(0, b0 + .02, 0)));
    for (const x of [-1, 1]) { E.push(box(.36, .11, .06, HEAD, T(x * (W / 2 - .3), hood - .24, F + .07, 1, 1, 1, 0, x * .12)), box(.34, .13, .05, TAIL, T(x * (W / 2 - .25), belt - .14, -F - .065))); X.push(box(.17, .12, .1, '#121315', T(x * (W / 2 + .07), belt + .06, c0 - .28)), box(.03, .025, .16, '#c9cdd0', T(x * W / 2, belt - .12, -.05)), box(.012, .5, .012, '#26282b', T(x * (W / 2 + .003), belt - .3, .5)), box(.012, .5, .012, '#26282b', T(x * (W / 2 + .003), belt - .3, -.38)), box(.03, .08, S.wb - .85, '#1d1f22', T(x * W / 2, b0 + .06, 0))); }
    for (const x of [-.38, .38]) X.push(box(.5, .6, .14, '#2b2724', T(x, .78, -.28, 1, 1, 1, -.15)), box(.5, .14, .5, '#2b2724', T(x, .5, 0)));
    if (t === 'sport') P.push(box(W - .2, .035, .26, '#fff', T(0, belt + .28, -F + .16)), box(.05, .24, .16, '#fff', T(-.6, belt + .14, -F + .16)), box(.05, .24, .16, '#fff', T(.6, belt + .14, -F + .16)));
    if (big) { X.push(cyl(r * .85, r * .85, .2, '#17181a', T(0, belt, -F - .13, 1, 1, 1, Math.PI / 2))); for (const x of [-1, 1]) X.push(box(.05, .06, 2.1, '#888c90', T(x * .68, top + .05, -.45))); }
    if (t === 'police') { X.push(box(W + .015, .2, L - .9, '#1c3f94', T(0, belt - .22, 0)), box(1.2, .08, .32, '#222', T(0, top + .06, -.1))); }
    four();
  } else if (t === 'auto') {
    P.push(part(extr([[1.28, .34], [1.2, .85, 1.34, .7], [.78, 1.12, 1.0, 1.1], [.72, .5], [-.35, .5], [-.4, .98], [-1.28, .98], [-1.3, .4, -1.36, .7], [-1.1, .28], [.9, .28]], 1.26, .05), '#fff')); X.push(part(extr([[.8, 1.1], [.62, 1.66, .74, 1.6], [-1.1, 1.72, -.3, 1.82], [-1.3, 1.55, -1.3, 1.72], [-1.32, .98], [-1.22, .98], [-1.16, 1.5], [.52, 1.55], [.72, 1.1]], 1.24, .04), '#e8b61c'), box(1.16, .5, .1, '#241d19', T(0, .95, -1.0)), box(1.16, .14, .5, '#241d19', T(0, .62, -.72)), box(.5, .12, .4, '#241d19', T(0, .68, .1)), box(.05, .6, .05, '#333', T(0, .85, .75, 1, 1, 1, -.3)), box(.7, .05, .05, '#333', T(0, 1.1, .66)), box(.4, .12, .02, '#f1d64a', T(0, .5, -1.36))); G.push(box(1.1, .46, .03, '#fff', T(0, 1.34, .75, 1, 1, 1, -.32))); E.push(sph(HEAD, T(0, .78, 1.3, .1, .1, .05)), box(.1, .1, .04, TAIL, T(-.5, .7, -1.37)), box(.1, .1, .04, TAIL, T(.5, .7, -1.37))); for (const x of [-1, 1]) for (const z of [.6, -1.2]) X.push(box(.04, .62, .04, '#2a2a2a', T(x * .57, 1.3, z))); wheels.push([0, r, .98], [-.55, r, -.9], [.55, r, -.9]);
  } else if (t === 'scooter' || t === 'bike') {
    const sc = t === 'scooter'; if (sc) P.push(part(extr([[.55, .35], [.42, .95, .52, .7], [.36, .95], [.38, .42], [-.1, .32], [-.2, .62], [-.85, .74, -.6, .74], [-.86, .52], [-.3, .24], [.4, .22]], .36, .05), '#fff'), box(.13, .05, .42, '#fff', T(0, .47, .66))); else P.push(sph('#fff', T(0, .82, .12, .15, .13, .3)), box(.14, .09, .4, '#fff', T(0, .78, -.7, 1, 1, 1, .2)), box(.12, .04, .5, '#fff', T(0, .62, .66)));
    X.push(box(.27, .1, .74, '#1a1614', T(0, .8, -.42)), box(.68, .035, .035, '#222', T(0, 1.02, .38)), cyl(.03, .03, .85, '#7d8186', T(0, .66, .53, 1, 1, 1, -.32)), box(.16, .1, .02, '#f4f1e4', T(0, .58, -.98)), box(.3, .3, .5, '#25272a', T(0, .42, -.05))); for (const x of [-.32, .32]) X.push(sph('#1b1c1e', T(x, 1.17, .4, .06, .045, .015)), cyl(.01, .01, .16, '#1b1c1e', T(x * .9, 1.09, .39))); E.push(sph(HEAD, T(0, .93, sc ? .5 : .56, .085, .085, .05)), box(.16, .06, .04, TAIL, T(0, .68, -.93))); wheels.push([0, r, S.wb / 2 + .05], [0, r, -S.wb / 2]);
  } else if (t === 'truck') {
    P.push(box(2.36, 1.5, 1.7, '#fff', T(0, 1.75, 2.95)), box(2.4, .5, .3, '#fff', T(0, 2.75, 3.2, 1, 1, 1, .25))); G.push(box(2.1, .75, .06, '#fff', T(0, 2, 3.83)), box(2.42, .6, .8, '#fff', T(0, 2.05, 3.1))); X.push(box(2.3, .35, 7.6, '#1b1a19', T(0, .82, 0)), box(2.46, .4, .3, '#e8e0cf', T(0, .75, 3.9)), box(1.7, .4, .06, '#22201e', T(0, 1.25, 3.83))); for (let k = 0; k < 9; k++) X.push(box(.16, .2, .06, ['#ffd23d', '#e62f6b', '#1f9ad0'][k % 3], T(-.96 + k * .24, 2.52, 3.86))); for (const x of [-1, 1]) E.push(sph(HEAD, T(x * .88, 1.25, 3.86, .15, .15, .05)), box(.25, .14, .05, TAIL, T(x * .95, .95, -3.96))); for (const z of [3, -1.5, -2.7]) for (const x of [-1, 1]) wheels.push([x * 1.08, r, z]);
  } else {
    P.push(part(extr([[4.9, .5], [4.95, 1.3], [4.7, 2.95, 4.9, 2.9], [-4.85, 2.98, 0, 3.05], [-4.95, .5]], 2.5, .08), '#fff')); G.push(box(2.3, 1.2, .05, '#fff', T(0, 2, 4.98, 1, 1, 1, -.06)), box(2.53, .82, 8.6, '#fff', T(0, 2.12, -.3))); X.push(box(2.52, .22, 9.5, '#f0e4c8', T(0, 1.3, 0)), box(2.4, .3, .1, '#1c1c1c', T(0, .62, 5))); for (let k = 0; k < 8; k++) X.push(box(2.55, .84, .09, '#7c1c18', T(0, 2.12, -4.2 + k * 1.1))); E.push(box(1.8, .24, .04, [2.2, 1.3, .3], T(0, 2.76, 4.93))); for (const x of [-1, 1]) E.push(box(.3, .18, .05, HEAD, T(x * .92, .95, 5.02)), box(.2, .3, .05, TAIL, T(x * 1.02, 1, -5.03))); for (const z of [3, -3]) for (const x of [-1, 1]) wheels.push([x * 1.1, r, z]);
  }
  return GEO[t] = { P: merge(P.map(g => { g.deleteAttribute('uv'); return g; })), X: merge(X.map(g => { g.deleteAttribute('uv'); return g; })), G: G.length && merge(G.map(g => { g.deleteAttribute('uv'); return g; })), E: merge(E.map(g => { g.deleteAttribute('uv'); return g; })), wheels, wg: wheel(r, S.bike ? .12 : t === 'truck' || t === 'bus' ? .34 : .22) };
}
const RIDERS = [];
export function makeVehicle(t, color, o = {}) {
  const S = SPEC[t], q = carGeo(t), g = new THREE.Group(), body = new THREE.Group(); g.add(body); const add = (geo, m, p = body, sh = true) => { const x = new THREE.Mesh(geo, m); x.castShadow = sh; x.receiveShadow = sh; p.add(x); return x; };
  add(q.P, paint(color || S.paint)); add(q.X, MAT.misc); if (q.G) add(q.G, MAT.glass, body, false); const light = add(q.E, MAT.light, body, false);
  if (t === 'truck') { const b = add(new THREE.BoxGeometry(2.45, 2.1, 5.6), MAT.truck); b.position.set(0, 2.05, -1.1); }
  const wh = []; if (o.spin) q.wheels.forEach(([x, y, z]) => { const p = new THREE.Group(); p.position.set(x, y, z); g.add(p); wh.push([p, add(q.wg, MAT.misc, p), z > 0]); }); else { if (!q.wm) q.wm = merge(q.wheels.map(([x, y, z]) => q.wg.clone().applyMatrix4(T(x, y, z)))); add(q.wm, MAT.misc, g); }
  if (S.bike && o.rider !== false) { if (!RIDERS.length) for (const c of [{ top: '#c9c2b0', cap: '#2b2b2e' }, { top: '#7a2f3c', cap: '#b9bcc0' }, { top: '#2f5d86' }, { top: '#d9a53a', female: 1, dupatta: '#c02f63' }]) RIDERS.push(bakePerson(c, 'ride', 0, .3, -.35)); add(RIDERS[Math.random() * 4 | 0], MAT.cloth); }
  if (t === 'auto' && o.rider !== false) { if (!GEO.drv) GEO.drv = bakePerson({ top: '#b59a6a', bottom: '#8e7a55', mustache: 1 }, 'ride', 0, .18, .05); add(GEO.drv, MAT.cloth); }
  let bar; if (t === 'police') { bar = [0xff1a1a, 0x2255ff].map((c, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(.5, .14, .26), new THREE.MeshBasicMaterial({ color: c })); m.position.set(i ? .32 : -.32, 1.93, -.1); body.add(m); return m; }); }
  return { g, body, wh, light, bar, t, S, hl: S.L / 2, hw: S.W / 2 };
}
export function flashBar(v, t) { if (v.bar) { const k = Math.sin(t * 14) > 0; v.bar[0].material.color.setRGB(k ? 6 : .3, .05, .05); v.bar[1].material.color.setRGB(.05, .15, k ? .3 : 7); } }

export function makeCow(c = '#cfc4b0') {
  const a = [cap(.36, .85, c, T(0, 1.02, 0, .95, 1, 1.08, Math.PI / 2)), sph(c, T(0, 1.42, .4, .16, .2, .2)), cap(.17, .4, c, T(0, 1.24, .82, 1, 1, 1, .9)), sph(c, T(0, 1.42, 1.14, .13, .15, .25)), sph('#5b4a42', T(0, 1.36, 1.36, .09, .09, .07)), cap(.02, .7, c, T(0, .95, -.83)), sph('#2b211b', T(0, .52, -.84, .05, .13, .05))]; for (const x of [-1, 1]) { a.push(part(new THREE.ConeGeometry(.035, .3, 8), '#4a3f38', T(x * .13, 1.64, 1.04, 1, 1, 1, .1, 0, -x * .5)), sph(c, T(x * .2, 1.48, 1.02, .13, .05, .06)), sph('#120c08', T(x * .11, 1.47, 1.24, .025, .025, .025))); for (const z of [.48, -.5]) a.push(cap(.075, .62, c, T(x * .2, .4, z)), box(.12, .09, .15, '#2b211b', T(x * .2, .05, z))); } a.push(part(new THREE.TorusGeometry(.2, .025, 6, 16), '#e2741d', T(0, 1.24, .82, 1, 1, 1, -.7)));
  const m = new THREE.Mesh(merge(a), MAT.cloth); m.castShadow = true; return m;
}
export function makeBot() {
  const g = new THREE.Group(), m = new THREE.Mesh(merge([box(.95, .35, 1.25, '#e8eceb', T(0, .38, 0)), box(.85, .12, 1.1, '#163c3b', T(0, .6, 0)), cyl(.13, .16, .8, '#5d6664', T(0, 1.05, 0)), sph('#e8eceb', T(0, 1.55, 0, .24, .2, .24)), cyl(.16, .16, .16, '#111', T(-.4, .16, .4, 1, 1, 1, 0, 0, 1.57)), cyl(.16, .16, .16, '#111', T(.4, .16, .4, 1, 1, 1, 0, 0, 1.57)), cyl(.16, .16, .16, '#111', T(-.4, .16, -.4, 1, 1, 1, 0, 0, 1.57)), cyl(.16, .16, .16, '#111', T(.4, .16, -.4, 1, 1, 1, 0, 0, 1.57))]), MAT.misc); m.castShadow = true; g.add(m);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(.1, 10, 8), new THREE.MeshBasicMaterial({ color: 0x33ffdd })); eye.position.set(0, 1.56, .19); g.add(eye);
  const R = 9, A = .52, cs = new THREE.CircleGeometry(R, 20, Math.PI / 2 - A, A * 2); cs.rotateX(Math.PI / 2); const cone = new THREE.Mesh(cs, new THREE.MeshBasicMaterial({ color: 0x33ffdd, transparent: true, opacity: .2, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); cone.position.y = .1; g.add(cone); return { g, eye, cone, R, A };
}
export function makeKiteMarker() {
  const g = new THREE.Group(), s = new THREE.Shape(); s.moveTo(0, -.9); s.lineTo(.75, .1); s.lineTo(0, .9); s.lineTo(-.75, .1); const k = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, .25, .95), side: THREE.DoubleSide, fog: false })); k.position.y = 4.2; g.add(k);
  const ring = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, .25, .9), transparent: true, opacity: .8, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .16; g.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 60, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, .25, .8), transparent: true, opacity: .4, depthWrite: false, fog: false })); beam.position.y = 34; g.add(beam); return { g, k, ring };
}
