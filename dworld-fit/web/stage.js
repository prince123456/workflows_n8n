// The training stage: camera, body tracking, live form feedback, voice, sets and rests.
import {Core} from './core.js';
import * as R from './shared.js';
const $=i=>document.getElementById(i), now=()=>performance.now(), GREEN='#3DF08A', RED='#FF2F4B', PLUM='#2A1238';
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
export const COL={Legs:'#FFB21A','Upper body':'#FFB21A',Core:'#FF9478',Cardio:'#6CCBFF',Yoga:'#F7A8C4'};
export const colour=id=>COL[R.move(id)?.group]||'#FFB21A';
export const EX=id=>Core.EX.find(e=>e.id===id);
export const wave=(t,T=3400)=>.5-.5*Math.cos(t%T/T*2*Math.PI);
export const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;

export function size(c,x){const r=Math.min(devicePixelRatio||1,2),w=c.clientWidth,h=c.clientHeight,W=Math.round(w*r),H=Math.round(h*r);if(c.width!==W||c.height!==H){c.width=W;c.height=H}x.setTransform(r,0,0,r,0,0);return [w,h]}
function body(x,p,f,u,near=PLUM,far='#7A5A78',bg='#FFB21A'){
  x.lineCap=x.lineJoin='round';const ln=(ids,w,c)=>{if(ids.some(i=>p[i].v<.4))return;x.strokeStyle=c;x.lineWidth=w*u;x.beginPath();ids.forEach((i,n)=>{const q=f(p[i]);n?x.lineTo(...q):x.moveTo(...q)});x.stroke()};
  const front=Math.abs(p[11].x-p[12].x)>.08,F=front?near:far;
  ln([23,25,27,31],.052,F);ln([11,13,15],.042,F);ln([11,12,24,23,11],.075,near);if(front){x.fillStyle=near;x.beginPath();[11,12,24,23].forEach(i=>x.lineTo(...f(p[i])));x.fill()}ln([12,24],.088,near);ln([24,26,28,32],.056,near);
  if(!front)ln([12,14,16],.062,bg);ln([12,14,16],.042,near);
  const h=f({x:(p[7].x+p[8].x)/2,y:(p[7].y+p[8].y)/2});x.fillStyle=near;x.beginPath();x.arc(h[0],h[1],.054*u,0,7);x.fill();
}
const boxes={};
function box(e){if(boxes[e.id])return boxes[e.id];let a=9,b=-9,c=9,d=-9;for(const q of e.hold?[1]:[0,.5,1])for(const o of Core.figure(e,q))if(o.v>.4){a=Math.min(a,o.x);b=Math.max(b,o.x);c=Math.min(c,o.y);d=Math.max(d,o.y)}return boxes[e.id]=[a-.09,b+.09,c-.09,d+.05]}
// draws the coach fitted into part of a canvas. at=[x,y,w,h] as fractions
export function draw(c,id,q,at=[0,0,1,1],sway=0){const x=c.getContext('2d'),[W,H]=size(c,x),e=EX(id),[a,b,t,d]=box(e),w=W*at[2],h=H*at[3],z=Math.min(w/(b-a),h/(d-t))*.94,s=1+sway*.008;x.clearRect(0,0,W,H);body(x,Core.figure(e,e.hold?1:q),p=>[W*at[0]+w/2+(p.x-(a+b)/2)*z,H*at[1]+h-(d-p.y)*z*s],z,PLUM,e.view==='front'?PLUM:'#7A5A78',colour(id))}

let S, onSet, onEnd, plan, i=0, round=1, ex, coach, goal=10, mode='demo', stream=null, facing='user', pose=null, result=null, run=0, faults={}, shots=[], began=0, rest=0, next=null, busy=false, wake=null, sets=[], timer, last=0, armed=false, seenAt=0, handAt=0, wasBad='', buzzed=0, okAt=0, lastSay='', sayT=0, lastSeen=0;
const vid=document.createElement('video');vid.playsInline=true;vid.muted=true;
const I={x:'<path d="M5 5l14 14M19 5L5 19"/>',flip:'<path d="M4 9a8 8 0 0 1 14-3l2 2M20 15a8 8 0 0 1-14 3l-2-2M20 4v4h-4M4 20v-4h4"/>',on:'<path d="M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6"/>',off:'<path d="M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6"/>'};
const rb=(id,ic,l)=>`<button class="rb" id="${id}" aria-label="${l}"><svg viewBox="0 0 24 24">${I[ic]}</svg></button>`;
export function speak(t,force){if(!S?.voice||mode==='demo'||!window.speechSynthesis)return;const n=now();if(!force&&(n-sayT<2500||(t===lastSay&&n-sayT<6000)))return;lastSay=t;sayT=n;try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang='en-IN';u.rate=1.04;speechSynthesis.speak(u)}catch{}}
const set=(e,t)=>{if(e.textContent!==t)e.textContent=t};

