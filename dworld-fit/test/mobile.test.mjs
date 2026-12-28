// Loads the phone bundle the way the phone does (no browser objects) and trains every exercise through it.
import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
const c=vm.createContext({});vm.runInContext(fs.readFileSync('android/app/src/main/assets/fit.js','utf8'),c);const F=(f,...a)=>vm.runInContext(`Fit.${f}(${a.map(x=>JSON.stringify(x)).join(',')})`,c),P=s=>JSON.parse(s);
const cat=P(F('catalog'));assert.equal(cat.moves.length,27);let caught=0;
for(const m of cat.moves){const fr=P(F('frames',m.id));assert(fr.frames.every(f=>f.length===fr.frames[0].length&&f.length%7===0));const goal=m.hold?6:3;assert(P(F('begin',m.id,goal,0)).checks.length);let done=false,say=new Set();
  for(let t=1;t<90000&&!done;t+=60){const r=P(F('step',P(F('demo',m.id,t)),t));if(r.bad.length){caught++;say.add(r.bad[0].tip)}done=r.done}assert(done,m.id+' never finished');const s=P(F('finish','set-'+m.id,'2026-12-27',90000));assert(s.set.good>=goal);if(!m.hold)assert(s.replay&&s.replay.frames.length>5&&/missed|wrong/.test(s.replay.text),m.id);assert(s.set.score>=0&&s.set.score<=100)}
assert(caught>100);assert(P(F('step',[],200000)).say);
const S=JSON.stringify({profile:{goal:'fit',level:1,days:[1,3,5],minutes:20,care:['knee'],diet:'veg',avoid:[],start:'2026-12-20'},log:[{id:'a',day:'2026-12-23',ex:'plank',hold:true,good:30,total:30,goal:30,score:100,secs:40,faults:[]}]});
const v=P(F('view',S,'null','2026-12-27'));assert.equal(v.missed.name,'Friday');assert.equal(v.session,null);assert(v.short.items.length);assert(v.meals.length>=4);assert.equal(v.challenges.length,6);
for(const k of['missed-2026-12-25','short-2026-12-25','one-plank','flow-morning'])assert(P(F('session',S,k,'2026-12-27')).items.length,k);const n=P(F('nudges',S,'2026-12-27'));assert(/missed/.test(n['2026-12-28'].body));
const g=P(F('merge',S,JSON.stringify({log:[{id:'b',day:'2026-12-24',ex:'squat',faults:[]}],state:{stamp:5,remind:'07:00'}})));assert.equal(g.state.remind,'07:00');assert.equal(g.unsent.length,1);
const b=P(F('body',JSON.stringify({kg:82,cm:172,age:29,aim:'lose'})));assert(b.goal.ok&&b.facts.bmi===27.7);const bk=P(F('book',S,'Asha','2026-12-27'));assert(bk.pages.length>=6);const q=P(F('session',S,'one-plank','2026-12-27')).queue;assert.equal(q.length,3);assert.equal(q[2].set,3);
console.log('Phone rules passed');
