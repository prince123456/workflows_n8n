// Full-length, original practice papers written for this site. Not real or official exam material.
const M=(stem,options,answer,explain='')=>({type:'mcq',stem,options,answer,explain});
const G=(stem,answer,explain='')=>({type:'gap',stem,options:[],answer:[].concat(answer),explain});
const TF=(stem,a,explain)=>M(stem,['TRUE','FALSE','NOT GIVEN'],['T','F','N'].indexOf(a),explain);
const YN=(stem,a,explain)=>M(stem,['YES','NO','NOT GIVEN'],['Y','N','G'].indexOf(a),explain);
const W=(stem,passage='')=>({type:'write',stem,passage,options:[],answer:0,explain:''});
const SP=(stem)=>({type:'speak',stem,options:[],answer:0,explain:''});
const part=(title,intro,questions,extra={})=>({title,intro,questions,...extra});
const gapNote='Write NO MORE THAN TWO WORDS AND/OR A NUMBER for each answer.';

const L1=`Officer: Good afternoon, Larkfield Field Studies Centre, how can I help?
Caller: Hello. I'd like to book a residential course for a group from my college.
Officer: Of course. Can I take your name first?
Caller: It's Priya Raman. That's R, A, M, A, N.
Officer: Thank you. And the name of the college?
Caller: Westbrook College.
Officer: Which course were you interested in?
Caller: We looked at the coastal one, but our students are studying rivers this term, so the freshwater ecology course, please.
Officer: Fine. When would you like to come? We have the week beginning the third of May, or the week beginning the seventeenth.
Caller: The third is during our exams, so the seventeenth of May.
Officer: And how many students?
Caller: I first thought twenty-four, but two have dropped out, so it's twenty-two.
Officer: Plus staff?
Caller: Three members of staff.
Officer: Accommodation is either in the main house or in the lodge. The lodge is cheaper but it's a ten-minute walk.
Caller: We'll take the lodge. The walk will do them good.
Officer: The price per student is one hundred and eighty-five pounds. That includes all meals, but not the hire of waterproof boots.
Caller: Right. Is there a deposit?
Officer: Yes, fifteen per cent, payable by the end of February.
Caller: Should they bring their own equipment?
Officer: We supply nets and sample trays. The one thing everyone must bring is a notebook, preferably a waterproof one. Laptops aren't needed.
Caller: Any dietary arrangements?
Officer: Just email us a list of allergies at least two weeks before you arrive.
Caller: And how do we get there from the station?
Officer: There's no bus on Mondays, so we can send our minibus if you tell us your arrival time.`;
const L2=`Good morning, everyone, and welcome to the volunteer induction at Harrowgate Botanical Garden. The garden was not, as many visitors assume, laid out as a public park. It began in 1874 as a collection of medicinal plants for the city's hospital, and only opened to the public some thirty years later.
Our biggest challenge at the moment is not money, which surprises people, nor visitor numbers, which are healthy. It is drainage: the lower third of the site floods after heavy rain, and several specimen trees are suffering.
If you're choosing when to volunteer, please note that weekday mornings are already fully staffed. Where we are really short is at weekends.
New volunteers often expect to start with planting. In fact, for your first month you'll shadow an experienced volunteer, whatever your background.
We do ask one thing of everybody: a minimum commitment of six months. There's no fee and no uniform, though you'll be lent a green fleece.
Now, the teams. The glasshouse team works indoors all year, so it suits anyone who dislikes the cold, but be warned that it is very humid. The seed bank team does careful, seated work cleaning and labelling seeds, and it's ideal if you prefer to avoid heavy lifting. The woodland team does the most physically demanding work of all, clearing fallen branches and repairing paths. The education team meets school parties, so you'll need a police background check before you can join. And the library team is the only one that requires some previous experience, because the old catalogue is partly in Latin.`;
const L3=`Tutor: So, how's the project on commuting and wellbeing going?
Ben: We've narrowed it. We started out wanting to compare car, bus and bicycle users, but there was too much to cover.
Aisha: So now we're looking only at how predictable the journey is, rather than how long it takes.
Tutor: Good. What made you change?
Aisha: One paper we read found that people tolerated a long trip quite well if it took the same time every day.
Ben: I was more convinced by the gap in the literature. Hardly anyone has studied students; it's nearly all office workers.
Tutor: And your method?
Ben: We were going to use an online survey.
Tutor: Were?
Aisha: We piloted it and people couldn't remember last week's journeys accurately. So we'll ask participants to keep a diary for ten days.
Tutor: How many participants?
Ben: We're aiming for forty, though thirty would be acceptable.
Tutor: What worries you most?
Aisha: Not recruitment. It's that people will stop filling in the diary halfway through.
Tutor: A small reward helps. The department can't give cash, but it can give printing credit.
Ben: That would work.
Tutor: For analysis, don't just report averages. Look at the variation for each person.
Aisha: We'd thought of using a scatter plot.
Tutor: Fine. And be careful in your discussion: a link between unpredictability and stress doesn't show that one causes the other. Poor sleep, for instance, might affect both.
Ben: Should we measure sleep then?
Tutor: Yes, add one question on it. Your draft introduction is due on the ninth, and keep it under eight hundred words.`;
const L4=`Today I want to talk about how towns told the time before national standards. For most of history, noon was simply the moment when the sun stood highest where you happened to be. A sundial gave local time, and because the earth rotates, a town to the west reached noon later than a town to the east. One degree of longitude makes a difference of four minutes.
This caused little trouble while people travelled on foot or on horseback. The problem became serious with the railway. A timetable printed using one town's time was wrong at the next station, and there was a real danger of collisions on single lines, where trains relied on timing to avoid each other.
In Britain, the railway companies adopted the time of the Royal Observatory at Greenwich during the eighteen forties. The signal was distributed by electric telegraph, which ran conveniently beside the tracks. Some towns resisted. A few public clocks were fitted with two minute hands, one for local time and one for London time. Britain did not make Greenwich time the legal standard until 1880, after disputes in the courts about exactly when a deadline had passed.
In North America the distances were far greater, and in 1883 the railways divided the continent into zones. The following year, an international conference in Washington recommended Greenwich as the prime meridian, partly because most of the world's shipping already used charts based on it.
It is worth stressing that standard time was not simply a scientific advance. It was a social change. Factory owners could enforce punctuality more strictly, and many workers saw the official clock as a tool of their employers. Historians also point out that the change altered language itself: the habit of asking for the exact time, to the minute, became ordinary only once an exact time was thought to exist. Today we rely on atomic clocks, which are so stable that an extra second has occasionally had to be added to keep them in step with the slowing rotation of the earth.`;
const R1=`Bringing Rivers Back

For much of the twentieth century, a well-managed river was a straight one. Engineers removed bends, dredged the bed and lined banks with stone so that floodwater would leave farmland and towns as quickly as possible. Within its own terms the policy often worked: a straightened channel carries water away faster than a winding one. The difficulty is that the water does not vanish. It arrives sooner, and in greater volume, at whatever lies downstream.

Ecological costs became visible more slowly. A natural river is a patchwork of deep pools, shallow gravel runs and slack backwaters. Trout and salmon lay eggs in clean gravel where flowing water supplies oxygen; young fish shelter in the margins; insects cling to submerged wood. Dredging removes this variety at a stroke. Several species that had survived heavy fishing for centuries declined sharply within a few decades of channel works.

River restoration tries to reverse the process, though rarely by returning a river to some earlier date. Catchments have changed too much for that. Instead, practitioners aim to restore processes: the ability of a river to erode, deposit and occasionally overflow. In some projects this means digging new meanders. Elsewhere it is enough to remove a stretch of stone bank and allow the current to do the work over several winters, which is considerably cheaper. Fallen trees, once cleared as obstructions, are now sometimes anchored in the channel deliberately.

Removing barriers has produced some of the quickest results. Old mill weirs, many of which serve no present purpose, block fish migration and trap sediment. Where they have been taken out, migratory fish have in several cases been recorded upstream within a year. Owners and local residents do not always welcome the change, since a weir may be valued as part of the landscape even when it no longer turns a wheel.

The most contentious question concerns flooding. Advocates argue that a restored floodplain stores water and lowers the peak of a flood downstream. The evidence supports this for moderate floods in small catchments. It is much weaker for extreme events on large rivers, where the ground is already saturated and storage fills long before the peak arrives. Some researchers therefore warn against presenting restoration as a replacement for conventional defences; it is better understood as one measure among several.

There is also the matter of measuring success. Many early projects recorded no data before work began, so claims of improvement rested on photographs and impressions. Funding bodies now more often require surveys both before and after, ideally including a comparison stretch that is left alone. Even then, patience is needed. Plant and insect communities may take a decade to settle, long after the grant that paid for the work has ended.`;
const R2=`The Uses of Forgetting

A
It is natural to regard forgetting as a failure, a leak in an otherwise serviceable container. People pay for courses that promise to stop it and worry when a familiar name will not come to mind. Yet a growing body of work in psychology and neuroscience suggests that a memory system which retained everything would not be an improved version of ours. It would be a worse one.

B
The early experimental study of forgetting was carried out in the 1880s by Hermann Ebbinghaus, who memorised lists of meaningless syllables and tested himself at intervals. His results showed a steep loss within the first day and a much gentler decline thereafter. Later researchers have refined the picture, but the general shape of the curve has proved remarkably durable.

C
Why should information be lost at all? One account holds that traces simply decay with time. A rival account emphasises interference: similar memories compete, so that yesterday's parking space obscures the one from the day before. The two are not exclusive, and recent research adds a third possibility, that the brain actively weakens some connections. Studies in fruit flies and mice have identified molecular processes whose disruption leaves animals remembering things they would normally lose.

D
What might be gained from this? A forager that remembers every place food was ever found, with equal weight, is poorly placed to decide where to look this morning. Old information does not merely take up room; it competes with current information. Computational models make the same point. A system that fits every detail of past experience performs badly when conditions change, because it has mistaken accidents for rules.

E
The clearest human illustrations come from rare cases. The Russian journalist Solomon Shereshevsky, studied over many years by the psychologist Alexander Luria, could reproduce long lists after a decade. He also found it hard to follow an ordinary story, since each word summoned vivid images that crowded out the meaning. His case should not be overinterpreted, as he was one individual, but it is suggestive.

F
None of this means that all forgetting is benign. The memory loss of dementia is destructive, and the everyday loss of material that a student wishes to keep is a genuine inconvenience. Here the research offers practical help. Retrieving a fact from memory strengthens it more than rereading does, and spacing study sessions apart is more effective than massing them together. Curiously, a little forgetting between sessions appears to be part of why spacing works: the effort of recovering a half-lost item leaves it more secure.`;
const R3=`When the Measure Becomes the Aim

Few ideas are as attractive to those who run large organisations as the performance indicator. A hospital is complicated; the proportion of patients seen within four hours is not. A number can be compared between places and between years, printed in a report and attached to a budget. Those who object to such numbers are easily cast as people who would rather not be examined.

The objection I wish to press is different. It is not that measurement is wrong, but that a measure changes its character once rewards depend upon it. The economist Charles Goodhart made a version of this point about monetary policy, and it has since been restated many times in many fields. An indicator is chosen because it has tracked something we care about. The link held, however, while nobody was trying to move the indicator for its own sake. Once people are paid, promoted or punished according to the figure, they acquire a reason to raise it by any route available, including routes that leave the underlying thing untouched or damage it.

The examples are familiar. Schools judged on examination pass rates concentrate effort on pupils just below the pass mark, to the neglect of those far below or comfortably above. Call centres that time each conversation find that difficult callers are transferred or cut off. It would be a mistake to conclude that the staff concerned are unusually cynical. Most are responding sensibly to what they have been told, in the clearest possible terms, matters.

Two remedies are commonly proposed, and neither seems to me sufficient. The first is to measure more things, so that neglecting one shows up in another. This helps at the margin, but a list of forty indicators is in practice a list of the three that managers look at. The second is to design better measures. Better ones certainly exist, yet any measure remains a sample of a larger reality, and the parts not sampled remain available for sacrifice.

A more promising approach is to loosen the connection between figures and consequences. A figure used to prompt a question, such as why this ward differs from that one, invites honest reporting, because an unwelcome number leads to a conversation and not to a penalty. The same figure used to rank and reward invites concealment. This requires something that dashboards cannot supply, namely people with enough knowledge of the work to judge what lies behind a number. Such judgement is fallible and can be biased. It is nonetheless unavoidable, and pretending that it has been replaced by arithmetic merely hides where it is being exercised: in the choice of what to count.

I do not expect this argument to win quickly. A target offers its sponsor the appearance of control, and that appearance has a value of its own.`;
const TASK1=`Household waste in the town of Elmsford, by disposal method (thousand tonnes)

Method        2005   2015   2025
Landfill        48     30     12
Recycling       10     22     31
Composting       4      9     15
Incineration     6     11     14
Total           68     72     72`;

