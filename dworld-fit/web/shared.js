// Rules shared by the web app and the server: exercises, plans, food, streaks, points, challenges.
// The phone apps follow the same rules. Days are 'YYYY-MM-DD' in the person's own time zone.

// id: [name, group, level 1-3, equipment, muscles, sets, goal (reps or seconds), hold, joints it loads, Sanskrit name]
export const MOVES = {
  squat:['Squat','Legs',1,'','Thighs, glutes, core',3,10,0,'knee'],
  lunge:['Lunge','Legs',1,'','Thighs, glutes, balance',3,8,0,'knee'],
  deadlift:['Romanian deadlift','Legs',2,'dumbbell','Hamstrings, glutes, lower back',3,10,0,'back'],
  bridge:['Glute bridge','Legs',1,'','Glutes, hamstrings',3,12,0,''],
  wallsit:['Wall sit','Legs',1,'','Thighs, glutes',3,30,1,'knee'],
  pushup:['Push-up','Upper body',2,'','Chest, triceps, shoulders',3,8,0,'shoulder wrist'],
  curl:['Bicep curl','Upper body',1,'dumbbell','Biceps, forearms',3,12,0,''],
  press:['Shoulder press','Upper body',1,'dumbbell','Shoulders, triceps',3,10,0,'shoulder'],
  row:['Bent-over row','Upper body',2,'dumbbell','Upper back, lats, biceps',3,10,0,'back'],
  lateral:['Lateral raise','Upper body',1,'dumbbell','Side shoulders',3,12,0,'shoulder'],
  frontraise:['Front raise','Upper body',1,'dumbbell','Front shoulders',3,12,0,'shoulder'],
  triceps:['Triceps extension','Upper body',1,'dumbbell','Triceps',3,12,0,'shoulder'],
  plank:['Plank','Core',1,'','Core, shoulders, glutes',3,30,1,'shoulder'],
  situp:['Sit-up','Core',1,'','Stomach, hip flexors',3,12,0,'back'],
  legraise:['Leg raise','Core',2,'','Lower stomach, hip flexors',3,10,0,'back'],
  jack:['Jumping jack','Cardio',1,'','Whole body, heart and lungs',3,20,0,'knee shoulder'],
  kneeraise:['High knees','Cardio',1,'','Hip flexors, core, heart and lungs',3,20,0,'knee'],
  mountain:['Mountain reach','Yoga',1,'','Posture, shoulders, breath',2,30,1,'shoulder','Tadasana'],
  chair:['Chair pose','Yoga',1,'','Thighs, back, shoulders',2,25,1,'knee shoulder','Utkatasana'],
  warrior:['Warrior 2','Yoga',1,'','Thighs, hips, shoulders',2,30,1,'knee','Virabhadrasana II'],
  triangle:['Triangle pose','Yoga',2,'','Hamstrings, side body, hips',2,30,1,'','Trikonasana'],
  goddess:['Goddess pose','Yoga',2,'','Inner thighs, hips, shoulders',2,25,1,'knee','Utkata Konasana'],
  tree:['Tree pose','Yoga',1,'','Balance, ankles, core',2,30,1,'','Vrikshasana'],
  dog:['Downward dog','Yoga',1,'','Hamstrings, calves, shoulders',2,30,1,'wrist shoulder','Adho Mukha Svanasana'],
  cobra:['Cobra pose','Yoga',1,'','Upper back, chest',2,20,1,'back wrist','Bhujangasana'],
  boat:['Boat pose','Yoga',2,'','Core, hip flexors',2,20,1,'back','Navasana'],
  setu:['Bridge hold','Yoga',1,'','Glutes, back, chest',2,30,1,'','Setu Bandhasana']
};
export const move = id => { const m = Object.hasOwn(MOVES,id)?MOVES[id]:null; return m && {id, name:m[0], group:m[1], level:m[2], gear:m[3], muscles:m[4], sets:m[5], goal:m[6], hold:!!m[7], loads:m[8].split(' ').filter(Boolean), sans:m[9]||''}; };

