// Watches one repetition as four moments (start, moving, end position, return), so the coach can say exactly which one was missed.
import {seq} from './shared.js';
export class Sequence {
  constructor(id,hold){ this.id=id; this.hold=hold; this.names=seq(id); this.reset(); }
  reset(){ this.at=0; this.top=false; this.wrong={}; this.frames=[]; this.worst=null; this.history=[]; this.lastT=0; this.show=null; this.t0=0; }
  // p: the 33 points, o: what the coach returned, t: ms
  step(p,o,t){
    if (!o.ready) return this.view(t);
    if (this.hold) { this.at=o.bad.length?1:2; this.wrong={}; if (o.bad.length) this.wrong[1]=o.bad[0].tip; return this.view(t); }
    const q=o.q;
    if (this.at===0&&q>.35) { this.at=1; this.top=false; this.cut=false; this.wrong={}; this.peak=0; this.t0=t; this.frames=this.pre?[this.pre]:[]; }
    if (this.at) { this.peak=Math.max(this.peak,q); if (q>=1&&!this.top) { this.top=true; this.at=2; if (this.cut) { this.cut=false; delete this.wrong[2]; } } else if (this.at===2&&q<.82) this.at=3; else if (this.at===1&&q<this.peak-.12) this.at=3; else if (this.at===3&&!this.top&&q>this.peak-.05) this.at=1; }
    for (const e of o.events) if (e.type==='fault') { const b=o.bad.find(b=>b.id===e.id); if (e.id==='short') { this.wrong[2]=e.tip; this.cut=true; this.at=3; } else this.wrong[this.at===3&&this.top?3:this.at]=e.tip||b?.tip; }
    if (t-this.lastT>=66) { this.lastT=t; const f=p.map(k=>[+k.x.toFixed(3),+k.y.toFixed(3),+k.v.toFixed(1)]).flat(), bad=o.ids.flat(); this.pre={t,p:f,bad:[]}; if (this.at&&this.frames.length<90) this.frames.push({t,p:f,bad}); }
    for (const e of o.events) if (e.type==='rep') { const steps=this.states(true), missed=[0,1,2,3].filter(i=>this.wrong[i]), r={ok:e.ok,missed,steps,cut:this.cut}; this.history.push(r); this.show={until:t+1600,steps};
      if (missed.length&&this.frames.length>5&&(!this.worst||this.cut&&!this.worst.cut||missed.length>this.worst.missed.length)) { const t0=this.frames[0].t; this.worst={cut:this.cut,n:this.history.length,missed,names:missed.map(i=>this.names[i]),tips:missed.map(i=>this.wrong[i]),frames:this.frames.map(f=>({...f,t:f.t-t0}))}; }
      this.at=0; this.top=false; this.wrong={}; this.frames=[]; }
    return this.view(t);
  }
  states(end){ return [0,1,2,3].map(i=>this.wrong[i]?'miss':end||i<this.at?'done':i===this.at?'now':'todo'); }
  view(t){ return this.show&&t<this.show.until&&!this.at?this.show.steps:this.states(false); }
  // words for a repetition that missed something
  static line(names,r){ return r.cut?'You missed: '+names[r.missed[0]].toLowerCase():''; }
}
