// The rules and the live coach for the phone apps, bundled into one script (window-free). Text in, text out.
import {Core} from '../web/core.js';
import {pointer} from '../web/pointer.js';
import * as R from '../web/shared.js';
import {parts} from '../web/figure.js';
import {Sequence} from '../web/sequence.js';
import {report} from '../web/report.js';
const J=JSON.stringify, EX=id=>Core.EX.find(e=>e.id===id), flat=p=>p.flatMap(q=>[+q.x.toFixed(4),+q.y.toFixed(4),+q.v.toFixed(2)]);
const item=([id,goal,why])=>{const m=R.move(id);return {id,goal,why:why||'',name:m.name,group:m.group,hold:m.hold,text:goal+(m.hold?' seconds':' reps')}};
const pack=s=>s&&{id:s.id,name:s.name,rounds:s.rounds,sets:!!s.sets,minutes:s.minutes||R.minutes(s.items,s.rounds),items:s.items.map(item),queue:R.queue(s).map(([id,g,n,of])=>({...item([id,g]),set:n,of}))};
const S0=t=>{const s=JSON.parse(t);for(const [k,v] of Object.entries({log:[],food:{},swaps:{},joins:[]}))s[k]??=v;return s};
const names=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

// ---- lists and pictures ----
export const catalog=()=>J({moves:Object.keys(R.MOVES).map(id=>{const m=R.move(id),e=EX(id);return {...m,view:e.view,seq:R.seq(id),steps:e.steps,checks:[...e.checks,...(e.short?[e.short]:[])].map(c=>({label:c.label,tip:c.tip}))}}),flows:R.FLOWS.map(f=>({...pack(f),text:f.text,pro:!!f.pro,items:f.items.map(item)})),bones:Core.BONES,milestones:R.MILESTONES});
export function frames(id){const e=EX(id),n=e.hold?1:20,out=[];let a=9,b=-9,c=9,d=-9;for(let i=0;i<n;i++){const P=parts(Core.figure(e,e.hold?1:.5-.5*Math.cos(i/n*2*Math.PI)));for(const[x,y,r,u,v,s]of P){a=Math.min(a,x-r,u-s);b=Math.max(b,x+r,u+s);c=Math.min(c,y-r,v-s);d=Math.max(d,y+r,v+s)}out.push(P.flat().map(v=>+v.toFixed(4)))}return J({box:[a-.02,c-.02,b+.02,d+.02],frames:out})}
// body numbers and a safe target, for the questions at the start
export const body=text=>{const p=JSON.parse(text),b=R.bodyFacts(p),g=R.goalPlan(p);return J({facts:b,goal:g,note:R.WHYGOAL[g.why]||''})};
export const book=(text,name,today)=>J(report(S0(text),name,today));

