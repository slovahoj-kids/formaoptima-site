/* FormaOptima coach bot: chat by text or voice, plans only from the approved catalogue (data.js).
   Smart mode: COACH_API, a Cloudflare Worker that holds the Claude API key (see /coach-api/).
   Without it, offline or on an error: built-in answers and plans from the same catalogue.
   Loaded before app.js; uses its globals (S, save, tr, esc, sec, clipUrl, INV, todayInv, render, say, toast) at call time. */
'use strict';
// Worker address, set after deploy, e.g. 'https://formaoptima-coach.<name>.workers.dev'.
// For a test before that: localStorage['fo-coach-api'] = '<address>' in the browser console.
const COACH_API = localStorage.getItem('fo-coach-api') || 'https://formaoptima-coach.6481112.workers.dev';

const COACH = {busy:false, listening:false};

/* ---------- catalogue for the smart bot (current UI language) ---------- */
function coachCatalog() {
  return SECTIONS.map(s => `## ${s.id}: ${s.t} | where: ${s.inv.join(',')} | goals: ${s.goals.join(',')}\n` +
    s.items.map((it, i) => it.feature ? '' : `${s.id}:${i} | ${it.n} | ${it.m || ''} | ${[clipUrl(it.clip) ? 'video' : 'video soon', it.cam ? 'camera check' : '', it.adv ? 'adv' : '', it.dose ? 'dose ' + it.dose : ''].filter(Boolean).join(', ')}\n`).join('')).join('');
}
function coachItem(id) {
  const [sid, n] = String(id).split(':'), s = sec(sid), it = s && s.items[+n];
  return it && !it.feature ? {sid, i:+n, it} : null;
}

/* ---------- plan used by «Сегодня» and the workout player ---------- */
function botPlanParts() {
  const p = S.botPlan;
  if (!p || !p.items || !p.items.length) return null;
  const xs = p.items.map(x => { const c = coachItem(x.id); return c && {...c, dose:x.dose}; }).filter(Boolean);
  if (!xs.length) return null;
  return {warm:xs.filter(x => x.sid === 'warmup'), main:xs.filter(x => x.sid !== 'warmup'), extra:[], bot:true, title:p.title};
}
window.coachUsePlan = k => {
  const m = S.chat[k];
  if (!m || !m.plan) return;
  S.botPlan = {title:m.plan.title, items:m.plan.items, date:new Date().toISOString()};
  save(); toast(tr('План на сегодня обновлён')); location.hash = '#/today';
};
window.coachDropPlan = () => { S.botPlan = null; save(); render(); };

/* ---------- built-in engine (no API) ---------- */
const COACH_KW = {
  loss:/похуд|сброс|жир|сушк|lose weight|weight loss|\bfat\b|slim|abnehm|fett|gewicht verlier/i,
  mass:/масс|набрат|набор|рельеф|muscle|bulk|hypertroph|muskel|masse|aufbau/i,
  strength:/сил[аыуе]\b|сильне|strength|stronger|kraft|stärker/i,
  endurance:/вынослив|кардио|дыхал|endurance|stamina|cardio|ausdauer|kondition/i,
  flex:/гибк|растяж|мобильн|шпагат|flexib|stretch|mobility|beweglich|dehn/i,
  fit:/форм[ауе]|здоров|долголет|тонус|keep fit|in shape|healthy|longevity|gesund|fit bleiben/i,
  strike:/бокс|удар|муай|кикбокс|тайск|\bbox|punch|kick|muay|striking|schlag|tritt|kickbox/i,
  selfdef:/самооборон|защитит|self.?defen|selbstverteid/i,
  hands:/кист|запяст|пальц|хват|предплеч|grip|wrist|finger|forearm|handgelenk|griff|unterarm/i,
};
const COACH_INV = [['band', /жгут|резин|ленто|лент[аы]|band|tube|gummi|widerstand/i], ['gym', /\bзал|gym|fitnessstudio|studio|штанг|тренажёр|тренажер/i], ['home', /дома|дом\b|свой вес|своим весом|без инвентар|at home|home|bodyweight|zu hause|daheim|eigengewicht/i], ['out', /улиц|парк|outdoor|outside|park|draußen/i]];

