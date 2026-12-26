{
const $=i=>document.getElementById(i), el=(t,x,c)=>{const e=document.createElement(t);if(x!=null)e.textContent=x;if(c)e.className=c;return e};
const cv=$('cv'), vid=$('vid'), still=matchMedia('(prefers-reduced-motion:reduce)').matches, GREEN='#3df08a', RED='#ff2f4b', now=()=>performance.now();
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const setText=(e,t)=>{if(e.textContent!==t)e.textContent=t};
const today=(d=new Date())=>[d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
let mine=store.get('trainer-poses',[]), all=[], ex, coach, sets=3, goal=10, set=1, plan=null, step=0, targets=store.get('targets',{});
let mode='demo', t0=now(), pose=null, last=null, stream=null, facing='user', faults={}, busy=false, run=0, countdown=0, teachName=null, rest=0, restNext=null, began=0, paused=false, wake=null;
let voice=store.get('trainer-voice',true), lastSay='', lastSayT=0;

function rebuild(){ all=[...Core.EX]; for(const s of mine)try{all.push(Core.custom(s))}catch{} }
const find=id=>all.find(e=>e.id===id), info=e=>INFO[e.id]||['My poses','Your own','None','The joints you saved',2,20,'Breathe normally'];
function speak(t,force){ if(!voice||mode==='demo'||!window.speechSynthesis)return; const n=now(); if(!force&&(n-lastSayT<2500||(t===lastSay&&n-lastSayT<6000)))return; lastSay=t;lastSayT=n;
  try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.lang='en-IN';u.rate=1.05;speechSynthesis.speak(u)}catch{} }

// ---- drawing ----
function size(c,x){ const r=Math.min(devicePixelRatio||1,2),w=c.clientWidth,h=c.clientHeight,W=Math.round(w*r),H=Math.round(h*r); if(c.width!==W||c.height!==H){c.width=W;c.height=H} x.setTransform(r,0,0,r,0,0); return [w,h]; }
function body(x,p,f,u,near='#fff',far='#9db1f2'){
  x.lineCap=x.lineJoin='round'; const ln=(ids,w,c)=>{ if(ids.some(i=>p[i].v<.4))return; x.strokeStyle=c;x.lineWidth=w*u;x.beginPath();ids.forEach((i,n)=>{const q=f(p[i]);n?x.lineTo(...q):x.moveTo(...q)});x.stroke(); };
  const front=Math.abs(p[11].x-p[12].x)>.08, F=front?near:far;
  ln([23,25,27,31],.052,F);ln([11,13,15],.042,F); ln([11,12,24,23,11],.075,near);if(front&&[11,12,23,24].every(i=>p[i].v>.4)){x.fillStyle=near;x.beginPath();[11,12,24,23].forEach(i=>x.lineTo(...f(p[i])));x.fill()}ln([12,24],.088,near);ln([24,26,28,32],.056,near);
  if(!front)ln([12,14,16],.062,x.canvas.dataset.bg||'#1d43c9'); ln([12,14,16],.042,near);
  const h=f(p[7].v>.4&&p[8].v>.4?{x:(p[7].x+p[8].x)/2,y:(p[7].y+p[8].y)/2}:p[0]); x.fillStyle=near;x.beginPath();x.arc(h[0],h[1],.054*u,0,7);x.fill();
}
function bones(g,p,f,ids,on){
  g.lineCap='round'; const isBad=(a,b)=>ids.some(s=>s.includes(a)&&(b==null||s.includes(b)));
  for(const pass of [0,1]) for(const [a,b] of Core.BONES){ if(p[a].v<.5||p[b].v<.5)continue; const bad=isBad(a,b),q=f(p[a]),r=f(p[b]);
    g.strokeStyle=pass?(bad?RED:on?GREEN:'#fff'):'#0b1020';g.lineWidth=(bad?10:5)+(pass?0:4);g.beginPath();g.moveTo(...q);g.lineTo(...r);g.stroke(); }
  for(const i of new Set(Core.BONES.flat())){ if(p[i].v<.5)continue; const q=f(p[i]),bad=isBad(i); g.fillStyle='#0b1020';g.beginPath();g.arc(...q,bad?13:7,0,7);g.fill();g.fillStyle=bad?RED:on?GREEN:'#fff';g.beginPath();g.arc(...q,bad?10:5,0,7);g.fill(); }
}
function fixes(g,o,p,f){
  for(const b of o.bad){ const q=b.fix.map(f); for(const [c,w,d] of [['#0b1020',9,[]],[GREEN,5,[10,9]]]){ g.strokeStyle=c;g.lineWidth=w;g.globalAlpha=d.length?1:.55;g.setLineDash(d);g.beginPath();q.forEach((r,n)=>n?g.lineTo(...r):g.moveTo(...r));g.stroke(); } g.setLineDash([]);g.globalAlpha=1; }
  const s=o.ids[0]; if(!s||s.some(i=>p[i].v<.4))return; const three=s.length===3, a=Math.round(three?Core.ang(p[s[0]],p[s[1]],p[s[2]]):Core.tilt(p[s[1]],p[s[0]])), q=f(p[s[1]]), t=a+'°';
  if(!three&&s.length!==2)return; g.font='700 20px Barlow,sans-serif'; const w=g.measureText(t).width+16, x=Math.max(4,q[0]-w-18); g.fillStyle=RED;g.beginPath();g.rect(x,q[1]-15,w,30);g.fill();g.fillStyle='#fff';g.textBaseline='middle';g.fillText(t,x+8,q[1]+1);
}
const boxes={};
function box(e){ if(boxes[e.id])return boxes[e.id]; let a=9,b=-9,c=9,d=-9; for(const q of e.hold?[1]:[0,.5,1]) for(const o of Core.figure(e,q)) if(o.v>.4){a=Math.min(a,o.x);b=Math.max(b,o.x);c=Math.min(c,o.y);d=Math.max(d,o.y)} return boxes[e.id]=[a-.09,b+.09,c-.09,d+.05]; }
function small(c,e,q,near,far){ const x=c.getContext('2d'),[W,H]=size(c,x),[a,b,t,d]=box(e),z=Math.min(W/(b-a),H/(d-t),H*1.5)*.94; x.clearRect(0,0,W,H); body(x,Core.figure(e,e.hold?1:q),p=>[W/2+(p.x-(a+b)/2)*z,H/2+(p.y-(t+d)/2)*z],z,near,far); }
const wave=(t,T=3400)=>.5-.5*Math.cos(t%T/T*2*Math.PI);

// ---- the training stage ----
function frame(p,img,iw,ih,t){
  const g=cv.getContext('2d'),[W,H]=size(cv,g),top=img?0:70,asp=iw/ih,mirror=mode==='cam'&&facing==='user';
  const h=Math.min(H-top,W/asp),w=h*asp,ox=(W-w)/2,oy=top+(H-top-h)/2,f=q=>[ox+(mirror?asp-q.x:q.x)*h,oy+q.y*h];
  g.fillStyle='#1d43c9';g.fillRect(0,0,W,H);
  if(img){g.save();if(mirror){g.translate(W,0);g.scale(-1,1)}g.drawImage(img,ox,oy,w,h);g.restore()}else{g.fillStyle='#15329a';g.fillRect(0,oy+.955*h,W,H)}
  let o={ready:false,msg:'I cannot see you yet. Step into the picture',bad:[],ids:[],events:[],q:0};
  if(p&&rest){ last=p; bones(g,p,f,[],false); return; }
  if(p){ if(!img)body(g,p,f,h); o=coach.step(p,t); last=p; bones(g,p,f,o.ids,o.ready); fixes(g,o,p,f); } else last=null;
  if(rest)return; show(o); for(const e of o.events)event(e,o,f);
  if(mode!=='demo'&&!teachName&&!countdown&&(ex.hold?coach.held/1000:coach.good)>=goal)setDone();
}
function show(o){
  const s=$('say'),n=Math.ceil((countdown-now())/1000);
  if(countdown&&n>0){s.className='';setText(s,'Hold your pose. Saving in '+n)}
  else if(!o.ready){s.className='';setText(s,o.msg);speak(o.msg)}
  else if(o.bad.length){s.className='bad';setText(s,'✕ '+o.bad[0].tip);if(o.bad[0].id!=='short')speak(o.bad[0].tip)}
  else{s.className='good';setText(s,ex.hold?'✓ Good, hold it':'✓ Good form')}
  setText($('num'),ex.hold?Math.floor(coach.held/1000)+'s':String(coach.good)); setText($('numl'),ex.hold?'good hold, target '+goal+'s':'good reps, target '+goal);
  $('prog').hidden=!!ex.hold; $('prog').firstElementChild.style.height=Math.max(0,Math.min(1,o.q))*100+'%';
  for(const li of $('checks').children){const bad=o.bad.some(b=>b.id===li.dataset.id),c=!o.ready?'':bad?'bad':'good';if(li.className!==c)li.className=c;setText(li.lastChild,!o.ready?'Waiting':bad?'✕ Fix':'✓ Good')}
  const el2=Math.floor((now()-began)/1000); setText($('s4'),Math.floor(el2/60)+':'+String(el2%60).padStart(2,'0'));
  if(ex.hold){setText($('s1'),el2?Math.min(100,Math.round(coach.held/10/Math.max(1,el2)))+'%':'–');setText($('s2'),'Hold');setText($('s3'),'Hold')}
}
function event(e,o,f){
  if(e.type==='fault'){ const b=o.bad.find(b=>b.id===e.id),r=faults[e.id]||(faults[e.id]={n:0,label:b.label}); r.n++; if(e.id==='short')speak(e.tip,true); if(r.n<=2)shot(b,e.tip,f); }
  if(e.type==='rep'){ setText($('s1'),Math.round(coach.good/coach.total*100)+'%'); const s=e.ms/1000,quick=s<1.2&&info(ex)[0]!=='Cardio'; setText($('s2'),s.toFixed(1)+'s'+(quick?' fast':'')); setText($('s3'),Math.round(e.range*100)+'%');
    if(e.ok)speak(quick?coach.good+'. Slow down':String(coach.good),true); }
}
function shot(b,tip,f){ const k=cv.width/cv.clientWidth,z=Math.min(cv.width,cv.height),c=el('canvas'); c.width=c.height=360; const xs=b.fix.map(f).map(q=>q[0]*k),cx=xs.reduce((a,v)=>a+v,0)/xs.length;
  c.getContext('2d').drawImage(cv,Math.max(0,Math.min(cv.width-z,cx-z/2)),(cv.height-z)/2,z,z,0,0,360,360); const fig=el('figure'),im=new Image(); im.src=c.toDataURL('image/jpeg',.8);im.alt='Mistake: '+b.label;fig.append(im,el('figcaption',tip));$('shots').prepend(fig);while($('shots').children.length>8)$('shots').lastChild.remove(); }

// ---- sets, rests and workouts ----
function clear(){ coach.reset();faults={};t0=began=now();for(const i of['s1','s2','s3'])setText($(i),'–'); }
function title(){ $('tset').textContent=plan?`${plan.name}: ${step+1} of ${plan.list.length}`:`Set ${Math.min(set,sets)} of ${sets}`; $('osets').textContent=sets;$('ogoal').textContent=goal+(ex.hold?'s':'');$('goall').textContent=ex.hold?'Seconds':'Reps';$('osets').closest('label').hidden=!!plan; }
function save(){ if(mode==='demo'||!(ex.hold?coach.held>3000:coach.total))return; const h=store.get('history',[]),sec=(now()-began)/1000; h.push({d:today(),id:ex.id,name:ex.name,hold:!!ex.hold,good:ex.hold?Math.round(coach.held/1000):coach.good,total:ex.hold?Math.round(sec):coach.total,f:Object.values(faults).map(v=>[v.label,v.n])}); store.set('history',h.slice(-400)); }
function overlay(t,n,s,skip,end){ $('over').hidden=false;setText($('ot'),t);setText($('on'),n);setText($('os'),s);$('skip').hidden=!skip;if(skip)setText($('skip'),skip);$('endnow').hidden=!end; }
function setDone(){
  const m=Object.values(faults).sort((a,b)=>b.n-a.n)[0], line=ex.hold?`${goal} good seconds.`:`${coach.good} good out of ${coach.total}.`, tip=m?` Work on: ${m.label.toLowerCase()}.`:' No mistakes.'; save();
  const more=plan?step<plan.list.length-1:set<sets;
  if(!more){ rest=Infinity; overlay(plan?'Workout complete':'All sets complete','Done',line+tip,'Do it again',true); speak('Well done. '+line+tip,true); restNext=()=>{plan?goStep(0):(set=1,clear(),title())}; return; }
  const next=plan?find(plan.list[step+1][0]):ex, secs=plan?25:40, how=!plan?'Same exercise, set '+(set+1)+' of '+sets:'Next: '+next.name+'. '+(next.floor||['situp','dog'].includes(next.id)?'Phone low, side-on to you.':next.view==='front'?'Face the camera.':'Turn side-on.');
  rest=now()+secs*1000; overlay('Rest',String(secs),line+tip+' '+how,'Skip rest',true); speak('Set done. '+line+tip+' Rest. '+how,true);
  restNext=()=>{ if(plan)goStep(step+1); else{set++;clear();title()} speak('Go',true); };
}
function endRest(){ const f=restNext; rest=0;restNext=null;$('over').hidden=true; f?.(); }
$('skip').onclick=endRest; $('endnow').onclick=()=>{rest=0;restNext=null;$('over').hidden=true;stop();location.hash='progress'};
setInterval(()=>{ if(rest&&rest!==Infinity){const n=Math.ceil((rest-now())/1000);if(n<=0)endRest();else setText($('on'),String(n))} },250);
function goStep(i){ step=i; use(plan.list[i][0],plan.list[i][1]); }
function use(id,g){
  ex=find(id)||all[0]; coach=new Core.Coach(ex); const I=info(ex),T=targets[ex.id]||[I[4],I[5]]; sets=T[0]; goal=g||T[1]; if(!g)set=1;
  $('tname').textContent=ex.name; title();
  $('steps').replaceChildren(...ex.steps.map(s=>el('li',s)));
  $('checks').replaceChildren(...[...ex.checks,...(ex.short?[{id:'short',label:ex.short.label}]:[])].map(c=>{const l=el('li');l.dataset.id=c.id;l.append(el('span',c.label),el('b','Waiting'));return l}));
  $('facts').replaceChildren(...[['Works',I[3]],['Level',I[1]],['You need',I[2]],['Breathing',I[6]],['Camera',ex.mine?'The same angle as when you saved it':ex.view==='front'?'Face the camera':'Side-on to the camera'+(ex.floor||['situp','dog'].includes(ex.id)?', phone low near the floor':'')],['Must see',ex.see[0].toUpperCase()+ex.see.slice(1)]].map(([a,b])=>{const d=el('div');d.append(el('dt',a),el('dd',b));return d}));
  $('shots').replaceChildren(); clear(); if(still&&mode==='demo')drawStill();
}
document.querySelectorAll('.step button').forEach(b=>b.onclick=()=>{ const d=+b.dataset.d; if(b.dataset.t==='sets')sets=Math.max(1,Math.min(10,sets+d));else goal=Math.max(ex.hold?5:1,Math.min(ex.hold?300:100,goal+d*(ex.hold?5:1))); if(!plan){targets[ex.id]=[sets,goal];store.set('targets',targets)} title(); });

// ---- camera and body tracking ----
const load=src=>new Promise((ok,no)=>{const s=el('script');s.src=src;s.onload=ok;s.onerror=()=>{s.remove();no(new Error('load '+src))};document.head.append(s)});
let result=null;
async function tracker(){ if(pose)return; if(!window.Pose)await load('pose/pose.js'); const p=new Pose({locateFile:f=>'pose/'+f}); p.setOptions({modelComplexity:0,smoothLandmarks:true,enableSegmentation:false,minDetectionConfidence:.5,minTrackingConfidence:.5}); p.onResults(r=>result=r); await p.initialize(); pose=p; }
async function loop(id){
  while(id===run){
    if(vid.readyState>=2&&!vid.paused&&!document.hidden){
      try{result=null;await pose.send({image:vid})}catch(e){console.error(e);if(id===run){stop();note('Body tracking stopped working in this browser. Try the latest Chrome.')}return}
      if(id!==run)return;
      if(result){const w=vid.videoWidth,h=vid.videoHeight,a=w/h;frame(result.poseLandmarks?.map(q=>({x:q.x*a,y:q.y,v:q.visibility??1})),result.image,w,h,now())}
    }
    await new Promise(r=>requestAnimationFrame(r));
  }
}
function note(t){$('note').hidden=!t;$('note').textContent=t||''}
function stop(){ if(mode!=='demo'&&!rest)save(); run++;stream?.getTracks().forEach(t=>t.stop());stream=null;vid.pause();vid.srcObject=null;if(vid.src){URL.revokeObjectURL(vid.src);vid.removeAttribute('src');vid.load()}try{speechSynthesis.cancel()}catch{}
  wake?.release?.().catch(()=>{});wake=null;mode='demo';countdown=0;rest=0;restNext=null;$('over').hidden=true;$('cam').textContent='Start camera';$('flip').hidden=true;$('tag').textContent='Demo';$('tag').className='';if(coach)clear();if(still)drawStill(); }
async function begin(kind,open){
  if(busy)return;busy=true;note('');let at='source';
  try{ if(mode!=='demo')stop();$('cam').textContent='Loading…';await open();await vid.play();at='model';$('tag').textContent='Loading the trainer, about 12 MB the first time';await tracker();try{pose.reset()}catch{}
    if($('train').hidden)throw new Error('left');
    mode=kind;$('shots').replaceChildren();clear();$('cam').textContent='Stop';$('flip').hidden=kind!=='cam';$('tag').textContent=kind==='cam'?'Live':'Your video';$('tag').className='live';loop(++run);scrollTo({top:0});
    navigator.wakeLock?.request('screen').then(w=>wake=w).catch(()=>{}); if(teachName)capture();
  }catch(e){ console.error(e);stop();teachName=null;if(e.message!=='left')note(at==='model'?'The body tracking files could not load. Check your connection and try again.':kind==='video'?'This video could not be played. Try an MP4 file.':e.name==='NotFoundError'?'No camera was found on this device. You can check a recorded video instead.':'The camera is blocked. Allow it from the icon beside the page address, then try again.'); }
  busy=false;
}
const camera=()=>begin('cam',async()=>{if(!navigator.mediaDevices?.getUserMedia)throw new Error('no camera');stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:facing,width:{ideal:640},height:{ideal:480},frameRate:{ideal:30}},audio:false});vid.srcObject=stream});
$('cam').onclick=()=>mode==='demo'?camera():stop();
$('flip').onclick=()=>{facing=facing==='user'?'environment':'user';camera()};
$('file').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)begin('video',async()=>{vid.loop=true;vid.src=URL.createObjectURL(f)})};
$('reset').onclick=()=>{rest=0;restNext=null;$('over').hidden=true;$('shots').replaceChildren();if(plan)goStep(0);else{set=1;clear();title()}};
const vb=()=>{$('voice').textContent=voice?'Voice on':'Voice off';$('voice').setAttribute('aria-pressed',voice)};
$('voice').onclick=()=>{voice=!voice;store.set('trainer-voice',voice);vb();if(!voice)try{speechSynthesis.cancel()}catch{}};vb();
$('full').hidden=!document.fullscreenEnabled;$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():$('view').requestFullscreen().catch(()=>{});

