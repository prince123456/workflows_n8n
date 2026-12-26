import {Core as C} from '../web/core.js';
let n=0,fail=0;
for(const ex of C.EX) for(const f of [{},...ex.faults]){
 const c=new C.Coach(ex);let ev={},msgs=new Set(),reps=[];
 for(let t=0;t<3*3400;t+=50){const k=(t%3400)/3400,p=C.figure(ex,ex.hold?1:.5-.5*Math.cos(k*2*Math.PI),f);
  // small tracking noise
  p.forEach(o=>{o.x+=(Math.random()-.5)*.006;o.y+=(Math.random()-.5)*.006});
  const o=c.step(p,t+1);if(o.msg)msgs.add(o.msg);o.events.forEach(e=>{if(e.type=='rep')reps.push(e.ok);else ev[e.id]=(ev[e.id]||0)+1})}
 const want=Object.keys(f)[0]||'none',got=Object.keys(ev).join()||'none';
 const ko=want!==got||(!ex.hold&&reps.length!==3)||(ex.hold&&!Object.keys(f).length&&c.held<9000)||reps.some(r=>r!==(want==='none'));if(ko)fail++;n++;console.log(!ko?'PASS':'FAIL',ex.id,'want',want,'got',JSON.stringify(ev),'reps',reps.join(),'held',Math.round(c.held),[...msgs].join('|'))}
console.log(`${n-fail} of ${n} passed`);process.exit(fail?1:0)
