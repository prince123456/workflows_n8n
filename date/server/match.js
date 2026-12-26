// Matching engine. Two parts: a compatibility score everyone gets, and a small
// per-person model (logistic regression, trained online) that learns from each like and pass.
import { QUIZ, NEAR, INTENTS } from './data.js';
export const age = dob => { const d = new Date(dob), n = new Date(); return n.getUTCFullYear() - d.getUTCFullYear() - (n.getUTCMonth() < d.getUTCMonth() || (n.getUTCMonth() === d.getUTCMonth() && n.getUTCDate() < d.getUTCDate()) ? 1 : 0); };
export function km(a, b) {
  const r = Math.PI / 180, s = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
}
// Distances are only ever shown as wide bands, so nobody can be pinpointed.
export const band = d => { for (const b of [3, 5, 10, 25, 50, 100, 250]) if (d <= b) return `within ${b} km`; return 'in another city'; };
export function quizScore(x = {}, y = {}) {
  let got = 0, max = 0; const same = [];
  for (const { id, w } of QUIZ) {
    if (x[id] == null || y[id] == null) continue;
    max += w;
    if (x[id] === y[id]) { got += w; same.push(id); }
    else if (NEAR[id].some(p => p.includes(x[id]) && p.includes(y[id]))) got += w * .55;
  }
  return { s: max ? got / max : .5, same, n: max };
}
const FIT = { 'marriage|serious': .9, 'open|serious': .55, 'friends|open': .75, 'open|travel': .8, 'friends|travel': .85, 'marriage|open': .35, 'serious|travel': .4, 'friends|serious': .3, 'marriage|travel': .2, 'friends|marriage': .15 };
const intentFit = (a, b) => a === b ? 1 : FIT[[a, b].sort().join('|')] ?? .3;
export function features(me, o) {
  const f = { bias: 1, ['int:' + o.intent]: 1, quiz: quizScore(me.answers, o.answers).s - .5, dist: Math.max(-1, 1 - km(me, o) / 50), older: Math.max(-1, Math.min(1, (age(o.dob) - age(me.dob)) / 10)), bio: o.bio.length > 80 ? 1 : 0, ver: o.verified ? 1 : 0 };
  for (const i of o.interests) f['i:' + i] = .5;
  return f;
}
const dot = (w, f) => Object.entries(f).reduce((s, [k, v]) => s + (w[k] || 0) * v, 0);
const sig = z => 1 / (1 + Math.exp(-z));
export const predict = (me, o) => sig(dot(me.taste || {}, features(me, o)));
export function learn(me, o, liked) {
  const w = { ...(me.taste || {}) }, f = features(me, o), n = (w._n || 0) + 1, err = (liked ? 1 : 0) - sig(dot(w, f)), lr = .5 / Math.sqrt(1 + n / 20);
  for (const [k, v] of Object.entries(f)) w[k] = +((w[k] || 0) * .999 + lr * err * v).toFixed(4);
  w._n = n; return w;
}
export function score(me, o) {
  const qz = quizScore(me.answers, o.answers), shared = me.interests.filter(i => o.interests.includes(i)), d = km(me, o);
  const base = Math.min(me.interests.length, o.interests.length) || 1, langs = me.langs.filter(l => o.langs.includes(l));
  const conf = n => Math.min(1, (n || 0) / 25); // trust the learned part more as it sees more choices
  const mine = .5 + (predict(me, o) - .5) * conf(me.taste?._n), theirs = .5 + (predict(o, me) - .5) * conf(o.taste?._n);
  const s = .32 * qz.s + .2 * Math.min(1, shared.length / Math.min(4, base)) + .16 * intentFit(me.intent, o.intent) + .12 * Math.exp(-d / 40) + .05 * (langs.length ? 1 : 0) + .15 * 2 * mine * theirs / (mine + theirs || 1) * 1;
  const why = [];
  if (me.intent === o.intent) why.push(`Both want: ${INTENTS[o.intent].toLowerCase()}`);
  if (shared.length) why.push(`Both like ${shared.slice(0, 3).join(', ')}`);
  const SAY = { fight: 'You handle arguments the same way', love: 'You feel loved in the same way', family: 'Same view on family', money: 'Same view on who pays', text: 'Same texting style', plan: 'Same kind of Sunday', trip: 'You would pick the same trip', party: 'Same person at a wedding' };
  for (const id of ['fight', 'love', 'family', 'money', 'text', 'plan', 'trip', 'party']) if (qz.same.includes(id) && why.length < 4) why.push(SAY[id]);
  if (langs.length && why.length < 3) why.push(`Both speak ${langs[0]}`);
  // spread the usable range over 40–98
  return { pct: Math.round(Math.max(40, Math.min(98, 40 + (s - .3) * 58 / .6))), s, why, shared };
}
