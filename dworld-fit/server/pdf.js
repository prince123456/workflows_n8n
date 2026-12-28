// Turns the plan book (web/report.js) into a real PDF in the browser. Loaded only when someone asks for the file.
import {jsPDF} from 'jspdf';
let fonts;
const load = async () => fonts ||= Object.fromEntries(await Promise.all(['d','r','b'].map(async f=>{ const b=new Uint8Array(await (await fetch(`/pdf/${f}.ttf`)).arrayBuffer()); let s=''; for (let i=0;i<b.length;i+=8192) s+=String.fromCharCode(...b.subarray(i,i+8192)); return [f,btoa(s)]; })));
export async function makePdf(book) {
  const F=await load(), d=new jsPDF({unit:'pt',format:'a4',compress:true}); for (const f in F) { d.addFileToVFS(f+'.ttf',F[f]); d.addFont(f+'.ttf',f,'normal'); } d.setProperties({title:book.title,creator:'Dworld Fit'});
  book.pages.forEach((p,i)=>{ if (i) d.addPage(); d.setFillColor(p.bg).rect(0,0,596,843,'F');
    for (const o of p.ops) {
      if (o[0]==='r') { d.setFillColor(o[6]); if (o[5]) d.roundedRect(o[1],o[2],o[3],o[4],Math.min(o[5],o[4]/2),Math.min(o[5],o[4]/2),'F'); else d.rect(o[1],o[2],o[3],o[4],'F'); }
      if (o[0]==='t') { d.setFont(o[3],'normal').setFontSize(o[4]).setTextColor(o[5]).text(o[6],o[1],o[2]); }
      if (o[0]==='c') { const [,a,b,r,c,e,s,k]=o, L=Math.hypot(c-a,e-b)||1e-6, an=Math.atan2(e-b,c-a), be=Math.acos(Math.max(-1,Math.min(1,(r-s)/L))), q=(x,y,z,g)=>[x+z*Math.cos(g),y+z*Math.sin(g)], P=[q(a,b,r,an+be),q(c,e,s,an+be),q(c,e,s,an-be),q(a,b,r,an-be)];
        d.setFillColor(k).circle(a,b,r,'F').circle(c,e,s,'F').lines(P.slice(1).map((v,n)=>[v[0]-P[n][0],v[1]-P[n][1]]),P[0][0],P[0][1],[1,1],'F',true); }
    } });
  return d.output('blob');
}