export const PAPERS=[{exam:'ielts-ac',title:'IELTS Academic full mock 1',sections:[
{name:'Listening',minutes:32,intro:'Four parts, 40 questions. Each recording plays once only, so read the questions before you press Play. A computer voice reads the recordings.',parts:[
part('Part 1: A course booking','Questions 1-10. Complete the booking form. '+gapNote,[
G('Name of caller: Priya ______','Raman'),G('College: ______ College','Westbrook'),G('Course: ______ ecology','freshwater'),G('Week beginning: ______ May',['17','17th','seventeenth']),G('Number of students: ______',['22','twenty-two','twenty two']),
G('Accommodation: the ______','lodge'),G('Price per student: £______',['185','one hundred and eighty-five']),G('Deposit: ______ per cent',['15','fifteen']),G('Every student must bring a ______',['notebook','waterproof notebook']),G('Transport from station: the centre’s ______','minibus')],{script:L1}),
part('Part 2: Volunteering at a botanical garden','Questions 11-20. For 11-15 choose the correct answer. For 16-20 choose the team that matches each statement.',[
M('The garden was first created to',['provide plants for a hospital','give the public a park','train gardeners'],0),M('The biggest current problem is',['a lack of money','poor drainage','falling visitor numbers'],1),M('Volunteers are most needed',['on weekday mornings','on weekday afternoons','at weekends'],2),M('During the first month, new volunteers',['do planting','accompany an experienced volunteer','attend classes'],1),M('All volunteers must',['pay a small fee','buy a uniform','commit for at least six months'],2),
...[['is the most physically demanding.',2],['requires a background check.',3],['suits people who want to avoid heavy lifting.',1],['requires previous experience.',4],['works in humid conditions.',0]].map(([s,a])=>M('Which team '+s,['Glasshouse','Seed bank','Woodland','Education','Library'],a))],{script:L2}),
part('Part 3: A student research project','Questions 21-30. Choose the correct answer for 21-25. For 26-30, '+gapNote,[
M('The students will now focus on journey',['length','predictability','cost'],1),M('What persuaded Ben to change?',['one finding about long trips','a lack of research on students','the tutor’s advice'],1),M('The online survey was dropped because',['too few people replied','people recalled journeys poorly','it was too long'],1),M('Aisha is most worried that participants will',['be hard to recruit','give up partway','invent answers'],1),M('The tutor warns that the results may not show',['causation','any pattern','differences between people'],0),
G('Participants will keep a ______ for ten days.',['diary','journey diary']),G('Target number of participants: ______',['40','forty']),G('Possible reward: ______ credit','printing'),G('An extra question will ask about ______','sleep'),G('The introduction must be under ______ words.',['800','eight hundred'])],{script:L3}),
part('Part 4: A lecture on keeping time','Questions 31-40. Complete the notes. '+gapNote,[
G('Local noon was fixed by the position of the ______.','sun'),G('One degree of longitude equals ______ minutes of time.',['4','four']),G('Standard time became urgent because of the ______.',['railway','railways']),G('On single lines there was a risk of ______.',['collisions','collision']),G('Greenwich time was sent by electric ______.','telegraph'),
G('Some public clocks had two ______ hands.','minute'),G('Britain made Greenwich time the legal standard in ______.','1880'),G('Most world ______ already used Greenwich-based charts.','shipping'),G('Factory owners could enforce ______ more strictly.','punctuality'),G('Today’s most stable timekeepers are ______ clocks.','atomic')],{script:L4})]},
{name:'Reading',minutes:60,intro:'Three passages, 40 questions. Manage your own time: about 20 minutes per passage. You can move freely between passages.',parts:[
part('Passage 1','Questions 1-13. For 1-7 choose TRUE, FALSE or NOT GIVEN. For 8-13, choose ONE WORD ONLY from the passage.',[
TF('Straightening a river can worsen conditions further downstream.','T','Water arrives sooner and in greater volume.'),TF('Fishing caused more species loss than channel works did.','N','No such comparison is made; the text only says species survived fishing then declined.'),TF('Most restoration projects try to recreate a river as it was at a particular date.','F','They rarely do.'),TF('Letting the current reshape a bank costs less than digging meanders.','T','It is "considerably cheaper".'),TF('Plans to remove weirs are welcomed by everyone living nearby.','F','Owners and residents do not always welcome the change.'),TF('Restoration clearly reduces extreme floods on large rivers.','F','Evidence is much weaker there.'),TF('Government funding for restoration has risen in recent years.','N','Funding levels are not discussed.'),
G('Salmon need clean ______ in which to lay eggs.','gravel'),G('Fallen ______ are sometimes fixed in the channel on purpose.','trees'),G('Weirs stop fish moving and hold back ______.','sediment'),G('Floodplain storage fails when the ground is already ______.','saturated'),G('Early claims relied on impressions and ______.','photographs'),G('Surveys ideally include a ______ stretch that is left alone.','comparison')],{passage:R1}),
part('Passage 2','Questions 14-26. For 14-19 choose the paragraph (A-F) that contains the information. For 20-22 choose the correct answer. For 23-26, use ONE WORD ONLY from the passage.',[
...[['a description of one person whose memory caused him difficulty','E'],['an early experiment and its findings','B'],['advice that could help learners','F'],['competing explanations for why memories are lost','C'],['the claim that remembering everything would be a disadvantage','A'],['a comparison with how computer models behave','D']].map(([s,l])=>M('Which paragraph contains '+s+'?',['A','B','C','D','E','F'],'ABCDEF'.indexOf(l))),
M('Ebbinghaus found that loss was',['steady over time','fastest at first','slowest on the first day','absent after a day'],1),M('The writer says Shereshevsky’s case',['proves the theory','should be treated with caution','was invented by Luria','has been repeated often'],1),M('According to the passage, spacing works partly because',['recovering a half-lost item strengthens it','students reread more','sessions are longer','nothing is forgotten'],0),
G('Ebbinghaus memorised lists of meaningless ______.','syllables'),G('When similar memories compete, this is called ______.','interference'),G('Active weakening has been studied in fruit flies and ______.','mice'),G('Pulling a fact from memory helps more than ______ it.','rereading')],{passage:R2}),
part('Passage 3','Questions 27-40. For 27-33 choose YES if the statement agrees with the writer, NO if it contradicts the writer, or NOT GIVEN. For 34-37 choose the correct answer. For 38-40 use ONE WORD ONLY from the passage.',[
YN('Organisations are drawn to indicators because they simplify comparison.','Y','A number can be compared between places and years.'),YN('Measurement of performance is wrong in principle.','N','The writer says this is not the objection.'),YN('Goodhart was the first person to notice any problem with targets.','G','Only that he made a version of the point.'),YN('Staff who game targets are unusually cynical.','N','That would be a mistake to conclude.'),YN('Adding more indicators solves the problem.','N','It only helps at the margin.'),YN('Private firms handle targets better than public bodies.','G','Never compared.'),YN('Judgement about what lies behind figures can be biased.','Y','"fallible and can be biased".'),
M('The examples of schools and call centres show that people',['ignore targets','change behaviour to suit what is counted','prefer pass marks','report honestly'],1),M('The writer’s preferred approach is to',['abolish figures','use figures to raise questions','rank wards publicly','automate judgement'],1),M('“The parts not sampled remain available for sacrifice” means that',['samples are too small','unmeasured work may be neglected','staff are dismissed','data are lost'],1),M('The final paragraph suggests targets persist because they',['are cheap','appear to give control','are accurate','are required by law'],1),
G('A link held only while nobody tried to move the ______ for its own sake.','indicator'),G('Using figures to rank and reward encourages ______.','concealment'),G('Judgement is really exercised in the choice of what to ______.','count')],{passage:R3})]},
{name:'Writing',minutes:60,intro:'Two tasks. Spend about 20 minutes on Task 1 and 40 minutes on Task 2. Writing is not auto-marked.',parts:[
part('Task 1','Write at least 150 words.',[W('The table shows how household waste in one town was disposed of in three years. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',TASK1)]),
part('Task 2','Write at least 250 words.',[W('Some argue that public services work best when each is given clear numerical targets. Others believe targets distort the work. Discuss both views and give your own opinion, using reasons and examples.')])]},
{name:'Speaking',minutes:14,intro:'Three parts. Record your answers and listen back. Speaking is not auto-marked and recordings are not uploaded.',parts:[
part('Part 1: Introduction','Answer each question in two or three sentences.',[SP('Do you work or study? What do you enjoy about it?'),SP('How do you usually keep track of time during a busy day?'),SP('Is there a river, lake or coast near where you grew up? Describe it.')]),
part('Part 2: Long turn','Prepare for one minute, then speak for one to two minutes.',[SP('Describe a time when you forgot something important. You should say: what it was, when it happened, what the result was, and explain what you learned from it.')]),
part('Part 3: Discussion','Give developed answers with examples.',[SP('Why do some people remember certain things far better than others?'),SP('Will technology make it less necessary for people to memorise information?'),SP('Should schools test memory, or the ability to use information? Why?')])]}]}];
