// Form engine: turns 33 body points into angles, form checks and reps.
// Points are {x, y, v} in units of picture height, y pointing down.
export const Core = (() => {
  const L = {S:11,E:13,W:15,H:23,K:25,A:27,T:31,R:7}, R = {S:12,E:14,W:16,H:24,K:26,A:28,T:32,R:8};
  const D = Math.PI/180, dist = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
  const ang = (a,b,c) => { const p = Math.atan2(a.y-b.y,a.x-b.x) - Math.atan2(c.y-b.y,c.x-b.x); const d = Math.abs(p/D)%360; return d>180?360-d:d; };
  const mid = (a,b) => ({x:(a.x+b.x)/2, y:(a.y+b.y)/2});
  // tilt of the line low->high away from vertical, in degrees
  const tilt = (low,high) => Math.atan2(Math.abs(high.x-low.x), low.y-high.y)/D;
  // where c should be so that the angle a-b-c is deg, on the side it already is
  const bend = (a,b,c,deg) => { const base = Math.atan2(a.y-b.y,a.x-b.x), cur = Math.atan2(c.y-b.y,c.x-b.x);
    const s = Math.sin(cur-base) < 0 ? -1 : 1, r = dist(b,c), t = base+s*deg*D; return {x:b.x+r*Math.cos(t), y:b.y+r*Math.sin(t)}; };
  // a point at length r from p, leaning deg from vertical towards dir
  const lean = (p,r,deg,dir) => ({x:p.x+dir*r*Math.sin(deg*D), y:p.y-r*Math.cos(deg*D)});

  // Everything a side-view exercise needs, taken from the side nearest the camera
  function side(p, keep) {
    const see = s => p[s.S].v+p[s.H].v+p[s.K].v+p[s.A].v+p[s.E].v;
    const l = see(L), r = see(R), i = keep==='L' ? (r>l+.6?R:L) : keep==='R' ? (l>r+.6?L:R) : (l>=r?L:R);
    const o = {i, name:i===L?'L':'R'}; for (const k in i) o[k] = p[i[k]];
    o.face = p[0].x >= o.R.x ? 1 : -1; o.torso = dist(o.S,o.H);
    o.lean = tilt(o.H,o.S); o.knee = ang(o.H,o.K,o.A); o.elbow = ang(o.S,o.E,o.W);
    o.line = ang(o.S,o.H,o.A); o.arm = ang(o.H,o.S,o.E); o.shk = ang(o.S,o.H,o.K);
    const t = (o.H.x-o.S.x)/((o.A.x-o.S.x)||1e-6); o.sag = o.H.y-(o.S.y+t*(o.A.y-o.S.y)); // + = hips under the line
    return o;
  }
  const straightHip = m => { const t=(m.H.x-m.S.x)/((m.A.x-m.S.x)||1e-6); return {x:m.H.x, y:m.S.y+t*(m.A.y-m.S.y)}; };
  const hips = [
    {id:'sag', label:'Hips level, not sagging', tip:'Lift your hips and squeeze your stomach', bad:m=>m.line<162&&m.sag>0, at:m=>[m.i.S,m.i.H,m.i.K,m.i.A], fix:m=>[m.S,straightHip(m),m.A]},
    {id:'pike', label:'Hips not too high', tip:'Lower your hips into one straight line', bad:m=>m.line<158&&m.sag<0, at:m=>[m.i.S,m.i.H,m.i.K,m.i.A], fix:m=>[m.S,straightHip(m),m.A]}];

  const EX = [
    {id:'squat', name:'Squat', view:'side', need:['S','H','K','A'], see:'your whole body, down to your feet',
      steps:['Stand side-on, feet shoulder width apart','Push your hips back, then bend your knees','Go down until your thighs are nearly level','Push the floor away and stand tall'],
      q:m=>(165-m.knee)/(165-100), short:{label:'Deep enough', tip:'Go lower, thighs nearly level', at:m=>[m.i.H,m.i.K], fix:m=>[m.K,bend(m.A,m.K,m.H,95)]},
      checks:[
        {id:'lean', label:'Chest up', tip:'Lift your chest, you are leaning too far forward', bad:m=>m.lean>50, at:m=>[m.i.S,m.i.H], fix:m=>[m.H,lean(m.H,m.torso,33,m.face)]},
        {id:'toe', label:'Weight on mid-foot', tip:'Sit your hips back, your knees are too far forward', bad:m=>(m.K.x-m.T.x)*m.face>dist(m.K,m.A)*.3, at:m=>[m.i.K,m.i.A], fix:m=>[m.A,lean(m.A,dist(m.K,m.A),22,m.face)]}],
      faults:[{lean:1},{short:1},{toe:1}]},
    {id:'pushup', name:'Push-up', view:'side', floor:true, need:['S','E','W','H','A'], see:'your whole body from the side, on the floor',
      steps:['Put the phone on the floor, side-on to you','Hands under shoulders, body in one line','Lower until your elbows bend to about 90 degrees','Push up until your arms are straight'],
      q:m=>(150-m.elbow)/(150-100), short:{label:'Low enough', tip:'Lower your chest more', at:m=>[m.i.S,m.i.E,m.i.W], fix:m=>[m.W,m.E,bend(m.W,m.E,m.S,90)]},
      checks:hips, faults:[{sag:1},{short:1},{pike:1}]},
    {id:'curl', name:'Bicep curl', view:'side', need:['S','E','W','H'], see:'your body from head to hips',
      steps:['Stand side-on with your arms straight down','Keep your elbow pinned to your ribs','Curl the weight up to your shoulder','Lower it slowly until your arm is straight'],
      q:m=>(145-m.elbow)/(145-65), short:{label:'Full curl', tip:'Curl all the way up to your shoulder', at:m=>[m.i.E,m.i.W], fix:m=>[m.E,bend(m.S,m.E,m.W,45)]},
      checks:[
        {id:'drift', label:'Elbow pinned to your side', tip:'Keep your elbow against your ribs', bad:m=>m.arm>32, at:m=>[m.i.S,m.i.E], fix:m=>[m.S,bend(m.H,m.S,m.E,6)]},
        {id:'swing', label:'Body still, no swinging', tip:'Stop swinging your body, use a lighter weight', bad:m=>m.lean>16, at:m=>[m.i.S,m.i.H], fix:m=>[m.H,lean(m.H,m.torso,0,1)]}],
      faults:[{drift:1},{swing:1},{short:1}]},
    {id:'press', name:'Shoulder press', view:'front', need:['S','E','W','H'], see:'your hips and your hands above your head',
      steps:['Face the camera, hands at shoulder height','Keep your wrists above your elbows','Press both hands straight up together','Lower slowly back to your shoulders'],
      q:m=>(m.up-.4)/(.86-.4), short:{label:'Arms fully up', tip:'Press all the way up until your arms are straight', at:()=>[11,13,15,12,14,16], fix:m=>[lean(m.l.S,m.torso*1.05,3,m.sx),m.l.S]},
      checks:[
        {id:'even', label:'Both hands level', tip:'Push both hands up at the same speed', bad:m=>m.up>.1&&Math.abs(m.hl-m.hr)>.22, at:m=>m.hl<m.hr?[11,13,15]:[12,14,16],
          fix:m=>{const [a,b]=m.hl<m.hr?[m.l,m.r]:[m.r,m.l];return [a.W,{x:a.W.x,y:b.W.y}]}},
        {id:'tilt', label:'Body straight', tip:'Stand straight, do not lean to one side', bad:m=>m.up>.1&&m.tilt>11, at:()=>[11,12,23,24], fix:m=>[m.hip,lean(m.hip,m.torso,0,1)]}],
      faults:[{even:1},{short:1},{tilt:1}]},
    {id:'lunge', name:'Lunge', view:'side', need:['S','H','K','A'], see:'your whole body, down to your feet',
      steps:['Stand side-on in a long split stance','Drop your back knee straight down','Bend your front knee to about 90 degrees','Push through your front heel to come up'],
      q:m=>(150-m.fk)/(150-108), short:{label:'Deep enough', tip:'Drop your back knee closer to the floor', at:m=>[m.f.H,m.f.K,m.f.A], fix:m=>[m.F.A,m.F.K,bend(m.F.A,m.F.K,m.F.H,92)]},
      checks:[
        {id:'lean', label:'Body upright', tip:'Keep your body upright, do not lean forward', bad:m=>m.lean>30, at:m=>[m.i.S,m.i.H], fix:m=>[m.H,lean(m.H,m.torso,6,m.face)]},
        {id:'toe', label:'Front knee over your foot', tip:'Take a longer step so your knee stays over your foot', bad:m=>(m.F.K.x-m.F.T.x)*m.face>dist(m.F.K,m.F.A)*.3, at:m=>[m.f.K,m.f.A], fix:m=>[m.F.A,lean(m.F.A,dist(m.F.K,m.F.A),8,m.face)]}],
      faults:[{lean:1},{short:1}]},
    {id:'plank', name:'Plank', view:'side', floor:true, hold:true, need:['S','E','H','A'], see:'your whole body from the side, on the floor',
      steps:['Put the phone on the floor, side-on to you','Elbows on the floor, right under your shoulders','Make one straight line from head to heels','Breathe and hold. The clock only runs on green'],
      checks:[...hips,{id:'under', label:'Shoulders above elbows', tip:'Move your shoulders over your elbows', bad:m=>Math.abs(m.S.x-m.E.x)>m.torso*.4, at:m=>[m.i.S,m.i.E], fix:m=>[m.E,lean(m.E,dist(m.S,m.E),0,1)]}],
      faults:[{sag:1},{pike:1}]},
    {id:'deadlift', name:'Romanian deadlift', view:'side', need:['S','H','K','A','W'], see:'your whole body and your hands',
      steps:['Stand side-on, weight in front of your thighs','Push your hips straight back, knees only slightly bent','Slide the weight down close to your legs','Squeeze your glutes and stand tall'],
      q:m=>(m.lean-14)/(56-14), short:{label:'Full hinge', tip:'Push your hips back further and hinge lower', at:m=>[m.i.S,m.i.H], fix:m=>[m.H,lean(m.H,m.torso,65,m.face)]},
      checks:[
        {id:'knees', label:'Hinge, do not squat', tip:'Bend your knees less and push your hips back', bad:m=>m.knee<128, at:m=>[m.i.H,m.i.K,m.i.A], fix:m=>[m.A,m.K,bend(m.A,m.K,m.H,158)]},
        {id:'far', label:'Weight close to your legs', tip:'Keep the weight close to your legs', bad:m=>m.lean>28&&(m.W.x-m.K.x)*m.face>m.torso*.62, at:m=>[m.i.S,m.i.E,m.i.W], fix:m=>[m.S,{x:m.K.x+m.face*.04,y:m.W.y}]}],
      faults:[{knees:1},{short:1},{far:1}]},
    {id:'row', name:'Bent-over row', view:'side', need:['S','E','W','H','K'], see:'your body from head to knees',
      steps:['Stand side-on and lean forward from your hips','Let your arms hang straight down','Pull your elbows back past your ribs','Lower the weight slowly'],
      gate:m=>m.lean<14?'Lean forward from your hips to start':'',
      q:m=>(145-m.elbow)/(145-108), short:{label:'Full pull', tip:'Pull your elbows further back', at:m=>[m.i.S,m.i.E,m.i.W], fix:m=>[m.S,bend(m.H,m.S,m.E,22)]},
      checks:[{id:'rise', label:'Back stays bent over', tip:'Stay bent over, do not stand up as you pull', bad:m=>m.lean<34, at:m=>[m.i.S,m.i.H], fix:m=>[m.H,lean(m.H,m.torso,55,m.face)]}],
      faults:[{rise:1},{short:1}]},
    {id:'lateral', name:'Lateral raise', view:'front', need:['S','E','W','H'], see:'your body from head to hips, with both arms',
      steps:['Face the camera, arms by your sides','Lift both arms out to the sides','Stop when your hands reach shoulder height','Lower slowly, do not drop'],
      q:m=>(Math.min(m.al,m.ar)-28)/(76-28), short:{label:'Arms to shoulder height', tip:'Lift your arms up to shoulder height', at:()=>[11,13,15,12,14,16], fix:m=>[bend(m.l.H,m.l.S,m.l.W,92),m.l.S]},
      checks:[
        {id:'even', label:'Both arms level', tip:'Lift both arms at the same speed', bad:m=>Math.abs(m.al-m.ar)>24, at:m=>m.al<m.ar?[11,13,15]:[12,14,16], fix:m=>{const a=m.al<m.ar?m.l:m.r;return [a.S,bend(a.H,a.S,a.W,Math.max(m.al,m.ar))]}},
        {id:'high', label:'Not above your shoulders', tip:'Stop at shoulder height', bad:m=>Math.max(m.al,m.ar)>116&&Math.min(m.el,m.er)>=125, at:()=>[11,13,15,12,14,16], fix:m=>[bend(m.l.H,m.l.S,m.l.W,95),m.l.S]},
        {id:'bent', label:'Arms nearly straight', tip:'Keep your arms nearly straight', bad:m=>Math.min(m.al,m.ar)>35&&Math.min(m.el,m.er)<125, at:()=>[11,13,15,12,14,16], fix:m=>[m.l.S,m.l.E,bend(m.l.S,m.l.E,m.l.W,168)]}],
      faults:[{even:1},{high:1},{short:1},{bent:1}]},
    {id:'frontraise', name:'Front raise', view:'side', need:['S','E','W','H'], see:'your body from head to hips',
      steps:['Stand side-on, weight in front of your thighs','Lift your straight arm forward','Stop at shoulder height','Lower slowly with control'],
      q:m=>(m.arm-24)/(76-24), short:{label:'Arm to shoulder height', tip:'Lift your arm up to shoulder height', at:m=>[m.i.S,m.i.E,m.i.W], fix:m=>[m.S,bend(m.H,m.S,m.W,90)]},
      checks:[
        {id:'swing', label:'Body still, no swinging', tip:'Stop swinging your body, use a lighter weight', bad:m=>m.lean>16, at:m=>[m.i.S,m.i.H], fix:m=>[m.H,lean(m.H,m.torso,0,1)]},
        {id:'high', label:'Not above your shoulder', tip:'Stop at shoulder height', bad:m=>m.arm>118, at:m=>[m.i.S,m.i.E,m.i.W], fix:m=>[m.S,bend(m.H,m.S,m.W,90)]}],
      faults:[{swing:1},{high:1},{short:1}]},
    {id:'triceps', name:'Triceps extension', view:'side', need:['S','E','W','H'], see:'your hips and your hands above your head',
      steps:['Stand side-on, hold the weight above your head','Keep your elbows pointing up','Lower the weight behind your head','Straighten your arms back up'],
      gate:m=>m.arm<95?'Raise your arms above your head to start':'',
      q:m=>(150-m.elbow)/(150-92), short:{label:'Full bend', tip:'Lower the weight further behind your head', at:m=>[m.i.E,m.i.W], fix:m=>[m.E,bend(m.S,m.E,m.W,80)]},
      checks:[
        {id:'drop', label:'Elbows pointing up', tip:'Keep your elbows pointing up, next to your ears', bad:m=>m.arm<142, at:m=>[m.i.S,m.i.E], fix:m=>[m.S,bend(m.H,m.S,m.E,174)]},
        {id:'swing', label:'Body straight', tip:'Tighten your stomach and stand straight', bad:m=>m.lean>16, at:m=>[m.i.S,m.i.H], fix:m=>[m.H,lean(m.H,m.torso,0,1)]}],
      faults:[{drop:1},{short:1}]},
    {id:'jack', name:'Jumping jack', view:'front', need:['S','E','W','H','A'], see:'your whole body, with your hands up',
      steps:['Face the camera, feet together, arms down','Jump your feet wide apart','Swing both hands above your head','Jump back to the start'],
      q:m=>(m.up+.6)/1.3, short:{label:'Hands above your head', tip:'Bring your hands all the way above your head', at:()=>[11,13,15,12,14,16], fix:m=>[lean(m.l.S,m.torso,8,m.sx),m.l.S]},
      checks:[{id:'feet', label:'Feet wide apart', tip:'Jump your feet wider', bad:m=>m.up>.45&&Math.abs(m.l.A.x-m.r.A.x)<m.sw*1.3, at:()=>[23,25,27,24,26,28], fix:m=>[{x:m.hip.x-m.sw*1.1,y:m.l.A.y},m.hip,{x:m.hip.x+m.sw*1.1,y:m.l.A.y}]}],
      faults:[{feet:1},{short:1}]},
    {id:'kneeraise', name:'High knees', view:'side', need:['S','H','K','A'], see:'your whole body, down to your feet',
      steps:['Stand side-on and stand tall','Drive one knee up to hip height','Put it down and lift the other knee','Keep your chest up the whole time'],
      q:m=>(158-m.hk)/(158-108), short:{label:'Knee to hip height', tip:'Lift your knee up to hip height', at:m=>[m.f.H,m.f.K], fix:m=>[m.F.H,bend(m.S,m.F.H,m.F.K,92)]},
      checks:[{id:'swing', label:'Standing tall', tip:'Stand tall, do not lean', bad:m=>m.lean>17, at:m=>[m.i.S,m.i.H], fix:m=>[m.H,lean(m.H,m.torso,0,1)]}],
      faults:[{short:1},{swing:1}]},
    {id:'bridge', name:'Glute bridge', view:'side', floor:true, need:['S','H','K','A'], see:'your whole body from the side, on the floor',
      steps:['Lie on your back, side-on to the phone','Bend your knees, feet flat near your hips','Lift your hips until shoulders, hips and knees line up','Lower slowly'],
      q:m=>(m.shk-140)/(160-140), short:{label:'Hips fully up', tip:'Lift your hips higher and squeeze your glutes', at:m=>[m.i.S,m.i.H,m.i.K], fix:m=>[m.S,mid(m.S,m.K),m.K]},
      checks:[{id:'feet', label:'Feet close to your hips', tip:'Bring your heels closer to your hips', bad:m=>m.knee>106, at:m=>[m.i.K,m.i.A], fix:m=>[m.K,bend(m.H,m.K,m.A,85)]}],
      faults:[{short:1},{feet:1}]},
    {id:'situp', name:'Sit-up', view:'side', need:['S','H','K','A'], see:'your whole body from the side, on the floor',
      steps:['Lie on your back, side-on to the phone','Bend your knees and keep your feet down','Curl your chest up towards your knees','Lower slowly, do not drop back'],
      gate:m=>Math.abs(m.H.y-m.A.y)>m.torso*.75?'Lie on your back with your knees bent':'',
      q:m=>(108-m.shk)/(108-70), short:{label:'All the way up', tip:'Bring your chest closer to your knees', at:m=>[m.i.S,m.i.H], fix:m=>[m.H,bend(m.K,m.H,m.S,58)]},
      checks:[{id:'feet', label:'Feet on the floor', tip:'Keep your feet on the floor', bad:m=>m.H.y-m.A.y>m.torso*.26, at:m=>[m.i.K,m.i.A], fix:m=>[m.K,{x:m.A.x,y:m.H.y}]}],
      faults:[{short:1},{feet:1}]},
    {id:'legraise', name:'Leg raise', view:'side', floor:true, need:['S','H','K','A'], see:'your whole body from the side, on the floor',
      steps:['Lie flat on your back, side-on to the phone','Keep both legs together and straight','Lift them until your feet point at the ceiling','Lower slowly, keep your lower back down'],
      q:m=>(163-m.shk)/(163-108), short:{label:'Legs fully up', tip:'Lift your legs higher', at:m=>[m.i.H,m.i.K,m.i.A], fix:m=>[m.H,bend(m.S,m.H,m.A,95)]},
      checks:[{id:'bent', label:'Legs straight', tip:'Straighten your knees', bad:m=>m.knee<138, at:m=>[m.i.H,m.i.K,m.i.A], fix:m=>[m.H,m.K,bend(m.H,m.K,m.A,174)]}],
      faults:[{bent:1},{short:1}]},
    {id:'wallsit', name:'Wall sit', view:'side', hold:true, need:['S','H','K','A'], see:'your whole body, down to your feet',
      steps:['Stand side-on with your back on a wall','Slide down until your thighs are level','Keep your knees above your ankles','Breathe and hold. The clock only runs on green'],
      gate:m=>m.knee>146?'Slide down the wall to start':'',
      checks:[
        {id:'low', label:'Thighs level', tip:'Slide lower until your thighs are level', bad:m=>m.knee>112, at:m=>[m.i.H,m.i.K], fix:m=>[m.K,bend(m.A,m.K,m.H,92)]},
        {id:'lean', label:'Back flat on the wall', tip:'Push your back flat against the wall', bad:m=>m.lean>16, at:m=>[m.i.S,m.i.H], fix:m=>[m.H,lean(m.H,m.torso,0,1)]}],
      faults:[{low:1},{lean:1}]},
    {id:'warrior', name:'Warrior 2', view:'front', hold:true, need:['S','E','W','H','K','A'], see:'your whole body, with both arms out',
      steps:['Face the camera and step your feet wide','Turn one foot out and bend that knee','Keep the other leg straight','Reach both arms out, level with your shoulders'],
      checks:[
        {id:'arms', label:'Arms level', tip:'Lift both arms level with your shoulders', bad:m=>Math.min(m.al,m.ar)<72||Math.max(m.al,m.ar)>116, at:()=>[11,13,15,12,14,16], fix:m=>[bend(m.l.H,m.l.S,m.l.W,95),m.l.S,m.r.S,bend(m.r.H,m.r.S,m.r.W,95)]},
        {id:'front', label:'Front knee bent', tip:'Bend your front knee more', bad:m=>Math.min(m.kl,m.kr)>132, at:m=>m.kl<m.kr?[23,25,27]:[24,26,28], fix:m=>{const a=m.kl<m.kr?m.l:m.r;return [a.A,a.K,bend(a.A,a.K,a.H,105)]}},
        {id:'back', label:'Back leg straight', tip:'Straighten your back leg', bad:m=>Math.max(m.kl,m.kr)<152, at:m=>m.kl>m.kr?[23,25,27]:[24,26,28], fix:m=>{const a=m.kl>m.kr?m.l:m.r;return [a.H,a.A]}},
        {id:'tilt', label:'Body upright', tip:'Keep your body upright, over your hips', bad:m=>m.tilt>13, at:()=>[11,12,23,24], fix:m=>[m.hip,lean(m.hip,m.torso,0,1)]}],
      faults:[{arms:1},{front:1},{tilt:1}]},
    {id:'tree', name:'Tree pose', view:'front', hold:true, need:['S','E','W','H','K','A'], see:'your whole body, with your hands up',
      steps:['Face the camera and stand on one leg','Put the other foot on your inner thigh or calf, never on the knee','Open your bent knee out to the side','Reach your hands up and look at one point'],
      checks:[
        {id:'foot', label:'Foot lifted high', tip:'Bring your foot higher up your leg', bad:m=>Math.abs(m.l.A.y-m.r.A.y)<m.torso*.38, at:m=>m.l.A.y<m.r.A.y?[23,25,27]:[24,26,28], fix:m=>{const [a,b]=m.l.A.y<m.r.A.y?[m.l,m.r]:[m.r,m.l];return [a.K,{x:b.K.x,y:b.K.y-m.torso*.15}]}},
        {id:'hands', label:'Hands reaching up', tip:'Reach your hands above your head', bad:m=>m.up<.45, at:()=>[11,13,15,12,14,16], fix:m=>[lean(m.l.S,m.torso,-6,m.sx),m.l.S]},
        {id:'tilt', label:'Standing tall', tip:'Stand tall, do not lean to one side', bad:m=>m.tilt>11, at:()=>[11,12,23,24], fix:m=>[m.hip,lean(m.hip,m.torso,0,1)]}],
      faults:[{foot:1},{hands:1},{tilt:1}]},
    {id:'dog', name:'Downward dog', view:'side', hold:true, need:['S','E','W','H','K','A'], see:'your whole body from the side, on the floor',
      steps:['Start on your hands and feet, side-on','Push your hips up and back','Straighten your arms and press the floor away','Reach your heels towards the floor'],
      gate:m=>m.W.y<m.H.y+m.torso*.3?'Put both hands on the floor and lift your hips':'',
      checks:[
        {id:'hips', label:'Hips high', tip:'Push your hips higher', bad:m=>m.shk>112, at:m=>[m.i.S,m.i.H,m.i.K], fix:m=>[m.W,{x:(m.W.x+m.A.x)/2,y:m.H.y-m.torso*.4},m.A]},
        {id:'arms', label:'Arms straight', tip:'Straighten your arms', bad:m=>m.elbow<146, at:m=>[m.i.S,m.i.E,m.i.W], fix:m=>[m.W,m.E,bend(m.W,m.E,m.S,174)]},
        {id:'legs', label:'Legs long', tip:'Straighten your legs a little more', bad:m=>m.knee<138, at:m=>[m.i.H,m.i.K,m.i.A], fix:m=>[m.H,m.A]}],
      faults:[{hips:1},{legs:1}]},
    {id:'mountain', name:'Mountain reach', view:'front', hold:true, need:['S','E','W','H','A'], see:'your whole body, with your hands up',
      steps:['Face the camera, feet under your hips','Press both feet evenly into the floor','Reach both arms up beside your ears','Grow tall and breathe slowly'],
      checks:[
        {id:'hands', label:'Arms reaching up', tip:'Reach both arms up beside your ears', bad:m=>m.up<.6, at:()=>[11,13,15,12,14,16], fix:m=>[lean(m.l.S,m.torso,3,m.sx),m.l.S]},
        {id:'tilt', label:'Weight even on both feet', tip:'Bring your body back over both feet', bad:m=>m.tilt>8, at:()=>[11,12,23,24], fix:m=>[m.hip,lean(m.hip,m.torso,0,1)]}],
      faults:[{hands:1},{tilt:1}]},
    {id:'chair', name:'Chair pose', view:'side', hold:true, need:['S','E','W','H','K','A'], see:'your whole body, with your hands up',
      steps:['Stand side-on with your feet together','Bend your knees as if sitting on a chair','Keep your weight in your heels','Reach your arms up in line with your back'],
      gate:m=>m.knee>158?'Bend your knees to start':'',
      checks:[
        {id:'low', label:'Knees bent', tip:'Sit a little lower', bad:m=>m.knee>130, at:m=>[m.i.H,m.i.K,m.i.A], fix:m=>[m.A,m.K,bend(m.A,m.K,m.H,105)]},
        {id:'lean', label:'Chest lifted', tip:'Lift your chest, you are leaning too far forward', bad:m=>m.lean>48, at:m=>[m.i.S,m.i.H], fix:m=>[m.H,lean(m.H,m.torso,26,m.face)]},
        {id:'arms', label:'Arms up', tip:'Reach your arms up, in line with your back', bad:m=>m.arm<135, at:m=>[m.i.S,m.i.E,m.i.W], fix:m=>[m.S,bend(m.H,m.S,m.W,172)]}],
      faults:[{low:1},{lean:1},{arms:1}]},
    {id:'cobra', name:'Cobra pose', view:'side', hold:true, need:['S','E','W','H','K'], see:'your whole body from the side, on the floor',
      steps:['Lie on your front, side-on to the phone','Hands under your shoulders, elbows close','Press down and lift your chest','Keep your hips and legs on the floor'],
      gate:m=>Math.abs(m.H.y-m.K.y)>m.torso*.55?'Lie on your front, side-on to the phone':'',
      checks:[
        {id:'lift', label:'Chest lifted', tip:'Press your hands down and lift your chest', bad:m=>m.lean>73, at:m=>[m.i.S,m.i.H], fix:m=>[m.H,lean(m.H,m.torso,55,m.face)]},
        {id:'high', label:'Not lifted too high', tip:'Come down a little to protect your lower back', bad:m=>m.lean<32, at:m=>[m.i.S,m.i.H], fix:m=>[m.H,lean(m.H,m.torso,52,m.face)]},
        {id:'hips', label:'Hips on the floor', tip:'Keep your hips on the floor', bad:m=>m.K.y-m.H.y>m.torso*.22, at:m=>[m.i.H,m.i.K], fix:m=>[m.K,{x:m.H.x,y:m.K.y}]}],
      faults:[{lift:1},{hips:1}]},
    {id:'boat', name:'Boat pose', view:'side', hold:true, need:['S','H','K','A'], see:'your whole body from the side, on the floor',
      steps:['Sit side-on with your knees bent','Lean back a little with a long back','Lift your feet until your body makes a V','Reach your arms forward and breathe'],
      gate:m=>m.A.y-m.H.y>m.torso*.5?'Sit on the floor, side-on to the phone':'',
      checks:[
        {id:'legs', label:'Feet lifted', tip:'Lift your feet higher', bad:m=>m.H.y-m.A.y<m.torso*.45, at:m=>[m.i.H,m.i.K,m.i.A], fix:m=>[m.H,bend(m.S,m.H,m.A,90)]},
        {id:'chest', label:'Chest lifted', tip:'Lift your chest, do not roll back', bad:m=>m.lean>55, at:m=>[m.i.S,m.i.H], fix:m=>[m.H,lean(m.H,m.torso,38,-m.face)]}],
      faults:[{legs:1},{chest:1}]},
    {id:'triangle', name:'Triangle pose', view:'front', any:true, hold:true, need:['S','E','W','H','K','A'], see:'your whole body, with both arms out',
      steps:['Face the camera and step your feet wide','Stretch both arms out to the sides','Reach over one leg and lower that hand','Open your chest and keep both legs long'],
      checks:[
        {id:'side', label:'Reaching to the side', tip:'Reach further over your front leg', bad:m=>m.tilt<32, at:()=>[11,12,23,24], fix:m=>[m.hip,lean(m.hip,m.torso,52,(m.l.S.x+m.r.S.x)/2>=m.hip.x?1:-1)]},
        {id:'legs', label:'Both legs long', tip:'Straighten both legs, without locking your knees', bad:m=>Math.min(m.kl,m.kr)<150, at:m=>m.kl<m.kr?[23,25,27]:[24,26,28], fix:m=>{const a=m.kl<m.kr?m.l:m.r;return [a.H,a.A]}},
        {id:'arms', label:'Arms in one line', tip:'Make one long line from hand to hand', bad:m=>ang(m.l.W,mid(m.l.S,m.r.S),m.r.W)<145, at:()=>[11,13,15,12,14,16], fix:m=>{const c=mid(m.l.S,m.r.S);return [m.l.W,c,{x:2*c.x-m.l.W.x,y:2*c.y-m.l.W.y}]}}],
      faults:[{side:1},{legs:1},{arms:1}]},
    {id:'goddess', name:'Goddess pose', view:'front', hold:true, need:['S','E','W','H','K','A'], see:'your whole body, with your arms up',
      steps:['Face the camera and step your feet very wide','Turn your toes out and bend both knees','Lift your elbows to shoulder height, palms open','Keep your back tall and breathe'],
      checks:[
        {id:'low', label:'Both knees bent', tip:'Sink lower and press your knees out', bad:m=>Math.max(m.kl,m.kr)>142, at:()=>[23,25,27,24,26,28], fix:m=>[m.l.A,m.l.K,bend(m.l.A,m.l.K,m.l.H,115)]},
        {id:'arms', label:'Arms lifted', tip:'Lift your elbows to shoulder height, hands up', bad:m=>m.up<.15, at:()=>[11,13,15,12,14,16], fix:m=>[lean(m.l.S,m.torso*.75,45,m.sx),m.l.S]},
        {id:'tilt', label:'Back tall', tip:'Stand tall through your back, do not lean', bad:m=>m.tilt>11, at:()=>[11,12,23,24], fix:m=>[m.hip,lean(m.hip,m.torso,0,1)]}],
      faults:[{low:1},{arms:1},{tilt:1}]},
    {id:'setu', name:'Bridge hold', fig:'bridge', view:'side', floor:true, hold:true, need:['S','H','K','A'], see:'your whole body from the side, on the floor',
      steps:['Lie on your back, side-on to the phone','Bend your knees, feet flat near your hips','Lift your hips and hold them level','Breathe into your chest'],
      checks:[
        {id:'up', label:'Hips lifted', tip:'Lift your hips a little higher', bad:m=>m.shk<152, at:m=>[m.i.S,m.i.H,m.i.K], fix:m=>[m.S,mid(m.S,m.K),m.K]},
        {id:'feet', label:'Feet close to your hips', tip:'Bring your heels closer to your hips', bad:m=>m.knee>106, at:m=>[m.i.K,m.i.A], fix:m=>[m.K,bend(m.H,m.K,m.A,85)]}],
      faults:[{up:1},{feet:1}]}
  ];

  // ---- poses the person teaches ----
  const J = [['left elbow',11,13,15],['right elbow',12,14,16],['left arm',23,11,13],['right arm',24,12,14],['left hip',11,23,25],['right hip',12,24,26],['left knee',23,25,27],['right knee',24,26,28]];
  const seen = (p,j) => Math.min(p[j[1]].v,p[j[2]].v,p[j[3]].v) > .65;
  function learn(p, name) {
    return {id:'my'+Date.now(), name, pts:p.map(o=>[+o.x.toFixed(3),+o.y.toFixed(3),+o.v.toFixed(2)]), angles:J.map(j=>seen(p,j)?Math.round(ang(p[j[1]],p[j[2]],p[j[3]])):null)};
  }
  function custom(s, tol=22) {
    const checks = J.map((j,i)=>({j,i,t:s.angles[i]})).filter(c=>c.t!=null).map(({j,i,t})=>{
      const c = {id:'j'+i, label:j[0][0].toUpperCase()+j[0].slice(1), bad:m=>Math.abs(ang(m.p[j[1]],m.p[j[2]],m.p[j[3]])-t)>tol, at:()=>[j[1],j[2],j[3]], fix:m=>[m.p[j[2]],bend(m.p[j[1]],m.p[j[2]],m.p[j[3]],t)]};
      c.say = m => { const less = ang(m.p[j[1]],m.p[j[2]],m.p[j[3]])<t;
        return /arm/.test(j[0]) ? (less?'Raise your ':'Lower your ')+j[0] : (less?'Straighten your ':'Bend your ')+j[0]+(less?'':' more'); };
      return c; });
    return {id:s.id, name:s.name, mine:true, hold:true, view:'any', checks, saved:s, faults:[],
      ids:[...new Set(checks.flatMap(c=>c.at()))], see:'the same body parts as when you taught this pose',
      steps:['Copy the pose shown by the coach','Red joints tell you what to move','Hold still when everything is green']};
  }

  function measure(ex, p, keep) {
    if (ex.mine) return {p, i:L, name:keep};
    if (ex.view==='front') {
      const l={},r={}; for (const k in L){l[k]=p[L[k]];r[k]=p[R[k]];}
      const arm=s=>ang(s.H,s.S,s.W);
      const sh=mid(l.S,r.S), hip=mid(l.H,r.H), torso=dist(sh,hip), h=s=>(s.S.y-s.W.y)/(torso*1.05);
      return {l,r,hip,torso,hl:h(l),hr:h(r),up:Math.min(h(l),h(r)),tilt:tilt(hip,sh),sx:l.S.x>r.S.x?1:-1,sw:dist(l.S,r.S),al:arm(l),ar:arm(r),el:ang(l.S,l.E,l.W),er:ang(r.S,r.E,r.W),kl:ang(l.H,l.K,l.A),kr:ang(r.H,r.K,r.A),name:keep};
    }
    const m = side(p,keep);
    if (ex.id==='lunge') { m.f = (p[27].x-p[28].x)*m.face>0?L:R; m.F={}; for (const k in L) m.F[k]=p[m.f[k]]; m.fk=ang(m.F.H,m.F.K,m.F.A); }
    if (ex.id==='kneeraise') { const h=s=>ang(p[s.S],p[s.H],p[s.K]); m.f=h(L)<h(R)?L:R; m.F={}; for (const k in L) m.F[k]=p[m.f[k]]; m.hk=h(m.f); }
    return m;
  }
  function ready(ex, p, m) {
    const ids = ex.mine ? ex.ids : ex.view==='front' ? ex.need.flatMap(k=>[L[k],R[k]]) : ex.need.map(k=>m.i[k]);
    if (ids.some(i => p[i].v<(ex.mine?.3:.5))) return 'Move back. I need to see '+ex.see;
    if (ex.mine) return '';
    const w = Math.abs(p[11].x-p[12].x)/dist(mid(p[11],p[12]),mid(p[23],p[24]));
    if (ex.view==='side' && w>.45) return ex.floor ? 'Turn so your side faces the camera' : 'Turn sideways to the camera';
    if (ex.view==='front' && !ex.any && w<.35) return 'Turn to face the camera';
    if (ex.floor && m.lean<50) return 'Get down into '+ex.name.toLowerCase()+' position';
    return ex.gate ? ex.gate(m) : '';
  }

  class Coach {
    constructor(ex){ this.ex=ex; this.reset(); }
    reset(){ this.good=0; this.total=0; this.held=0; this.on={}; this.act=false; this.max=0; this.dirty=[]; this.t=0; this.shortUntil=0; }
    // one frame in, everything to show out. t in ms
    step(p, t) {
      const ex=this.ex, dt=Math.min(250,Math.max(0,t-(this.t||t))); this.t=t;
      const m=measure(ex,p,this.keep); this.keep=m.name;
      const msg=ready(ex,p,m), out={ready:!msg, msg, bad:[], ids:[], events:[], q:0};
      if (msg) { this.on={}; if (!this.lost) this.lost=t; if (t-this.lost>1200) { this.act=false; this.dirty=[]; } return out; }
      this.lost=0;
      const add=(c,isNew)=>{ const tip=c.say?c.say(m):c.tip; out.bad.push({id:c.id||'short',label:c.label,tip,fix:c.fix(m)}); out.ids.push(c.at(m)); if(isNew) out.events.push({type:'fault',id:c.id||'short',tip}); };
      for (const c of ex.checks) {
        const s=this.on[c.id]||(this.on[c.id]={v:0,red:false}); s.v=Math.max(0,Math.min(200,s.v+(c.bad(m)?dt:-dt)));
        const was=s.red; if(s.v>=200)s.red=true; if(s.v<=0)s.red=false;
        if(s.red){ add(c,!was); if(!this.dirty.includes(c.id)) this.dirty.push(c.id); }
      }
      if (ex.hold) { if(!out.bad.length) this.held+=dt; out.q=1; return out; }
      const q=out.q=ex.q(m);
      if (!this.act && q>.35) { this.act=true; this.t0=t; this.max=q; this.peak=null; this.dirty=out.bad.map(b=>b.id); }
      if (this.act) {
        if (q>this.max) this.max=q;
        // turned back before reaching full range: show it while it is still visible
        if (this.max<1 && q<this.max-.12 && !this.dirty.includes('short') && !this.dirty.includes('even')) { this.dirty.push('short'); this.shortUntil=t+1500; add(ex.short,true); }
        // went down again and made the range after all
        else if (this.max>=1 && this.dirty.includes('short')) { this.dirty=this.dirty.filter(d=>d!=='short'); this.shortUntil=0; }
        else if (t<this.shortUntil) add(ex.short,false);
        if (q<.15) { this.act=false; this.total++; const ok=!this.dirty.length; if(ok)this.good++; out.events.push({type:'rep',ok,ms:t-this.t0,range:Math.min(1,this.max)}); this.dirty=[]; }
      } else { this.dirty=[]; if (t<this.shortUntil) add(ex.short,false); }
      return out;
    }
  }

  // ---- the coach figure: correct movement, or one chosen mistake ----
  const LEN={shin:.24,thigh:.25,torso:.29,ua:.16,fa:.15,neck:.13,foot:.1};
  const go=(p,deg,r)=>({x:p.x+r*Math.cos(deg*D),y:p.y+r*Math.sin(deg*D)}), mix=(a,b,q)=>a+(b-a)*q;
  function ik(a,b,r1,r2,sg){ const d=Math.min(dist(a,b),r1+r2-1e-4), t=Math.atan2(b.y-a.y,b.x-a.x), c=Math.acos((r1*r1+d*d-r2*r2)/(2*r1*d)); return {x:a.x+r1*Math.cos(t+sg*c),y:a.y+r1*Math.sin(t+sg*c)}; }
  function figure(ex, q, f={}) {
    if (ex.mine) return ex.saved.pts.map(([x,y,v])=>({x,y,v}));
    if (ex.fig) { ex={...ex,id:ex.fig}; if (f.up) q=.12; }
    let A,K,H,S,E,W,hd,T,o={}; const l=LEN, w=f.short?(ex.id==="pushup"?.38:ex.id==="lunge"?.42:.58):1; q*=w;
    const g=w0=>f.short?w0:1, set=x=>{q=q/w*g(x)};
    if (ex.view==='front') {
      const id=ex.id, P=[], yo=id==='warrior'; let t=0, hy=.51, arm, leg=s=>({K:{x:s*.07,y:.26},A:{x:s*.08,y:.03}});
      if (id==='press') { t=(f.tilt||0)*17*q; arm=s=>{const k=f.even&&s<0?q*.35:q;return [mix(-25,80,k),mix(88,93,k)]}; }
      if (id==='lateral') arm=s=>{const k=f.even&&s<0?q*.35:q;return [mix(-80,f.high?38:4,k),mix(-80,f.high?42:f.bent?75:6,k)]};
      if (id==='jack') { set(.55); const k=f.feet?.05:q, dx=mix(.05,.2,k); hy=.03+Math.sqrt(.488**2-(dx-.06)**2)-.002; arm=()=>[mix(-78,72,q),mix(-80,88,q)]; leg=s=>{const A={x:s*dx,y:.03};return {A,K:mid({x:s*.06,y:hy},A)}}; }
      if (id==='tree') { t=f.tilt?16:0; arm=()=>f.hands?[-60,-75]:[70,100]; leg=s=>s>0?{K:{x:.05,y:.27},A:{x:.04,y:.03}}:f.foot?{K:{x:-.13,y:.28},A:{x:-.07,y:.06}}:{K:{x:-.27,y:.38},A:{x:-.04,y:.33}}; }
      if (yo) { hy=f.front?.45:.35; t=f.tilt?19:0; arm=()=>f.arms?[-45,-45]:[2,1]; leg=s=>{const H={x:s*.06,y:hy}, A=s>0?{x:.26,y:.03}:{x:-.06-Math.sqrt(Math.max(.01,.487**2-(hy-.03)**2)),y:.03};return {A,K:s>0?ik(H,A,l.thigh,l.shin,1):mid(H,A)}}; }
      if (id==='mountain') { t=f.tilt?14:0; arm=()=>f.hands?[-20,-10]:[80,90]; }
      const wide=(dx,h)=>{hy=h; leg=s=>{const H={x:s*.06,y:hy},A={x:s*dx,y:.03};return {A,K:ik(H,A,l.thigh,l.shin,s)}}};
      if (id==='triangle') { t=f.side?18:50; wide(.27,.03+Math.sqrt(.488**2-.21**2)); if(f.legs){const w0=leg; hy=.40; leg=s=>{const H={x:s*.06,y:hy},A={x:s*.27,y:.03};return {A,K:ik(H,A,l.thigh,l.shin,s)}};} arm=s=>f.arms&&s>0?[-75,-75]:[0,0]; }
      if (id==='goddess') { t=f.tilt?17:0; wide(.27,f.low?.455:.33); arm=()=>f.arms?[-60,-60]:[2,88]; }
      const H0={x:0,y:hy}, up=go(H0,90+t,l.torso), n=go({x:0,y:0},t,1), at=(c,s,r)=>({x:c.x+n.x*s*r,y:c.y+n.y*s*r});
      for (const [s,ix] of [[1,L],[-1,R]]) { const S=at(up,s,.095), m=d=>(s>0?d:180-d)+t, [ua,fa]=arm(s), E=go(S,m(ua),l.ua), W=go(E,m(fa),l.fa), g=leg(s);
        Object.entries({S,E,W,H:{x:s*.06,y:hy},K:g.K,A:g.A,T:{x:g.A.x+s*.035,y:g.A.y-.03},R:at(go(up,90+t,l.neck),s,.035)}).forEach(([k,v])=>P[ix[k]]=v); }
      P[0]=go(up,90+t,l.neck); return lm(P);
    }
    if (ex.id==='chair') {
      A={x:0,y:.03}; T={x:.1,y:0}; K=go(A,f.low?80:68,l.shin); H=go(K,f.low?112:148,l.thigh); const c=f.lean?30:62; S=go(H,c,l.torso);
      const u=f.arms?0:c+6; E=go(S,u,l.ua); W=go(E,u+2,l.fa); hd=go(S,c+12,l.neck);
    } else if (ex.id==='cobra') {
      H={x:0,y:f.hips?.15:.05}; K={x:-.245,y:.04}; A={x:-.48,y:.04}; T={x:-.56,y:.02}; const c=f.lift?11:35; S=go(H,c,l.torso);
      W={x:S.x+.02,y:0}; E=ik(S,W,l.ua,l.fa,-1); hd=go(S,c+35,l.neck);
    } else if (ex.id==='boat') {
      H={x:0,y:.05}; const c=f.chest?153:128, g1=f.legs?13:42; S=go(H,c,l.torso); K=go(H,g1,l.thigh); A=go(K,g1,l.shin); T=go(A,g1+50,l.foot*.8);
      E=go(S,-12,l.ua); W=go(E,-6,l.fa); hd=go(S,c-14,l.neck);
    } else if (['bridge','situp','legraise'].includes(ex.id)) {
      const id=ex.id; if(id==='bridge')set(.45); A={x:id==='bridge'&&f.feet?.345:.26,y:.04};
      if (id==='bridge') { S={x:-.29,y:.045}; H=go(S,mix(1,27,q),l.torso); }
      else { H={x:0,y:.06}; S=go(H,id==='situp'?mix(177,103,q):179,l.torso); }
      if (id==='legraise') { const a=mix(1,82,q); K=go(H,a,l.thigh); A=go(K,f.bent?a-62*q:a,l.shin); T=go(A,a+70,l.foot*.8); }
      else { if (f.feet&&id==='situp') A.y+=.13*q; K=ik(H,A,l.thigh,l.shin,1); T={x:A.x+.09,y:A.y-.03}; }
      if (id==='situp') { E=go(S,mix(-20,-35,q),l.ua); W=go(E,mix(150,100,q),l.fa); hd=go(S,mix(172,92,q),l.neck); }
      else { E=go(S,-3,l.ua); W=go(E,-2,l.fa); hd=go(S,178,l.neck); }
    } else if (ex.id==='dog') {
      A={x:f.legs?-.22:-.3,y:.05}; W={x:f.hips?.62:.34,y:0}; T={x:A.x+.08,y:0}; const lg=f.legs?.42:.488, d=l.torso+l.ua+l.fa-.002;
      H=ik(A,W,lg,d,1); S={x:mix(H.x,W.x,l.torso/d),y:mix(H.y,W.y,l.torso/d)}; E={x:mix(H.x,W.x,(l.torso+l.ua)/d),y:mix(H.y,W.y,(l.torso+l.ua)/d)};
      K=f.legs?ik(H,A,l.thigh,l.shin,1):mid(H,A); hd=go(S,-70,l.neck);
    } else if (ex.floor) {
      const pl=ex.id==='plank', b=pl?9:mix(20,10,q), full=l.shin+l.thigh+l.torso; A={x:-.44,y:.05};
      S=go(A,b,full); H=go(A,b,l.shin+l.thigh); const off=(f.sag?-.095:0)+(f.pike?.13:0); H.y+=off; if(H.y<.05)H.y=.05; K=go(A,b,l.shin); K.y+=off*.5;
      T={x:-.42,y:-.02}; const hand=-.44+full*Math.cos(20*D);
      if (pl) { E={x:S.x,y:.01}; W={x:S.x+.15,y:0}; } else { W={x:hand,y:0}; E=ik(S,W,l.ua,l.fa,-1); }
      hd=go(S,b+8,l.neck);
    } else if (ex.id==='lunge') {
      H={x:0,y:mix(.465,.28,q)}; const fA={x:.22,y:.03}, bA={x:mix(-.2,-.26,q),y:mix(.06,.09,q)};
      A=fA; K=ik(H,A,l.thigh,l.shin,1); T={x:.32,y:0}; o={A:bA,K:ik(H,bA,l.thigh,l.shin,1),T:{x:mix(-.13,-.18,q),y:0}};
      S=go(H,90-(f.lean?44*q:3),l.torso); E=go(S,-100,l.ua); W=go(E,-35,l.fa*.95); hd=go(S,88-(f.lean?35*q:0),l.neck);
    } else {
      A={x:0,y:.03}; T={x:.1,y:0}; const sq=ex.id==='squat';
      const sh=sq?mix(90,f.toe?35:66,q):90, th=sq?mix(90,f.toe?140:168,q):90, to=sq?mix(88,f.lean?24:56,q):90+(f.swing?24*q:0);
      K=go(A,sh,l.shin); H=go(K,th,l.thigh); S=go(H,to,l.torso);
      if (sq) { E=go(S,mix(-85,2,q),l.ua); W=go(E,mix(-75,4,q),l.fa); }
      else { E=go(S,mix(-90,f.drift?-40:-86,q),l.ua); W=go(E,mix(-84,f.drift?110:60,q),l.fa); }
      hd=go(S,to>85?90:mix(90,72,q),l.neck);
      const id=ex.id, chain=(a,b,c,ua,fa)=>{K=go(A,a,l.shin);H=go(K,b,l.thigh);S=go(H,c,l.torso);E=go(S,ua,l.ua);W=go(E,fa,l.fa);hd=go(S,Math.max(c,mix(90,c,.7)),l.neck)};
      if (id==='deadlift') { set(.62); chain(mix(90,f.knees?62:92,q),mix(90,f.knees?150:114,q),mix(88,24,q),mix(-88,f.far?-62:-112,q),mix(-88,f.far?-66:-108,q)); }
      if (id==='row') { set(.7); const c=mix(35,f.rise?68:35,q); chain(82,112,c,mix(-90,-165,q),mix(-88,-80,q)); }
      if (id==='frontraise') chain(90,90,90+(f.swing?24*q:0),mix(-86,f.high?52:f.swing?26:3,q),mix(-84,f.high?54:f.swing?28:5,q));
      if (id==='triceps') chain(90,90,90,mix(90,f.drop?38:88,q),mix(91,195,q));
      if (id==='wallsit') { chain(90,f.low?148:178,f.lean?62:90,-88,-20); A.x=0; }
      if (id==='kneeraise') { set(.55); chain(90,90,90+(f.swing?24*q:0),mix(-90,-130,q),mix(-80,-40,q)); o={A,K,T:{...T}}; K=go(H,mix(-90,f.swing?28:2,q),l.thigh); A=go(K,mix(-90,-94,q),l.shin); T={x:A.x+.09,y:A.y-.03}; }
    }
    const P=[], far=p=>({x:p.x-.012,y:p.y+.006});
    for (const [k,v] of Object.entries({S,E,W,H,K,A,T,R:hd})) { P[L[k]]=o[k]||far(v); P[R[k]]=v; }
    P[0]={x:hd.x+.05,y:hd.y-.005}; if(ex.floor)P[0]={x:hd.x+.045,y:hd.y-.03}; return lm(P);
  }
  const lm=P=>Array.from({length:33},(_,i)=>P[i]?{x:.5+P[i].x*.84,y:.95-P[i].y*.84,v:(i%2===0||i===0)?1:.95}:{x:0,y:0,v:0});
  // Demo: good rep, then a mistake, then good again
  function demo(ex, ms) {
    const T=ex.hold?3600:3400, n=Math.floor(ms/T), k=(ms%T)/T, F=ex.faults, bad=n%2===1&&F.length?F[(n>>1)%F.length]:{};
    if (ex.hold) { const s=Math.sin(k*Math.PI)>.25?bad:{}; return figure(ex,1,s); }
    return figure(ex,.5-.5*Math.cos(k*2*Math.PI),bad);
  }
  const BONES=[[11,12],[11,23],[12,24],[23,24],[11,13],[13,15],[12,14],[14,16],[23,25],[25,27],[27,31],[24,26],[26,28],[28,32]];
  return {ang,tilt,EX,Coach,custom,learn,figure,demo,BONES,measure};
})();