export function openStage(p,state,cbs){
  S=state;onSet=cbs.set;onEnd=cbs.end;plan={...p,list:p.items};i=0;round=1;sets=[];shots=[];mode='demo';rest=0;$('stage').hidden=false;document.body.style.overflow='hidden';
  $('stage').innerHTML=`<canvas id="cv" aria-hidden="true"></canvas><div class="top">${rb('sx','x','Leave this session')}<div class="grow" style="flex:1"><b id="tn"></b><span id="ts"></span></div>${rb('sv',S.voice?'on':'off','Turn voice on or off')}${rb('sf','flip','Switch camera')}</div><p id="say" role="status"></p>
    <div class="bot"><ul id="checks"></ul><div class="count"><span class="big num" id="cn">0</span><p id="cl"></p><canvas id="mini" aria-hidden="true"></canvas></div><div class="row"><button class="btn grow" id="cam">Turn on camera</button><button class="btn alt" id="skip">Skip</button></div></div><div id="over" hidden></div>`;
  $('sf').hidden=true;$('sx').onclick=()=>finish();$('skip').onclick=()=>advance(true);$('cam').onclick=()=>mode==='demo'?camera():setEnd(true);
  $('sv').onclick=()=>{S.voice=!S.voice;cbs.voice();$('sv').innerHTML=`<svg viewBox="0 0 24 24">${I[S.voice?'on':'off']}</svg>`;if(!S.voice)try{speechSynthesis.cancel()}catch{}};
  $('sf').onclick=()=>{facing=facing==='user'?'environment':'user';camera()};load();clearInterval(timer);timer=setInterval(tickRest,250);last=0;requestAnimationFrame(loopDemo);$('cam').focus({preventScroll:true});camera();
}
export const stageOpen=()=>!$('stage').hidden;
function load(){const [id,g]=plan.list[i];ex=EX(id);goal=g;coach=new Core.Coach(ex);faults={};began=now();armed=false;seenAt=0;wasBad='';
  set($('tn'),ex.name);set($('ts'),`${plan.name}, ${i+1+(round-1)*plan.list.length} of ${plan.list.length*plan.rounds}`);$('mini').style.background=colour(id);
  $('checks').innerHTML=[...ex.checks,...(ex.short?[{id:'short',label:ex.short.label}]:[])].map(c=>`<li data-id="${c.id}">${esc(c.label)}</li>`).join('');last=now()}
export function frame(p,img,iw,ih,t){
  if($('stage').hidden)return;const cv=$('cv'),g=cv.getContext('2d'),[W,H]=size(cv,g),asp=iw/ih,mirror=mode==='cam'&&facing==='user';let w,h,ox,oy;
  if(img){const top=$('stage').querySelector('.top').offsetHeight,free=H-top-$('stage').querySelector('.bot').offsetHeight;h=Math.min(free,W/asp);w=h*asp;ox=(W-w)/2;oy=top+(free-h)/2}else{h=w=Math.min(W*1.05,H*.62);ox=(W-w)/2;oy=H*.16}
  const f=q=>[ox+(mirror?asp-q.x:q.x)*h,oy+q.y*h];g.fillStyle=img?'#1B0B25':colour(ex.id);g.fillRect(0,0,W,H);
  if(img){g.save();if(mirror){g.translate(W,0);g.scale(-1,1)}g.drawImage(img,ox,oy,w,h);g.restore()}
  let o={ready:false,msg:'I cannot see you yet. Step into the picture',bad:[],ids:[],events:[],q:0};
  if(p){if(!img)body(g,p,f,h,PLUM,'#7A5A78',colour(ex.id));if(rest){gesture(p,t);return}o=coach.step(p,t);if(mode==='cam'&&!armed){bones(g,p,f,[],o.ready);arm(o,t);return}bones(g,p,f,o.ids,o.ready);fixes(g,o,p,f);arrows(g,o,p,f,t)}
  else seenAt=0;
  if(rest)return;show(o);for(const e of o.events)event(e,o,f);
  if(mode!=='demo'&&(ex.hold?coach.held/1000:coach.good)>=goal)setEnd();
}
let readyMs=0,armT=0;
function arm(o,t){const s=$('say'),dt=Math.min(250,t-armT);armT=t;for(const li of $('checks').children)li.className='';set($('cn'),String(goal));set($('cl'),(ex.hold?'seconds to hold. ':'clean reps to do. ')+(ex.view==='front'?'Face the camera.':'Turn side-on to the camera.'));
  if(o.ready){okAt=t;readyMs=seenAt?readyMs+dt:0}else{if(seenAt&&t-okAt<500)return;if(t-okAt>2500)seenAt=0;s.className='';set(s,o.msg);speak(o.msg);return} // moving about pauses the countdown, leaving the picture restarts it
  if(!seenAt){seenAt=t;speak('I can see you. Get ready',true)}const n=3-Math.floor(readyMs/1000);s.className='good';set(s,n>0?'I can see you. Starting in '+n:'Go');
  if(n<=0){armed=true;readyMs=0;coach.reset();faults={};began=now();speak('Go',true)}}
