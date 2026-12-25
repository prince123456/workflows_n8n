import {EXAMS} from './catalog.js';
import {seedRows} from './bank.js';
import {generate,rng,shuffle} from './gens.js';
import {PAPERS} from './papers.js';
import HTML from './app.html';
import APP from './app.client.txt';
import CSS from './style.css';
import SCHEMA from './schema.sql';
import {DurableObject} from 'cloudflare:workers';

const DAY=864e5, MAX_MOCKS=100;
const DEFAULTS={free_per_month:'5',free_per_week:'1',price_inr:'99',credits_per_pack:'5',razorpay_key_id:'',razorpay_key_secret:'',adsense_client:'',ad_slot_home:'',ad_slot_exam:'',ad_slot_result:'',ad_slot_solutions:'',ad_slot_footer:'',ai_provider:'anthropic',ai_model:'claude-sonnet-5-6',ai_base_url:'',ai_key:'',ai_auto_publish:'0',ai_auto_fill:'0',mcp_token_hash:''};
const SECRET=['razorpay_key_secret','ai_key'];
class Fail extends Error{constructor(msg,status=400){super(msg);this.status=status}}
const json=(d,status=200,h={})=>new Response(JSON.stringify(d),{status,headers:{'content-type':'application/json','cache-control':'no-store',...h}});
const enc=new TextEncoder();
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
const unhex=s=>new Uint8Array(s.match(/../g).map(x=>parseInt(x,16)));
const rand=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const sha=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
// SQLite Durable Object: holds all data. Password hashing also runs here (higher CPU limit).
export class Store extends DurableObject{
  constructor(ctx,env){super(ctx,env);ctx.storage.sql.exec(SCHEMA);
    // Columns added after the first release.
    for(const c of ["questions ADD COLUMN topic TEXT NOT NULL DEFAULT ''","certs ADD COLUMN detail TEXT NOT NULL DEFAULT '[]'"])try{ctx.storage.sql.exec('ALTER TABLE '+c)}catch{}
  }
  query(sql,args){
    const s=this.ctx.storage.sql,rows=s.exec(sql,...args).toArray();
    return{rows,meta:s.exec('SELECT changes() changes, last_insert_rowid() last_row_id').one()};
  }
  async pbkdf(pass,salt){
    const k=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveBits']);
    return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:unhex(salt),iterations:100000},k,256));
  }
}
const store=env=>env.STORE.get(env.STORE.idFromName('main'));
const pbkdf=(env,pass,salt)=>store(env).pbkdf(pass,salt);
const safeEq=(a,b)=>{if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0};
async function aes(env){return crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',enc.encode(env.ENC_KEY)),'AES-GCM',false,['encrypt','decrypt'])}
async function seal(env,s){const iv=crypto.getRandomValues(new Uint8Array(12));return hex(iv)+'.'+hex(await crypto.subtle.encrypt({name:'AES-GCM',iv},await aes(env),enc.encode(s)))}
async function open(env,s){if(!s)return'';const[i,c]=s.split('.');return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unhex(i)},await aes(env),unhex(c)))}
const db=env=>{
  const q=(s,a)=>store(env).query(s,a);
  return{
    all:async(s,...a)=>(await q(s,a)).rows,
    one:async(s,...a)=>(await q(s,a)).rows[0]||null,
    run:(s,...a)=>q(s,a)
  };
};
async function settings(env){const rows=await db(env).all('SELECT k,v FROM settings');return{...DEFAULTS,...Object.fromEntries(rows.map(r=>[r.k,r.v]))}}
const setSetting=(env,k,v)=>db(env).run('INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v',k,String(v));

