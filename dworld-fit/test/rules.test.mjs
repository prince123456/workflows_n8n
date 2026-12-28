import assert from 'node:assert/strict';
import * as S from '../web/shared.js';
import {Core} from '../web/core.js';
assert.deepEqual(Core.EX.map(e=>e.id).sort(),Object.keys(S.MOVES).sort());
for(const e of Core.EX) assert.equal(!!e.hold,S.move(e.id).hold,e.id);
// every kind of profile gets a full session that respects its limits
const care=['knee','back','shoulder','wrist']; let c=0;
for(let mask=0;mask<16;mask++)for(const goal of['strength','fatloss','yoga','fit'])for(const gear of['','dumbbell'])for(const level of[1,2,3])for(const n of[1,2,3,4,5,6]){
 const p={care:care.filter((_,i)=>mask>>i&1),goal,gear,level,days:S.daysFor(n),minutes:[10,20,35][c%3]};let got=0;
 for(let i=0;i<7;i++){const s=S.session(p,S.shift('2026-12-27',i),[]);if(!s)continue;got++;assert(s.items.length>=3&&s.minutes<=p.minutes+8&&s.rounds>=1&&S.queue(s).length===s.items.length*s.rounds,JSON.stringify(p));assert.equal(new Set(s.items.map(x=>x[0])).size,s.items.length);for(const[id]of s.items)assert(S.allowed(id,p),id)}
 assert.equal(got,n);c++}
// adapting
const log=[1,2].map(()=>({ex:'squat',score:95,goal:10}));assert.equal(S.target('squat',{level:2},log).goal,12);assert.equal(S.target('squat',{level:2},[{ex:'squat',score:30,goal:10}]).goal,8);
// streaks: Mon Wed Fri plan
const P=[1,3,5];assert.equal(S.streak(['2026-12-21','2026-12-23','2026-12-25'],P,'2026-12-27'),3);assert.equal(S.streak(['2026-12-21','2026-12-25'],P,'2026-12-27'),1);assert.equal(S.streak(['2026-12-21','2026-12-25'],P,'2026-12-27',['2026-12-23']),2);
assert.equal(S.missed(['2026-12-23'],P,'2026-12-27','2026-12-20'),'2026-12-25');assert.equal(S.missed(['2026-12-25'],P,'2026-12-27','2026-12-20'),null);assert.equal(S.missed([],P,'2026-12-27','2026-12-27'),null);
// food: safe limits and diet rules for a wide range of people
for(const sex of['m','f','x'])for(const kg of[45,60,80,120])for(const cm of[150,165,185])for(const age of[18,35,70])for(const aim of['lose','keep','gain'])for(const diet of['vegan','veg','jain','egg','nonveg'])for(const avoid of[[],['nuts','milk'],['gluten','soy']]){
 const p={sex,kg,cm,age,aim,diet,avoid,days:P,goal:'fit'},n=S.needs(p);if(n.plan){assert(n.k>=1400&&n.k>=n.upkeep*.8,JSON.stringify([p,n]))}else assert(kg/(cm/100)**2<18.5);
 const g=S.goalPlan(p),h=(cm/100)**2;if(g.ok){assert(aim==='lose'?g.kg<kg&&g.kg/h>=18.9:g.kg>kg&&g.kg/h<=28.5,JSON.stringify([p,g]));assert(g.weekly<=kg*.0076&&g.weekly>=.15&&g.weeks>=1);const far=S.goalPlan({...p,target:aim==='lose'?30:240});assert(far.kg>=far.min&&far.kg<=far.max)}
 for(let d=0;d<9;d++){const m=S.meals(p,S.shift('2026-12-27',d));for(const x of m){assert(x.food,diet+avoid+x.slot);assert(!x.food.has.some(h=>avoid.includes(h)));if(diet==='jain')assert(x.food.jain);if(diet!=='nonveg')assert(x.food.diet!=='n')}
  if(n.plan){const t=m.reduce((a,x)=>a+x.k,0);assert(Math.abs(t-n.k)/n.k<.3,`${t} vs ${n.k} ${diet} ${avoid}`)}}}
assert.equal(S.needs({age:16}).why,'age');assert.equal(S.needs({age:30,medical:true}).why,'medical');
const ch=S.CHALLENGES[0];assert(S.progress(ch,[{day:'2026-12-20'},{day:'2026-12-21'},{day:'2026-12-22'}],'2026-12-20','2026-12-27').done);assert(S.progress(ch,[],'2026-12-10','2026-12-27').over);
console.log(c+' plans and all food, streak and challenge rules passed');

for(const id of Object.keys(S.SEQ))assert.equal(S.seq(id).length,4);assert.equal(S.bodyFacts({kg:74,cm:172,age:30}).bmi,25);assert.equal(S.bodyFacts({kg:74,cm:172,age:15}).band,'');assert.equal(S.goalPlan({kg:50,cm:172,age:30,aim:'lose'}).why,'nolose');
