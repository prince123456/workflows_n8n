// The person's plan as a small book of A4 pages: lists of shapes and words. The website shows them as slides and
// saves them as a PDF; the phone apps draw the same pages. Units are points, y goes down, text is placed on its baseline.
import * as R from './shared.js';
import {Core} from './core.js';
import {parts,SKIN} from './figure.js';
import {W} from './metrics.js';
export const SIZE=[595,842];
const PLUM='#2A1238', GOLD='#FFB21A', PINK='#F7A8C4', SKY='#BFE6FF', SOFT='#6B5578', PALE='#F4F1F8', LINE='#DCD3E4', WHITE='#FFFFFF', GREEN='#0E8A50';
const wide=(s,f,z)=>{let n=0;for(const c of String(s)){const i=c.charCodeAt(0)-32;n+=i>=0&&i<95?W[f][i]:c==='×'?600:560}return n*z/1000};
const wrap=(s,f,z,w)=>{const out=[];for(const para of String(s).split('\n')){let l='';for(const x of para.split(' ')){const t=l?l+' '+x:x;if(l&&wide(t,f,z)>w){out.push(l);l=x}else l=t}out.push(l)}return out};
const names=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'], nice=d=>+d.slice(8)+' '+['January','February','March','April','May','June','July','August','September','October','November','December'][+d.slice(5,7)-1]+' '+d.slice(0,4);
class Page {
  constructor(bg){ this.bg=bg; this.ops=[]; }
  rect(x,y,w,h,c,r=0){ this.ops.push(['r',x,y,w,h,r,c]); return this; }
  text(s,x,y,f,z,c=PLUM,a='l'){ this.ops.push(['t',a==='c'?x-wide(s,f,z)/2:a==='r'?x-wide(s,f,z):x,y,f,z,c,String(s)]); return this; }
  // returns the baseline below the last line
  para(s,x,y,w,f,z,c=PLUM,lead=1.42){ for(const l of wrap(s,f,z,w)){this.text(l,x,y,f,z,c);y+=z*lead} return y; }
  figure(id,x,y,w,h){ const e=Core.EX.find(e=>e.id===id),P=parts(Core.figure(e,e.hold?1:.85));let a=9,b=-9,c=9,d=-9;for(const[p,q,r,s,t,u]of P){a=Math.min(a,p-r,s-u);b=Math.max(b,p+r,s+u);c=Math.min(c,q-r,t-u);d=Math.max(d,q+r,t+u)}
    const z=Math.min(w/(b-a),h/(d-c)),ox=x+w/2-(a+b)/2*z,oy=y+h-d*z;for(const[p,q,r,s,t,u,k]of P)this.ops.push(['c',ox+p*z,oy+q*z,r*z,ox+s*z,oy+t*z,u*z,SKIN[k]]);return this; }
}
const GOAL={fatloss:'Lose weight',strength:'Get stronger',yoga:'Yoga and flexibility',fit:'Feel fit'};
export function report(S,name,today) {
  const p=S.profile, log=S.log||[], b=R.bodyFacts(p), g=R.goalPlan(p), n=R.needs(p), nums=n.plan&&!S.hide, body=b&&b.adult&&!S.hide, pages=[], day=R.dayNumber(log,today);
  const week=[...Array(7)].map((_,i)=>{const d=R.shift(today,i);return {d,s:R.session(p,d,log)}}), first=week.find(w=>w.s), M=50, CW=SIZE[0]-2*M;
  const add=(bg,title,sub)=>{const q=new Page(bg);pages.push(q);if(title){q.y=q.para(title,M,86,CW,'d',30,PLUM,1.05);if(sub)q.y=q.para(sub,M,q.y+2,CW,'r',12.5,SOFT);q.y+=14}return q};
  // 1 cover
  { const q=add(GOLD); q.text('Dworld Fit',M,62,'b',14); const y=q.para(name?name+"'s plan":'My plan',M,128,CW,'d',52,PLUM,1.02);
    q.para(g.ok?`${g.lose?'Lose':'Gain'} ${g.diff} kg, one good session at a time`:GOAL[p.goal]||'Feel fit',M,y-10,CW*.72,'r',19,PLUM,1.3); q.figure(first?first.s.items[0][0]:'warrior',170,270,390,430);
    q.text(`Starts ${nice(p.start||today)}`,M,776,'b',13).text(`${p.days.length} days a week, about ${p.minutes||20} minutes`,M,795,'r',13); }
  // 2 body numbers
  { const q=add(WHITE,body?'Where you are now':'Your goal'); let y=q.y;
    if (body) { const box=(x,l,v,u)=>{q.rect(x,y,153,92,PALE,16).text(l,x+16,y+26,'r',12,SOFT).text(v,x+16,y+66,'d',30);if(u)q.text(u,x+20+wide(v,'d',30),y+66,'r',13,SOFT)}; box(M,'Height',String(b.cm),'cm');box(M+171,'Weight',String(b.kg),'kg');box(M+342,'BMI',b.bmi.toFixed(1),''); y+=128;
      q.text('Your BMI',M,y,'b',14);y+=16;const lo=15,hi=33,X=v=>M+(Math.max(lo,Math.min(hi,v))-lo)/(hi-lo)*CW;[[15,18.5,SKY],[18.5,23,'#9BE3BD'],[23,25,'#FFE08A'],[25,33,'#FFB9A6']].forEach(([a,c,k])=>q.rect(X(a),y,X(c)-X(a)-2,22,k,4));
      q.rect(X(b.bmi)-2,y-7,4,36,PLUM,2);[18.5,23,25].forEach(v=>q.text(String(v),X(v),y+42,'r',11,SOFT,'c'));q.text('Healthy',(X(18.5)+X(23))/2,y+15,'b',11,PLUM,'c');y+=68;
      y=q.para(`${b.band==='Healthy range'?'You are in the healthy range.':b.band==='Underweight'?'You are under the healthy range.':'You are above the healthy range.'} For your height, a healthy weight is about ${b.low} to ${b.high} kg. These bands are the ones doctors in India use, where 23 and above is over the healthy range. BMI does not see muscle, so treat it as a guide and not a verdict.`,M,y,CW,'r',12.5)+12; }
    q.rect(M,y,CW,g.ok&&body?150:112,GOLD,20); const gy=y;
    if (g.ok&&body) { q.text('Your target',M+22,gy+32,'b',13).text(`${g.kg} kg`,M+22,gy+82,'d',44);q.para(`${g.diff} kg ${g.lose?'to lose':'to gain'}, at about ${g.weekly} kg a week. That is roughly ${g.weeks} week${g.weeks>1?'s':''}, around ${nice(R.shift(today,g.weeks*7))}. Weight moves up and down from day to day, so look at the monthly trend.`,M+22,gy+106,CW-44,'r',12); y+=174; }
    else { q.text('Your focus',M+22,gy+32,'b',13);q.para((!S.hide&&R.WHYGOAL[g.why])||'Train on your planned days, keep your form clean, and let strength and energy be the measure.',M+22,gy+54,CW-44,'r',13); y+=136; }
    if (nums) { const h=(CW-16)/2;q.rect(M,y,h,84,PALE,16).text('Food each day',M+16,y+26,'r',12,SOFT).text(`${n.k}`,M+16,y+62,'d',28).text('kcal',M+22+wide(String(n.k),'d',28),y+62,'r',13,SOFT);q.rect(M+h+16,y,h,84,PALE,16).text('Protein each day',M+h+32,y+26,'r',12,SOFT).text(`${n.p}`,M+h+32,y+62,'d',28).text('grams',M+h+38+wide(String(n.p),'d',28),y+62,'r',13,SOFT); }
    q.para('General guidance from the numbers you entered, not medical advice. Check with a doctor first if you are pregnant, have a condition or take regular medicine.',M,790,CW,'r',10,SOFT); }
  // 3 the week
  { const q=add(WHITE,'Your training week',p.goal==='strength'?'Built for strength: hard sets, clean form and rest days to grow.':p.goal==='fatloss'?'Built to burn more: big moves, short rests and enough food to keep your energy.':p.goal==='yoga'?'Built for balance and length: steady holds with calm breathing.':'Built for all-round fitness: strength, movement and flexibility.');let y=q.y;
    for(const {d,s} of week){const h=s?76:40;q.rect(M,y,CW,h,s?PALE:WHITE,14);if(!s)q.rect(M,y+h-1,CW,1,LINE);q.text(names[R.weekday(d)],M+16,y+25,'b',14).text(d.slice(8)*1+' '+nice(d).split(' ')[1].slice(0,3),M+16,y+(s?43:0),'r',s?11:.1,SOFT);if(s){q.text(s.name,M+130,y+25,'b',14).text(`${s.minutes} min`,M+CW-16,y+25,'r',12,SOFT,'r');q.para(s.items.map(([id])=>R.move(id).name).join(', ')+`. ${s.rounds} set${s.rounds>1?'s':''} of each.`,M+130,y+45,CW-150,'r',11.5,SOFT,1.35)}else q.text('Rest. Walk, stretch or breathe.',M+130,y+25,'r',12.5,SOFT);y+=h+8} }
  // 4 the next session, with steps
  if (first) { const s=first.s, per=s.items.length===5?5:4, T=per===5?116:140; for(let k=0;k<s.items.length;k+=per){const q=add(WHITE,k?`Day ${day}, continued`:`Day ${day}: ${s.name}`,k?'':`${names[R.weekday(first.d)]}. ${s.rounds} sets of each exercise. Open the app, start the camera, and it counts and corrects every one.`);let y=q.y;
      s.items.slice(k,k+per).forEach(([id,goal])=>{const m=R.move(id),e=Core.EX.find(e=>e.id===id),c={Yoga:PINK,Core:'#FFC2B0',Cardio:SKY}[m.group]||GOLD;q.rect(M,y,128,T,c,16).figure(id,M+10,y+8,108,T-16);q.text(m.name,M+146,y+20,'b',15).text(`${s.rounds} × ${goal}${m.hold?' seconds':''}`,M+CW,y+20,'b',16,PLUM,'r');let z=y+40;e.steps.forEach((t,i)=>{q.text(String(i+1),M+146,z,'b',11.5,SOFT);z=q.para(t,M+162,z,CW-162,'r',11.5,PLUM,1.35)});q.para('Coach watches: '+e.checks.map(c=>c.label.toLowerCase()).join(', ')+'.',M+146,z+3,CW-146,'r',10.5,SOFT,1.3);y+=T+13})} }
  // 5 food for the week
  for(const [k,end] of [[0,3],[3,5],[5,7]]){const q=add(WHITE,k?'Your food, continued':'Your food this week',k?'':nums?`About ${n.k} kcal and ${n.p} g protein a day, from meals you can cook at home.`:'Simple balanced meals. Eat until you are comfortably full.');let y=q.y;
    for(let i=k;i<end;i++){const d=R.shift(today,i),L=R.meals(p,d,S.swaps||{}).filter(m=>m.food);q.text(names[R.weekday(d)],M,y+12,'b',14);if(nums)q.text(`${L.reduce((a,m)=>a+m.k,0)} kcal, ${L.reduce((a,m)=>a+m.p,0)} g protein`,M+CW,y+12,'r',11.5,SOFT,'r');y+=30;
      for(const m of L){q.text(m.label,M,y,'r',11.5,SOFT);const amount=m.x===1?m.food.serving:`${m.x} portions, each ${m.food.serving}`;const yy=q.para(m.food.name,M+92,y,nums?CW-250:CW-92,'b',11.5,PLUM,1.3);q.text(nums?`${m.k} kcal`:'',M+CW,y,'r',11.5,SOFT,'r');y=q.para(amount,M+92,yy,CW-150,'r',10.5,SOFT,1.3)+5}
      q.rect(M,y-4,CW,1,LINE);y+=10}
    if(k===5)q.para('Amounts are estimates for normal home portions. If you have an allergy, always check labels and ingredients yourself.',M,790,CW,'r',10,SOFT)}
  // 6 how it adapts
  { const q=add(PINK,'How your plan grows with you');let y=q.y+6;for(const [h,t] of [['Every repetition is watched','The camera follows four moments in each repetition. Miss one and you see which, and how to fix it.'],['Clean sets earn more','Two good sessions in a row and your next target goes up a little. Messy form brings it down, so you learn it right.'],['Missed a day?','You get a reminder and a shorter session. One missed day never means starting again.'],['Rest is part of it','Muscles grow on rest days. Sleep seven to nine hours when you can.'],['Stop if it hurts','Stop for pain, dizziness or chest discomfort. For chest pain or trouble breathing, get medical help at once. In India, call 112.']]){q.text(h,M,y,'b',15);y=q.para(t,M,y+20,CW*.86,'r',13)+18}
    q.figure('tree',400,560,160,230).text('fit.dworld.store',M,795,'b',14); }
  return {size:SIZE, title:(name?name+' - ':'')+'Dworld Fit plan', pages:pages.map(q=>({bg:q.bg,ops:q.ops.map(o=>o.map(v=>typeof v==='number'?Math.round(v*100)/100:v))}))};
}