async function addQuestions(env,rows,source,status){
  const clean=[];
  for(const q of rows){
    const type=['mcq','listen','write','speak'].includes(q.type)?q.type:'mcq';
    const options=Array.isArray(q.options)?q.options.map(String):[];
    const answer=Number(q.answer)||0;
    if(!q.pool||!q.stem)continue;
    if((type==='mcq'||type==='listen')&&(options.length<2||!Number.isInteger(answer)||answer<0||answer>=options.length||new Set(options).size!==options.length))continue;
    clean.push({pool:String(q.pool).slice(0,40),type,passage:String(q.passage||''),stem:String(q.stem),options:JSON.stringify(options),answer,explain:String(q.explain||''),topic:String(q.topic||'').slice(0,60)});
  }
  if(!clean.length)return 0;
  const f=k=>`json_extract(value,'$.${k}')`;
  const res=await db(env).run(`INSERT OR IGNORE INTO questions(pool,type,passage,stem,options,answer,explain,topic,source,status) SELECT ${['pool','type','passage','stem','options','answer','explain','topic'].map(f).join(',')},?,? FROM json_each(?)`,source,status,JSON.stringify(clean));
  return res.meta.changes;
}
// Loads the built-in exams and questions. Raise CONTENT when they change: seed rows are replaced, while
// questions and exams that an admin, the AI agent or MCP added or edited are left alone.
const CONTENT='content_3';
async function ensureSeed(env){
  if(await db(env).one('SELECT v FROM settings WHERE k=?',CONTENT))return;
  const now=Date.now();
  await db(env).run(`INSERT INTO exams(id,data,updated) SELECT json_extract(value,'$.id'),value,? FROM json_each(?) WHERE true ON CONFLICT(id) DO UPDATE SET data=excluded.data,updated=excluded.updated WHERE exams.updated=(SELECT MIN(updated) FROM exams)`,now,JSON.stringify(EXAMS));
  await db(env).run("DELETE FROM questions WHERE source='seed'");
  await addQuestions(env,seedRows(),'seed','live');
  for(const p of PAPERS){await db(env).run("UPDATE papers SET data=?1 WHERE exam_id=?2 AND json_extract(data,'$.title')=?3",JSON.stringify(validPaper(p)),p.exam,p.title);await db(env).run("INSERT INTO papers(exam_id,data,status,created) SELECT ?1,?2,'live',?3 WHERE NOT EXISTS(SELECT 1 FROM papers WHERE exam_id=?1 AND json_extract(data,'$.title')=?4)",p.exam,JSON.stringify(validPaper(p)),now,p.title)}
  await setSetting(env,CONTENT,'1');
}
const flat=p=>p.sections.flatMap(s=>s.parts.flatMap(t=>t.questions.map(q=>({...q,section:s.name}))));
// Attempts saved before sections existed held a flat list.
function normal(p){
  if(p.sections)return p;
  const sections=[];
  for(const q of p.paper){let s=sections.find(x=>x.name===q.section);if(!s){s={name:q.section,parts:[{title:q.section,questions:[]}]};sections.push(s)}s.parts[0].questions.push(q)}
  const n=p.paper.length;for(const s of sections)s.minutes=Math.max(1,Math.round(p.minutes*s.parts[0].questions.length/n));
  return{sections};
}
const tidy=v=>String(v??'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const auto=q=>q.type==='mcq'||q.type==='listen'||q.type==='gap';
const number=v=>{const t=String(v??'').trim().replace(/−/g,'-').replace(/,/g,'');return t!==''&&/^-?\d*\.?\d+$/.test(t)?+t:null};
const same=(x,a)=>{const m=number(x),n=number(a);return m!==null&&n!==null?Math.abs(m-n)<=Math.max(.011,Math.abs(m)*.002):tidy(x)===tidy(a)};
const isRight=(q,a)=>q.type==='gap'?tidy(a)!==''&&q.answer.some(x=>same(x,a)):a===q.answer;
function validPaper(p){
  const bad=m=>{throw new Fail('Paper: '+m)};
  if(!p||!Array.isArray(p.sections)||!p.sections.length)bad('needs sections');
  for(const s of p.sections){
    if(!s.name||!(s.minutes>0)||!Array.isArray(s.parts)||!s.parts.length)bad('each section needs name, minutes and parts');
    for(const t of s.parts){
      if(!t.title||!Array.isArray(t.questions)||!t.questions.length)bad('each part needs title and questions');
      for(const q of t.questions){
        if(!q.stem||!['mcq','gap','write','speak'].includes(q.type))bad('bad question in '+t.title);
        q.options=Array.isArray(q.options)?q.options.map(String):[];
        if(q.type==='mcq'&&!(q.options.length>1&&Number.isInteger(q.answer)&&q.answer>=0&&q.answer<q.options.length))bad('bad options or answer: '+q.stem);
        if(q.type==='gap'){q.answer=[].concat(q.answer).map(String).filter(Boolean);if(!q.answer.length)bad('gap needs an answer: '+q.stem)}
      }
    }
  }
  return{title:String(p.title||'Mock'),sections:p.sections};
}
const livePapers=async env=>(await db(env).all("SELECT exam_id,data FROM papers WHERE status='live' ORDER BY id")).reduce((m,r)=>((m[r.exam_id]||=[]).push(JSON.parse(r.data)),m),{});
function validExam(e){
  if(!e||!/^[a-z0-9-]{2,30}$/.test(e.id)||!e.name||!Array.isArray(e.sections)||!e.sections.length)throw new Fail('Exam needs id (a-z, 0-9, -), name and sections');
  for(const s of e.sections)if(!s.name||!(s.q>=1&&s.q<=400)||!(s.min>=1)||!s.src)throw new Fail('Each section needs name, q (1-400), min and src');
  return{id:e.id,name:String(e.name),group:String(e.group||'Other'),plus:Number(e.plus)||1,minus:Number(e.minus)||0,note:String(e.note||''),sections:e.sections.map(s=>({name:String(s.name),q:Math.round(s.q),min:Number(s.min),src:String(s.src),type:s.type||'mcq',...(s.num?{num:Math.round(s.num)}:{}),...(s.free?{free:1}:{})})),timing:e.timing==='whole'?'whole':'section'};
}
const saveExam=(env,e,active=1)=>db(env).run('INSERT INTO exams(id,data,active,updated) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,active=excluded.active,updated=excluded.updated',e.id,JSON.stringify(e),active,Date.now());
const poolCounts=async env=>Object.fromEntries((await db(env).all("SELECT pool,COUNT(*) n FROM questions WHERE status='live' GROUP BY pool")).map(r=>[r.pool,r.n]));
// "gen:physics*35,physfacts*10" -> [{gen:'physics',n:35},{pool:'physfacts',n:10}]
const parts=s=>{const l=s.src.split(',').map(x=>{const[k,n]=x.trim().split('*');return{...(k.startsWith('gen:')?{gen:k.slice(4)}:{pool:k}),n:n?+n:0}});const left=s.q-l.reduce((t,x)=>t+x.n,0),open=l.filter(x=>!x.n);open.forEach(x=>x.n=Math.max(1,Math.round(left/open.length)));return l};
const poolOf=s=>parts(s).find(x=>x.pool)?.pool;
// How many mocks exist today, and how large one is. Papers made only from a bank stop when it runs out;
// papers that also use templates go on, with bank questions coming round again in a new mix.
function shape(exam,counts){
  let mocks=0,size=0,full=0,time=0,repeats=false;const lim=[];let anyGen=false;
  const sections=exam.sections.map(s=>{
    let n=0;for(const x of parts(s)){if(x.gen){anyGen=true;n+=x.n}else{const have=counts[x.pool]||0;n+=Math.min(x.n,have);if(have&&!['write','speak'].includes(s.type))lim.push(Math.max(1,Math.floor(have/x.n)))}}
    size+=n;full+=s.q;const min=n?Math.max(1,Math.round(s.min*n/s.q)):0;time+=min;return{...s,n,minutes:min};
  });
  const low=lim.length?Math.min(...lim):MAX_MOCKS;
  mocks=size?Math.min(MAX_MOCKS,anyGen?low*10:low):0;repeats=mocks>low;
  return{sections,mocks,size,full,time,repeats};
}
async function poolPick(env,pool,n,no){
  const rows=(await db(env).all("SELECT id,passage FROM questions WHERE pool=? AND status='live' ORDER BY id",pool));
  n=Math.min(n,rows.length);if(!n)return[];
  // Questions on one passage stay together.
  const groups=[];for(const r of rows){const g=groups[groups.length-1];if(r.passage&&g?.p===r.passage)g.ids.push(r.id);else groups.push({p:r.passage,ids:[r.id]})}
  const fresh=Math.max(1,Math.floor(rows.length/n)),first=no<=fresh;
  const ids=shuffle(rng(first?'order|'+pool:`mix|${pool}|${no}`),groups).flatMap(g=>g.ids),off=first?(no-1)*n:0;
  const want=ids.slice(off,off+n),got=await db(env).all('SELECT id,type,passage,stem,options,answer,explain,topic FROM questions WHERE id IN (SELECT value FROM json_each(?))',JSON.stringify(want));
  const by=Object.fromEntries(got.map(q=>[q.id,q]));
  return want.map(i=>by[i]).filter(Boolean).map(({id,...q})=>({...q,options:JSON.parse(q.options)}));
}
async function buildPaper(env,exam,no,ownPapers=true){
  const own=ownPapers&&(await livePapers(env))[exam.id];
  if(own)return own[no-1];
  const sh=shape(exam,await poolCounts(env)),sections=[];
  for(const s of sh.sections){
    if(!s.n)continue;
    let qs=[];
    for(const x of parts(s))qs=qs.concat(x.gen?generate(x.gen,`${exam.id}|${s.name}|${no}|${x.gen}`,x.n):await poolPick(env,x.pool,x.n,no));
    // Numeric answers go last, as in the real paper.
    if(s.num){const typed=qs.filter(q=>q.value!==undefined&&!q.passage).slice(-s.num);qs=qs.filter(q=>!typed.includes(q)).concat(typed.map(q=>({...q,type:'gap',options:[],answer:[q.value],numeric:true,...(s.free?{free:1}:{})})))}
    qs=qs.map((q,i)=>{
      const {value,...rest}=q;if(q.type==='gap'||!q.options.length)return rest;
      const order=shuffle(rng(`${exam.id}|${no}|${s.name}|${i}`),q.options.map((_,k)=>k));
      return{...rest,unit:undefined,options:order.map(k=>q.options[k]),answer:order.indexOf(q.answer)};
    });
    sections.push({name:s.name,minutes:s.minutes,parts:[{title:s.name,questions:qs}]});
  }
  return{timing:exam.timing||'section',cbt:true,sections};
}
async function quota(env,user,cfg){
  const d=new Date(Date.now()+19800000); // month boundary in IST
  const monthStart=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1)-19800000;
  const q=db(env);
  const month=(await q.one('SELECT COUNT(*) n FROM attempts WHERE user_id=? AND paid=0 AND started>=?',user.id,monthStart)).n;
  const week=await q.all('SELECT started FROM attempts WHERE user_id=? AND paid=0 AND started>=? ORDER BY started',user.id,Date.now()-7*DAY);
  const perM=Number(cfg.free_per_month),perW=Number(cfg.free_per_week);
  const free=month<perM&&week.length<perW;
  const next=!free&&month<perM&&week.length?week[0].started+7*DAY:null;
  return{free,usedMonth:month,perMonth:perM,perWeek:perW,nextFree:next,credits:user.credits,price:Number(cfg.price_inr),pack:Number(cfg.credits_per_pack),canPay:!!(cfg.razorpay_key_id&&cfg.razorpay_key_secret)};
}
const today=(t=Date.now())=>Math.floor((t+19800000)/DAY); // day number in IST
const active=(env,id)=>db(env).run('INSERT OR IGNORE INTO activity(user_id,day) VALUES(?,?)',id,today());
// One free question a day, the same for everyone preparing for that exam.
async function daily(env,examId){
  const list=await db(env).all('SELECT data FROM exams WHERE active=1 ORDER BY rowid');
  const exam=JSON.parse((list.find(r=>JSON.parse(r.data).id===examId)||list[0]).data);
  const counts=await poolCounts(env),day=today();
  const banks=exam.sections.flatMap(s=>s.type==='mcq'?parts(s).filter(x=>x.pool&&counts[x.pool]).map(x=>({name:s.name,src:x.pool})):[]);
  let q,section;
  if(banks.length){
    const s=banks[day%banks.length];section=s.name;
    q=await db(env).one("SELECT passage,stem,options,answer,explain FROM questions WHERE pool=? AND status='live' AND type='mcq' ORDER BY (id*7919)%1009,id LIMIT 1 OFFSET ?",s.src,day%counts[s.src]);
    if(q)q.options=JSON.parse(q.options);
  }
  if(!q){section='Quick practice';q=generate('quant',`daily|${exam.id}|${day}`)[0]}
  const r=rng(`${exam.id}|${day}`),order=q.options.map((_,k)=>[r(),k]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
  return{exam:exam.id,name:exam.name,section,day,passage:q.passage,stem:q.stem,options:order.map(k=>q.options[k]),answer:order.indexOf(q.answer),explain:q.explain};
}
async function progress(env,user){
  const q=db(env);
  const days=(await q.all('SELECT day FROM activity WHERE user_id=? ORDER BY day DESC LIMIT 400',user.id)).map(r=>r.day);
  const has=new Set(days);let streak=0,d=today();if(!has.has(d))d--;while(has.has(d)){streak++;d--}
  const done=await q.all('SELECT paper,answers FROM attempts WHERE user_id=? AND submitted IS NOT NULL ORDER BY id DESC LIMIT 10',user.id);
  const sec={};
  for(const a of done){const ans=JSON.parse(a.answers);flat(normal(JSON.parse(a.paper))).forEach((it,i)=>{if(!auto(it))return;const x=sec[it.section]||(sec[it.section]={name:it.section,right:0,total:0});x.total++;if(isRight(it,ans[i]))x.right++})}
  const total=(await q.one('SELECT COUNT(*) n FROM attempts WHERE user_id=? AND submitted IS NOT NULL',user.id)).n;
  return{streak,today:today(),days:days.filter(x=>x>today()-28),total,sections:Object.values(sec),goal:await q.one('SELECT exam_id,exam_date FROM prefs WHERE user_id=?',user.id)};
}
async function currentUser(req,env){
  const t=/(?:^|; )sid=([a-f0-9]{64})/.exec(req.headers.get('cookie')||'')?.[1];
  if(!t)return null;
  return db(env).one('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>? AND u.blocked=0',await sha(t),Date.now());
}
async function throttle(env,key,max,ms){
  const now=Date.now();
  const r=await db(env).one('INSERT INTO throttle(k,n,until) VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=CASE WHEN until<? THEN 1 ELSE n+1 END, until=CASE WHEN until<? THEN excluded.until ELSE until END RETURNING n',key,now+ms,now,now);
  if(r.n>max)throw new Fail('Too many attempts. Try again later.',429);
}
async function newSession(env,id){
  const t=rand(32);
  await db(env).run('INSERT INTO sessions(token,user_id,expires) VALUES(?,?,?)',await sha(t),id,Date.now()+30*DAY);
  return{'set-cookie':`sid=${t}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000`};
}
const pub=u=>u&&{id:u.id,name:u.name,email:u.email,role:u.role,credits:u.credits};
const publicPaper=p=>({...p,sections:p.sections.map(s=>({...s,parts:s.parts.map(t=>({...t,questions:t.questions.map(({answer,explain,section,...q})=>q)}))}))});

// ---------- AI content agent ----------
async function llm(env,cfg,prompt,search){
  const key=await open(env,cfg.ai_key);
  if(!key)throw new Fail('Add an AI API key in Admin > Settings first');
  const anthropic=cfg.ai_provider==='anthropic';
  const base=(cfg.ai_base_url||(anthropic?'https://api.anthropic.com/v1':'https://api.openai.com/v1')).replace(/\/$/,'');
  const messages=[{role:'user',content:prompt}];
  const res=await fetch(base+(anthropic?'/messages':'/chat/completions'),{method:'POST',
    headers:anthropic?{'content-type':'application/json','x-api-key':key,'anthropic-version':'2023-06-01'}:{'content-type':'application/json',authorization:'Bearer '+key},
    body:JSON.stringify(anthropic?{model:cfg.ai_model,max_tokens:8000,messages,...(search?{tools:[{type:'web_search_20250305',name:'web_search',max_uses:4}]}:{})}:{model:cfg.ai_model,messages})});
  if(!res.ok)throw new Fail(`AI provider error ${res.status}: ${(await res.text()).slice(0,300)}`,502);
  const d=await res.json();
  const text=anthropic?d.content.filter(c=>c.type==='text').map(c=>c.text).join(''):d.choices[0].message.content;
  const m=text.match(/[\[{][\s\S]*[\]}]/);
  if(!m)throw new Fail('AI reply had no JSON',502);
  try{return JSON.parse(m[0])}catch{throw new Fail('AI reply was not valid JSON. Try a smaller count.',502)}
}
async function aiGenerate(env,examId,sectionName,count){
  const cfg=await settings(env),row=await db(env).one('SELECT data FROM exams WHERE id=?',examId);
  if(!row)throw new Fail('Unknown exam',404);
  const exam=JSON.parse(row.data),s=exam.sections.find(x=>x.name===sectionName);
  const pool=s&&poolOf(s);
  if(!pool)throw new Fail('Pick a section that uses a question bank');
  const have=await db(env).all('SELECT stem FROM questions WHERE pool=? ORDER BY id DESC LIMIT 60',pool);
  const mcq=s.type==='mcq'||s.type==='listen';
  const list=await llm(env,cfg,`Write ${Math.min(20,Math.max(1,count))} ORIGINAL practice questions for the ${exam.name} exam, section "${s.name}". Do not copy real or published exam items. Every fact and answer must be correct.
Reply with only a JSON array. Item: {"passage":"${s.type==='listen'?'the spoken script':'optional reading text, else empty'}","stem":"question","options":${mcq?'["four distinct strings"]':'[]'},"answer":${mcq?'index of the correct option':'0'},"explain":"step-by-step solution, then why each wrong option is wrong","topic":"syllabus topic"}.
Avoid repeating these: ${JSON.stringify(have.map(h=>h.stem.slice(0,70)))}`);
  return{added:await addQuestions(env,list.map(q=>({...q,pool,type:s.type})),'ai',cfg.ai_auto_publish==='1'?'live':'draft'),published:cfg.ai_auto_publish==='1'};
}
// Writes one new part in the same shape as a part of an existing full mock.
async function aiPart(env,paperId,si,ti){
  const cfg=await settings(env),row=await db(env).one('SELECT data FROM papers WHERE id=?',paperId);
  const t=row&&JSON.parse(row.data).sections[si]?.parts[ti];
  if(!t)throw new Fail('Unknown paper part',404);
  const out=await llm(env,cfg,`Write a NEW original practice exam part, at the same or slightly higher difficulty as this example, on a completely different topic. Keep the same JSON shape, the same number and types of questions, and a passage or script of similar length. Never copy real or published exam items. Every answer must be correct and supported by the text; each gap answer must appear word for word in the passage or script. Reply with only the JSON object.
Example: ${JSON.stringify(t)}`);
  validPaper({sections:[{name:'x',minutes:1,parts:[out]}]});
  return out;
}
async function aiCheckFormat(env,examId){
  const cfg=await settings(env),row=await db(env).one('SELECT data FROM exams WHERE id=?',examId);
  if(!row)throw new Fail('Unknown exam',404);
  const out=await llm(env,cfg,`Today is ${new Date().toISOString().slice(0,10)}. Check the current official format of this exam (search official sources if you can). Current record: ${row.data}
Reply with only JSON {"changed":true|false,"note":"what changed, with source URL","exam":<full record in the same shape, same id and section src values>}`,true);
  if(out.changed)await db(env).run('INSERT INTO proposals(exam_id,data,note,created) VALUES(?,?,?,?)',examId,JSON.stringify(validExam(out.exam)),String(out.note),Date.now());
  return{changed:!!out.changed,note:out.note};
}
async function autoFill(env){
  const cfg=await settings(env);
  if(cfg.ai_auto_fill!=='1'||!cfg.ai_key)return;
  const counts=await poolCounts(env),need=[];
  for(const r of await db(env).all('SELECT data FROM exams WHERE active=1')){
    const e=JSON.parse(r.data);
    for(const s of e.sections)if(poolOf(s)){const mocks=(counts[poolOf(s)]||0)/parts(s).find(x=>x.pool).n;if(mocks<MAX_MOCKS)need.push([mocks,e.id,s.name])}
  }
  need.sort((a,b)=>a[0]-b[0]);
  if(need[0])await aiGenerate(env,need[0][1],need[0][2],20);
}

// ---------- operations shared by admin UI and MCP ----------
async function overview(env){
  const counts=await poolCounts(env),papers=await livePapers(env);
  return(await db(env).all('SELECT data,active FROM exams ORDER BY rowid')).map(r=>{const e=JSON.parse(r.data);let s=shape(e,counts);const own=papers[e.id];
    if(own){const n=flat(own[0]).length;s={mocks:own.length,size:n,full:n,time:own[0].sections.reduce((t,x)=>t+x.minutes,0),repeats:false}}
    return{complete:!!own,...e,active:r.active,mocks:s.mocks,perMock:s.size,fullSize:s.full,minutes:s.time,repeats:s.repeats,typed:e.sections.reduce((t,x)=>t+(x.num||0),0),bank:e.sections.map(x=>parts(x).map(y=>y.gen?'templates':counts[y.pool]||0).join(' + '))}});
}
const ops={
  list_papers:{d:'List full-length mock papers (authored or AI drafts) with their JSON',p:{exam:{type:'string'}},f:async(env,a)=>{return db(env).all('SELECT id,exam_id,status,data FROM papers WHERE exam_id=COALESCE(?,exam_id) ORDER BY id',a.exam||null)}},
  save_paper:{d:'Add a full mock. A question may have audio (text read aloud once). paper={title,sections:[{name,minutes,intro,parts:[{title,intro,passage?,script?,questions:[{type:mcq|gap|write|speak,stem,options,answer,explain}]}]}]}. mcq answer is an index, gap answer is a list of accepted strings. status live or draft (default)',p:{exam:{type:'string'},paper:{type:'object'},status:{type:'string'}},f:async(env,a)=>{if(!await db(env).one('SELECT 1 x FROM exams WHERE id=?',String(a.exam)))throw new Fail('Unknown exam');const r=await db(env).run('INSERT INTO papers(exam_id,data,status,created) VALUES(?,?,?,?)',a.exam,JSON.stringify(validPaper(a.paper)),a.status==='live'?'live':'draft',Date.now());return{id:r.meta.last_row_id}}},
  set_paper_status:{d:'Set a full mock to live or draft, or delete it',p:{id:{type:'number'},status:{type:'string'}},f:async(env,a)=>{const r=a.status==='delete'?await db(env).run('DELETE FROM papers WHERE id=?',Number(a.id)):await db(env).run('UPDATE papers SET status=? WHERE id=?',a.status==='live'?'live':'draft',Number(a.id));return{changed:r.meta.changes}}},
  list_exams:{d:'List exams with format, mock count and question-bank size',p:{},f:env=>overview(env)},
  upsert_exam:{d:'Create an exam or replace its format. exam={id,name,group,plus,minus,note,sections:[{name,q,min,src,type}]}',p:{exam:{type:'object'},active:{type:'boolean'}},f:async(env,a)=>{const e=validExam(a.exam);await saveExam(env,e,a.active===false?0:1);return{saved:e.id}}},
  add_questions:{d:'Add questions. Each: {pool,type:mcq|listen|write|speak,passage,stem,options[],answer(index),explain}. status live or draft (default draft)',p:{questions:{type:'array',items:{type:'object'}},status:{type:'string'}},f:async(env,a)=>({added:await addQuestions(env,(a.questions||[]).slice(0,500),'api',a.status==='live'?'live':'draft')})},
  list_questions:{d:'List questions in a pool, newest first',p:{pool:{type:'string'},status:{type:'string'},offset:{type:'number'}},f:(env,a)=>db(env).all('SELECT id,pool,type,passage,stem,options,answer,explain,status,source FROM questions WHERE pool=COALESCE(?,pool) AND status=COALESCE(?,status) ORDER BY id DESC LIMIT 50 OFFSET ?',a.pool||null,a.status||null,Number(a.offset)||0)},
  set_question_status:{d:'Set questions to live or draft, or delete them',p:{ids:{type:'array',items:{type:'number'}},status:{type:'string'}},f:async(env,a)=>{const ids=JSON.stringify(a.ids||[]);const r=a.status==='delete'?await db(env).run('DELETE FROM questions WHERE id IN (SELECT value FROM json_each(?))',ids):await db(env).run('UPDATE questions SET status=? WHERE id IN (SELECT value FROM json_each(?))',a.status==='live'?'live':'draft',ids);return{changed:r.meta.changes}}}
};
async function mcp(req,env){
  const cfg=await settings(env),token=(req.headers.get('authorization')||'').replace(/^Bearer /,'');
  if(!cfg.mcp_token_hash||!token||!safeEq(await sha(token),cfg.mcp_token_hash))return json({error:'unauthorized'},401);
  if(req.method!=='POST')return new Response(null,{status:405});
  const m=await req.json().catch(()=>null);
  if(!m)return json({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}},400);
  if(m.id===undefined)return new Response(null,{status:202});
  const ok=result=>json({jsonrpc:'2.0',id:m.id,result});
  if(m.method==='initialize')return ok({protocolVersion:m.params?.protocolVersion||'2025-06-18',capabilities:{tools:{}},serverInfo:{name:'mockexam-admin',version:'1.0.0'}});
  if(m.method==='ping')return ok({});
  if(m.method==='tools/list')return ok({tools:Object.entries(ops).map(([name,o])=>({name,description:o.d,inputSchema:{type:'object',properties:o.p}}))});
  if(m.method==='tools/call'){
    const o=Object.hasOwn(ops,m.params?.name)&&ops[m.params.name];
    if(!o)return json({jsonrpc:'2.0',id:m.id,error:{code:-32602,message:'Unknown tool'}});
    try{return ok({content:[{type:'text',text:JSON.stringify(await o.f(env,m.params.arguments||{}))}]})}
    catch(e){return ok({isError:true,content:[{type:'text',text:e.message}]})}
  }
  return json({jsonrpc:'2.0',id:m.id,error:{code:-32601,message:'Method not found'}});
}

