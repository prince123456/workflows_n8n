// Exam formats (checked Dec 2026) and ORIGINAL starter questions. Admin / MCP can change both later.
// Section: [name, questions, minutes, source, type]  source: pool name, or gen:quant / gen:reason
const S=(name,q,min,src,type='mcq')=>({name,q,min,src,type});
const E=(id,name,group,plus,minus,note,sections)=>({id,name,group,plus,minus,note,sections});
export const EXAMS=[
E('pte','PTE Academic','English',1,0,'About 2 hours, 22 task types. Practice covers a subset of task types.',[S('Speaking',8,20,'speaking','speak'),S('Writing',3,40,'writing','write'),S('Reading',15,30,'reading'),S('Listening',15,35,'listening','listen')]),
E('ielts-ac','IELTS Academic','English',1,0,'Computer-delivered from mid-2026.',[S('Listening',40,30,'listening','listen'),S('Reading',40,60,'reading'),S('Writing',2,60,'writing','write'),S('Speaking',3,14,'speaking','speak')]),
E('ielts-gt','IELTS General Training','English',1,0,'Computer-delivered from mid-2026.',[S('Listening',40,30,'listening','listen'),S('Reading',40,60,'reading'),S('Writing',2,60,'writing','write'),S('Speaking',3,14,'speaking','speak')]),
E('toefl','TOEFL iBT','English',1,0,'New format from 21 Jan 2026 (1-6 scale). The real test is adaptive; this practice is not.',[S('Reading',35,30,'reading'),S('Listening',35,29,'listening','listen'),S('Writing',3,23,'writing','write'),S('Speaking',3,8,'speaking','speak')]),
E('duolingo','Duolingo English Test','English',1,0,'About 1 hour and adaptive; this practice is not adaptive.',[S('Reading and grammar',20,20,'grammar'),S('Listening',10,15,'listening','listen'),S('Writing sample',1,5,'writing','write'),S('Speaking sample',1,3,'speaking','speak')]),
E('celpip','CELPIP General','English',1,0,'About 3 hours.',[S('Listening',38,50,'listening','listen'),S('Reading',38,58,'reading'),S('Writing',2,55,'writing','write'),S('Speaking',8,20,'speaking','speak')]),
E('gre','GRE General','Study abroad',1,0,'Shorter GRE, about 1h58.',[S('Analytical Writing',1,30,'writing','write'),S('Verbal Reasoning',27,41,'verbal'),S('Quantitative Reasoning',27,47,'gen:quant')]),
E('gmat','GMAT','Study abroad',1,0,'3 sections of 45 minutes.',[S('Quantitative',21,45,'gen:quant'),S('Verbal',23,45,'verbal'),S('Data Insights',20,45,'gen:reason')]),
E('sat','Digital SAT','Study abroad',1,0,'The real test is section-adaptive.',[S('Reading and Writing',54,64,'grammar'),S('Math',44,70,'gen:quant')]),
E('act','ACT (Enhanced)','Study abroad',1,0,'Science is optional.',[S('English',50,35,'grammar'),S('Math',45,50,'gen:quant'),S('Reading',36,40,'reading'),S('Science',40,40,'science')]),
E('neet-ug','NEET UG','Medical',4,1,'180 questions, 180 minutes, +4/-1.',[S('Physics',45,45,'physics'),S('Chemistry',45,45,'chemistry'),S('Biology',90,90,'biology')]),
E('neet-pg','NEET PG','Medical',4,1,'180 questions in 210 minutes, five sections (2026).',[S('Pre and Para clinical',72,84,'preclinical'),S('Clinical',108,126,'clinical')]),
E('fmge','FMGE','Medical',1,0,'Two parts of 150, no negative marking.',[S('Part A',150,150,'preclinical'),S('Part B',150,150,'clinical')]),
E('usmle1','USMLE Step 1','Medical',1,0,'Since May 2026: 14 blocks of 30 minutes, up to 280 questions.',[S('Basic science blocks',280,420,'preclinical')]),
E('usmle2','USMLE Step 2 CK','Medical',1,0,'30-minute blocks from May 2026.',[S('Clinical knowledge blocks',318,480,'clinical')]),
E('plab1','PLAB 1 (UKMLA AKT)','Medical',1,0,'180 questions in 3 hours.',[S('Applied knowledge',180,180,'clinical')]),
E('nclex','NCLEX-RN','Medical',1,0,'Adaptive, 85-150 items, 5 hours (test plan April 2026). Practice is not adaptive.',[S('Client needs',85,300,'nursing')]),
E('jee','JEE Main (Paper 1)','Entrance',4,1,'75 questions, 3 hours.',[S('Physics',25,60,'physics'),S('Chemistry',25,60,'chemistry'),S('Mathematics',25,60,'maths')]),
E('gate-cs','GATE Computer Science','Entrance',1,0.33,'65 questions, 100 marks, 3 hours. Practice scores each question as 1 mark.',[S('General Aptitude',10,27,'gen:reason'),S('Core Computer Science',55,153,'cs')]),
E('cat','CAT','Entrance',3,1,'68 questions, 40 minutes per section.',[S('VARC',24,40,'verbal'),S('DILR',22,40,'gen:reason'),S('Quantitative Aptitude',22,40,'gen:quant')]),
E('clat','CLAT UG','Entrance',1,0.25,'120 questions, 120 minutes.',[S('English',24,24,'reading'),S('Current affairs and GK',28,28,'gk'),S('Legal reasoning',32,32,'legal'),S('Logical reasoning',24,24,'gen:reason'),S('Quantitative',12,12,'gen:quant')]),
E('cuet-gat','CUET UG General Test','Entrance',5,1,'50 questions, 60 minutes. NTA may change the 2027 pattern.',[S('General knowledge',18,20,'gk'),S('Quantitative',17,22,'gen:quant'),S('Reasoning',15,18,'gen:reason')]),
E('upsc','UPSC Prelims GS Paper 1','Government',2,0.66,'100 questions, 2 hours.',[S('General Studies',100,120,'gk')]),
E('ssc-cgl','SSC CGL Tier 1','Government',2,0.5,'100 questions, 15 minutes per section.',[S('Reasoning',25,15,'gen:reason'),S('General awareness',25,15,'gk'),S('Quantitative',25,15,'gen:quant'),S('English',25,15,'grammar')]),
E('ibps-po','IBPS PO Prelims','Government',1,0.25,'100 questions, 20 minutes per section.',[S('English',30,20,'grammar'),S('Quantitative',35,20,'gen:quant'),S('Reasoning',35,20,'gen:reason')])
];
// MCQ rows: question|correct|wrong|wrong|wrong|explanation
const P={
grammar:`Neither of the reports ___ ready yet.|is|are|were|have been|"Neither of" takes a singular verb in formal English.
She has lived in Pune ___ 2019.|since|for|from|during|"Since" marks a starting point.
If I ___ more time, I would learn Spanish.|had|have|will have|would have|Second conditional uses the past simple.
The committee insisted that he ___ present.|be|is|was|will be|The subjunctive follows "insist that".
Choose the correct sentence.|Walking home, I saw a rainbow.|Walking home, a rainbow appeared to me.|Walking home, the sky showed a rainbow.|Walking home, there was a rainbow.|The modifier must describe the subject.
By next June, they ___ the bridge.|will have completed|complete|have completed|had completed|Future perfect for completion before a future time.
The data ___ consistent with our hypothesis, the authors report.|are|am|be|being|"Data" is treated as plural in academic writing.
He is one of those people who ___ early.|arrive|arrives|is arriving|has arrived|"Who" refers to the plural "people".
The manager, along with her staff, ___ attending.|is|are|were|have been|"Along with" does not make the subject plural.
The new phone is ___ than the old one.|lighter|more light|lightest|the lighter|One-syllable adjectives take -er.`,
verbal:`Choose the word closest in meaning to "mitigate".|alleviate|aggravate|ignore|imitate|To mitigate is to make less severe.
Choose the antonym of "ephemeral".|enduring|fleeting|fragile|obscure|Ephemeral means short-lived.
The scientist was ___: she accepted nothing without evidence.|sceptical|credulous|lethargic|effusive|Demanding evidence shows scepticism.
His ___ answer left everyone unsure of his position.|equivocal|candid|emphatic|concise|Equivocal means open to more than one reading.
"All roses are flowers. Some flowers fade quickly." Which must be true?|All roses are flowers.|Some roses fade quickly.|No roses fade quickly.|All flowers are roses.|Only the given statement is certain.
Sales rose after a new advert. Which most weakens the claim that the advert caused it?|A rival closed the same week.|The advert was colourful.|Staff liked the advert.|The advert cost little.|It offers another cause.
Choose the word closest in meaning to "pragmatic".|practical|dogmatic|dramatic|theoretical|Pragmatic means concerned with what works.
The plan was praised for its ___: it did much with very few resources.|frugality|opulence|ambiguity|volatility|Frugality is economy with resources.`,
reading:`Passage: Urban trees lower street temperatures by shading surfaces and releasing water vapour. The effect is strongest where canopy is continuous.\\nWhat strengthens the cooling effect?|Continuous canopy|Wider roads|Darker paving|Taller buildings|The last sentence states it.
Passage: Honeybees share the location of food through a waggle dance. Its angle shows direction relative to the sun; its duration shows distance.\\nWhat does the duration indicate?|Distance|Direction|Food quality|Colony size|Stated directly.
Passage: Early libraries chained books to shelves because copying by hand made each volume costly. Printing made chains unnecessary.\\nWhy were books chained?|They were expensive|They were heavy|They were secret|Shelves were weak|Cost of hand copying.
Passage: A study found that students who slept after learning recalled more than those who stayed awake, even when both rested their eyes.\\nThe study suggests that sleep|aids memory|improves eyesight|replaces study|reduces learning|Recall was higher after sleep.
Passage: Desalination can supply dry coasts with drinking water, but it uses much energy and leaves concentrated brine that must be managed.\\nWhich drawback is mentioned?|High energy use|Poor taste|Slow delivery|Low demand|Energy and brine are named.
Passage: The museum extended evening hours. Visits by working adults rose, while weekend numbers stayed flat.\\nWhich group visited more after the change?|Working adults|Schoolchildren|Weekend tourists|Retired people|Stated directly.`,
listening:`Good morning. The library will close at six on Friday instead of eight, because of electrical work.\\nWhy is the library closing early?|Electrical work|A public holiday|Staff training|Bad weather|The reason is given at the end.
For your assignment, submit a report of no more than fifteen hundred words by Monday the twelfth.\\nWhat is the word limit?|1500|1200|5000|500|Fifteen hundred.
I wanted to book the blue room, but it is taken, so we will meet in the green room on the second floor.\\nWhere will they meet?|Green room|Blue room|Library|Ground floor hall|The blue room is taken.
The number fifty bus no longer stops at the station. Take the number fifteen from outside the post office.\\nWhich bus should you take?|15|50|5|16|Fifteen, not fifty.
Our survey shows most students prefer recorded lectures for revision, although they still value live classes for asking questions.\\nWhy do students value live classes?|To ask questions|To save time|To revise|To record them|Stated at the end.
The tour costs twelve pounds for adults and seven for students with a valid card.\\nHow much does a student pay?|7 pounds|12 pounds|17 pounds|5 pounds|Seven with a card.`,
science:`A plant kept in darkness stops making glucose mainly because|light-dependent reactions stop|roots stop absorbing|oxygen runs out|chlorophyll becomes glucose|Light supplies the energy.
In an experiment, the variable deliberately changed is the|independent variable|dependent variable|control|constant|By definition.
A graph shows volume halving when pressure doubles. This relationship is|inverse|direct|random|exponential growth|Boyle's law.
Why repeat a measurement several times?|To reduce random error|To change the hypothesis|To remove all systematic error|To add variables|Averaging reduces random error.`,
physics:`The SI unit of force is the|newton|joule|watt|pascal|F = ma.
A body moves in a circle at constant speed. Its acceleration points|towards the centre|along the tangent|away from the centre|nowhere, it is zero|Centripetal acceleration.
Two 6 ohm resistors in parallel give|3 ohm|12 ohm|6 ohm|36 ohm|Product over sum.
The escape speed from a planet does not depend on the|mass of the escaping body|mass of the planet|radius of the planet|gravitational constant|v = sqrt(2GM/R).
In an isothermal process of an ideal gas, the change in internal energy is|zero|positive|negative|equal to work done|U depends only on temperature.
The de Broglie wavelength of a particle of momentum p is|h/p|p/h|hp|h/p squared|Lambda = h/p.`,
chemistry:`The number of moles in 36 g of water is|2|1|18|36|Molar mass 18 g/mol.
The pH of 0.001 M HCl is about|3|1|11|7|pH = -log(0.001).
The hybridisation of carbon in ethene is|sp2|sp|sp3|dsp2|Three sigma bonds or regions per carbon.
Which is the most electronegative element?|Fluorine|Oxygen|Chlorine|Nitrogen|Pauling scale maximum.
A catalyst changes the|activation energy|enthalpy of reaction|equilibrium constant|free energy change|It offers a lower-energy path.
The shape of a methane molecule is|tetrahedral|square planar|trigonal planar|linear|Four bonding pairs.`,
biology:`The site of aerobic ATP synthesis in eukaryotes is the|mitochondrion|ribosome|Golgi body|lysosome|Oxidative phosphorylation.
DNA replication is|semi-conservative|conservative|dispersive|random|Shown by Meselson and Stahl.
Which blood cells carry oxygen?|Erythrocytes|Neutrophils|Platelets|Lymphocytes|They contain haemoglobin.
Stomata are mainly regulated by|guard cells|companion cells|sieve tubes|root hairs|Guard cell turgor.
Insulin is secreted by pancreatic|beta cells|alpha cells|delta cells|acinar cells|Islets of Langerhans.
Crossing over occurs during|pachytene|leptotene|anaphase II|telophase I|Prophase I of meiosis.`,
maths:`The derivative of x^3 at x = 2 is|12|8|6|4|3x^2.
The sum of roots of x^2 - 7x + 10 = 0 is|7|10|-7|3|-b/a.
The integral of 2x from 0 to 3 is|9|6|3|18|x^2 evaluated.
The number of ways to choose 2 from 6 is|15|30|12|36|6C2.
sin^2 30 + cos^2 30 equals|1|0|0.5|2|Pythagorean identity.
The determinant of [[2,1],[3,4]] is|5|11|8|3|8 - 3.`,
cs:`Worst-case time of binary search on n sorted items is|O(log n)|O(n)|O(n log n)|O(1)|The range halves each step.
Which structure gives FIFO order?|Queue|Stack|Binary heap|Hash table|First in, first out.
A deadlock requires all of mutual exclusion, hold and wait, no preemption and|circular wait|starvation|paging|aging|Coffman conditions.
A relation is in BCNF if every determinant is a|superkey|foreign key|prime attribute|non-key|Definition of BCNF.
Which protocol is connection-oriented?|TCP|UDP|IP|ICMP|TCP sets up a connection.
A full binary tree with 10 internal nodes has how many leaves?|11|10|20|9|Leaves = internal + 1.
Which sort is stable in its standard form?|Merge sort|Quick sort|Heap sort|Selection sort|Merge keeps equal keys in order.`,
preclinical:`Which nerve is most at risk in a fracture of the surgical neck of the humerus?|Axillary|Radial|Ulnar|Median|It winds around the surgical neck.
The rate-limiting enzyme of glycolysis is|phosphofructokinase-1|hexokinase|pyruvate kinase|enolase|Main control point.
Deficiency of which vitamin causes scurvy?|Vitamin C|Vitamin D|Vitamin B12|Vitamin K|Needed for collagen hydroxylation.
Which drug irreversibly inhibits cyclo-oxygenase?|Aspirin|Ibuprofen|Paracetamol|Naproxen|It acetylates the enzyme.
Reed-Sternberg cells are characteristic of|Hodgkin lymphoma|multiple myeloma|CML|Burkitt lymphoma|Diagnostic hallmark.
The pacemaker of the normal heart is the|SA node|AV node|bundle of His|Purkinje network|Fastest intrinsic rate.
Gram-positive cocci in clusters that are coagulase positive are|Staphylococcus aureus|Streptococcus pyogenes|Staphylococcus epidermidis|Enterococcus|Coagulase separates S. aureus.
Antidote for paracetamol poisoning is|N-acetylcysteine|naloxone|atropine|flumazenil|Restores glutathione.`,
clinical:`A 60-year-old has crushing chest pain and ST elevation in II, III and aVF. The infarct is|inferior|anterior|lateral|posterior only|These are inferior leads.
First-line drug for anaphylaxis is|intramuscular adrenaline|intravenous hydrocortisone|oral antihistamine|nebulised salbutamol|Adrenaline must not be delayed.
A child has barking cough and inspiratory stridor. Most likely diagnosis?|Croup|Asthma|Bronchiolitis|Pneumonia|Classic for viral croup.
Right iliac fossa pain with anorexia and migration from the umbilicus suggests|appendicitis|cholecystitis|pancreatitis|diverticulitis|Typical history.
A woman at 34 weeks has BP 170/112 and proteinuria. The diagnosis is|pre-eclampsia|gestational hypertension|chronic hypertension|eclampsia|Proteinuria without seizure.
Initial fluid in adult septic shock is usually|isotonic crystalloid|5% dextrose|hypotonic saline|albumin only|Crystalloids are first choice.
A patient on warfarin with life-threatening bleeding should receive|prothrombin complex concentrate and vitamin K|protamine|platelets alone|tranexamic acid alone|Rapid reversal.
Sudden painless loss of vision like a curtain suggests|retinal detachment|cataract|conjunctivitis|presbyopia|Needs urgent ophthalmology.`,
nursing:`Which client should the nurse assess first?|One with new stridor|One requesting pain relief for a chronic ache|One awaiting discharge teaching|One with a low-grade fever|Airway comes first.
Before giving digoxin, the nurse should check the|apical pulse|blood glucose|temperature|pupil size|Withhold if bradycardic and follow policy.
The most effective way to prevent spread of infection is|hand hygiene|wearing a mask at all times|isolating every client|prophylactic antibiotics|Core standard precaution.
Which task may be delegated to unlicensed assistive personnel?|Measuring intake and output|Initial assessment|Patient teaching|Care planning|Stable, routine task.
A client receiving blood develops chills and back pain. First action?|Stop the transfusion|Slow the rate|Give an antipyretic|Document and monitor|Suspected haemolytic reaction.
Which finding suggests hypoglycaemia?|Sweating and tremor|Fruity breath|Polyuria|Dry skin|Adrenergic signs.`,
gk:`Which Article of the Indian Constitution abolishes untouchability?|Article 17|Article 14|Article 19|Article 21|Part III.
The Reserve Bank of India was established in|1935|1947|1949|1969|It began on 1 April 1935.
The Tropic of Cancer does NOT pass through|Odisha|Gujarat|Tripura|Mizoram|It crosses eight states, not Odisha.
Money Bills can be introduced only in the|Lok Sabha|Rajya Sabha|either House|a joint sitting|Article 109.
The Indus Valley site with a dockyard is|Lothal|Kalibangan|Banawali|Ropar|In Gujarat.
The 73rd Amendment deals with|Panchayati Raj|municipalities|anti-defection|GST|The 74th covers municipalities.
Which gas is most abundant in the atmosphere?|Nitrogen|Oxygen|Argon|Carbon dioxide|About 78 percent.
Who chaired the Drafting Committee of the Constitution?|B. R. Ambedkar|Rajendra Prasad|Jawaharlal Nehru|Sardar Patel|Appointed in 1947.
The headquarters of ISRO is in|Bengaluru|Sriharikota|Hyderabad|Ahmedabad|Antariksh Bhavan.
The Fundamental Duties were added by the|42nd Amendment|44th Amendment|52nd Amendment|61st Amendment|In 1976.`,
legal:`Principle: A contract with a minor is void. Facts: A 16-year-old agrees to buy a bike on credit. The agreement is|void|valid|voidable by the seller only|valid if written|Apply the principle.
Principle: One who causes harm by breach of a duty of care is liable. A shop leaves a wet floor unmarked and a buyer slips. The shop is|liable|not liable|liable only if intended|liable only to staff|Duty breached.
Principle: Volenti non fit injuria, consent bars a claim. A boxer is hurt by a lawful punch. He|cannot claim|can claim damages|can claim only medical costs|can claim if he lost|He consented to the risk.
Principle: Theft requires dishonest intent. A takes B's umbrella believing it is his own. A has committed|no theft|theft|robbery|extortion|No dishonest intent.
Principle: An offer must be communicated. R finds a lost dog without knowing of the reward. R can claim the reward|no, the offer was not known to him|yes, always|yes, if poor|only half|No acceptance of an unknown offer.`
};
const W={writing:['Some people think university education should be free. Discuss both views and give your opinion. (250+ words)','Your neighbour often plays loud music late at night. Write a polite letter or email explaining the problem and suggesting a solution. (150+ words)','"Technology makes people less able to think for themselves." To what extent do you agree? Support with reasons and examples.','Summarise in one sentence: Remote work saves commuting time and widens hiring pools, but can weaken informal learning and blur the line between work and home.'],
speaking:['Describe a skill you would like to learn and explain why. (1-2 minutes)','Read aloud: Scientists monitor glaciers because their retreat affects water supplies for millions of people downstream.','A friend has two job offers in different cities. Give your advice. (60 seconds)','Talk about a place you visit often and what you like about it. (1 minute)']};
export function seedRows(){
  const out=[];
  for(const [pool,txt] of Object.entries(P))for(const line of txt.split('\n')){
    const [stem,a,b,c,d,ex]=line.split('|').map(s=>s.replace(/\\n/g,'\n'));
    let passage='',q=stem;
    if(stem.includes('\n'))[passage,q]=stem.split('\n');
    out.push({pool,type:pool==='listening'?'listen':'mcq',passage,stem:q,options:[a,b,c,d],answer:0,explain:ex});
  }
  for(const [pool,list] of Object.entries(W))for(const s of list)out.push({pool,type:pool==='writing'?'write':'speak',passage:'',stem:s,options:[],answer:0,explain:''});
  return out;
}
// Deterministic maths / reasoning generators: the same seed always gives the same question.
export function rng(seed){let h=2166136261;for(const c of String(seed))h=Math.imul(h^c.charCodeAt(0),16777619);return()=>{h=Math.imul(h^(h>>>15),2246822507);h=Math.imul(h^(h>>>13),3266489909);return((h^=h>>>16)>>>0)/4294967296}}
const int=(r,a,b)=>a+Math.floor(r()*(b-a+1));
const num=(stem,ans,explain,r,unit='')=>{const set=new Set([ans]);const step=Math.max(1,Math.round(Math.abs(ans)*0.08));let i=0;while(set.size<4&&i++<50)set.add(ans+(r()<.5?-1:1)*step*int(r,1,4));return{stem,options:[...set].map(v=>v+unit),answer:0,explain}};
const GEN={
quant:[
 r=>{const p=int(r,2,18)*5,n=int(r,4,60)*20;return num(`What is ${p}% of ${n}?`,p*n/100,`${p}/100 x ${n}`,r)},
 r=>{const c=int(r,4,90)*20,p=int(r,1,8)*5;return num(`An item costing Rs ${c} is sold at ${p}% profit. What is the selling price?`,c*(100+p)/100,`${c} x (100+${p})/100`,r)},
 r=>{const x=int(r,3,40),a=int(r,2,12),b=int(r,1,60);return num(`Solve for x: ${a}x + ${b} = ${a*x+b}`,x,`x = (${a*x+b} - ${b}) / ${a}`,r)},
 r=>{const s=int(r,6,30)*5,t=int(r,2,9);return num(`A train travels at ${s} km/h for ${t} hours. How far does it go?`,s*t,'distance = speed x time',r,' km')},
 r=>{const p=int(r,5,80)*100,R=int(r,3,15),t=int(r,2,6);return num(`Simple interest on Rs ${p} at ${R}% a year for ${t} years is:`,p*R*t/100,'SI = PRT/100',r)},
 r=>{const a=int(r,2,9),b=int(r,2,9),k=int(r,4,30);return num(`Two numbers are in the ratio ${a}:${b} and their sum is ${(a+b)*k}. What is the larger number?`,Math.max(a,b)*k,`One part = ${k}`,r)},
 r=>{const m=int(r,20,90),d=int(r,2,9);return num(`The average of ${m-d*2}, ${m-d}, ${m}, ${m+d} and ${m+d*2} is:`,m,'Symmetric values average to the middle one.',r)},
 r=>{const a=int(r,2,8),k=int(r,2,9);return num(`A can do a job in ${a*k} days and B in ${a*k*(a-1)} days. Working together, how many days do they need?`,k*(a-1),'Add the daily work rates.',r,' days')}],
reason:[
 r=>{const a=int(r,2,40),d=int(r,3,19);return num(`Find the next number: ${[0,1,2,3].map(i=>a+d*i).join(', ')}, ?`,a+4*d,`Common difference ${d}`,r)},
 r=>{const a=int(r,2,9),m=int(r,2,4);return num(`Find the next number: ${[0,1,2,3].map(i=>a*m**i).join(', ')}, ?`,a*m**4,`Multiply by ${m}`,r)},
 r=>{const n=int(r,4,40),k=int(r,1,9);return num(`Find the next number: ${[0,1,2,3].map(i=>(n+i)**2+k).join(', ')}, ?`,(n+4)**2+k,`Consecutive squares plus ${k}`,r)},
 r=>{const names=['Asha','Ravi','Meena','Karan','Divya','Imran','Neel','Sara'].sort(()=>r()-.5).slice(0,4);return{stem:`${names[0]} is taller than ${names[1]}. ${names[1]} is taller than ${names[2]}. ${names[3]} is shorter than ${names[2]}. Who is second tallest?`,options:[names[1],names[0],names[2],names[3]],answer:0,explain:names.join(' > ')}},
 r=>{const w=['PLANET','MARKET','BRIDGE','SILVER','GARDEN','CANDLE','FOREST','ROCKET'][int(r,0,7)],k=int(r,1,6),sh=(s,n)=>[...s].map(c=>String.fromCharCode((c.charCodeAt(0)-65+n)%26+65)).join('');return{stem:`In a code every letter moves ${k} step(s) forward. How is ${w} written?`,options:[sh(w,k),sh(w,k+1),sh(w,k+2),sh(w,26-k)],answer:0,explain:`Shift each letter by ${k}.`}},
 r=>{const a=int(r,3,15),b=int(r,3,15);return num(`You walk ${a*3} m north, then ${b*4} m east, then ${a*3} m south. How far are you from the start?`,b*4,'North and south cancel.',r,' m')},
 r=>{const a=int(r,20,60),b=int(r,20,60),c=int(r,5,19);return num(`In a group, ${a} like tea, ${b} like coffee and ${c} like both. How many like at least one?`,a+b-c,'A + B - both',r)}]
};
export function generate(kind,seed){const r=rng(seed);const list=GEN[kind];const q=list[int(r,0,list.length-1)](r);return{...q,passage:'',type:'mcq'}}