function coachDetect(text) {
  const goals = Object.keys(COACH_KW).filter(g => COACH_KW[g].test(text));
  const inv = (COACH_INV.find(([, re]) => re.test(text)) || [''])[0];
  const mm = text.match(/(\d{2,3})\s*(мин|min)/i);
  return {goals, inv, minutes:mm ? +mm[1] : 0};
}
function goalDose(g, it) {
  if (it.dose) return it.dose;
  if (it.lvl) return it.lvl[['easy', 'base', 'hard'].indexOf(S.level)] || it.lvl[1];
  const G = GOALS.find(x => x.id === g);
  return G ? G.p.split('·')[0].trim() : '';
}
function coachLocalPlan(goals, inv, minutes) {
  const g = goals[0] || S.goals[0] || 'fit';
  const where = inv === 'out' ? 'home' : (inv || todayInv());
  const n = Math.max(3, Math.min(7, minutes ? Math.round((minutes - 8) / 6) : 5));
  const secs = SECTIONS.filter(s => s.id !== 'warmup' && s.inv.includes(where) && goals.concat(goals.length ? [] : [g]).some(x => s.goals.includes(x)));
  const pools = (secs.length ? secs : SECTIONS.filter(s => s.id !== 'warmup' && s.inv.includes(where)))
    .map(s => s.items.map((it, i) => ({sid:s.id, i, it})).filter(x => !x.it.feature && !(x.it.adv && S.level === 'easy') && clipUrl(x.it.clip)));
  const main = [];
  for (let k = 0; main.length < n && k < 40; k++) pools.forEach(p => { if (main.length < n && p[k]) main.push(p[k]); });
  const warm = sec('warmup').items.map((it, i) => ({sid:'warmup', i, it})).filter(x => clipUrl(x.it.clip)).slice(0, 3);
  const G = GOALS.find(x => x.id === g);
  return {title:(G ? G.n : '') + ' · ' + (INV[where] || ''), items:[...warm, ...main].map(x => ({id:x.sid + ':' + x.i, dose:goalDose(g, x.it)}))};
}
function coachLocal(text) {
  const t = text.toLowerCase(), d = coachDetect(t);
  const out = {reply:'', plan:{title:'', items:[]}, goals:d.goals.slice(0, 3), inv:d.inv};
  if (/бол[ьиетя]|травм|ушиб|растянул|pain|hurt|injur|sprain|schmerz|verletz|tut weh/i.test(t))
    out.reply = tr('Не тренируйтесь через боль. Остановите упражнение, которое её вызывает. Если боль острая, не проходит 2–3 дня, есть отёк или онемение — покажитесь врачу или физиотерапевту. Пока можно делать только то, что не болит: например, лёгкую разминку и упражнения на другие мышцы. Во время подхода жмите кнопку «Больно» — мы снизим нагрузку на этот сустав.');
  else if (/белок|белка|бжу|калори|питани|диет|еда|есть после|protein|calor|diet|nutrition|eat|eiweiß|eiweiss|kalorien|ernährung|essen/i.test(t)) {
    const w = +S.weight * (S.units === 'lb' ? .4536 : 1);
    out.reply = tr('Для тех, кто тренируется, ориентир по белку — 1,4–2,0 г на кг веса в день, при похудении и наборе массы ближе к верхней границе. Распределите его на 3–5 приёмов пищи.') +
      (w ? ' ' + tr('Для вашего веса это примерно {0}–{1} г в день.', Math.round(w * 1.4), Math.round(w * 2)) : ' ' + tr('Укажите вес в профиле — посчитаю в граммах.')) + ' ' + tr('Норма калорий — во вкладке «Питание». Это общие рекомендации, не диета: при заболеваниях обратитесь к врачу.');
  } else if (/размин|разогре|warm.?up|aufwärm/i.test(t))
    out.reply = tr('Разминка обязательна перед каждой тренировкой: 6–10 минут по схеме RAMP — разогрев, мобильность суставов, активация мышц и подготовка к основным упражнениям. Если спешите, можно сократить до 4 минут, но полностью пропускать не стоит: выше риск травмы.');
  else if (/камер|видео|снима|приватн|camera|video|privacy|kamera|datenschutz/i.test(t))
    out.reply = tr('Камера телефона следит за техникой прямо на устройстве: видео никуда не отправляется. Поставьте телефон на 2–3 метра, чтобы был виден весь рост, и наденьте наушник — поправки приходят голосом. Проверка камерой работает в упражнениях зала и в боксе, остальные разделы подключаем по очереди.');
  else if (/цен|стоим|сколько стоит|подписк|оплат|vip|price|cost|subscri|preis|kosten|abo/i.test(t))
    out.reply = tr('Первые 7 дней бесплатно, дальше подписка (месяц или год, цены объявим к запуску). Живые VIP-сессии с главным тренером — €200 в час: тренер видит ваш скелет на камере и поправляет технику.');
  else if (/как часто|сколько раз|сколько отдых|отдых|восстанов|how often|how many times|\brest\b|recover|wie oft|pause|erholung/i.test(t)) {
    const G = GOALS.find(x => x.id === (d.goals[0] || S.goals[0]));
    out.reply = tr('Для цели «{0}»: {1}. Одну и ту же группу мышц нагружайте снова через 48–72 часа. Карта восстановления на экране «Сегодня» показывает, какие мышцы ещё устали.', G.n, G.p);
  }
  const wantsPlan = /план|программ|тренировк|занят|упражнен|собер|состав|подбер|plan|program|workout|routine|exercis|session|trainingsplan|übung|training/i.test(t);
  if (!out.reply && (wantsPlan || d.goals.length || d.inv)) {
    out.plan = coachLocalPlan(d.goals, d.inv, d.minutes);
    out.reply = tr('Собрал тренировку под вашу цель и место: разминка и основная часть, упражнений в ней: {0}. Нажмите «Сделать планом на сегодня», и она появится на главном экране.', out.plan.items.filter(x => !x.id.startsWith('warmup')).length);
  }
  if (!out.reply) out.reply = tr('Я тренер FormaOptima. Могу собрать тренировку под вашу цель и место (зал, дом, жгут), подсказать по технике, разминке, отдыху, белку и боли в суставах. Напишите, например: «Хочу похудеть, тренируюсь дома 30 минут».');
  return out;
}