// ---- own poses ----
function capture(){ const id=run,name=teachName;countdown=now()+6000;speak('Get into your pose and hold it',true);
  setTimeout(()=>{ countdown=0;teachName=null;if(id!==run)return;const s=last&&Core.learn(last,name);
    if(!s||s.angles.filter(a=>a!=null).length<3){speak('I could not see enough of you',true);note('I could not see enough of your body. Move back, then go to “Teach it your own pose” and try again.');return}
    mine.push(s);store.set('trainer-poses',mine);rebuild();lists();speak('Saved. Now copy it',true);history.replaceState(null,'','#'+s.id);plan=null;use(s.id); },6000); }
$('teach').onsubmit=e=>{ e.preventDefault();const n=$('pname').value.trim()||'My pose '+(mine.length+1);$('pname').value='';location.hash='tree';setTimeout(()=>{teachName=n;$('tname').textContent='Saving: '+n;camera()},60); };

// ---- home page ----
const COL={'Legs':['#1d43c9','#fff','#9db1f2'],'Upper body':['#11141d','#ffcf24','#a98a1c'],'Core':['#6db4ff','#11141d','#3c6a99'],'Cardio':['#ff8a3c','#11141d','#9c5526'],'Yoga':['#c9b6ff','#2b1a6b','#8672c4'],'My poses':['#1d43c9','#fff','#9db1f2']};
let group='All';const live=new Map(), seen=new IntersectionObserver(es=>es.forEach(e=>{const o=live.get(e.target);if(o){o.on=e.isIntersecting;if(o.on)small(e.target,o.e,.9,o.c[1],o.c[2])}}));
function figureCanvas(e){const c=el('canvas'),k=COL[info(e)[0]];c.style.background=k[0];c.dataset.bg=k[0];c.setAttribute('aria-hidden','true');live.set(c,{e,c:k,on:false,o:Math.random()*3400});seen.observe(c);return c}
function lists(){
  live.clear();seen.disconnect();
  $('plans').replaceChildren(...PLANS.map(p=>{const b=el('button',null,'plan'),s=el('span'),sec=p.rounds*p.items.reduce((a,[id,n])=>a+(find(id).hold?n:n*3)+25,0);s.append(el('b',p.name),p.text,el('small',`${p.items.length} exercises, ${p.rounds} rounds, about ${Math.round(sec/60)} min`));b.append(s,figureCanvas(find(p.items[0][0])));b.onclick=()=>location.hash='plan-'+p.id;return b}));
  const t=$('q').value.trim().toLowerCase(),order=Object.keys(COL),L=all.filter(e=>(group==='All'||info(e)[0]===group)&&(e.name+info(e).slice(0,4).join()).toLowerCase().includes(t)).sort((a,b)=>order.indexOf(info(a)[0])-order.indexOf(info(b)[0]));
  $('cards').replaceChildren(...L.map(e=>{const a=el('a',null,'card'),s=el('span');a.href='#'+e.id;s.append(el('b',e.name),info(e)[3]);a.append(figureCanvas(e),s);return a}));$('none').hidden=!!L.length;
  $('groups').replaceChildren(...['All',...order.filter(g=>g!=='My poses'||mine.length)].map(g=>{const b=el('button',g);b.setAttribute('aria-pressed',g===group);b.onclick=()=>{group=g;lists()};return b}));
  $('mine').replaceChildren(...mine.map(m=>{const l=el('li'),a=el('a',m.name),b=el('button','Delete');a.href='#'+m.id;b.setAttribute('aria-label','Delete '+m.name);b.onclick=()=>{mine=mine.filter(x=>x!==m);store.set('trainer-poses',mine);rebuild();lists()};l.append(a,b);return l}));$('nomine').hidden=!!mine.length;
}
$('q').oninput=lists;

