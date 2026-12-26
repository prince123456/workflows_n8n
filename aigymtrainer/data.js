// Facts shown to people. [group, level, equipment, muscles, sets, goal (reps or seconds), breathing]
const INFO = {
  squat:['Legs','Beginner','None','Thighs, glutes, core',3,10,'Breathe in going down, out coming up'],
  lunge:['Legs','Beginner','None','Thighs, glutes, balance',3,8,'Breathe in going down, out coming up'],
  deadlift:['Legs','Intermediate','Dumbbells or barbell','Hamstrings, glutes, lower back',3,10,'Breathe in as you hinge, out as you stand'],
  bridge:['Legs','Beginner','Mat','Glutes, hamstrings',3,12,'Breathe out as you lift your hips'],
  wallsit:['Legs','Beginner','Wall','Thighs, glutes',3,30,'Slow, steady breaths the whole time'],
  pushup:['Upper body','Intermediate','None','Chest, triceps, shoulders, core',3,8,'Breathe in going down, out pushing up'],
  curl:['Upper body','Beginner','Dumbbells','Biceps, forearms',3,12,'Breathe out as you curl up'],
  press:['Upper body','Beginner','Dumbbells','Shoulders, triceps',3,10,'Breathe out as you press up'],
  row:['Upper body','Intermediate','Dumbbells or barbell','Upper back, lats, biceps',3,10,'Breathe out as you pull'],
  lateral:['Upper body','Beginner','Light dumbbells','Side shoulders',3,12,'Breathe out as you lift'],
  frontraise:['Upper body','Beginner','Light dumbbells','Front shoulders',3,12,'Breathe out as you lift'],
  triceps:['Upper body','Beginner','One dumbbell','Triceps',3,12,'Breathe out as you straighten your arms'],
  plank:['Core','Beginner','Mat','Core, shoulders, glutes',3,30,'Do not hold your breath'],
  situp:['Core','Beginner','Mat','Stomach, hip flexors',3,12,'Breathe out as you curl up'],
  legraise:['Core','Intermediate','Mat','Lower stomach, hip flexors',3,10,'Breathe out as your legs go up'],
  jack:['Cardio','Beginner','None','Whole body, heart and lungs',3,20,'Keep a steady rhythm'],
  kneeraise:['Cardio','Beginner','None','Hip flexors, core, heart and lungs',3,20,'Quick, steady breaths'],
  warrior:['Yoga','Beginner','Mat','Thighs, hips, shoulders',2,30,'Slow breaths through your nose'],
  tree:['Yoga','Beginner','None','Balance, ankles, core',2,30,'Slow breaths, eyes on one point'],
  dog:['Yoga','Beginner','Mat','Hamstrings, calves, shoulders',2,30,'Breathe out as you press your heels down']
};
const PLANS = [
  {id:'start', name:'First workout', text:'A gentle full body start with no equipment', items:[['squat',8],['pushup',6],['bridge',10],['plank',20]], rounds:2},
  {id:'dumbbell', name:'Dumbbell upper body', text:'Shoulders, arms and back', items:[['press',10],['row',10],['curl',12],['lateral',10],['triceps',10]], rounds:2},
  {id:'legs', name:'Strong legs', text:'Thighs, glutes and hamstrings', items:[['squat',12],['lunge',8],['deadlift',10],['bridge',12],['wallsit',30]], rounds:2},
  {id:'core', name:'Core in one mat', text:'Stomach and lower back support', items:[['plank',30],['situp',12],['legraise',8],['bridge',12]], rounds:2},
  {id:'cardio', name:'Quick cardio', text:'Get your heart rate up at home', items:[['jack',20],['kneeraise',20],['squat',12],['jack',20]], rounds:2},
  {id:'yoga', name:'Yoga holds', text:'Balance and stretch, hold on green', items:[['warrior',25],['dog',25],['tree',25]], rounds:2}
];
