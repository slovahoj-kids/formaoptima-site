/* FormaOptima technique rules for the camera check.
   Source: technique/zal-tehnika.md (15 gym exercises) and technique/boks-tehnika-igor.md (boxing), coach Igor.
   Every number below is a threshold the coach can tune. Angles in degrees.
   metric: the joint angle that counts reps. lo/hi: the rep goes from one zone to the other and back.
   ecc: direction of the lowering phase ('down' = angle gets smaller). Tempo check: lowering at least minEcc seconds.
   Checks: f = checked on every frame (n frames in a row), r = checked once at the end of the rep.
   j: joints shown in red on the skeleton. view: camera angle the rule needs. */
'use strict';
(function (G) {
const E = G.PoseEngine || (typeof require !== 'undefined' ? require('./pose-engine.js') : null);
const {vang, sub, dist} = E;
const vert = {x:0, y:-1};

const midfootGap = (F, k = 1) => Math.abs(F.pt('wr').x - F.midfoot().x) / (F.seg('kn', 'an') || 1) * k;
// squat depth: how far the hip joint may stay above the knee joint, in thigh lengths (.3 ≈ thigh 17° above horizontal,
// which on camera is "just below parallel" at the hip crease; checked on our reference clip)
const DEPTH_TOL = .3;
const earSh = F => (F.seg('ear', 'sh') || 0) / F.torso2;

const RULES = {
 /* 1 */ squat:{view:'side', need:['hip', 'kn', 'an'], metric:F => F.A('hip', 'kn', 'an'), lo:110, hi:155, ecc:'down', romJ:['hip', 'kn'],
  track:{lean:F => F.leanX(), heel:F => (F.pt('to').y - F.pt('he').y) / (F.seg('he', 'to') || 1)},
  checks:[
   {id:'depth', r:R => R.lowF.dy('hip', 'kn') < -DEPTH_TOL, j:['hip', 'kn']},
   {id:'heels', r:R => R.t.heel.max - R.t.heel.s > .22, j:['he', 'an']},
   {id:'hipsFirst', r:R => R.t.lean.p2.max > R.t.lean.pk + 15, j:['hip', 'sh']},
   {id:'kneesIn', r:R => R.lowF.view === 'front' && Math.abs(R.lowF.pt('L.kn').x - R.lowF.pt('R.kn').x) < .8 * Math.abs(R.lowF.pt('L.an').x - R.lowF.pt('R.an').x), j:['L.kn', 'R.kn']},
  ]},
 /* 2 */ deadlift:{view:'side', need:['sh', 'hip', 'kn'], metric:F => F.A('sh', 'hip', 'kn'), lo:115, hi:160, ecc:'down', minEcc:.3, romJ:['hip'],
  checks:[
   {id:'leanBack', f:F => F.A('sh', 'hip', 'kn') > 158 && F.slean() < -10, n:5, always:true, j:['sh', 'hip']},
   {id:'barAway', f:F => F.A('sh', 'hip', 'kn') < 150 && midfootGap(F) > .4, n:6, j:['wr', 'el']},
   {id:'hipsLow', r:R => R.lowF.pt('hip').y > R.lowF.pt('kn').y, j:['hip', 'kn']},
   {id:'hipsHigh', r:R => R.lowF.pt('hip').y < R.lowF.pt('sh').y + .1 * R.lowF.torso2, j:['hip', 'sh']},
  ]},
 /* 3 */ rdl:{view:'side', need:['sh', 'hip', 'kn', 'an'], metric:F => F.A('sh', 'hip', 'kn'), lo:125, hi:160, ecc:'down', romJ:['hip'],
  track:{kn:F => F.A('hip', 'kn', 'an')},
  checks:[
   {id:'kneesBend', r:R => R.t.kn.min < 140, j:['kn']},
   {id:'kneesMove', r:R => R.t.kn.max - R.t.kn.min > 22, j:['kn']},
   {id:'leanBack', f:F => F.A('sh', 'hip', 'kn') > 158 && F.slean() < -10, n:5, always:true, j:['sh', 'hip']},
   {id:'dbAway', f:F => F.A('sh', 'hip', 'kn') < 150 && midfootGap(F) > .45, n:6, j:['wr']},
  ]},
 /* 4 */ lunge:{view:'side', need:['hip', 'kn', 'an'], metric:F => Math.min(F.A('hip', 'kn', 'an', 'L'), F.A('hip', 'kn', 'an', 'R')), lo:115, hi:155, ecc:'down', romJ:['L.kn', 'R.kn'],
  track:{lean:F => F.leanX(), back:F => Math.max(F.A('hip', 'kn', 'an', 'L'), F.A('hip', 'kn', 'an', 'R'))},
  checks:[
   {id:'lungeDepth', r:R => R.lowM > 105, j:['L.kn', 'R.kn']},
   {id:'backKnee', r:R => R.t.back.pk > 125, j:['L.kn', 'R.kn']},
   {id:'torsoUp', r:R => R.t.lean.pk > 20, j:['sh', 'hip']},
  ]},
 /* 5 */ bench:{view:'side', need:['sh', 'el', 'wr', 'hip'], metric:F => F.A('sh', 'el', 'wr'), lo:100, hi:145, ecc:'down', romJ:['el'],
  track:{hipY:F => F.pt('hip').y / F.torso2},
  checks:[
   {id:'forearm', r:R => vang(sub(R.lowF.pt('wr'), R.lowF.pt('el')), vert) > 35, j:['el', 'wr']},
   {id:'barHigh', r:R => R.lowF.along('wr') < 0, j:['wr', 'sh']},
   {id:'barLow', r:R => R.lowF.along('wr') > .65, j:['wr', 'hip']},
   {id:'hipsUp', r:R => R.t.hipY.min < R.t.hipY.s - .08, j:['hip']},
   {id:'benchFlare', r:R => R.lowF.w && vang(sub(R.lowF.wp('el'), R.lowF.wp('sh')), sub(R.lowF.wp('hip'), R.lowF.wp('sh'))) > 80, j:['el', 'sh']},
  ]},
 /* 6 */ incline:{view:'side', need:['sh', 'el', 'wr', 'hip'], metric:F => F.A('sh', 'el', 'wr'), lo:100, hi:145, ecc:'down', romJ:['el'],
  checks:[
   {id:'inclineFlare', r:R => R.lowF.w && vang(sub(R.lowF.wp('el'), R.lowF.wp('sh')), sub(R.lowF.wp('hip'), R.lowF.wp('sh'))) > 70, j:['el', 'sh']},
   {id:'clash', f:F => F.view === 'front' && dist(F.pt('L.wr'), F.pt('R.wr')) < .3 * F.sw2, n:3, always:true, j:['L.wr', 'R.wr']},
  ]},
 /* 7 */ dips:{view:'side', need:['sh', 'el', 'wr'], metric:F => F.A('sh', 'el', 'wr'), lo:105, hi:150, ecc:'down', romJ:['el'],
  track:{es:earSh},
  checks:[
   {id:'tooDeep', r:R => R.lowF.dy('sh', 'el') > .15, j:['sh', 'el']},
   {id:'shallow', r:R => R.lowF.dy('sh', 'el') < -.35, j:['sh', 'el']},
   {id:'shrug', r:R => R.t.es.pk < .65 * R.t.es.s, j:['sh', 'ear']},
  ]},
 /* 8 */ // pull-ups: arms above the head are tracked poorly, so reps are counted by how high the shoulders rise
 //   (in % of trunk length from the lowest hang), not by the elbow angle
 pullup:{view:'front', need:['sh', 'hip', 'nose'], rel:true, metric:F => F.pt('sh').y / F.torso2, lo:15, hi:45, ecc:'down', romJ:['sh'],
  track:{hx:F => (F.pt('hip').x - F.pt('sh').x) / F.torso2},
  checks:[
   // only when the hands are clearly tracked above the shoulders (hands = bar height)
   {id:'chinBar', r:R => { const F = R.highF, w = Math.min(F.pt('L.wr').y, F.pt('R.wr').y); return F.vis('wr') > .7 && w < F.pt('sh').y && F.pt('nose').y > w; }, j:['nose']},
   {id:'deadHang', r:R => R.n > 0 && R.lowM > 20, j:['el']},
   {id:'swing', r:R => R.t.hx.max - R.t.hx.min > .4, j:['hip']},
  ]},
 /* 9 */ row:{view:'side', need:['sh', 'el', 'wr', 'hip'], metric:F => F.A('sh', 'el', 'wr'), lo:100, hi:150, ecc:'up', romJ:['el'],
  track:{lean:F => F.leanX(), at:F => F.along('wr')},
  checks:[
   {id:'rowUpright', r:R => R.t.lean.s < 40, j:['sh', 'hip']},
   {id:'rowLow', r:R => R.t.lean.s > 82, j:['sh', 'hip']},
   {id:'torsoMove', r:R => R.t.lean.max - R.t.lean.min > 18, j:['sh', 'hip']},
   {id:'pullBelly', r:R => R.t.at.pk < .45, j:['wr', 'el']},
  ]},
 /* 10 */ row1:{view:'side', armAuto:true, need:['sh', 'el', 'wr', 'hip'], metric:F => F.A('sh', 'el', 'wr'), lo:100, hi:150, ecc:'up', romJ:['el'],
  track:{lean:F => F.leanX(), at:F => F.along('wr'), tw:F => F.w ? (F.w[11].y - F.w[12].y) / F.sw3 : 0},
  checks:[
   {id:'torsoFlat', r:R => R.t.lean.pk < 60, j:['sh', 'hip']},
   {id:'twist', r:R => R.t.tw.max - R.t.tw.min > .35, j:['L.sh', 'R.sh']},
   {id:'pullHip', r:R => R.t.at.pk < .45, j:['wr', 'el']},
  ]},
 /* 11 */ ohp:{view:'side', need:['sh', 'el', 'wr', 'hip'], metric:F => F.A('sh', 'el', 'wr'), lo:95, hi:150, ecc:'down', romJ:['el'],
  checks:[
   {id:'lockout', r:R => R.highM < 162, j:['el']},
   {id:'archBack', f:F => F.A('sh', 'el', 'wr') > 120 && F.slean() < -12, n:5, always:true, j:['sh', 'hip']},
   {id:'barPath', r:R => R.highF.view !== 'front' && midfootGap(R.highF) > .35, j:['wr']},
  ]},
 /* 12 */ lateral:{view:'front', need:['L.sh', 'R.sh', 'L.el', 'R.el', 'L.hip', 'R.hip'], metric:F => F.A2('hip', 'sh', 'el'), lo:35, hi:70, ecc:'down', romJ:['L.sh', 'R.sh'],
  track:{es:F => ((F.seg('ear', 'sh', 'L') + F.seg('ear', 'sh', 'R')) / 2) / F.torso2, el:F => F.A2('sh', 'el', 'wr'), lean:F => F.lean3()},
  checks:[
   {id:'raiseHigh', r:R => R.highM > 105, j:['L.el', 'R.el']},
   {id:'armBent', r:R => R.t.el.pk < 135, j:['L.el', 'R.el']},
   {id:'shrug', r:R => R.t.es.pk < .75 * R.t.es.s, j:['L.sh', 'R.sh']},
   {id:'swing', r:R => R.t.lean.max - R.t.lean.min > 10, j:['L.hip', 'R.hip']},
  ]},
 /* 13 */ curl:{view:'side', need:['sh', 'el', 'wr', 'hip'], metric:F => F.A('sh', 'el', 'wr'), lo:90, hi:140, ecc:'up', romJ:['el'],
  track:{lean:F => F.leanX(), drift:F => vang(sub(F.pt('el'), F.pt('sh')), sub(F.pt('hip'), F.pt('sh')))},
  checks:[
   {id:'elbowsPinned', r:R => R.t.drift.max > 30, j:['el', 'sh']},
   {id:'swing', r:R => R.t.lean.max - R.t.lean.min > 10, j:['sh', 'hip']},
   {id:'fullExt', r:R => R.n > 0 && R.highM < 145, j:['el']},
  ]},
 /* 14 */ skull:{view:'side', need:['sh', 'el', 'wr', 'hip'], metric:F => F.A('sh', 'el', 'wr'), lo:95, hi:145, ecc:'down', romJ:['el'],
  track:{ua:F => F.A('hip', 'sh', 'el')},
  checks:[
   {id:'upperArmStill', r:R => R.t.ua.max - R.t.ua.min > 18, j:['sh', 'el']},
   {id:'tiltHead', r:R => R.t.ua.s < 70, j:['sh', 'el']},
  ]},
 /* 15 */ legraise:{view:'side', need:['sh', 'hip', 'kn'], metric:F => F.A('sh', 'hip', 'kn'), lo:120, hi:160, ecc:'up', minEcc:.6, romJ:['hip'],
  track:{hx:F => (F.pt('hip').x - F.pt('wr').x) / F.torso2},
  checks:[
   {id:'legsHigher', r:R => R.lowM > 95, j:['hip', 'kn']},
   {id:'swing', r:R => R.t.hx.max - R.t.hx.min > .5, j:['hip']},
  ]},
 // bodyweight push-up (reuses the same engine)
 pushup:{view:'side', need:['sh', 'el', 'wr', 'hip', 'an'], metric:F => F.A('sh', 'el', 'wr'), lo:100, hi:150, ecc:'down', romJ:['el'],
  track:{line:F => F.a('sh', 'hip', 'an')},
  checks:[
   {id:'bodyLine', r:R => R.t.line.min < 160, j:['hip']},
  ]},

 /* boxing: camera in front, boxer half-turned (as in the reference clips); combo = punch numbers */
 stance:{kind:'box', stanceOnly:true},
 shadow:{kind:'box', combo:null},
 jab:{kind:'box', combo:[1]}, cross:{kind:'box', combo:[2]},
 hookL:{kind:'box', combo:[3]}, hookR:{kind:'box', combo:[4]},
 upperL:{kind:'box', combo:[5]}, upperR:{kind:'box', combo:[6]},
 c12:{kind:'box', combo:[1, 2]}, c112:{kind:'box', combo:[1, 1, 2]}, c123:{kind:'box', combo:[1, 2, 3]}, c152:{kind:'box', combo:[1, 5, 2]}, c1232:{kind:'box', combo:[1, 2, 3, 2]},
};
for (const k in RULES) RULES[k].key = k;

// which rule checks which catalogue item: by clip key, then by name, then by thumbnail
const BY_CLIP = {zal1:'squat', zal2:'deadlift', zal3:'rdl', zal4:'lunge', zal5:'bench', zal6:'incline', zal7:'dips', zal8:'pullup', zal9:'row', zal10:'row1', zal11:'ohp', zal12:'lateral', zal13:'curl', zal14:'skull', zal15:'legraise',
  sv1:'pushup', sv2:'squat', sv3:'lunge', zh5:'squat',
  boks1:'jab', boks2:'cross', boks3:'hookL', boks4:'hookR', boks5:'upperL', boks6:'upperR', boks7:'c12', boks8:'c112', boks9:'c123', boks10:'c152'};
const BY_NAME = {'Бой с тенью (джеб, кросс)':'shadow', '1–2–3–2':'c1232'};
const BY_TH = {stance:'stance'};
// fallback for items with only a joint to count (bands, bodyweight): rep count + tempo, no technique checks yet
const GENERIC = {
  knee:{need:['hip', 'kn', 'an'], metric:F => F.A('hip', 'kn', 'an'), lo:100, hi:155, ecc:'down', checks:[]},
  elbow:{need:['sh', 'el', 'wr'], metric:F => F.A('sh', 'el', 'wr'), lo:95, hi:150, checks:[]},
  hip:{need:['sh', 'hip', 'kn'], metric:F => F.A('sh', 'hip', 'kn'), lo:110, hi:155, checks:[]},
};
function ruleFor(it) {
  const k = BY_NAME[it.n] || BY_CLIP[it.clip] || BY_TH[it.th];
  if (k) return RULES[k];
  if (it.cam) return Object.assign({key:'generic-' + it.cam, generic:true}, GENERIC[it.cam]);
  return null;
}

/* ---------- words: short voice cue (2–4 words) and a fuller explanation for the set review ---------- */
const MSG = {
 tempo:{say:{ru:'Медленнее вниз', en:'Slower down', de:'Langsamer ablassen'}, why:{ru:'Опускание слишком быстрое: вес не бросаем, негативная фаза под контролем.', en:'Lowering too fast: control the weight on the way down.', de:'Zu schnelles Ablassen: das Gewicht kontrolliert absenken.'}},
 rom:{say:{ru:'Полная амплитуда', en:'Full range', de:'Volle Bewegung'}, why:{ru:'Повтор не доведён до конца, он не засчитан.', en:'The rep did not reach full range and was not counted.', de:'Die Wiederholung war nicht vollständig und zählt nicht.'}},
 hidden:{say:{ru:'Не вижу суставы', en:'Joints not visible', de:'Gelenke nicht sichtbar'}, why:{ru:'Отойдите дальше, чтобы весь рост был в кадре.', en:'Step back so your whole body is in the frame.', de:'Gehen Sie weiter zurück, damit der ganze Körper im Bild ist.'}},
 viewside:{say:{ru:'Встаньте боком', en:'Turn sideways', de:'Seitlich stellen'}, why:{ru:'Для этого упражнения камера должна видеть вас сбоку.', en:'For this exercise the camera should see you from the side.', de:'Für diese Übung sollte die Kamera Sie von der Seite sehen.'}},
 viewfront:{say:{ru:'Встаньте лицом', en:'Face the camera', de:'Zur Kamera drehen'}, why:{ru:'Для этого упражнения встаньте лицом к камере.', en:'For this exercise face the camera.', de:'Für diese Übung zur Kamera schauen.'}},
 depth:{say:{ru:'Глубже', en:'Go deeper', de:'Tiefer'}, why:{ru:'Глубина чуть ниже параллели: таз ниже коленей.', en:'Squat just below parallel: hips below the knees.', de:'Knapp unter die Parallele: Hüfte unter Kniehöhe.'}},
 heels:{say:{ru:'Пятки на полу', en:'Heels down', de:'Fersen am Boden'}, why:{ru:'Пятки отрываются от пола. Вес на середину стопы.', en:'Your heels lift. Keep the weight over mid-foot.', de:'Die Fersen heben ab. Gewicht auf den Mittelfuß.'}},
 hipsFirst:{say:{ru:'Грудь вверх', en:'Chest up', de:'Brust hoch'}, why:{ru:'Таз поднимается раньше плеч. Таз и плечи идут вверх вместе.', en:'Hips rise before the shoulders. Hips and shoulders rise together.', de:'Die Hüfte steigt vor den Schultern. Hüfte und Schultern gemeinsam heben.'}},
 kneesIn:{say:{ru:'Колени наружу', en:'Knees out', de:'Knie nach außen'}, why:{ru:'Колени заваливаются внутрь. Колени идут по направлению носков.', en:'Knees cave in. Knees track over the toes.', de:'Die Knie fallen nach innen. Knie in Richtung der Zehen.'}},
 leanBack:{say:{ru:'Без прогиба назад', en:"Don't lean back", de:'Nicht nach hinten lehnen'}, why:{ru:'В верхней точке корпус вертикален, без отклонения назад.', en:'At the top stand tall, no leaning back.', de:'Oben aufrecht stehen, nicht nach hinten lehnen.'}},
 barAway:{say:{ru:'Гриф ближе', en:'Bar closer', de:'Stange näher'}, why:{ru:'Гриф уходит от ног. Он скользит вдоль голеней и бёдер.', en:'The bar drifts away. Keep it sliding along shins and thighs.', de:'Die Stange entfernt sich. Sie gleitet an Schienbeinen und Oberschenkeln entlang.'}},
 hipsLow:{say:{ru:'Таз выше', en:'Hips higher', de:'Hüfte höher'}, why:{ru:'На старте таз ниже коленей, это уже присед. Таз выше коленей и ниже плеч.', en:'Hips below the knees turns it into a squat. Start with hips above knees, below shoulders.', de:'Hüfte unter den Knien ist eine Kniebeuge. Start: Hüfte über den Knien, unter den Schultern.'}},
 hipsHigh:{say:{ru:'Таз ниже', en:'Hips lower', de:'Hüfte tiefer'}, why:{ru:'Таз почти на уровне плеч, тянете прямыми ногами. Таз выше коленей и ниже плеч.', en:'Hips nearly as high as the shoulders. Start with hips above knees, below shoulders.', de:'Hüfte fast auf Schulterhöhe. Start: Hüfte über den Knien, unter den Schultern.'}},
 kneesBend:{say:{ru:'Колени мягкие', en:'Soft knees only', de:'Knie nur leicht'}, why:{ru:'Колени сгибаются слишком сильно. В румынской тяге колени согнуты на 15–20° и неподвижны.', en:'Knees bend too much. In a Romanian deadlift keep them soft (15–20°) and still.', de:'Zu viel Kniebeugung. Beim rumänischen Kreuzheben Knie leicht (15–20°) und fest.'}},
 kneesMove:{say:{ru:'Колени неподвижны', en:'Knees still', de:'Knie ruhig'}, why:{ru:'Угол в коленях меняется. Движение только в тазе.', en:'Knee angle changes. Move only at the hips.', de:'Der Kniewinkel ändert sich. Nur aus der Hüfte bewegen.'}},
 dbAway:{say:{ru:'Гантели вдоль ног', en:'Weights close', de:'Hanteln am Bein'}, why:{ru:'Гантели уходят вперёд. Ведите их вдоль ног.', en:'The dumbbells drift forward. Keep them along your legs.', de:'Die Hanteln wandern nach vorn. Am Bein entlang führen.'}},
 lungeDepth:{say:{ru:'Глубже', en:'Go deeper', de:'Tiefer'}, why:{ru:'Внизу оба колена около 90°, заднее колено в 2–3 см от пола.', en:'At the bottom both knees near 90°, back knee just above the floor.', de:'Unten beide Knie etwa 90°, hinteres Knie knapp über dem Boden.'}},
 backKnee:{say:{ru:'Заднее колено ниже', en:'Back knee down', de:'Hinteres Knie tiefer'}, why:{ru:'Заднее колено почти прямое. Опускайтесь вниз, а не только вперёд.', en:'Back knee stays straight. Drop down, not only forward.', de:'Das hintere Knie bleibt gestreckt. Nach unten sinken, nicht nur nach vorn.'}},
 torsoUp:{say:{ru:'Корпус ровнее', en:'Torso upright', de:'Oberkörper aufrecht'}, why:{ru:'Корпус наклонён больше 15–20°. Держите его вертикально.', en:'Torso leans more than 15–20°. Keep it upright.', de:'Oberkörper neigt sich über 15–20°. Aufrecht halten.'}},
 forearm:{say:{ru:'Предплечья вертикально', en:'Forearms vertical', de:'Unterarme senkrecht'}, why:{ru:'Внизу предплечья не вертикальны. Поправьте ширину хвата.', en:'Forearms are not vertical at the bottom. Adjust your grip width.', de:'Unten sind die Unterarme nicht senkrecht. Griffbreite anpassen.'}},
 barHigh:{say:{ru:'Гриф ниже, к груди', en:'Bar to lower chest', de:'Stange zur unteren Brust'}, why:{ru:'Гриф опускается к шее. Опускайте к низу груди.', en:'The bar comes down toward the neck. Lower it to the lower chest.', de:'Die Stange geht Richtung Hals. Zur unteren Brust ablassen.'}},
 barLow:{say:{ru:'Гриф выше', en:'Bar higher', de:'Stange höher'}, why:{ru:'Гриф опускается на живот. Точка касания — низ груди.', en:'The bar lands on the belly. Touch the lower chest.', de:'Die Stange landet am Bauch. Untere Brust berühren.'}},
 hipsUp:{say:{ru:'Таз на скамье', en:'Hips on bench', de:'Gesäß auf der Bank'}, why:{ru:'Таз отрывается от скамьи. Пять точек опоры сохраняются весь подход.', en:'Hips lift off the bench. Keep all five contact points.', de:'Das Gesäß hebt ab. Alle fünf Kontaktpunkte halten.'}},
 benchFlare:{say:{ru:'Локти ближе', en:'Elbows in', de:'Ellbogen enger'}, why:{ru:'Локти разведены почти на 90°. Держите 45–70° к корпусу.', en:'Elbows flare to about 90°. Keep them 45–70° from the torso.', de:'Ellbogen fast 90° abgespreizt. 45–70° zum Körper halten.'}},
 inclineFlare:{say:{ru:'Локти ближе', en:'Elbows in', de:'Ellbogen enger'}, why:{ru:'Локти разведены слишком широко. На наклонной 45–60° к корпусу.', en:'Elbows flare too wide. On the incline keep 45–60°.', de:'Ellbogen zu weit. Auf der Schrägbank 45–60°.'}},
 clash:{say:{ru:'Не стукай гантели', en:"Don't clash", de:'Nicht zusammenschlagen'}, why:{ru:'Гантели сходятся вверху вплотную. Сводите по дуге, не стукая.', en:'Dumbbells touch at the top. Bring them together on an arc without clashing.', de:'Die Hanteln stoßen oben zusammen. Im Bogen führen, ohne anzuschlagen.'}},
 tooDeep:{say:{ru:'Не глубже', en:'Not so deep', de:'Nicht so tief'}, why:{ru:'Плечо ниже локтя. Опускайтесь до параллели, глубже нагружает капсулу плеча.', en:'Shoulder dips below the elbow. Go to parallel; deeper stresses the shoulder.', de:'Schulter unter dem Ellbogen. Nur bis parallel, tiefer belastet die Schulter.'}},
 shallow:{say:{ru:'Ниже, до параллели', en:'Lower, to parallel', de:'Tiefer, bis parallel'}, why:{ru:'Плечо не доходит до параллели с полом.', en:'Upper arm does not reach parallel to the floor.', de:'Der Oberarm erreicht nicht die Parallele.'}},
 shrug:{say:{ru:'Плечи от ушей', en:'Shoulders down', de:'Schultern runter'}, why:{ru:'Плечи поднимаются к ушам. Опустите и зафиксируйте лопатки.', en:'Shoulders creep up to the ears. Set the shoulder blades down.', de:'Die Schultern ziehen zu den Ohren. Schulterblätter nach unten.'}},
 chinBar:{say:{ru:'Подбородок выше', en:'Chin over bar', de:'Kinn über die Stange'}, why:{ru:'Подбородок не поднялся выше перекладины.', en:'Chin did not clear the bar.', de:'Das Kinn kam nicht über die Stange.'}},
 deadHang:{say:{ru:'До прямых рук', en:'Arms straight', de:'Arme ganz strecken'}, why:{ru:'Внизу руки не выпрямились. Опускайтесь до прямых рук.', en:'Arms did not straighten at the bottom.', de:'Unten wurden die Arme nicht gestreckt.'}},
 swing:{say:{ru:'Без раскачки', en:'No swinging', de:'Nicht schwingen'}, why:{ru:'Корпус раскачивается. Работают только целевые мышцы.', en:'Your body swings. Let the target muscles do the work.', de:'Der Körper schwingt. Nur die Zielmuskeln arbeiten.'}},
 rowUpright:{say:{ru:'Наклонись ниже', en:'Lean further', de:'Tiefer beugen'}, why:{ru:'Корпус слишком вертикален. Наклон 30–45° к полу.', en:'Torso too upright. Lean to 30–45° from the floor.', de:'Oberkörper zu aufrecht. 30–45° zum Boden neigen.'}},
 rowLow:{say:{ru:'Чуть выше корпус', en:'Torso a bit higher', de:'Oberkörper etwas höher'}, why:{ru:'Корпус почти параллелен полу, это сильнее грузит поясницу. Для новичков 45°.', en:'Torso near parallel loads the lower back more. Beginners: 45°.', de:'Fast parallel belastet den unteren Rücken. Anfänger: 45°.'}},
 torsoMove:{say:{ru:'Корпус неподвижен', en:'Torso still', de:'Oberkörper ruhig'}, why:{ru:'Корпус поднимается при тяге. Тянем руками и спиной, не корпусом.', en:'Torso rises on the pull. Pull with the back, not the body.', de:'Der Oberkörper hebt sich. Mit dem Rücken ziehen, nicht mit Schwung.'}},
 pullBelly:{say:{ru:'Тяни к животу', en:'Pull to belly', de:'Zum Bauch ziehen'}, why:{ru:'Тяга идёт к груди. Тяните к низу живота.', en:'You pull to the chest. Pull to the lower belly.', de:'Sie ziehen zur Brust. Zum unteren Bauch ziehen.'}},
 torsoFlat:{say:{ru:'Корпус параллельно', en:'Torso flat', de:'Oberkörper waagerecht'}, why:{ru:'Корпус приподнят. Держите его параллельно полу.', en:'Torso is raised. Keep it parallel to the floor.', de:'Oberkörper zu hoch. Parallel zum Boden halten.'}},
 twist:{say:{ru:'Не скручивайся', en:"Don't twist", de:'Nicht verdrehen'}, why:{ru:'Корпус скручивается вслед за рукой. Плечи остаются ровными.', en:'Torso rotates with the arm. Keep shoulders square.', de:'Der Oberkörper dreht mit. Schultern gerade halten.'}},
 pullHip:{say:{ru:'Тяни в карман', en:'Pull to hip', de:'Zur Hüfte ziehen'}, why:{ru:'Тяга по дуге к тазу, «в карман», локоть вдоль корпуса.', en:'Pull in an arc to the hip, elbow along the body.', de:'Im Bogen zur Hüfte ziehen, Ellbogen am Körper.'}},
 lockout:{say:{ru:'Дожми до конца', en:'Lock out', de:'Ganz durchdrücken'}, why:{ru:'Вверху руки не выпрямились до конца.', en:'Arms did not fully straighten at the top.', de:'Oben wurden die Arme nicht ganz gestreckt.'}},
 archBack:{say:{ru:'Не прогибайся', en:"Don't arch", de:'Kein Hohlkreuz'}, why:{ru:'Поясница прогибается, корпус уходит назад. Ягодицы и пресс напряжены.', en:'Lower back arches. Squeeze glutes and abs.', de:'Hohlkreuz. Gesäß und Bauch anspannen.'}},
 barPath:{say:{ru:'Гриф над стопой', en:'Bar over mid-foot', de:'Stange über Mittelfuß'}, why:{ru:'Вверху гриф должен быть над серединой стопы. Голову «под штангу».', en:'At the top the bar sits over mid-foot. Move your head under the bar.', de:'Oben steht die Stange über dem Mittelfuß. Kopf unter die Stange.'}},
 raiseHigh:{say:{ru:'Не выше плеч', en:'Stop at shoulders', de:'Nur bis Schulterhöhe'}, why:{ru:'Руки поднимаются выше плеч. Вверх до высоты плеч.', en:'Arms go above shoulder height. Stop at the shoulders.', de:'Arme über Schulterhöhe. Nur bis zu den Schultern.'}},
 armBent:{say:{ru:'Руки почти прямые', en:'Arms nearly straight', de:'Arme fast gestreckt'}, why:{ru:'Локти согнуты сильнее 10–15°. Угол фиксирован.', en:'Elbows bend more than 10–15°. Keep the angle fixed.', de:'Ellbogen mehr als 10–15° gebeugt. Winkel fixieren.'}},
 elbowsPinned:{say:{ru:'Локти прижаты', en:'Elbows pinned', de:'Ellbogen fest'}, why:{ru:'Локти уходят вперёд. Они прижаты к корпусу и неподвижны.', en:'Elbows drift forward. Keep them pinned to your sides.', de:'Die Ellbogen wandern nach vorn. Fest am Körper halten.'}},
 fullExt:{say:{ru:'Разогни до конца', en:'Straighten fully', de:'Ganz strecken'}, why:{ru:'Внизу рука не разгибается. Почти полное выпрямление без расслабления.', en:'Arm does not straighten at the bottom. Almost full extension, no relaxing.', de:'Unten nicht gestreckt. Fast ganz strecken, ohne abzuschalten.'}},
 upperArmStill:{say:{ru:'Плечо неподвижно', en:'Upper arm still', de:'Oberarm ruhig'}, why:{ru:'Плечо гуляет. Сгибание только в локтях.', en:'Upper arm moves. Bend only at the elbows.', de:'Der Oberarm bewegt sich. Nur im Ellbogen beugen.'}},
 tiltHead:{say:{ru:'Локти чуть к голове', en:'Elbows toward head', de:'Ellbogen Richtung Kopf'}, why:{ru:'Плечо отклонено к голове на 10–15°, в вертикаль не выводим.', en:'Tilt the upper arm 10–15° toward the head, not vertical.', de:'Oberarm 10–15° Richtung Kopf neigen, nicht senkrecht.'}},
 legsHigher:{say:{ru:'Ноги выше', en:'Legs higher', de:'Beine höher'}, why:{ru:'Ноги не дошли до параллели с полом.', en:'Legs did not reach parallel to the floor.', de:'Die Beine erreichten nicht die Waagerechte.'}},
 bodyLine:{say:{ru:'Тело в линию', en:'Body straight', de:'Körper gerade'}, why:{ru:'Таз провисает или поднят. Плечи, таз и пятки на одной линии.', en:'Hips sag or pike. Shoulders, hips and heels in one line.', de:'Hüfte hängt durch oder ist hoch. Schultern, Hüfte, Fersen in einer Linie.'}},
 // boxing
 guardLead:{say:{ru:'Передняя рука выше', en:'Lead hand up', de:'Führhand hoch'}, why:{ru:'Передняя рука опущена. Она держит дистанцию и прикрывает скулу.', en:'Lead hand is low. It keeps distance and covers the cheek.', de:'Die Führhand ist unten. Sie hält Abstand und deckt die Wange.'}},
 guardRear:{say:{ru:'Кулак к подбородку', en:'Rear hand to chin', de:'Schlaghand ans Kinn'}, why:{ru:'Задний кулак ушёл от подбородка. Кулак у подбородка или скулы.', en:'Rear fist left the chin. Keep it at the chin or cheek.', de:'Die hintere Faust ist weg vom Kinn. Am Kinn oder Wangenknochen halten.'}},
 elbows:{say:{ru:'Локти к рёбрам', en:'Elbows in', de:'Ellbogen an die Rippen'}, why:{ru:'Локти растопырены. Прижмите их к рёбрам.', en:'Elbows flare out. Tuck them to your ribs.', de:'Ellbogen stehen ab. An die Rippen legen.'}},
 chin:{say:{ru:'Подбородок вниз', en:'Chin down', de:'Kinn runter'}, why:{ru:'Подбородок задран. Опустите его, взгляд из-под бровей.', en:'Chin is up. Tuck it, look from under your brows.', de:'Das Kinn ist oben. Senken, Blick unter den Augenbrauen.'}},
 feetNarrow:{say:{ru:'Ноги шире', en:'Wider stance', de:'Breiter stehen'}, why:{ru:'Стопы слишком узко. Примерно на ширине плеч, не на одной линии.', en:'Feet too narrow. About shoulder width, not in one line.', de:'Füße zu eng. Etwa schulterbreit, nicht auf einer Linie.'}},
 feetWide:{say:{ru:'Ноги уже', en:'Narrower stance', de:'Enger stehen'}, why:{ru:'Стопы слишком широко, теряется подвижность.', en:'Feet too wide, you lose mobility.', de:'Füße zu weit, Beweglichkeit geht verloren.'}},
 guardOther:{say:{ru:'Другая рука у лица', en:'Other hand up', de:'Andere Hand hoch'}, why:{ru:'При ударе вторая рука открыла подбородок или рёбра. Кулак у подбородка, локоть у рёбер.', en:'While punching, the other hand opened your chin or ribs. Fist at the chin, elbow on the ribs.', de:'Beim Schlag öffnete die andere Hand Kinn oder Rippen. Faust am Kinn, Ellbogen an den Rippen.'}},
 return:{say:{ru:'Руку сразу назад', en:'Hands back fast', de:'Hand sofort zurück'}, why:{ru:'Рука возвращается медленно. Возврат мгновенно, по той же линии.', en:'The hand comes back slowly. Return at once along the same line.', de:'Die Hand kommt langsam zurück. Sofort auf derselben Linie zurück.'}},
 elbowFlare:{say:{ru:'Без замаха', en:'No wind-up', de:'Ohne Ausholen'}, why:{ru:'Локоть разводится в сторону. Прямой удар идёт строго по прямой, локоть не разводится до последнего момента.', en:'Elbow flares out. A straight punch travels in a line, the elbow stays in until the end.', de:'Der Ellbogen geht zur Seite. Gerade Schläge in einer Linie, Ellbogen bis zuletzt innen.'}},
 hipTurn:{say:{ru:'Вкручивай бедро', en:'Turn the hip', de:'Hüfte eindrehen'}, why:{ru:'В кроссе нет разворота. Носок задней ноги вкручивается, бедро и таз вперёд.', en:'No rotation in the cross. Pivot the rear foot, drive the hip forward.', de:'Keine Drehung beim Cross. Hinteren Fuß eindrehen, Hüfte nach vorn.'}},
 hookElbow:{say:{ru:'Локоть на плечо', en:'Elbow to shoulder', de:'Ellbogen auf Schulterhöhe'}, why:{ru:'В хуке локоть на линии кулака и плеча, предплечье параллельно полу.', en:'In a hook the elbow is in line with fist and shoulder, forearm level.', de:'Beim Haken Ellbogen auf Linie von Faust und Schulter, Unterarm waagerecht.'}},
 hookAngle:{say:{ru:'Рука под 90°', en:'Arm at 90°', de:'Arm 90°'}, why:{ru:'Угол руки в хуке около 90° и жёстко зафиксирован.', en:'Keep the hook arm at about 90°, locked.', de:'Hakenarm etwa 90°, fest fixiert.'}},
 bodyTurn:{say:{ru:'Бей корпусом', en:'Turn your body', de:'Mit dem Körper'}, why:{ru:'Удар махом руки. Хук идёт поворотом всего корпуса.', en:'Arm-only swing. A hook comes from turning the whole body.', de:'Nur der Arm schwingt. Der Haken kommt aus der Körperdrehung.'}},
 upperHigh:{say:{ru:'Стоп у подбородка', en:'Stop at chin', de:'Stopp am Kinn'}, why:{ru:'Апперкот уходит выше головы. Стоп на уровне подбородка цели, кулак сразу к лицу.', en:'Uppercut goes above head height. Stop at chin level and bring the fist back.', de:'Aufwärtshaken zu hoch. Auf Kinnhöhe stoppen, Faust zurück.'}},
 legs:{say:{ru:'Работай ногами', en:'Use your legs', de:'Beine einsetzen'}, why:{ru:'Апперкот без ног. Лёгкий подсед, ноги пружинисто разгибаются.', en:'Uppercut without legs. Dip slightly, then drive up with the legs.', de:'Aufwärtshaken ohne Beine. Leicht absenken, dann aus den Beinen hoch.'}},
 hand:{say:{ru:'Не та рука', en:'Wrong hand', de:'Falsche Hand'}, why:{ru:'Ударила не та рука: в этом упражнении бьёт другая.', en:'The other hand should punch in this drill.', de:'In dieser Übung schlägt die andere Hand.'}},
 kind:{say:{ru:'Не тот удар', en:'Wrong punch', de:'Falscher Schlag'}, why:{ru:'Камера увидела другой удар, чем в упражнении.', en:'The camera saw a different punch than the drill asks for.', de:'Die Kamera sah einen anderen Schlag als in der Übung.'}},
 combo:{say:{ru:'Связка не та', en:'Check the combo', de:'Kombination prüfen'}, why:{ru:'Порядок ударов не совпал со связкой.', en:'The punch order did not match the combination.', de:'Die Reihenfolge passte nicht zur Kombination.'}},
};
const PUNCH = {
  0:{ru:'?', en:'?', de:'?'},
  1:{ru:'джеб', en:'jab', de:'Jab'}, 2:{ru:'кросс', en:'cross', de:'Cross'},
  3:{ru:'хук левой', en:'lead hook', de:'Führhaken'}, 4:{ru:'хук правой', en:'rear hook', de:'Schlaghaken'},
  5:{ru:'апперкот левой', en:'lead uppercut', de:'Führ-Aufwärtshaken'}, 6:{ru:'апперкот правой', en:'rear uppercut', de:'Schlag-Aufwärtshaken'},
};
// camera setup hint per rule
const SETUP = {
  side:{ru:'Поставьте телефон сбоку, на уровне пояса, в 2–3 м. Весь рост в кадре.', en:'Place the phone to your side at waist height, 2–3 m away. Whole body in frame.', de:'Handy seitlich auf Hüfthöhe, 2–3 m entfernt. Ganzer Körper im Bild.'},
  front:{ru:'Поставьте телефон напротив, на уровне пояса, в 2–3 м. Весь рост в кадре.', en:'Place the phone in front of you at waist height, 2–3 m away. Whole body in frame.', de:'Handy vor Ihnen auf Hüfthöhe, 2–3 m entfernt. Ganzer Körper im Bild.'},
  box:{ru:'Телефон напротив, в 2–3 м, на уровне груди. Встаньте в стойку вполоборота, руки и стопы в кадре.', en:'Phone in front, 2–3 m away, chest height. Take your stance half-turned, hands and feet in frame.', de:'Handy vor Ihnen, 2–3 m, Brusthöhe. Halb gedrehte Grundstellung, Hände und Füße im Bild.'},
};
const UI = {
  loading:{ru:'Загружаем трекинг позы…', en:'Loading pose tracking…', de:'Posen-Tracking wird geladen…'},
  camOn:{ru:'Включаем камеру… Видео не покидает телефон.', en:'Starting the camera… Video never leaves your phone.', de:'Kamera startet… Das Video verlässt Ihr Handy nicht.'},
  noCam:{ru:'Нет доступа к камере. Разрешите камеру в настройках браузера.', en:'No camera access. Allow the camera in browser settings.', de:'Kein Kamerazugriff. Kamera in den Browser-Einstellungen erlauben.'},
  noNet:{ru:'Не удалось загрузить трекинг. Проверьте интернет.', en:'Could not load tracking. Check your connection.', de:'Tracking konnte nicht geladen werden. Internet prüfen.'},
  notSeen:{ru:'Не вижу вас. Отойдите дальше от телефона', en:"Can't see you. Step back from the phone", de:'Ich sehe Sie nicht. Weiter weg vom Handy'},
  good:{ru:'Чисто', en:'Clean', de:'Sauber'},
  counted:{ru:'Повтор засчитан', en:'Rep counted', de:'Wiederholung gezählt'},
  reps:{ru:'повторов', en:'reps', de:'Wdh.'}, clean:{ru:'чистых', en:'clean', de:'sauber'},
  punches:{ru:'ударов', en:'punches', de:'Schläge'}, combos:{ru:'связок', en:'combos', de:'Kombis'},
  stanceOk:{ru:'Стойка в порядке', en:'Stance looks good', de:'Grundstellung passt'},
  sec:{ru:'с чистой стойки', en:'s of clean stance', de:'s saubere Stellung'},
  genericNote:{ru:'Для этого упражнения пока только подсчёт повторов и темп. Правила техники добавим после проверки тренером.', en:'Rep count and tempo only for now. Technique rules come after coach review.', de:'Vorerst nur Wiederholungen und Tempo. Technikregeln folgen nach Prüfung durch den Trainer.'},
  skeletonOnly:{ru:'Скелет включён. Проверка этого упражнения — скоро', en:'Skeleton on. Checks for this exercise are coming soon', de:'Skelett aktiv. Prüfung dieser Übung folgt bald'},
  review:{ru:'Разбор подхода', en:'Set review', de:'Satzanalyse'},
  noErr:{ru:'Ошибок не найдено. Отличный подход!', en:'No errors found. Great set!', de:'Keine Fehler gefunden. Starker Satz!'},
  done:{ru:'Готово', en:'Done', de:'Fertig'},
  errors:{ru:'замечаний', en:'notes', de:'Hinweise'}, pain:{ru:'Больно', en:'It hurts', de:'Schmerz'}, setDone:{ru:'Подход сделан', en:'Set done', de:'Satz fertig'}, setSaved:{ru:'Подход записан', en:'Set saved', de:'Satz gespeichert'},
  beta:{ru:'Проверка в бета-версии: пороги настраивает тренер. Камера не видит округление спины, следите за ним сами.', en:'Beta check: thresholds are tuned by the coach. The camera cannot see a rounded back, watch it yourself.', de:'Beta-Prüfung: Schwellen stellt der Trainer ein. Die Kamera sieht keinen runden Rücken, achten Sie selbst darauf.'},
  want:{ru:'нужен', en:'needed', de:'gefordert'}, got:{ru:'было', en:'you did', de:'gemacht'},
};

G.PoseRules = {RULES, MSG, PUNCH, SETUP, UI, ruleFor, BY_CLIP};
if (typeof module !== 'undefined') module.exports = G.PoseRules;
})(typeof window !== 'undefined' ? window : globalThis);