// one hand held above the head for a second starts the next exercise without touching the phone
function gesture(p,t){const up=(w,s)=>p[w].v>.5&&p[s].v>.5&&p[w].y<p[0].y-.06,one=up(15,11)!==up(16,12);if(!one){handAt=0;return}handAt||=t;if(t-handAt>1000){handAt=0;next?.()}}
// moving arrow from each wrong joint to where it should be
// {from,q}: the part that has to move and where it should go
export function pointer(ids,fix,p,key=''){const d=(i,q)=>Math.hypot(p[i].x-q.x,p[i].y-q.y),line=(from,q)=>Math.hypot(from.x-q.x,from.y-q.y)>.03?{from,q}:null,near=(a,q)=>p[[...a].sort((x,y)=>d(x,q)-d(y,q))[0]];
  if(ids.join()==='11,12,23,24')return line({x:(p[11].x+p[12].x)/2,y:(p[11].y+p[12].y)/2},fix[1]);
  if(key==='press.even')return line(fix[0],fix[1]);if(key==='dog.hips')return line(near([23,24],fix[1]),fix[1]);if(key==='goddess.arms')return line(near([15,16],fix[0]),fix[0]);
  const fixed=ids.filter(i=>fix.some(q=>d(i,q)<.012)),free=ids.filter(i=>!fixed.includes(i)),turn=fixed[0];let best=null;
  for(const q of fix){if(ids.some(i=>d(i,q)<.012))continue;const cost=i=>turn==null?d(i,q):Math.abs(d(turn,p[i])-d(turn,q))+d(i,q)*.2,i=[...free].sort((x,y)=>cost(x)-cost(y))[0];if(i!=null&&(!best||d(i,q)>best.d))best={i,q,d:d(i,q)}}return best?line(p[best.i],best.q):null}
function arrows(g,o,p,f,t){for(let k=0;k<o.bad.length&&k<2;k++){const best=pointer(o.ids[k].filter(i=>p[i].v>.4),o.bad[k].fix,p,ex.id+'.'+o.bad[k].id);
  if(!best)continue;const a=f(best.from),b=f(best.q),L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(L<14)continue;const u=[(b[0]-a[0])/L,(b[1]-a[1])/L],m=calm?1:.45+.55*((t%900)/900),e=[a[0]+u[0]*L*m,a[1]+u[1]*L*m],z=Math.min(22,12+L*.08);
  for(const[c,w]of[[PLUM,15],['#FFE14D',8]]){g.strokeStyle=g.fillStyle=c;g.lineWidth=w;g.lineCap=g.lineJoin='round';g.beginPath();g.moveTo(...a);g.lineTo(...e);g.moveTo(e[0]-u[0]*z-u[1]*z,e[1]-u[1]*z+u[0]*z);g.lineTo(...e);g.lineTo(e[0]-u[0]*z+u[1]*z,e[1]-u[1]*z-u[0]*z);g.stroke()}}}