/* ---------- smart engine (Cloudflare Worker -> Claude) ---------- */
function coachHistory() {
  const xs = [];
  S.chat.forEach(m => {
    const c = String(m.content).slice(0, 1400);
    if (!xs.length && m.role !== 'user') return;
    if (xs.length && xs[xs.length - 1].role === m.role) xs[xs.length - 1].content = (xs[xs.length - 1].content + '\n' + c).slice(-1400);
    else xs.push({role:m.role, content:c});
  });
  let h = xs.slice(-15);
  while (h.length && h[0].role !== 'user') h = h.slice(1);
  return h;
}
async function coachSmart() {
  const profile = {goals:S.goals, inv:todayInv(), level:S.level, lefty:S.lefty, sex:S.sex, age:S.age,
    injuries:S.consent.data ? S.injuries : '', parqYes:S.parq.includes(true)};
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 50000);
  try {
    const r = await fetch(COACH_API.replace(/\/$/, '') + '/chat', {method:'POST', headers:{'content-type':'application/json'}, signal:ctl.signal,
      body:JSON.stringify({lang:I18N.lang, profile, catalog:coachCatalog(), messages:coachHistory()})});
    const j = await r.json().catch(() => ({}));
    if (r.status === 429) return {err:tr('Слишком много вопросов подряд. Подождите минуту.')};
    if (!r.ok || j.error) return null;
    return j;
  } catch (e) { return null; } finally { clearTimeout(to); }
}

/* ---------- send ---------- */
async function coachAsk(text) {
  text = String(text || '').trim().slice(0, 1400);
  if (!text || COACH.busy) return;
  S.chat = (S.chat || []).concat({role:'user', content:text}).slice(-40); save();
  COACH.busy = true; render();
  let out = COACH_API ? await coachSmart() : null, local = false;
  if (out && out.err) { out = {reply:out.err, plan:{title:'', items:[]}, goals:[], inv:''}; local = true; }
  if (!out) { out = coachLocal(text); local = true; }
  if (out.goals && out.goals.length) S.goals = out.goals;
  if (out.inv) S.inv = out.inv === 'out' ? 'home' : out.inv;
  const items = (out.plan && out.plan.items || []).filter(x => coachItem(x.id));
  S.chat.push({role:'assistant', content:out.reply, plan:items.length ? {title:out.plan.title, items} : null, local});
  S.chat = S.chat.slice(-40); COACH.busy = false; save();
  if (location.hash.startsWith('#/coach')) { render(); if (S.coachVoice) say(out.reply); }
}
window.coachSend = e => { e.preventDefault(); const el = $('#cq'); const v = el.value; el.value = ''; coachAsk(v); };
window.coachQuick = k => coachAsk(COACH_QUICK()[k]);
window.coachClear = () => { S.chat = []; save(); render(); };
window.coachVoiceToggle = () => { S.coachVoice = !S.coachVoice; save(); render(); };
window.coachMic = () => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return toast(tr('Голосовой ввод не поддерживается этим браузером. Попробуйте Chrome или Safari.'));
  if (COACH.listening) { COACH.rec && COACH.rec.stop(); return; }
  const rec = new SR(); COACH.rec = rec;
  rec.lang = I18N.locale; rec.interimResults = true; rec.maxAlternatives = 1;
  rec.onresult = ev => { const t = [...ev.results].map(r => r[0].transcript).join(' '); const el = $('#cq'); if (el) el.value = t; if (ev.results[ev.results.length - 1].isFinal) { rec.stop(); if (el) el.value = ''; coachAsk(t); } };
  rec.onend = () => { COACH.listening = false; const b = $('#mic'); if (b) b.classList.remove('on'); };
  rec.onerror = ev => { if (ev.error === 'not-allowed') toast(tr('Разрешите доступ к микрофону в настройках браузера')); };
  COACH.listening = true; $('#mic') && $('#mic').classList.add('on'); rec.start();
};