async function api(req,env,url){
  const path=url.pathname.slice(5),method=req.method,q=db(env),ip=req.headers.get('cf-connecting-ip')||'local';
  let body={};
  if(method!=='GET'){
    const origin=req.headers.get('origin');
    if((origin&&origin!==url.origin)||!(req.headers.get('content-type')||'').startsWith('application/json'))throw new Fail('Bad request origin',403);
    body=await req.json().catch(()=>({}));
  }
  await ensureSeed(env);
  const user=await currentUser(req,env),cfg=await settings(env);
  if(path==='config')return json({user:pub(user),ads:{client:cfg.adsense_client,home:cfg.ad_slot_home,exam:cfg.ad_slot_exam,result:cfg.ad_slot_result,solutions:cfg.ad_slot_solutions,footer:cfg.ad_slot_footer},freePerMonth:+cfg.free_per_month,freePerWeek:+cfg.free_per_week,price:+cfg.price_inr,pack:+cfg.credits_per_pack});
  if(path==='exams')return json((await overview(env)).filter(e=>e.active));
  if(path==='cert'&&method==='GET'){
    await throttle(env,'cert:'+ip,60,15*60e3);
    const c=await q.one('SELECT code,name,exam,mock_no,right_n,total,pct,issued,detail FROM certs WHERE code=?',String(url.searchParams.get('code')).toUpperCase());
    if(!c)throw new Fail('No certificate has this code',404);
    return json(c);
  }
  if(path==='daily'&&method==='GET')return json(await daily(env,url.searchParams.get('exam')));
  if(method==='POST'&&(path==='register'||path==='login')){
    await throttle(env,path+':'+ip,path==='login'?10:5,15*60e3);
    const email=String(body.email||'').trim().toLowerCase(),pass=String(body.password||'');
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))throw new Fail('Enter a valid email');
    if(path==='register'){
      const name=String(body.name||'').trim().slice(0,60);
      if(!name||pass.length<8||pass.length>200)throw new Fail('Name and a password of 8+ characters are required');
      if(await q.one('SELECT 1 x FROM users WHERE email=?',email))throw new Fail('That email is already registered');
      const salt=rand(16);
      const r=await q.run('INSERT INTO users(email,name,pass,salt,created) VALUES(?,?,?,?,?)',email,name,await pbkdf(env,pass,salt),salt,Date.now());
      return json({ok:true},200,await newSession(env,r.meta.last_row_id));
    }
    await throttle(env,'login-user:'+email,10,15*60e3);
    const u=await q.one('SELECT * FROM users WHERE email=?',email);
    const h=await pbkdf(env,pass,u?u.salt:'00'.repeat(16));
    if(!u||u.blocked||!safeEq(h,u.pass))throw new Fail('Wrong email or password',401);
    return json({ok:true},200,await newSession(env,u.id));
  }
  if(!user)throw new Fail('Please log in',401);
  if(path==='logout'){await q.run('DELETE FROM sessions WHERE user_id=?',user.id);return json({ok:true},200,{'set-cookie':'sid=; Path=/; HttpOnly; Secure; Max-Age=0'})}
  if(path==='daily'){await active(env,user.id);return json({ok:true})}
  if(path==='goal'&&method==='POST'){
    const date=/^\d{4}-\d{2}-\d{2}$/.test(body.date||'')?body.date:'';
    if(!await q.one('SELECT 1 x FROM exams WHERE id=?',String(body.exam)))throw new Fail('Choose an exam');
    await q.run('INSERT INTO prefs(user_id,exam_id,exam_date) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET exam_id=excluded.exam_id,exam_date=excluded.exam_date',user.id,String(body.exam),date);
    return json({ok:true});
  }
  if(path==='password'&&method==='POST'){
    await throttle(env,'pw:'+user.id,5,15*60e3);
    const next=String(body.next||'');
    if(next.length<8||next.length>200)throw new Fail('Use at least 8 characters');
    if(!safeEq(await pbkdf(env,String(body.current||''),user.salt),user.pass))throw new Fail('Current password is wrong');
    const salt=rand(16);
    await q.run('UPDATE users SET pass=?,salt=? WHERE id=?',await pbkdf(env,next,salt),salt,user.id);
    await q.run('DELETE FROM sessions WHERE user_id=?',user.id);
    return json({ok:true},200,await newSession(env,user.id));
  }
  if(path==='me')return json({progress:await progress(env,user),user:pub(user),quota:await quota(env,user,cfg),attempts:await q.all('SELECT id,exam_id,mock_no,score,max,started,submitted FROM attempts WHERE user_id=? ORDER BY id DESC LIMIT 50',user.id)});
  if(path==='admin/claim'&&method==='POST'){
    await throttle(env,'claim:'+ip,5,60*60e3);
    if(await q.one("SELECT 1 x FROM users WHERE role='admin'"))throw new Fail('An admin already exists',403);
    if(!env.SETUP_CODE||!safeEq(String(body.code||''),env.SETUP_CODE))throw new Fail('Wrong setup code',403);
    await q.run("UPDATE users SET role='admin' WHERE id=?",user.id);return json({ok:true});
  }
  if(path==='start'&&method==='POST'){
    const row=await q.one('SELECT data FROM exams WHERE id=? AND active=1',String(body.exam));
    if(!row)throw new Fail('Unknown exam',404);
    const exam=JSON.parse(row.data),no=Math.round(Number(body.mock));
    const open_=await q.one('SELECT id FROM attempts WHERE user_id=? AND exam_id=? AND mock_no=? AND submitted IS NULL',user.id,exam.id,no);
    if(open_)return json({id:open_.id});
    const own=(await livePapers(env))[exam.id];
    if(!(no>=1&&no<=(own?own.length:shape(exam,await poolCounts(env)).mocks)))throw new Fail('That mock is not available yet');
    const p=await buildPaper(env,exam,no),qt=await quota(env,user,cfg);
    let paid=0;
    if(!qt.free){
      const took=await q.run('UPDATE users SET credits=credits-1 WHERE id=? AND credits>0',user.id);
      if(!took.meta.changes)throw new Fail('Free mock limit reached. Buy more to continue.',402);
      paid=1;
    }
    const r=await q.run('INSERT INTO attempts(user_id,exam_id,mock_no,paper,started,paid) VALUES(?,?,?,?,?,?)',user.id,exam.id,no,JSON.stringify(p),Date.now(),paid);
    return json({id:r.meta.last_row_id});
  }
  let m;
  if((m=path.match(/^attempt\/(\d+)$/))){
    const a=await q.one('SELECT * FROM attempts WHERE id=? AND user_id=?',+m[1],user.id);
    if(!a)throw new Fail('Not found',404);
    const p=normal(JSON.parse(a.paper)),items=flat(p);
    if(method==='POST'){
      if(a.submitted)throw new Fail('Already submitted');
      const exam=JSON.parse((await q.one('SELECT data FROM exams WHERE id=?',a.exam_id)).data);
      const ans=Array.isArray(body.answers)?body.answers.slice(0,items.length).map(x=>typeof x==='string'?x.slice(0,6000):Number.isInteger(x)?x:null):[];
      let score=0,max=0,right=0,total=0,tried=0;
      items.forEach((it,i)=>{if(!auto(it))return;total++;max+=exam.plus;if(ans[i]==null||ans[i]==='')return;tried++;const ok=isRight(it,ans[i]);if(ok)right++;score+=ok?exam.plus:it.free?0:-exam.minus;});
      const by={};items.forEach((it,i)=>{if(auto(it)){const x=by[it.section]||=[0,0];x[1]++;if(isRight(it,ans[i]))x[0]++}});
      await q.run('UPDATE attempts SET answers=?,score=?,max=?,submitted=? WHERE id=?',JSON.stringify(ans),Math.round(score*100)/100,max,Date.now(),a.id);
      // A certificate needs a genuine attempt: at least half of the marked questions answered.
      if(total&&tried*2>=total){
        const pct=max?Math.max(0,Math.round(score/max*100)):0;
        await q.run('INSERT OR IGNORE INTO certs(code,attempt_id,name,exam,mock_no,right_n,total,pct,issued,detail) VALUES(?,?,?,?,?,?,?,?,?,?)',rand(6).toUpperCase(),a.id,user.name,exam.name,a.mock_no,right,total,pct,Date.now(),JSON.stringify(Object.entries(by)));
      }
      await active(env,user.id);
      return json({ok:true});
    }
    const cert=await q.one('SELECT code FROM certs WHERE attempt_id=?',a.id);
    const marks=a.submitted?items.map((it,i)=>auto(it)?isRight(it,JSON.parse(a.answers)[i]):null):null;
    return json({id:a.id,name:user.name,time:a.submitted?a.submitted-a.started:null,exam:a.exam_id,mock:a.mock_no,left:Math.max(0,a.started+(p.sections.reduce((t,s)=>t+s.minutes,0)+15)*60e3-Date.now()),submitted:!!a.submitted,score:a.score,max:a.max,cert:cert?.code||null,marks,answers:a.answers?JSON.parse(a.answers):null,paper:a.submitted?p:publicPaper(p)});
  }
  if(path==='order'&&method==='POST'){
    const secret=await open(env,cfg.razorpay_key_secret);
    if(!cfg.razorpay_key_id||!secret)throw new Fail('Online payment is not set up yet. Contact support@dworld.store.');
    await throttle(env,'order:'+user.id,10,60*60e3);
    const amount=Math.round(Number(cfg.price_inr)*100),credits=Number(cfg.credits_per_pack);
    const res=await fetch('https://api.razorpay.com/v1/orders',{method:'POST',headers:{'content-type':'application/json',authorization:'Basic '+btoa(cfg.razorpay_key_id+':'+secret)},body:JSON.stringify({amount,currency:'INR'})});
    if(!res.ok)throw new Fail('Payment provider error',502);
    const o=await res.json();
    await q.run("INSERT INTO payments(order_id,user_id,amount,credits,status,created) VALUES(?,?,?,?,'created',?)",o.id,user.id,amount,credits,Date.now());
    return json({order:o.id,amount,key:cfg.razorpay_key_id,name:user.name,email:user.email});
  }
  if(path==='verify'&&method==='POST'){
    const{razorpay_order_id:o,razorpay_payment_id:p,razorpay_signature:sig}=body;
    const k=await crypto.subtle.importKey('raw',enc.encode(await open(env,cfg.razorpay_key_secret)),{name:'HMAC',hash:'SHA-256'},false,['sign']);
    if(!safeEq(hex(await crypto.subtle.sign('HMAC',k,enc.encode(`${o}|${p}`))),String(sig)))throw new Fail('Payment could not be verified');
    const pay=await q.one("UPDATE payments SET status='paid',payment_id=? WHERE order_id=? AND user_id=? AND status='created' RETURNING credits",p,o,user.id);
    if(pay)await q.run('UPDATE users SET credits=credits+? WHERE id=?',pay.credits,user.id);
    return json({ok:true});
  }
  if(!path.startsWith('admin/'))throw new Fail('Not found',404);
  if(user.role!=='admin')throw new Fail('Admin only',403);
  const sub=path.slice(6);
  if(sub.startsWith('op/')&&method==='POST'){
    const name=sub.slice(3);if(!Object.hasOwn(ops,name))throw new Fail('Not found',404);
    return json(await ops[name].f(env,body));
  }
  if(sub==='stats')return json({users:(await q.one('SELECT COUNT(*) n FROM users')).n,attempts:(await q.one('SELECT COUNT(*) n FROM attempts')).n,questions:(await q.one('SELECT COUNT(*) n FROM questions')).n,drafts:(await q.one("SELECT COUNT(*) n FROM questions WHERE status='draft'")).n,revenue:(await q.one("SELECT COALESCE(SUM(amount),0)/100 n FROM payments WHERE status='paid'")).n});
  if(sub==='settings'){
    if(method==='POST'){
      for(const[k,v]of Object.entries(body)){
        if(!(k in DEFAULTS)||k==='mcp_token_hash')continue;
        if(SECRET.includes(k)){if(v)await setSetting(env,k,await seal(env,String(v).trim()))}
        else await setSetting(env,k,String(v).trim().slice(0,300));
      }
      return json({ok:true});
    }
    const out={...cfg};for(const k of SECRET)out[k]=out[k]?'saved':'';for(const k of Object.keys(out))if(!(k in DEFAULTS))delete out[k];out.mcp_token_hash=out.mcp_token_hash?'set':'';
    return json(out);
  }
  if(sub==='mcp-token'&&method==='POST'){const t='mx_'+rand(24);await setSetting(env,'mcp_token_hash',await sha(t));return json({token:t})}
  if(sub==='users'){
    if(method==='POST'){await q.run('UPDATE users SET credits=MAX(0,credits+?),blocked=CASE WHEN role=\'admin\' THEN 0 ELSE ? END WHERE id=?',Math.round(+body.add||0),body.blocked?1:0,+body.id);return json({ok:true})}
    return json(await q.all('SELECT id,name,email,role,credits,blocked,created,(SELECT COUNT(*) FROM attempts a WHERE a.user_id=users.id) attempts FROM users ORDER BY id DESC LIMIT 200'));
  }
  if(sub==='generate'&&method==='POST')return json(await aiGenerate(env,String(body.exam),String(body.section),Number(body.count)||10));
  if(sub==='generate-part'&&method==='POST')return json(await aiPart(env,Number(body.paper),Number(body.section),Number(body.part)));
  if(sub==='check-format'&&method==='POST')return json(await aiCheckFormat(env,String(body.exam)));
  if(sub==='proposals'){
    if(method==='POST'){
      const p=await q.one('SELECT * FROM proposals WHERE id=?',+body.id);
      if(p&&body.apply)await saveExam(env,validExam(JSON.parse(p.data)));
      await q.run('DELETE FROM proposals WHERE id=?',+body.id);return json({ok:true});
    }
    return json(await q.all('SELECT * FROM proposals ORDER BY id DESC'));
  }
  throw new Fail('Not found',404);
}