function bones(g,p,f,ids,on){g.lineCap='round';const bad=(a,b)=>ids.some(s=>s.includes(a)&&(b==null||s.includes(b)));
  for(const pass of[0,1])for(const[a,b]of Core.BONES){if(p[a].v<.5||p[b].v<.5)continue;const B=bad(a,b),q=f(p[a]),r=f(p[b]);g.strokeStyle=pass?(B?RED:on?GREEN:'#fff'):PLUM;g.lineWidth=(B?10:5)+(pass?0:4);g.beginPath();g.moveTo(...q);g.lineTo(...r);g.stroke()}
  for(const i of new Set(Core.BONES.flat())){if(p[i].v<.5)continue;const q=f(p[i]),B=bad(i);g.fillStyle=PLUM;g.beginPath();g.arc(...q,B?13:7,0,7);g.fill();g.fillStyle=B?RED:on?GREEN:'#fff';g.beginPath();g.arc(...q,B?10:5,0,7);g.fill()}}
function fixes(g,o,p,f){for(const b of o.bad){const q=b.fix.map(f);for(const[c,w,d]of[[PLUM,9,[]],[GREEN,5,[10,9]]]){g.strokeStyle=c;g.lineWidth=w;g.globalAlpha=d.length?1:.55;g.setLineDash(d);g.beginPath();q.forEach((r,n)=>n?g.lineTo(...r):g.moveTo(...r));g.stroke()}g.setLineDash([]);g.globalAlpha=1}
  const s=o.ids[0];if(!s||(s.length!==3&&s.length!==2)||s.some(i=>p[i].v<.4))return;const a=Math.round(s.length===3?Core.ang(p[s[0]],p[s[1]],p[s[2]]):Core.tilt(p[s[1]],p[s[0]])),q=f(p[s[1]]),t=a+'°';g.font='800 20px Anybody,sans-serif';const w=g.measureText(t).width+16,x=Math.max(4,q[0]-w-18);g.fillStyle='#D3152F';g.fillRect(x,q[1]-15,w,30);g.fillStyle='#fff';g.textBaseline='middle';g.fillText(t,x+8,q[1]+1)}
function show(o){const s=$('say'),demo=mode==='demo',t=now();if(o.ready)okAt=t;else if(!demo&&t-okAt<700)return;
  if(!o.ready){s.className='';set(s,o.msg);speak(o.msg)}else if(o.bad.length){s.className='bad';set(s,'✕ '+o.bad[0].tip);if(o.bad[0].id!=='short')speak(o.bad[0].tip)}else{if(wasBad&&ex.hold)speak('Good. Hold it there',true);s.className='good';set(s,ex.hold?'✓ Good, hold it':'✓ Good form')}wasBad=o.bad[0]?.id||'';
  set($('cn'),demo?String(goal):ex.hold?String(Math.floor(coach.held/1000)):String(coach.good));set($('cl'),demo?(ex.hold?'seconds to hold. ':'clean reps to do. ')+(ex.view==='front'?'Face the camera.':'Stand side-on to the camera.'):(ex.hold?'good seconds of ':'good reps of ')+goal+(ex.hold||!coach.total?'':`, ${coach.total} tried`));
  for(const li of $('checks').children){const c=!o.ready?'':o.bad.some(b=>b.id===li.dataset.id)?'bad':'good';if(li.className!==c)li.className=c}}
function event(e,o,f){if(e.type==='fault'){if(mode==='cam'&&now()-buzzed>1500){buzzed=now();try{navigator.vibrate?.(120)}catch{}}const b=o.bad.find(b=>b.id===e.id),r=faults[e.id]||(faults[e.id]={n:0,label:b.label});r.n++;if(e.id==='short')speak(e.tip,true);if(r.n===1&&mode!=='demo')shot(b,e.tip,f)}
  if(e.type==='rep'&&e.ok)speak(e.ms<1200&&R.move(ex.id).group!=='Cardio'?coach.good+'. Slow down':String(coach.good),true)}