// ---- everything the pages show for one day ----
export function view(text,meText,today){
  const S=S0(text),me=JSON.parse(meText||'null'),p=S.profile;if(!p)return '{}';const plan=p.days,start=p.start||today,saved=me?.saved||[],on=[...new Set(S.log.map(r=>r.day))].sort(),pts=r=>r.pts??R.points(r);
  const se=R.session(p,today,S.log),miss=R.missed(on,plan,today,start,saved),mon=R.shift(today,-((R.weekday(today)+6)%7)),earned=me?me.earned:S.log.reduce((a,r)=>a+pts(r),0),ms=miss&&R.session(p,miss,S.log);
  let best=0;for(const d of on)best=Math.max(best,R.streak(on.filter(x=>x<=d),plan,d,saved));
  const F={};for(const r of S.log.slice(-60))for(const[l,n]of r.faults){const k=R.move(r.ex).name+': '+l.toLowerCase();F[k]=(F[k]||0)+n}
  const joins=me?me.joins:S.joins,ate=S.food[today]||[],need=R.needs(p),days=n=>R.meals(p,R.shift(today,n),S.swaps).map(m=>({slot:m.slot,label:m.label,name:m.food?.name||'',serving:m.food?.serving||'',x:m.x||1,k:m.k||0,p:m.p||0,eaten:n===0&&ate.some(f=>f.slot===m.slot)}));
  return J({day:R.dayNumber(S.log,today),days:on.length,trained:[...new Set(S.log.filter(r=>r.day===today).map(r=>r.ex))],streak:R.streak(on,plan,today,saved),level:R.level(earned),earned,points:me?me.points:earned,did:S.log.filter(r=>r.day===today).length,session:pack(se),short:pack(se?R.shorter(se):ms?R.shorter(ms):null),missed:miss?{day:miss,name:names[R.weekday(miss)],session:pack(ms)}:null,
    week:[...Array(7)].map((_,i)=>{const d=R.shift(mon,i),o=on.includes(d),pl=plan.includes(R.weekday(d));return {name:names[R.weekday(d)].slice(0,3),n:+d.slice(8),now:d===today,state:o?'done':pl&&d<today&&d>=start&&!saved.includes(d)?'miss':pl&&d>=today?'plan':'rest'}}),
    need:{plan:need.plan,why:need.why||'',k:need.k||0,p:need.p||0},meals:days(0),tomorrow:days(1),ate,ateK:ate.reduce((a,f)=>a+f.k,0),ateP:ate.reduce((a,f)=>a+f.p,0),
    badges:R.badges(S.log,best).map(([name,text,got])=>({name,text,got:!!got})),repeats:Object.entries(F).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([name,n])=>({name,n})),
    recent:S.log.slice(-8).reverse().map(r=>({name:R.move(r.ex).name,text:r.hold?r.good+' good seconds':`${r.good} of ${r.total} good`,score:r.score})),
    challenges:R.CHALLENGES.map(c=>{const j=joins.filter(j=>j.ch===c.id).sort((a,b)=>a.start<b.start?1:-1)[0],s=j&&R.progress(c,S.log,j.start,today),live=!!j&&!j.claimed&&!s.over;return {id:c.id,name:c.name,text:`${c.text}. You have ${c.days} days.`,reward:c.reward,live,n:live?s.n:0,target:c.target,unit:c.unit,left:live?s.left:0,done:live&&s.done}})});
}
// what a Start button means: today, short, missed-<day>, one-<exercise>, flow-<id>
export function session(text,key,today){const S=S0(text),p=S.profile;let s=null,left=[];if(key==='today')s=R.session(p,today,S.log);else if(key.startsWith('missed-'))s=R.session(p,key.slice(7),S.log);else if(key.startsWith('short-')){const a=R.session(p,key.slice(6),S.log);s=a&&R.shorter(a)}
  else if(key.startsWith('one-')){const id=key.slice(4),m=R.move(id);s={id:key,name:m.name,items:[[id,R.target(id,p,S.log).goal]],rounds:m.sets,sets:true}}else if(key.startsWith('flow-')){const f=R.FLOWS.find(f=>f.id===key.slice(5)),ok=f.items.filter(([id])=>R.allowed(id,{...p,level:3}));left=[...new Set(f.items.filter(x=>!ok.includes(x)).map(x=>R.move(x[0]).name))];s={...f,items:ok.length?ok:[]}}
  if(s&&key==='today')s={...s,name:`Day ${R.dayNumber(S.log,today)}, ${s.name}`};return J(s&&s.items.length?{...pack(s),left:left.join(', ')}:null)}
// reminder text for the next two weeks, so the phone can remind offline
export function nudges(text,today){const S=S0(text),p=S.profile,on=S.log.map(r=>r.day),o={};if(!p)return '{}';for(let i=0;i<14;i++){const d=R.shift(today,i),s=R.session(p,d,S.log);if(!s||on.includes(d))continue;let prev=null;for(let k=1;k<=4&&!prev;k++){const e=R.shift(d,-k);if(e<(p.start||today)||on.includes(e))break;if(p.days.includes(R.weekday(e)))prev=e}
  o[d]={title:s.name+' is ready',body:prev?`You missed the last session. No problem. Start with the short version, about ${R.shorter(s).minutes} minutes.`:`${s.items.length} exercises, about ${s.minutes} minutes.`}}return J(o)}
export const KEYS=['profile','food','swaps','voice','remind','hide','board','weights','stamp'];
// joins what the server knows with what this phone knows
export function merge(text,meText){const S=S0(text),m=JSON.parse(meText),have=new Set((m.log||[]).map(r=>r.id)),mine=S.log.filter(r=>!have.has(r.id));S.log=[...(m.log||[]),...mine].sort((a,b)=>a.day<b.day?-1:a.day>b.day?1:0);const s=m.state||{};if((s.stamp||0)>(S.stamp||0))for(const k of KEYS)if(k in s)S[k]=s[k];return J({state:S,unsent:mine})}
export const cloud=text=>{const S=JSON.parse(text);return J(Object.fromEntries(KEYS.map(k=>[k,S[k]])))};