// ---- progress ----
function progress(){
  const h=store.get('history',[]);$('empty').hidden=!!h.length;$('stat').hidden=!h.length;if(!h.length)return;
  const days=new Set(h.map(x=>x.d)),d=new Date();if(!days.has(today(d)))d.setDate(d.getDate()-1);let k=0;while(days.has(today(d))){k++;d.setDate(d.getDate()-1)}
  const R=h.filter(x=>!x.hold),sum=(a,f)=>a.reduce((s,x)=>s+f(x),0),avg=Math.round(sum(h,x=>Math.min(1,x.good/Math.max(1,x.total)))/h.length*100);
  $('p1').textContent=k;$('p2').textContent=sum(R,x=>x.good);$('p3').textContent=avg+'%';
  const W=[...Array(7)].map((_,i)=>{const e=new Date();e.setDate(e.getDate()-6+i);return [e.toLocaleDateString('en',{weekday:'short'}),sum(R.filter(x=>x.d===today(e)),x=>x.good)]}),mx=Math.max(1,...W.map(w=>w[1]));
  $('week').replaceChildren(...W.map(([n,v])=>{const b=el('div'),i=el('i');i.style.height=v/mx*130+'px';b.append(el('span',String(v)),i,el('span',n));return b}));
  const F={};h.slice(-30).forEach(x=>x.f.forEach(([l,n])=>{const key=x.name+': '+l.toLowerCase();F[key]=(F[key]||0)+n}));const m=Object.entries(F).sort((a,b)=>b[1]-a[1])[0];$('fixnext').textContent=m?`${m[0]}. Missed ${m[1]} time${m[1]>1?'s':''} in your recent sets.`:'No repeated mistakes. Try a harder exercise or a higher target.';
  $('hist').replaceChildren(...h.slice(-12).reverse().map(x=>{const l=el('li');l.append(el('span',x.name+', '+x.d.split('-').reverse().join('/')),el('span',x.hold?x.good+'s good hold':`${x.good} of ${x.total} good`));return l}));
}
let sure=0;$('wipe').onclick=()=>{if(!sure){$('wipe').textContent='Tap again to delete everything';sure=setTimeout(()=>{sure=0;$('wipe').textContent='Delete my history'},4000)}else{clearTimeout(sure);sure=0;store.set('history',[]);$('wipe').textContent='Delete my history';progress()}};