// the four moments of one repetition, in order. Holds use HOLD_STEPS.
export const SEQ = {
  squat:'Stand tall|Sit your hips back|Thighs level|Drive back up', lunge:'Long split stance|Lower straight down|Back knee near the floor|Push back up',
  deadlift:'Stand tall|Push your hips back|Full hinge|Squeeze and stand', bridge:'Hips down|Lift your hips|Hips in line|Lower slowly',
  pushup:'Arms straight|Lower your chest|Elbows at 90 degrees|Push back up', curl:'Arms long|Curl up|Weight at your shoulder|Lower slowly',
  press:'Hands at your shoulders|Press up|Arms straight|Lower slowly', row:'Arms long|Pull your elbows back|Hands at your ribs|Lower slowly',
  lateral:'Arms down|Lift to the sides|Hands at shoulder height|Lower slowly', frontraise:'Arms down|Lift forward|Hands at shoulder height|Lower slowly',
  triceps:'Arms straight up|Lower behind your head|Elbows fully bent|Straighten your arms', situp:'Lie back|Curl up|Chest near your knees|Roll down slowly',
  legraise:'Legs down|Lift both legs|Feet to the ceiling|Lower slowly', jack:'Feet together|Jump wide|Hands above your head|Jump back in', kneeraise:'Stand tall|Drive one knee up|Knee at hip height|Foot down'
};
export const seq = id => SEQ[id]?SEQ[id].split('|'):['Get into the pose','Fix your line','Hold steady','Breathe'];

export const FLOWS = [
  {id:'morning', name:'Morning wake-up', text:'Open your back and shoulders before the day starts', items:[['mountain',30],['chair',20],['dog',30],['cobra',20],['mountain',30]], rounds:1},
  {id:'hips', name:'Open hips', text:'For people who sit all day', items:[['goddess',25],['warrior',30],['triangle',30],['setu',30]], rounds:1},
  {id:'balance', name:'Balance and focus', text:'Slow standing holds, eyes on one point', items:[['mountain',30],['tree',30],['warrior',30],['tree',30]], rounds:1, pro:true},
  {id:'power', name:'Power yoga', text:'Strong holds that raise your heart rate', items:[['chair',30],['warrior',40],['goddess',30],['boat',25],['dog',40]], rounds:2, pro:true},
  {id:'backcare', name:'Gentle back care', text:'Easy strength for a tired back', items:[['mountain',30],['setu',30],['dog',25],['setu',30]], rounds:1, pro:true}
];