function shot(b,tip,f){const cv=$('cv'),k=cv.width/cv.clientWidth,z=Math.min(cv.width,cv.height),c=document.createElement('canvas');c.width=c.height=320;const xs=b.fix.map(f).map(q=>q[0]*k),cx=xs.reduce((a,v)=>a+v,0)/xs.length;c.getContext('2d').drawImage(cv,Math.max(0,Math.min(cv.width-z,cx-z/2)),(cv.height-z)/2,z,z,0,0,320,320);shots.push({src:c.toDataURL('image/jpeg',.75),tip,ex:ex.name});if(shots.length>6)shots.shift()}
function keep(){if(mode==='demo'||!(ex.hold?coach.held>3000:coach.total))return null;const secs=Math.round((now()-began)/1000),r={id:crypto.randomUUID(),day:R.dayOf(),ex:ex.id,hold:!!ex.hold,good:ex.hold?Math.round(coach.held/1000):coach.good,total:ex.hold?Math.max(1,Math.round(coach.held/1000),Math.min(secs,Math.round(coach.held/1000)+bad)):coach.total,goal,secs,faults:Object.values(faults).map(f=>[f.label,f.n])};r.score=R.score(r);sets.push(r);onSet(r);return r}
let bad=0;
function setEnd(early){const r=keep(),m=r&&[...r.faults].sort((a,b)=>b[1]-a[1])[0];bad=0;const line=r?(r.hold?`${r.good} good seconds.`:`${r.good} good out of ${r.total}.`)+(m?' Work on: '+m[0].toLowerCase()+'.':' No mistakes.'):'';if(early&&!r)return advance(true);advance(false,line)}
function advance(skip,line=''){const end=i===plan.list.length-1&&round===plan.rounds;if(end)return finish(line);const n=i===plan.list.length-1?0:i+1,go=()=>{if(n===0)round++;i=n;$('over').hidden=true;rest=0;load();speak(ex.name+'. Go',true)};if(skip||mode==='demo')return go();
  const x=EX(plan.list[n][0]),secs=R.move(ex.id).group==='Yoga'?12:25;rest=now()+secs*1000;next=go;const o=$('over');o.hidden=false;o.style.background=colour(x.id);o.innerHTML=`<div class="in"><p>${esc(line)}</p><p class="huge big num" id="rn">${secs}</p><div><h2>Next: ${esc(x.name)}</h2><p>${esc(x.steps[0])}. ${esc(x.steps[1])}.</p><p><b>Raise one hand above your head to start now.</b></p></div><canvas id="rc" aria-hidden="true"></canvas><button class="btn" id="rgo">Start now</button></div>`;$('rgo').onclick=go;$('rgo').focus({preventScroll:true});speak(`Set done. ${line} Rest. Next, ${x.name}. ${x.floor?'Phone low, side-on to you.':x.view==='front'?'Face the camera.':'Turn side-on.'}`,true)}
function tickRest(){if(!rest)return;const n=Math.ceil((rest-now())/1000);if(n<=0)next();else if($('rn')){set($('rn'),String(n));draw($('rc'),plan.list[i===plan.list.length-1?0:i+1][0],.9)}}
function finish(){keepIf();stopCam();clearInterval(timer);rest=0;const o=$('over');try{speechSynthesis.cancel()}catch{}
  if(!sets.length)return close();const g=sets.filter(s=>!s.hold),good=g.reduce((a,s)=>a+s.good,0),held=sets.filter(s=>s.hold).reduce((a,s)=>a+s.good,0),avg=Math.round(sets.reduce((a,s)=>a+s.score,0)/sets.length),F={};for(const s of sets)for(const[l,n]of s.faults){const k=EX(s.ex).name+': '+l.toLowerCase();F[k]=(F[k]||0)+n}
  const top=Object.entries(F).sort((a,b)=>b[1]-a[1]).slice(0,3);o.hidden=false;o.style.background='#FFB21A';o.innerHTML=`<div class="in"><h1>${avg>=85?'Clean work':avg>=60?'Good session':'Session done'}</h1><p>${[good?good+' good reps':'',held?held+' steady seconds':'',sets.length+(sets.length>1?' sets':' set')].filter(Boolean).join(', ')}.</p><p class="huge big num" style="font-stretch:${50+avg}%">${avg}%</p><p>of your movement had good form.</p>
    <div class="panel"><h3>${top.length?'Fix these next time':'No mistakes this time'}</h3>${top.length?`<ul class="lines">${top.map(([k,n])=>`<li><span class="grow" style="flex:1">${esc(k)}</span><b class="num">${n}×</b></li>`).join('')}</ul>`:'<p>Your next session will ask for a little more.</p>'}</div>${shots.length?`<div class="shots">${shots.map(s=>`<figure><img src="${s.src}" alt="Your position when this mistake happened"><figcaption><b>${esc(s.ex)}</b><br>${esc(s.tip)}</figcaption></figure>`).join('')}</div><p class="small">These pictures stay on this device and disappear when you close this page.</p>`:''}<div id="gain"></div><button class="btn" id="fin">Done</button></div>`;$('fin').onclick=close;$('fin').focus({preventScroll:true});o.scrollTop=0;cbDone()}