// ---- pages ----
function route(){
  const h=location.hash.slice(1),P=h.startsWith('plan-')&&PLANS.find(p=>p.id===h.slice(5)),e=find(h),page=P||e?'train':h==='progress'?'progress':'home';
  if(mode!=='demo'||rest)stop();teachName=null;note('');
  for(const i of['home','train','progress'])$(i).hidden=i!==page;
  if(P){plan={...P,list:Array(P.rounds).fill(P.items).flat()};goStep(0)}else if(e){plan=null;use(e.id)}
  if(page==='progress')progress();
  document.title=(page==='train'?(P?P.name:e.name)+' | ':page==='progress'?'Progress | ':'')+'AI Gym Trainer';
  if(page==='home'&&h==='exercises')$('exercises').scrollIntoView();else scrollTo({top:0,behavior:'instant'});
}
addEventListener('hashchange',route);
addEventListener('visibilitychange',()=>{if(!document.hidden&&mode!=='demo')navigator.wakeLock?.request('screen').then(w=>wake=w).catch(()=>{})});

const heroEx=Core.EX[0],heroCoach=new Core.Coach(heroEx);
function hero(p,t){const c=$('heroc'),g=c.getContext('2d'),[W,H]=size(c,g),z=Math.min(H*1.02,W*1.25),f=q=>[W/2+(q.x-.5)*z,H*.93+(q.y-.95)*z];c.dataset.bg='#ffcf24';g.clearRect(0,0,W,H);body(g,p,f,z,'#11141d','#454b5c');const o=heroCoach.step(p,t);bones(g,p,f,o.ids,true);fixes(g,o,p,f);const s=$('herosay');s.className='bubble'+(o.bad.length?' bad':'');setText(s,o.bad.length?'✕ '+o.bad[0].tip:'✓ Good form')}
function drawStill(){coach.reset();for(let i=0;i<6;i++)frame(Core.figure(ex,.9,ex.faults[0]),null,1,1,1000+i*60);small($('mini'),ex,.9)}
let lastDraw=0;
function tick(){const t=now();if(t-lastDraw>32&&!document.hidden){lastDraw=t;
  if(!$('home').hidden){if(scrollY<innerHeight)hero(Core.demo({...heroEx,faults:[{lean:1}]},t),t);for(const[c,o]of live)if(o.on)small(c,o.e,wave(t+o.o),o.c[1],o.c[2])}
  if(!$('train').hidden){if(mode==='demo'&&!busy)frame(Core.demo(ex,t-t0),null,1,1,t);small($('mini'),ex,wave(t))}}
  requestAnimationFrame(tick)}
rebuild();lists();route();
if(still){for(let i=0;i<6;i++)hero(Core.figure(heroEx,.9,{lean:1}),1000+i*60);addEventListener('resize',()=>ex&&mode==='demo'&&drawStill())}else tick();
}
