// {from,q}: the part that has to move and where it should go
export function pointer(ids,fix,p,key=''){const d=(i,q)=>Math.hypot(p[i].x-q.x,p[i].y-q.y),line=(from,q)=>Math.hypot(from.x-q.x,from.y-q.y)>.03?{from,q}:null,near=(a,q)=>p[[...a].sort((x,y)=>d(x,q)-d(y,q))[0]];
  if(ids.join()==='11,12,23,24')return line({x:(p[11].x+p[12].x)/2,y:(p[11].y+p[12].y)/2},fix[1]);
  if(key==='press.even')return line(fix[0],fix[1]);if(key==='dog.hips')return line(near([23,24],fix[1]),fix[1]);if(key==='goddess.arms')return line(near([15,16],fix[0]),fix[0]);
  const fixed=ids.filter(i=>fix.some(q=>d(i,q)<.012)),free=ids.filter(i=>!fixed.includes(i)),turn=fixed[0];let best=null;
  for(const q of fix){if(ids.some(i=>d(i,q)<.012))continue;const cost=i=>turn==null?d(i,q):Math.abs(d(turn,p[i])-d(turn,q))+d(i,q)*.2,i=[...free].sort((x,y)=>cost(x)-cost(y))[0];if(i!=null&&(!best||d(i,q)>best.d))best={i,q,d:d(i,q)}}return best?line(p[best.i],best.q):null}
