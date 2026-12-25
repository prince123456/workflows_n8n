// Exam formats, checked Dec 2026. Admin and MCP can change them later.
// Section source: a comma list of pools or templates with counts, for example "gen:physics*35,physfacts*10".
// num = how many answers are typed in (numeric), free = typed answers carry no negative marks.
const S=(name,q,min,src,type='mcq',x={})=>({name,q,min,src,type,...x});
// timing: "section" locks each section to its own clock; "whole" lets students move between sections.
const E=(id,name,group,plus,minus,note,sections,timing='section')=>({id,name,group,plus,minus,note,sections,timing});
export const EXAMS=[
E('pte','PTE Academic','English',1,0,'About 2 hours 15 minutes and 22 task types since August 2025.',[S('Speaking and Writing',32,76,'speaking','speak'),S('Reading',15,30,'reading'),S('Listening',14,31,'listening','listen')]),
E('ielts-ac','IELTS Academic','English',1,0,'Computer-delivered from mid-2026.',[S('Listening',40,30,'listening','listen'),S('Reading',40,60,'reading'),S('Writing',2,60,'writing','write'),S('Speaking',3,14,'speaking','speak')]),
E('ielts-gt','IELTS General Training','English',1,0,'Computer-delivered from mid-2026.',[S('Listening',40,30,'listening','listen'),S('Reading',40,60,'reading'),S('Writing',2,60,'writing','write'),S('Speaking',3,14,'speaking','speak')]),
E('toefl','TOEFL iBT','English',1,0,'New format from 21 Jan 2026 (1-6 scale). The real test is adaptive; this practice is not.',[S('Reading',35,30,'reading'),S('Listening',35,29,'listening','listen'),S('Writing',3,23,'writing','write'),S('Speaking',3,8,'speaking','speak')]),
E('duolingo','Duolingo English Test','English',1,0,'About 1 hour and adaptive; this practice is not adaptive.',[S('Reading and grammar',20,20,'english'),S('Listening',10,15,'listening','listen'),S('Writing sample',1,5,'writing','write'),S('Speaking sample',1,3,'speaking','speak')]),
E('celpip','CELPIP General','English',1,0,'About 3 hours.',[S('Listening',38,50,'listening','listen'),S('Reading',38,58,'reading'),S('Writing',2,55,'writing','write'),S('Speaking',8,20,'speaking','speak')]),
E('gre','GRE General','Study abroad',1,0,'Shorter GRE, about 1h58.',[S('Analytical Writing',1,30,'writing','write'),S('Verbal Reasoning',27,41,'verbal*15,varc*12'),S('Quantitative Reasoning',27,47,'gen:quant')]),
E('gmat','GMAT','Study abroad',1,0,'3 sections of 45 minutes.',[S('Quantitative',21,45,'gen:quant'),S('Verbal',23,45,'verbal*11,varc*12'),S('Data Insights',20,45,'gen:data*20')]),
E('sat','Digital SAT','Study abroad',1,0,'The real test is section-adaptive.',[S('Reading and Writing',54,64,'sat*30,reading*24'),S('Math',44,70,'gen:math')]),
E('act','ACT (Enhanced)','Study abroad',1,0,'Science is optional.',[S('English',50,35,'english'),S('Math',45,50,'gen:math'),S('Reading',36,40,'reading'),S('Science',40,40,'science')]),
E('neet-ug','NEET UG','Medical',4,1,'180 questions in 180 minutes, +4/−1. Computer-based from 2027; NTA has yet to publish the full 2027 pattern.',[S('Physics',45,45,'gen:physics*35,physfacts*10'),S('Chemistry',45,45,'gen:chemistry*20,chemfacts*25'),S('Biology',90,90,'biology')],'whole'),
E('neet-pg','NEET PG','Medical',4,1,'180 questions in 210 minutes, five sections (2026).',[S('Pre and Para clinical',72,84,'preclinical'),S('Clinical',108,126,'clinical')]),
E('fmge','FMGE','Medical',1,0,'Two parts of 150, no negative marking.',[S('Part A',150,150,'preclinical'),S('Part B',150,150,'clinical')]),
E('usmle1','USMLE Step 1','Medical',1,0,'Since May 2026: 14 blocks of 30 minutes, up to 280 questions.',[S('Basic science blocks',280,420,'preclinical')]),
E('usmle2','USMLE Step 2 CK','Medical',1,0,'30-minute blocks from May 2026.',[S('Clinical knowledge blocks',318,480,'clinical')]),
E('plab1','PLAB 1 (UKMLA AKT)','Medical',1,0,'180 questions in 3 hours.',[S('Applied knowledge',180,180,'clinical')]),
E('nclex','NCLEX-RN','Medical',1,0,'Adaptive, 85-150 items, 5 hours (test plan April 2026). Practice is not adaptive.',[S('Client needs',85,300,'nursing')]),
E('jee','JEE Main (Paper 1)','Entrance',4,1,'75 questions in 3 hours. Each subject has 20 multiple-choice and 5 numerical questions, +4/−1.',[S('Mathematics',25,60,'gen:maths','mcq',{num:5}),S('Physics',25,60,'gen:physics*20,physfacts*5','mcq',{num:5}),S('Chemistry',25,60,'gen:chemistry*15,chemfacts*10','mcq',{num:5})],'whole'),
E('gate-cs','GATE Computer Science','Entrance',1,0.33,'65 questions in 3 hours. The real paper has 1-mark and 2-mark questions; practice gives 1 mark each.',[S('General Aptitude',10,27,'gen:aptitude'),S('Core Computer Science',55,153,'gen:cs*35,cs*20','mcq',{num:15,free:1})],'whole'),
E('cat','CAT','Entrance',3,1,'68 questions, 40 minutes per section, +3/−1. Typed answers carry no negative marks.',[S('VARC',24,40,'varc*16,va*8'),S('DILR',22,40,'gen:di','mcq',{num:7,free:1}),S('Quantitative Aptitude',22,40,'gen:quant','mcq',{num:8,free:1})]),
E('clat','CLAT UG','Entrance',1,0.25,'120 questions, 120 minutes.',[S('English',24,24,'reading'),S('Current affairs and GK',28,28,'gk'),S('Legal reasoning',32,32,'legal'),S('Logical reasoning',24,24,'gen:reason'),S('Quantitative',12,12,'gen:data')],'whole'),
E('cuet-gat','CUET UG General Test','Entrance',5,1,'50 questions, 60 minutes. NTA may change the 2027 pattern.',[S('General knowledge',18,20,'gk'),S('Quantitative',17,22,'gen:quant'),S('Reasoning',15,18,'gen:reason')],'whole'),
E('upsc','UPSC Prelims GS Paper 1','Government',2,0.66,'100 questions, 2 hours.',[S('General Studies',100,120,'gk')]),
E('ssc-cgl','SSC CGL Tier 1','Government',2,0.5,'100 questions, 15 minutes per section.',[S('Reasoning',25,15,'gen:reason'),S('General awareness',25,15,'gk'),S('Quantitative',25,15,'gen:quant*20,gen:data*5'),S('English',25,15,'english')]),
E('ibps-po','IBPS PO Prelims','Government',1,0.25,'100 questions, 20 minutes per section.',[S('English',30,20,'reading*8,english*22'),S('Quantitative',35,20,'gen:data*10,gen:quant*25'),S('Reasoning',35,20,'gen:puzzle*16,gen:reason*19')])
];