// ---- days ----
export const dayOf = (d=new Date()) => [d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
export const shift = (day,n) => { const d=new Date(day+'T12:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); };
export const weekday = day => new Date(day+'T12:00:00Z').getUTCDay();
export const gap = (a,b) => Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/864e5);

// ---- workout plan ----
const DAYSETS = {1:[3],2:[2,5],3:[1,3,5],4:[1,2,4,5],5:[1,2,3,5,6],6:[1,2,3,4,5,6]};
export const daysFor = n => DAYSETS[Math.max(1,Math.min(6,n))];
const FOCUS = {
  strength:[['Full body','squat pushup row bridge plank'],['Upper body','press row curl pushup triceps plank'],['Legs and core','squat deadlift lunge wallsit situp']],
  fatloss:[['Full body burn','jack squat pushup kneeraise plank'],['Cardio and core','jack kneeraise situp lunge plank'],['Legs that work','squat lunge jack bridge wallsit']],
  yoga:[['Standing flow','mountain chair warrior triangle tree'],['Strong flow','chair goddess warrior boat dog'],['Back and hips','mountain cobra dog setu triangle']],
  fit:[['Full body','squat pushup bridge jack plank'],['Yoga reset','mountain warrior triangle dog setu'],['Core and cardio','jack situp kneeraise plank bridge']]
};
const SPARE = {Legs:['bridge','squat','setu'],'Upper body':['curl','pushup','lateral','setu'],Core:['plank','setu','bridge','situp'],Cardio:['kneeraise','bridge','setu'],Yoga:['mountain','tree','triangle','setu']};
export const allowed = (id,p) => { const m=move(id); return m.loads.every(l=>!(p.care||[]).includes(l)) && (!m.gear||p.gear==='dumbbell') && m.level<=(p.level||1)+1; };
// Next target for an exercise, from how the last sets went: clean sets go up, messy sets come down.
export function target(id,p,log) {
  const m=move(id), scale={1:.8,2:1,3:1.3}[p.level||1]; let goal=Math.round(m.goal*scale), last=(log||[]).filter(r=>r.ex===id).slice(-3), why='';
  if (last.length) { goal=last[last.length-1].goal||goal; const s=last.reduce((a,r)=>a+r.score,0)/last.length, step=m.hold?5:2;
    if (last.length>=2&&s>=85) { goal+=step; why='up'; } else if (s<60) { goal-=step; why='down'; } }
  const lo=m.hold?10:5, hi=m.hold?90:25; return {goal:Math.max(lo,Math.min(hi,goal)), why};
}
export function session(p,day,log) {
  const days=p.days?.length?p.days:daysFor(3), wd=weekday(day), i=days.indexOf(wd); if (i<0) return null;
  const list=FOCUS[p.goal]||FOCUS.fit, week=Math.floor(gap('2026-01-04',day)/7), [name,ids]=list[(i+week*(days.length%list.length||0))%list.length];
  const used=[]; for (const id of ids.split(' ')) { const L=[id,...SPARE[move(id).group],'bridge','setu','mountain','tree','triangle'].filter(x=>!used.includes(x)&&allowed(x,p)), twin={bridge:'setu',setu:'bridge'}, pick=L.find(x=>!used.includes(twin[x]))||L[0]; if (pick) used.push(pick); }
  if (p.minutes>=30) used.push(...['curl','tree','triangle','warrior','bridge','mountain'].filter(x=>!used.includes(x)&&allowed(x,p)).slice(0,2));
  const items=used.slice(0,p.minutes<=12?4:7).map(id=>{const t=target(id,p,log);return [id,t.goal,t.why]}), rounds=Math.max(1,Math.min((p.level||1)>1?4:3,Math.round((p.minutes||20)/minutes(items,1))));
  return {id:'day-'+day, day, name, items, rounds, sets:true, minutes:minutes(items,rounds)};
}
// the order to train in: all sets of one exercise and then the next, or round by round for yoga flows
export const queue = s => s.sets ? s.items.flatMap(([id,g])=>Array.from({length:s.rounds},(_,i)=>[id,g,i+1,s.rounds])) : Array.from({length:s.rounds},(_,i)=>s.items.map(([id,g])=>[id,g,i+1,s.rounds])).flat();
export const dayNumber = (log,today) => new Set(log.map(r=>r.day).filter(d=>d<today)).size+1;
export const minutes = (items,rounds) => Math.max(3,Math.round(rounds*items.reduce((a,[id,n])=>a+(move(id).hold?n+8:n*3)+25,0)/60));
export const shorter = s => ({...s, id:s.id+'-short', name:s.name+', short', items:s.items.slice(0,3), rounds:1, minutes:minutes(s.items.slice(0,3),1)});

// ---- scores, points, streaks ----
export const score = r => { const t=Math.max(1,r.total); return Math.max(0,Math.min(100,Math.round(r.good/t*100))); };
export const DAY_CAP = 300;
export function points(r) { const g=Math.max(0,Math.min(r.good,r.hold?300:100)); return Math.round(r.hold?g/3:g)+(r.score>=85&&g>=(r.hold?15:5)?10:0); }
// Rest days never break a streak. A missed planned day does, unless a streak saver was used on it.
export function streak(active,plan,today,saved=[]) {
  const on=new Set(active), ok=new Set(saved), first=[...on].sort()[0]; let n=0, d=today; if (!first) return 0;
  if (!on.has(d)) d=shift(d,-1);
  for (; d>=first; d=shift(d,-1)) { if (on.has(d)) n++; else if (plan.includes(weekday(d))&&!ok.has(d)) break; }
  return n;
}
// Most recent planned day that was missed, looking back a few days, or null
export function missed(active,plan,today,start,saved=[]) {
  for (let i=1;i<=4;i++) { const d=shift(today,-i); if (d<start||active.includes(d)) return null; if (plan.includes(weekday(d))) return saved.includes(d)?null:d; } return null;
}
export const level = p => { let n=1, need=150, at=0; while (p>=at+need) { at+=need; n++; need=Math.round(need*1.25); } return {n, into:p-at, need}; };

export const CHALLENGES = [
  {id:'show3', name:'Show up three times', text:'Train on 3 different days in one week', kind:'days', target:3, days:7, reward:60, unit:'days'},
  {id:'squat100', name:'100 clean squats', text:'Only squats with good form count', kind:'reps', ex:'squat', target:100, days:7, reward:80, unit:'squats'},
  {id:'plank5', name:'Five plank minutes', text:'Add up 5 minutes of steady planks', kind:'hold', ex:'plank', target:300, days:14, reward:100, unit:'seconds'},
  {id:'yoga10', name:'Ten days of yoga', text:'Hold any yoga pose on 10 different days', kind:'groupdays', group:'Yoga', target:10, days:21, reward:150, unit:'days'},
  {id:'clean15', name:'Form first', text:'Finish 15 sets with a form score of 90 or more', kind:'clean', target:15, days:14, reward:120, unit:'sets'},
  {id:'month16', name:'Sixteen-day month', text:'Train on 16 days out of 30, with time to rest', kind:'days', target:16, days:30, reward:300, unit:'days'}
];
export function progress(c,rows,start,today) {
  const end=shift(start,c.days-1), R=rows.filter(r=>r.day>=start&&r.day<=end), uniq=a=>new Set(a.map(r=>r.day)).size; let n=0;
  if (c.kind==='days') n=uniq(R); if (c.kind==='groupdays') n=uniq(R.filter(r=>move(r.ex)?.group===c.group));
  if (c.kind==='reps'||c.kind==='hold') n=R.filter(r=>r.ex===c.ex).reduce((a,r)=>a+r.good,0);
  if (c.kind==='clean') n=R.filter(r=>r.score>=90&&r.good>=(r.hold?10:5)).length;
  return {n:Math.min(n,c.target), done:n>=c.target, over:n<c.target&&today>end, left:Math.max(0,gap(today,end)+1), end};
}
// training days in total, bonus points for reaching them
export const MILESTONES = [[1,20],[3,40],[7,80],[14,150],[30,300],[60,500],[90,800]];
export const REWARDS = [
  {id:'saver', name:'Streak saver', text:'Covers one planned day you missed', cost:200},
  {id:'pro3', name:'3 days of Pro', text:'Everything unlocked. Once every 30 days', cost:600}
];
export function badges(rows,best) {
  const sum=f=>rows.filter(f).reduce((a,r)=>a+r.good,0), days=f=>new Set(rows.filter(f).map(r=>r.day)).size;
  return [['First set','Finish one set',rows.length>0],['Clean set','Score 100% on 8 or more reps',rows.some(r=>!r.hold&&r.good>=8&&r.score===100)],['Seven-day streak','Keep your plan going for 7 training days',best>=7],
    ['500 good reps','Only good form counts',sum(r=>!r.hold)>=500],['Ten steady minutes','Hold poses for 10 minutes in total',sum(r=>r.hold)>=600],['Yogi','Practise yoga on 5 days',days(r=>move(r.ex)?.group==='Yoga')>=5],
    ['All-rounder','Try 12 different exercises',new Set(rows.map(r=>r.ex)).size>=12],['30-day streak','Keep your plan going for 30 training days',best>=30]];
}

// ---- food ----
// [id, name, serving, kcal, protein g, slots b/l/s/d, diets v(egan) e(gg) d(airy) n(on-veg), contains, jain-friendly]
const F = `poha|Vegetable poha with peanuts|1 bowl, 200 g|270|7|b|v|nuts|0
upma|Rava upma with vegetables|1 bowl, 200 g|250|7|b|v|gluten|0
idli|Idli with sambar|3 idli and 1 bowl|290|11|b|v||0
moongchilla|Moong dal chilla with mint chutney|2 pieces|280|16|b|v||0
besanchilla|Besan chilla with curd|2 pieces and 100 g|310|16|b|d|milk|0
dosa|Plain dosa with sambar|1 large and 1 bowl|300|9|b|v||0
oatsmilk|Oats with milk, banana and almonds|1 bowl|360|14|b|d|milk nuts gluten|0
oatssoy|Oats with soy milk and seeds|1 bowl|320|14|b|v|soy gluten|1
paneerparatha|Paneer paratha with curd|1 and 100 g|370|16|b|d|milk gluten|1
eggtoast|Two-egg omelette with toast|2 eggs, 2 slices|340|19|b|e|egg gluten|0
eggbhurji|Egg bhurji with one roti|2 eggs, 1 roti|320|17|b|e|egg gluten|0
sprouts|Sprouted moong bowl with lemon|1 bowl, 180 g|190|13|bs|v||0
curdfruit|Curd with fruit and seeds|200 g and 1 fruit|230|10|bs|d|milk|1
dalrice|Dal, rice and sabzi|1 bowl each|480|16|ld|v||0
rajmarice|Rajma with rice and salad|1 bowl each|510|18|ld|v||0
choleroti|Chole with two rotis and salad|1 bowl, 2 rotis|490|18|ld|v|gluten|0
paneerroti|Paneer bhurji with two rotis|120 g, 2 rotis|520|28|ld|d|milk gluten|0
palakpaneer|Palak paneer with two rotis|1 bowl, 2 rotis|490|24|ld|d|milk gluten|0
soyacurry|Soya chunk curry with rice|1 bowl each|470|28|ld|v|soy|0
tofustir|Tofu and vegetable stir-fry with rice|150 g, 1 bowl|440|22|ld|v|soy|0
khichdi|Moong dal khichdi with curd|1.5 bowls, 100 g|430|18|ld|d|milk|0
jainmoong|Moong dal, two rotis and tindora sabzi|1 bowl each|460|19|ld|v|gluten|1
jainpaneer|Paneer tomato sabzi with two rotis|1 bowl, 2 rotis|500|24|ld|d|milk gluten|1
jaintuver|Tuver dal, rice and cabbage sabzi|1 bowl each|460|16|ld|v||1
jainkhichdi|Plain moong khichdi with ghee|1.5 bowls|430|15|ld|d|milk|1
bajraroti|Bajra roti with moong dal and greens|2 rotis, 1 bowl|450|18|ld|v||0
curdrice|Curd rice with cucumber|1.5 bowls|380|12|ld|d|milk|1
eggcurry|Egg curry with two rotis|2 eggs, 2 rotis|480|22|ld|e|egg gluten|0
eggrice|Egg and vegetable fried rice|1.5 bowls|460|17|ld|e|egg|0
chickenroti|Chicken curry with two rotis and salad|150 g, 2 rotis|520|38|ld|n|gluten|0
chickenrice|Grilled chicken, rice and vegetables|150 g, 1 bowl|500|42|ld|n||0
fishrice|Fish curry with rice|150 g, 1 bowl|480|33|ld|n|fish|0
fishgrill|Grilled fish with vegetables and roti|150 g, 1 roti|390|35|ld|n|fish gluten|0
chickensalad|Chicken and chana salad|1 large bowl|410|38|ld|n||0
chana|Roasted chana|1 handful, 40 g|150|8|s|v||1
makhana|Roasted makhana|1 bowl, 30 g|115|3|s|v||1
peanuts|Peanuts with lemon and cucumber|30 g|180|8|s|v|nuts|0
buttermilk|Chaas and one fruit|1 glass, 1 fruit|130|4|s|d|milk|1
milk|Glass of milk with dates|250 ml, 2 dates|210|8|s|d|milk|1
paneercube|Paneer cubes with pepper|70 g|190|13|s|d|milk|1
boiledeggs|Two boiled eggs|2 eggs|155|13|s|e|egg|0
fruitnuts|One fruit and ten almonds|1 fruit, 12 g|160|3|s|v|nuts|1
tofucube|Pan-tossed tofu cubes|100 g|140|14|s|v|soy|1
fruitseeds|One fruit with pumpkin seeds|1 fruit, 15 g|165|5|s|v||1`;
export const FOODS = F.split('\n').map(l=>{const [id,name,serving,k,p,slots,diet,has,jain]=l.split('|');return {id,name,serving,k:+k,p:+p,slots,diet,has:has.split(' ').filter(Boolean),jain:jain==='1'}});
const DIETS = {vegan:'v',veg:'vd',jain:'vd',egg:'vde',nonveg:'vden'};
export const SLOTS = [['b','Breakfast',.25],['l','Lunch',.35],['s','Snack',.12],['d','Dinner',.28]];
export const eats = (f,p) => DIETS[p.diet||'veg'].includes(f.diet) && (p.diet!=='jain'||f.jain) && !f.has.some(h=>(p.avoid||[]).includes(h));
// BMI bands for adults in India: overweight from 23, obesity from 25 (2009 Indian consensus guidelines). WHO uses 25 and 30.
const BANDS=[[0,18.5,'Underweight'],[18.5,23,'Healthy range'],[23,25,'Above the healthy range'],[25,99,'High']];
export function bodyFacts(p) {
  if (!(p.kg>=30&&p.kg<=250&&p.cm>=120&&p.cm<=230)) return null; const h=(p.cm/100)**2, bmi=Math.round(p.kg/h*10)/10, one=x=>Math.round(x*10)/10;
  return {bmi, adult:p.age>=18, band:p.age>=18?BANDS.find(b=>bmi>=b[0]&&bmi<b[1])[2]:'', low:Math.ceil(18.5*h), high:Math.floor(22.9*h), kg:one(p.kg), cm:p.cm};
}
// What a safe target looks like. Returns {ok, why, min, max, suggest, kg, weekly, weeks}.
export function goalPlan(p) {
  const b=bodyFacts(p); if (!b||!b.adult||p.medical||!['lose','gain'].includes(p.aim)) return {ok:false, why:!b?'body':!b.adult?'age':p.medical?'medical':'keep'};
  const h=(p.cm/100)**2, lose=p.aim==='lose'; if (lose&&b.bmi<21) return {ok:false, why:'nolose'}; if (!lose&&(b.bmi<17||b.bmi>=27)) return {ok:false, why:b.bmi<17?'low':'nogain'};
  const min=lose?Math.ceil(Math.max(19*h,p.kg*.75)):Math.ceil(p.kg+.5), max=lose?Math.floor(p.kg-.5):Math.floor(Math.min(Math.max(24.9*h,p.kg+3),p.kg*1.2)); if (max<min) return {ok:false, why:'near'};
  const first=lose?p.kg*.95:p.kg*1.04, suggest=Math.max(min,Math.min(max,Math.round(first))), kg=Math.max(min,Math.min(max,Math.round((p.target||suggest)*2)/2)), n=needs(p), weekly=Math.round(Math.min(p.kg*.0075,Math.max(.15,Math.abs(n.upkeep-n.k)*7/7700))*20)/20||.15;
  return {ok:true, lose, min, max, suggest, kg, weekly, weeks:Math.max(1,Math.ceil(Math.abs(p.kg-kg)/weekly)), diff:Math.round(Math.abs(p.kg-kg)*10)/10};
}
export const WHYGOAL = {body:'Add your height and weight to set a target.', age:'Weight targets are for adults. Train for strength and energy, and ask a doctor about weight.', medical:'Because you ticked a medical condition or pregnancy, your doctor should set any weight target.', nolose:'Your weight is already in a good range, so we do not set a target to lose more. Your plan builds strength instead.', low:'Your weight is low for your height. Please see a doctor or dietitian, who can help you gain safely. Your training stays gentle.', nogain:'We do not set a target to gain more weight here. Your plan builds strength at your current weight.', near:'You are already very close to a good target. Your plan keeps you there.', keep:''};
// Daily estimate (Mifflin-St Jeor). Returns {plan:false, why} when a calorie target is not a good idea.
export function needs(p) {
  if (!p.age) return {plan:false, why:'body'};
  if (!(p.age>=18)) return {plan:false, why:'age'};
  if (p.medical) return {plan:false, why:'medical'};
  if (!(p.kg>=30&&p.kg<=250&&p.cm>=120&&p.cm<=230)) return {plan:false, why:'body'};
  const bmi=p.kg/(p.cm/100)**2; if (bmi<18.5&&!(p.aim==='gain'&&bmi>=17)) return {plan:false, why:'low'};
  const bmr=10*p.kg+6.25*p.cm-5*p.age+({m:5,f:-161}[p.sex]??-78), upkeep=bmr*(1.35+.035*(p.days?.length||3));
  const cut=p.aim==='lose'&&bmi>=21, k=Math.max(cut?upkeep*.85:p.aim==='gain'?upkeep*1.08:upkeep, bmr*1.1, {m:1600,f:1400}[p.sex]??1500);
  const ref=Math.min(p.kg,25*(p.cm/100)**2); // protein from a healthy reference weight
  return {plan:true, k:Math.round(k/10)*10, p:Math.round(ref*(p.goal==='strength'||cut?1.5:1.2)), cut, upkeep:Math.round(upkeep/10)*10};
}
export function meals(p,day,swaps={}) {
  const n=needs(p), seed=gap('2026-01-01',day), used=[];
  const list=SLOTS.map(([s,label,share],i)=>pick(s,s,label,n.plan?n.k*share:0,i)); let short=n.plan?n.k-list.reduce((a,m)=>a+(m.k||0),0):0;
  // small portions plus extra snacks read better than one huge meal
  for (let i=0;i<3&&short>120;i++) { const m=pick('s','s'+(i+2),i?'Another snack':'Extra snack',short,i+4); if (!m.food) break; list.push(m); short-=m.k; }
  return list;
  function pick(s,key,label,want,i) {
    let list=FOODS.filter(f=>f.slots.includes(s)&&eats(f,p)); const fresh=list.filter(f=>!used.includes(f.id)); if (fresh.length) list=fresh;
    if (!list.length) return {slot:key,label,food:null};
    const f=list[(seed*(i*2+3)+i*5+(swaps[day+key]||0))%list.length]; used.push(f.id);
    const x=n.plan?Math.max(1,Math.min(s==='s'?1.5:1.75,Math.round(want/f.k*4)/4)):1;
    return {slot:key,label,food:f,x,k:Math.round(f.k*x),p:Math.round(f.p*x)};
  }
}
