// Default exercise library and workout templates (Stage 1). Weights are left blank for the user to set.
const DEFAULT_EXERCISES = [
  ['inc','Incline dumbbell bench press','push'],['flat','Flat dumbbell bench press','push'],
  ['shp','Dumbbell shoulder press','push'],['lat','Dumbbell lateral raises','push'],
  ['fly','Dumbbell flyes','push'],['tri','Overhead dumbbell triceps extension','push'],
  ['row1','Single-arm dumbbell row (per arm)','pull'],['row2','Bent-over dumbbell row','pull'],
  ['rfly','Dumbbell reverse flyes','pull'],['curl','Dumbbell bicep curls','pull'],
  ['ham','Hammer curls','pull'],['shr','Dumbbell shrugs','pull'],
  ['gob','Goblet squats','legs'],['rdl','Dumbbell Romanian deadlifts','legs'],
  ['calf','Dumbbell calf raises','legs'],['lr','Lying leg raises','core'],
  ['cr','Crunches','core'],['rt','Russian twists (total reps)','core'],
  ['arn','Arnold press','push'],['sk','Lying triceps extension (skull crushers)','push'],['pull','Dumbbell pullover','pull'],['cc','Concentration curl','pull'],['icurl','Incline dumbbell curl','pull'],
  ['lun','Dumbbell lunges','legs'],['bss','Bulgarian split squat','legs'],['ht','Dumbbell hip thrust','legs'],['pl','Plank','core'],['bic','Bicycle crunch','core']
].map(([id,name,group]) => ({id,name,group,custom:false}));
// Starting weights in kg per dumbbell (plates only). The handle weight is added on top.
const HANDLE_KG = 0.4;
const DEFAULT_WEIGHTS = {inc:8,flat:8,shp:8,lat:4.6,fly:4.6,tri:8,row1:8,row2:8,rfly:4.6,curl:8,ham:8,shr:8,gob:8,rdl:8,calf:8}; // leg raises, crunches, twists = bodyweight
const startW = id => id in DEFAULT_WEIGHTS ? +(DEFAULT_WEIGHTS[id] + HANDLE_KG).toFixed(1) : '';
// [exerciseId, sets, minReps, maxReps]
const DEFAULT_TEMPLATES = [
  {id:'A',name:'A – Push',focus:'Chest, shoulders, triceps',ex:[['inc',3,10,12],['flat',2,10,12],['shp',2,10,12],['lat',2,12,15],['fly',2,12,15],['tri',2,10,12]]},
  {id:'B',name:'B – Pull',focus:'Back, rear delts, biceps, traps',ex:[['row1',3,10,12],['row2',2,10,12],['rfly',2,12,15],['curl',2,10,12],['ham',2,10,12],['shr',2,12,15]]},
  {id:'C',name:'C – Legs & Core',focus:'Legs, glutes, abs',ex:[['gob',3,12,15],['rdl',2,10,12],['calf',3,15,20],['lr',2,12,15],['cr',2,15,20],['rt',2,20,20]]}
].map(t => ({...t, focus:'', focusAuto:true, ex:t.ex.map(([id,sets,min,max]) => ({id,sets:Math.max(3,sets),min,max,w:startW(id)}))}));
// [dumbbells (0 = bodyweight), kind] per exercise
const EX_META = {inc:[2,'compound'],flat:[2,'compound'],shp:[2,'compound'],lat:[2,'isolation'],fly:[2,'isolation'],tri:[1,'isolation'],row1:[1,'compound'],row2:[2,'compound'],rfly:[2,'isolation'],curl:[2,'isolation'],ham:[2,'isolation'],shr:[2,'isolation'],gob:[1,'compound'],rdl:[2,'compound'],calf:[2,'isolation'],lr:[0,'core'],cr:[0,'core'],rt:[0,'core'],arn:[2,'compound'],sk:[2,'isolation'],pull:[1,'compound'],cc:[1,'isolation'],icurl:[2,'isolation'],lun:[2,'compound'],bss:[2,'compound'],ht:[1,'compound'],pl:[0,'core'],bic:[0,'core']};
const DEFAULT_PLATES = {'1.1':4,'2.3':4,'4':4,'6.5':4};
DEFAULT_EXERCISES.forEach(e => { [e.db, e.kind] = EX_META[e.id]; });
const PRI_BY_KIND = {compound:'high',isolation:'normal',core:'low'};
DEFAULT_TEMPLATES.forEach(t => t.ex.forEach(e => { e.pri = PRI_BY_KIND[EX_META[e.id][1]]; e.pin = ''; e.lock = false; }));
const DEFAULT_SCHEDULE = ['A','B','C',null,'A','B','C']; // Mon..Sun