const SEC={'x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','x-frame-options':'DENY','strict-transport-security':'max-age=31536000'};
const file=(body,type)=>new Response(body,{headers:{'content-type':type+'; charset=utf-8','cache-control':'public, max-age=300',...SEC}});
const h=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
// Pages that search engines and ad reviewers can read without running the app.
async function page(env,{title,desc,path,body}){
  const cfg=await settings(env),c=cfg.adsense_client;
  return HTML.replace('<!--ads-->',()=>/^ca-pub-\d+$/.test(c)?`<meta name="google-adsense-account" content="${c}"><script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${c}" crossorigin="anonymous"></script>`:'')
    .replace(/<title>.*?<\/title>/,()=>`<title>${h(title)}</title><link rel="canonical" href="https://mockexam.dworld.store${path}">`).replace(/(name="description" content=")[^"]*/,(_,a)=>a+h(desc)).replace('Loading…',()=>body);
}
const activeExams=async env=>(await overview(env)).filter(e=>e.active&&e.mocks);
async function homePage(env){
  const list=await activeExams(env);
  return page(env,{title:'MockExam: full-length mock tests for PTE, IELTS, GRE, NEET, JEE, CAT and SSC',desc:'Timed online mock tests in the current exam format, with step-by-step solutions and a certificate.',path:'/',body:`<h1>Full-length mock tests with worked solutions</h1><ul>${list.map(e=>`<li><a href="/exams/${e.id}">${h(e.name)} mock test</a>: ${e.perMock} questions, ${e.minutes} minutes</li>`).join('')}</ul>`});
}
async function examInfo(env,id){
  const e=(await activeExams(env)).find(x=>x.id===id);if(!e)return null;
  const paper=await buildPaper(env,e,9999,false),qs=paper.sections.flatMap(s=>s.parts[0].questions.filter(q=>q.type==='mcq').slice(0,3).map(q=>({...q,section:s.name}))).slice(0,9);
  const cfg=await settings(env),ad=/^ca-pub-\d+$/.test(cfg.adsense_client)&&cfg.ad_slot_exam?`<div class="ad"><span>Advertisement</span><ins class="adsbygoogle" style="display:block" data-ad-client="${h(cfg.adsense_client)}" data-ad-slot="${h(cfg.ad_slot_exam)}" data-ad-format="auto" data-full-width-responsive="true"></ins><script>(adsbygoogle=window.adsbygoogle||[]).push({})</script></div>`:'';
  return(await page(env,{title:`${e.name} mock test: format, sample questions and solutions`,desc:`Free ${e.name} practice: ${e.perMock} questions in ${e.minutes} minutes, with worked solutions.`,path:'/exams/'+id,body:`<article class="info"><h1>${h(e.name)} mock test</h1><p>${h(e.note)}</p><p><a class="btn" href="/#/exam/${e.id}">Take a ${h(e.name)} mock</a></p><h2>Exam format</h2><table><tr><th>Section</th><th>Questions</th><th>Minutes</th></tr>${e.sections.map(s=>`<tr><td>${h(s.name)}</td><td>${s.q}</td><td>${s.min}</td></tr>`).join('')}</table><p>Each correct answer scores ${e.plus}. ${e.minus?`Each wrong answer loses ${e.minus}.`:'Wrong answers lose no marks.'}</p>${ad}<h2>Sample questions with solutions</h2>${qs.map((q,i)=>`<section class="card"><p class="muted">${h(q.section)}</p>${q.passage?`<div class="passage">${h(q.passage)}</div>`:''}<p class="stem">${i+1}. ${h(q.stem)}</p><ol type="A">${q.options.map(o=>`<li>${h(o)}</li>`).join('')}</ol><details><summary>Show solution</summary><div class="solution"><b>Answer: ${'ABCDE'[q.answer]}. ${h(q.options[q.answer])}</b>\n${h(q.explain)}</div></details></section>`).join('')}</article>`})).replace('<script src="/app.js" defer></script>','').replace('<nav id="nav"></nav>','<nav><a href="/">All exams</a><a class="btn" href="/#/register">Register</a></nav>').replaceAll('href="#/','href="/#/');
}
export default{
  async fetch(req,env){
    const url=new URL(req.url),p=url.pathname;
    try{
      if(url.protocol==='http:'&&url.hostname.endsWith('dworld.store'))return Response.redirect('https://'+url.host+p+url.search,301);
      if(p==='/mcp')return await mcp(req,env);
      if(p.startsWith('/api/'))return await api(req,env,url);
      if(p==='/app.js')return file(APP,'text/javascript');
      if(p==='/style.css')return file(CSS,'text/css');
      if(p==='/robots.txt')return file('User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: https://mockexam.dworld.store/sitemap.xml\n','text/plain');
      if(p==='/sitemap.xml'){await ensureSeed(env);return file(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/',...(await activeExams(env)).map(e=>'/exams/'+e.id)].map(u=>`<url><loc>https://mockexam.dworld.store${u}</loc></url>`).join('')}</urlset>`,'application/xml')}
      const ex=/^\/exams\/([a-z0-9-]+)$/.exec(p);
      if(ex){await ensureSeed(env);const t=await examInfo(env,ex[1]);if(t)return file(t,'text/html')}
      if(p==='/ads.txt'){const id=(await settings(env)).adsense_client.replace(/^ca-/,'');return file(/^pub-\d+$/.test(id)?`google.com, ${id}, DIRECT, f08c47fec0942fa0\n`:'','text/plain')}
      if(p==='/'){await ensureSeed(env);return file(await homePage(env),'text/html')}
      return new Response('Not found',{status:404,headers:SEC});
    }catch(e){
      if(e instanceof Fail)return json({error:e.message},e.status);
      console.error(e.stack||e);return json({error:'Something went wrong'},500);
    }
  },
  async scheduled(_,env,ctx){
    ctx.waitUntil((async()=>{
      await db(env).run('DELETE FROM sessions WHERE expires<?',Date.now());
      await db(env).run('DELETE FROM throttle WHERE until<?',Date.now());
      await autoFill(env);
    })());
  }
};