// ---- live coach ----
let sq,ex,coach,goal,phase,ready,seen,okAt,last,faults,began,bad,was,hand,keepMsg;
export function begin(id,g,t){ex=EX(id);coach=new Core.Coach(ex);sq=new Sequence(id,!!ex.hold);goal=g;phase='look';ready=seen=okAt=bad=hand=0;last=t;faults={};began=t;was='';keepMsg=ex.see;return J({seq:sq.names,name:ex.name,hold:!!ex.hold,checks:[...ex.checks,...(ex.short?[{id:'short',label:ex.short.label}]:[])].map(c=>({id:c.id,label:c.label}))})}
// a: x,y,visibility for 33 points, x already multiplied by the picture's width/height. Empty when nobody is seen.
const pts=a=>{const p=[];for(let i=0;i<a.length;i+=3)p.push({x:a[i],y:a[i+1],v:a[i+2]});return p};
export function step(a,t){
  const p=a.length?pts(a):null,dt=Math.min(250,Math.max(0,t-last)),h0=coach.held;last=t;const o=p?coach.step(p,t):{ready:false,msg:'I cannot see you yet. Step into the picture',bad:[],ids:[],events:[]};
  const r={phase,tone:'',say:'',speak:'',force:false,buzz:false,ids:[],bad:[],on:o.ready,good:ex.hold?Math.floor(coach.held/1000):coach.good,total:coach.total,done:false,shot:'',steps:sq.states(false)},out=()=>J(r);
  if(o.ready)okAt=t;
  if(phase!=='live'){if(!o.ready){if(seen&&t-okAt<500){r.say='';return out()}if(t-okAt>2500){seen=0;ready=0}r.say=r.speak=o.msg;return out()}
    if(!seen){seen=t;ready=0;r.speak='I can see you. Get ready';r.force=true}else ready+=dt;const n=3-Math.floor(ready/1000);phase=r.phase='count';r.tone='good';r.say=n>0?'I can see you. Starting in '+n:'Go';if(n<=0){phase=r.phase='live';coach.reset();sq.reset();faults={};began=t;bad=0;r.speak='Go';r.force=true;r.good=r.total=0}return out()}
  if(!o.ready){if(t-okAt<700)return out();r.say=r.speak=o.msg;return out()}
  r.steps=sq.step(p,o,t);r.ids=o.ids;r.bad=o.bad.map((b,i)=>{const w=pointer((o.ids[i]||[]).filter(k=>p[k].v>.4),b.fix,p,ex.id+'.'+b.id);return {id:b.id,tip:b.tip,fix:b.fix.flatMap(q=>[q.x,q.y]),arrow:w?[w.from.x,w.from.y,w.q.x,w.q.y]:[]}});
  if(o.bad.length){r.tone='bad';r.say=o.bad[0].tip;if(o.bad[0].id!=='short')r.speak=o.bad[0].tip;if(ex.hold&&coach.held===h0)bad+=dt/1000}else{r.tone='good';r.say=ex.hold?'Good, hold it':'Good form';if(was&&ex.hold){r.speak='Good. Hold it there';r.force=true}}was=o.bad[0]?.id||'';
  for(const e of o.events){if(e.type==='fault'){const b=o.bad.find(b=>b.id===e.id),f=faults[e.id]??={n:0,label:b?.label||e.id};f.n++;r.buzz=true;if(f.n===1)r.shot=e.tip;if(e.id==='short'){r.speak=e.tip;r.force=true}}if(e.type==='rep'&&!e.ok){const l=Sequence.line(sq.names,sq.history.at(-1));if(l){r.speak=l;r.force=true}}if(e.type==='rep'&&e.ok){r.speak=e.ms<1200&&R.move(ex.id).group!=='Cardio'?coach.good+'. Slow down':String(coach.good);r.force=true}}
  r.done=(ex.hold?coach.held/1000:coach.good)>=goal;return out()}
export function finish(id,day,t){if(!coach||phase!=='live'||!(ex.hold?coach.held>=3000:coach.total))return 'null';const secs=Math.round((t-began)/1000),g=ex.hold?Math.round(coach.held/1000):coach.good,r={id,day,ex:ex.id,hold:!!ex.hold,good:g,total:ex.hold?Math.max(1,g+Math.round(bad)):coach.total,goal,secs,faults:Object.values(faults).map(f=>[f.label,f.n])};r.score=R.score(r);r.pts=R.points(r);phase='over';const m=[...r.faults].sort((a,b)=>b[1]-a[1])[0];const w=sq.worst;return J({replay:w?{ex:ex.id,name:ex.name,n:w.n,text:`${w.cut?'You missed':'It went wrong at'}: ${w.names[w.names.length-1].toLowerCase()}. ${w.tips[w.tips.length-1]}.`,frames:w.frames.map(f=>({t:f.t,p:f.p,bad:f.bad}))}:null,set:r,name:ex.name,line:(ex.hold?`${g} good seconds.`:`${g} good out of ${r.total}.`)+(m?` Work on: ${m[0].toLowerCase()}.`:' No mistakes.')})}
// one hand held above the head for a second
export function raised(a,t){const p=pts(a),up=(w,s)=>p[w]?.v>.5&&p[s].v>.5&&p[w].y<p[0].y-.06;if(!p.length||up(15,11)===up(16,12)){hand=0;return 'no'}hand||=t;if(t-hand>1000){hand=0;return 'yes'}return 'no'}
export const demo=(id,t)=>J(flat(Core.demo(EX(id),t)));
export const rest=next=>R.move(ex.id).group==='Yoga'?'12':next===ex.id?'30':'40';
