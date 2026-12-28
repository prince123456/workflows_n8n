// The coach drawn as a person in training clothes: a list of tapered limbs that every platform draws the same way.
// part: [x1,y1,r1, x2,y2,r2, colour]. Colours: 0 skin, 1 top, 2 leggings, 3 shoes, 4 hair, 5-9 the same on the far side.
export const SKIN=['#C98A5E','#7B3FF2','#2A1238','#FFFFFF','#241019','#A56C46','#5A2BC0','#46285A','#D9D2E2','#241019'];
export function parts(p) {
  const at=i=>p[i], mid=(a,b,k=.5)=>({x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k}), out=[], cap=(a,ra,b,rb,c)=>out.push([a.x,a.y,ra,b.x,b.y,rb,c]), ok=(...i)=>i.every(k=>p[k]&&p[k].v>=.35);
  const front=Math.abs(p[11].x-p[12].x)>.08, far=front?0:5;
  const leg=(h,k,a,t,f)=>{ if (!ok(h,k,a)) return; const H=at(h),K=at(k),A=at(a); cap(H,.05,K,.034,2+f); cap(K,.035,mid(K,A,.4),.034,2+f); cap(mid(K,A,.4),.034,A,.02,2+f);
    if (ok(t)) { const T=at(t), dx=T.x-A.x, dy=T.y-A.y, L=Math.hypot(dx,dy)||1; cap({x:A.x-dx/L*.012,y:A.y-dy/L*.012+.004},.02,{x:T.x,y:T.y},.0155,3+f); } };
  const arm=(s,e,w,f)=>{ if (!ok(s,e,w)) return; const S=at(s),E=at(e),W=at(w); cap(S,.031,mid(S,E,.62),.026,1+f); cap(mid(S,E,.55),.022,E,.0195,0+f); cap(E,.0195,W,.014,0+f); const dx=W.x-E.x,dy=W.y-E.y,L=Math.hypot(dx,dy)||1; cap(W,.0155,{x:W.x+dx/L*.028,y:W.y+dy/L*.028},.012,0+f); };
  arm(11,13,15,far); leg(23,25,27,31,far);
  const S=mid(p[11],p[12]), H=mid(p[23],p[24]), HD=ok(7,8)?mid(p[7],p[8]):S, dx=HD.x-S.x, dy=HD.y-S.y, L=Math.hypot(dx,dy)||1, n={x:dx/L,y:dy/L};
  cap({x:S.x-n.x*.01,y:S.y-n.y*.01},.024,{x:HD.x-n.x*.03,y:HD.y-n.y*.03},.021,0);
  if (front) { leg(24,26,28,32,0); const a=p[11],b=p[12],c=p[24],d=p[23], W1=mid(mid(a,d,.62),mid(b,c,.62),.16), W2=mid(mid(b,c,.62),mid(a,d,.62),.16);
    cap(d,.043,c,.043,2); cap(a,.026,b,.026,1); cap(a,.03,W1,.034,1); cap(b,.03,W2,.034,1); cap(W1,.034,d,.037,1); cap(W2,.034,c,.037,1); cap(mid(S,H,.22),.055,mid(S,H,.9),.055,1); cap(d,.037,c,.037,1); arm(12,14,16,0); }
  else { leg(24,26,28,32,0); cap(S,.05,mid(S,H,.45),.053,1); cap(mid(S,H,.45),.053,mid(S,H,.86),.044,1); cap(mid(S,H,.84),.046,H,.05,2); arm(12,14,16,0); }
  // head: face, hair and a small bun, turned the way the nose points
  const nose=ok(0)&&!front?p[0].x-HD.x:0, side=Math.abs(nose)<.004?0:Math.sign(nose), px=-n.y, py=n.x, turn=side*(px*side>0?1:-1), F={x:HD.x+n.x*.004,y:HD.y+n.y*.004};
  cap({x:F.x-n.x*.012,y:F.y-n.y*.012},.034,{x:F.x+n.x*.014,y:F.y+n.y*.014},.038,0);
  if (front) { cap({x:F.x+n.x*.03-px*.018,y:F.y+n.y*.03-py*.018},.028,{x:F.x+n.x*.03+px*.018,y:F.y+n.y*.03+py*.018},.028,4); cap({x:F.x+n.x*.062,y:F.y+n.y*.062},.019,{x:F.x+n.x*.064,y:F.y+n.y*.064},.019,4); }
  else { const b=(k,u)=>({x:F.x-px*turn*k+n.x*u,y:F.y-py*turn*k+n.y*u}); cap(b(.012,.026),.031,b(.022,-.006),.026,4); cap(b(.05,.034),.018,b(.052,.03),.018,4); }
  return out;
}