function keepIf(){if(mode!=='demo'&&!rest)keep()}
const cbDone=()=>onEnd(sets,false);
function close(){stopCam();clearInterval(timer);$('stage').hidden=true;$('stage').innerHTML='';document.body.style.overflow='';onEnd(sets,true)}
function stopCam(){run++;stream?.getTracks().forEach(t=>t.stop());stream=null;vid.srcObject=null;wake?.release?.().catch(()=>{});wake=null;mode='demo'}
const script=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>{s.remove();no(new Error('model'))};document.head.append(s)});
async function tracker(){if(pose)return;if(!window.Pose)await script('/pose/pose.js');const p=new Pose({locateFile:f=>'/pose/'+f});p.setOptions({modelComplexity:0,smoothLandmarks:true,enableSegmentation:false,minDetectionConfidence:.5,minTrackingConfidence:.5});p.onResults(r=>result=r);await p.initialize();pose=p}
async function camera(){if(busy)return;busy=true;let at='cam';const say=$('say');stopCam();
  try{$('cam').textContent='Starting camera…';if(!navigator.mediaDevices?.getUserMedia)throw new Error('none');stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:facing,width:{ideal:640},height:{ideal:480},frameRate:{ideal:30}},audio:false});vid.srcObject=stream;await vid.play();at='model';$('cam').textContent='Loading the coach, 12 MB the first time…';await tracker();if($('stage').hidden){stopCam();busy=false;return}
    try{pose.reset()}catch{}mode='cam';coach.reset();faults={};began=now();armed=false;seenAt=0;$('cam').textContent='Finish set';$('sf').hidden=false;navigator.wakeLock?.request('screen').then(w=>wake=w).catch(()=>{});loopCam(++run)}
  catch(e){console.error(e);stopCam();last=now()+6000;$('cam').textContent='Turn on camera';say.className='bad';set(say,at==='model'?'The coach could not load. Check your connection and try again.':e.name==='NotFoundError'||e.message==='none'?'No camera was found on this device.':'The camera is blocked. Allow it from the icon beside the page address, then tap Turn on camera.')}busy=false}
async function loopCam(id){while(id===run){if(vid.readyState>=2&&!document.hidden){try{result=null;await pose.send({image:vid})}catch(e){console.error(e);if(id===run){stopCam();set($('say'),'Body tracking stopped. Close other apps and turn the camera on again.');$('cam').textContent='Turn on camera'}return}if(id!==run)return;if(result){const w=vid.videoWidth,h=vid.videoHeight,a=w/h;const h0=coach.held,p=result.poseLandmarks?.map(q=>({x:q.x*a,y:q.y,v:q.visibility??1})),t=now();frame(p,result.image,w,h,t);if(ex.hold&&!rest&&p&&coach.held===h0&&$('say')?.className==='bad')bad+=Math.min(.25,(t-lastSeen)/1000);lastSeen=t;mini(t)}}await new Promise(r=>requestAnimationFrame(r))}}
const mini=t=>{if($('mini'))draw($('mini'),ex.id,calm?.9:wave(t))};
let demoT=0;function loopDemo(){if($('stage').hidden)return;const t=now();if(mode==='demo'&&!rest&&$('over').hidden&&t-demoT>32&&t>last){demoT=t;frame(Core.demo(ex,calm?1700:t-began),null,1,1,t);mini(t)}requestAnimationFrame(loopDemo)}
addEventListener('visibilitychange',()=>{if(!document.hidden&&mode==='cam')navigator.wakeLock?.request('screen').then(w=>wake=w).catch(()=>{})});
// drives the live path with a drawn body instead of a camera. Used by the automated tests on a local machine only.
if(['localhost','127.0.0.1'].includes(location.hostname))window.__play=async(ms,step=50)=>{mode='test';for(let t=0,b=now();t<ms&&!rest&&mode==='test'&&!$('stage').hidden&&$('over').hidden;t+=step){frame(Core.demo(ex,t),null,1,1,b+t)}};