/* ---------- view ---------- */
const COACH_QUICK = () => [tr('Собери тренировку на сегодня'), tr('Хочу похудеть, тренируюсь дома 30 минут'), tr('Болит колено после приседа'), tr('Сколько мне нужно белка?')];
function coachText(s) { return esc(s).replace(/\n/g, '<br>'); }
function coachPlanCard(m, k) {
  const rows = m.plan.items.map(x => { const c = coachItem(x.id); return c ? `<a class="it" href="#/ex/${c.sid}/${c.i}">${thumbBox(c.it)}<div class="grow"><b>${esc(c.it.n)}</b><div class="sub">${esc(x.dose || c.it.dose || '')}${c.sid === 'warmup' ? ' · ' + tr('разминка') : ''}</div></div><span class="sub">›</span></a>` : ''; }).join('');
  return `<div class="card plan"><b>${esc(m.plan.title || tr('Тренировка'))}</b><div class="list">${rows}</div><button class="btn small" onclick="coachUsePlan(${k})">${tr('Сделать планом на сегодня')}</button></div>`;
}
function coachView() {
  setTimeout(() => { const c = $('#chat'); if (c) c.lastElementChild && c.lastElementChild.scrollIntoView({block:'end'}); }, 0);
  const chat = S.chat || [];
  const hello = `<div class="msg bot">${tr('Привет! Я ваш тренер. Расскажите о цели и где тренируетесь — соберу план из упражнений, утверждённых нашим главным тренером. Можно спросить голосом: нажмите 🎤.')}</div>`;
  return `<div class="row"><h1 class="grow">${tr('Тренер-бот')}</h1>
     <button class="btn small ghost" onclick="coachVoiceToggle()" title="${esc(tr('Озвучивать ответы'))}">${S.coachVoice ? '🔊' : '🔈'}</button>
     ${chat.length ? `<button class="btn small ghost" onclick="coachClear()">${tr('Очистить')}</button>` : ''}</div>
   <p class="sub">${COACH_API ? tr('Отвечает ИИ по методике тренера с 40-летним стажем') : tr('Базовый режим: план и частые вопросы. Умные ответы ИИ подключаются')}</p>
   <div class="chat" id="chat">${hello}${chat.map((m, k) => `<div class="msg ${m.role === 'user' ? 'me' : 'bot'}">${coachText(m.content)}</div>${m.plan ? coachPlanCard(m, k) : ''}`).join('')}
    ${COACH.busy ? `<div class="msg bot typing"><i></i><i></i><i></i></div>` : ''}</div>
   ${chat.length < 2 ? `<div class="chips">${COACH_QUICK().map((q, k) => `<button class="chip" onclick="coachQuick(${k})">${esc(q)}</button>`).join('')}</div>` : ''}
   <form class="composer" onsubmit="coachSend(event)">
     <button type="button" id="mic" class="mic" onclick="coachMic()" aria-label="${esc(tr('Сказать голосом'))}">🎤</button>
     <input id="cq" maxlength="1400" autocomplete="off" placeholder="${esc(tr('Спросите тренера…'))}" ${COACH.busy ? 'disabled' : ''}>
     <button class="send" ${COACH.busy ? 'disabled' : ''} aria-label="${esc(tr('Отправить'))}">➤</button>
   </form>
   <p class="note">${tr('Сообщения обрабатывает ИИ. Не пишите имя и контакты. Бот даёт спортивные советы и не заменяет врача.')}</p>`;
}
