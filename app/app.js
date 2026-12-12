/* FormaOptima prototype app. Vanilla JS, hash routing, data in localStorage. */
'use strict';
I18N.data(); // translate data.js and the static page (i18n.js)
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SOON = tr('Скоро будет готово · пока в разработке');
const TURN = 'https://videogen.vidiq.com/1078ffdc-9e1c-4409-9dc1-65a8391cc90e/6a70f417-5453-4f53-b747-ef387ac6c25b_106c5e77-61f1-409b-be32-fbdc90d50a71_efee196e-fbbc-4394-90b5-7b9c7b6dda50.mp4';
const turnHtml = cls => `<video class="${cls}" src="${TURN}" poster="img/turn-poster.webp" autoplay loop muted playsinline></video>`;

/* ---------- state ---------- */
const KEY = 'fo-proto-v1';
const S = Object.assign({
  onboarded:false, goals:['strength'], inv:'gym', today:null, level:'base',
  sex:'', age:'', height:'', weight:'', injuries:'', emergency:'', units:'kg', theme:'black', lefty:false,
  parq:[], consent:{health:false,risk:false,data:false,date:null}, log:[], reps:0, cleanReps:0, legalOk:false,
}, JSON.parse(localStorage.getItem(KEY) || '{}'));
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
S.lang = I18N.lang; // read by the camera module (pose.js)
if (S.theme === 'navy') document.body.classList.add('navy');

/* ---------- helpers ---------- */
const clipUrl = k => (k && CLIPS[k]) ? CLIP_BASE + CLIPS[k] : null;
const sec = id => SECTIONS.find(s => s.id === id);
function toast(t, ms = 2600) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, ms); }
function soon(what) { toast((what ? what + ': ' : '') + SOON); }
function modal(html) { const m = $('#modal'); m.innerHTML = `<div class="box">${html}</div>`; m.hidden = false; m.onclick = e => { if (e.target === m) closeModal(); }; }
function closeModal() { $('#modal').hidden = true; $('#modal').innerHTML = ''; }
window.soon = soon; window.closeModal = closeModal;

function badge(it) {
  let b = clipUrl(it.clip) ? `<span class="badge b-ok">${tr('ролик')}</span>` : `<span class="badge b-soon">${tr('скоро')}</span>`;
  if (it.cam) b += ` <span class="badge b-cam">${tr('камера')}</span>`;
  if (it.adv) b += ` <span class="badge b-adv">${tr('продвинутый')}</span>`;
  return b;
}
function thumbBox(it) {
  const t = it.th ? `style="background-image:url(img/${it.th}.webp)"` : '';
  return `<div class="th" ${t}>${it.th ? '' : (clipUrl(it.clip) ? '▶' : '⏳')}</div>`;
}
function itemRow(sid, i, it) {
  return `<a class="it" href="#/ex/${sid}/${i}">${thumbBox(it)}<div class="grow"><div><b>${esc(it.n)}</b></div><div class="sub">${esc(it.m || '')}${it.dose ? ' · ' + esc(it.dose) : ''}</div>${badge(it)}</div><span class="sub">›</span></a>`;
}
function playerHtml(it, opts = {}) {
  const u = clipUrl(it.clip);
  if (u) return `<div class="player ${S.lefty && opts.mirror !== false ? 'mirror' : ''}" id="pl"><video src="${u}" autoplay loop muted playsinline preload="auto" ${it.th ? `poster="img/${it.th}.webp"` : ''} onerror="this.parentNode.innerHTML=phHtml(null,'${trq('Ролик временно недоступен')}','${trq('Попробуйте позже')}')"></video></div>`;
  return `<div class="player">${phHtml(it.th, tr('Скоро будет готово'), tr('Ролик в разработке. Техника уже описана, видео добавим после проверки тренером.'))}</div>`;
}
function phHtml(th, b, s) { return `<div class="ph ${th ? 'img' : ''}" ${th ? `style="background-image:url(img/${th}.webp)"` : ''}><div class="ring">⏳</div><b>${b}</b><span>${s}</span></div>`; }
window.phHtml = phHtml;

/* ---------- plan builder ---------- */
const INV = {gym:tr('Зал'), home:tr('Дом, свой вес'), band:tr('Дом со жгутом'), out:tr('Улица')};
function todayInv() { return S.today && S.today.date === new Date().toDateString() ? S.today.inv : S.inv; }
function buildPlan() {
  const inv = todayInv() === 'out' ? 'home' : todayInv();
  const g = S.goals[0];
  const doy = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 864e5);
  const warm = sec('warmup').items.map((it, i) => ({sid:'warmup', i, it})).filter(x => clipUrl(x.it.clip));
  const pool = [];
  SECTIONS.filter(s => s.id !== 'warmup' && s.inv.includes(inv) && (s.goals.includes(g) || s.goals.includes('all')))
    .forEach(s => s.items.forEach((it, i) => { if (!it.feature) pool.push({sid:s.id, i, it}); }));
  if (!pool.length) SECTIONS.filter(s => s.inv.includes(inv) && s.id !== 'warmup').forEach(s => s.items.forEach((it, i) => pool.push({sid:s.id, i, it})));
  const ready = pool.filter(x => clipUrl(x.it.clip)), rest = pool.filter(x => !clipUrl(x.it.clip));
  const pick = (arr, n) => { const out = []; for (let k = 0; k < arr.length && out.length < n; k++) out.push(arr[(doy * 3 + k) % arr.length]); return out; };
  const main = pick(ready, 5);
  if (main.length < 5) main.push(...pick(rest, 5 - main.length));
  // secondary goals add a short block
  const extra = [];
  S.goals.slice(1).forEach(g2 => { const s2 = SECTIONS.find(s => s.goals.includes(g2) && s.id !== 'warmup' && s.items.some(it => clipUrl(it.clip))); if (s2) { const i = s2.items.findIndex(it => clipUrl(it.clip)); extra.push({sid:s2.id, i, it:s2.items[i], extra:GOALS.find(x => x.id === g2).n}); } });
  return {warm:pick(warm, 3), main, extra:extra.slice(0, 2)};
}

/* ---------- views ---------- */
const V = {};

V.today = () => {
  if (!S.onboarded) return V.welcome();
  const p = buildPlan(), g = GOALS.find(x => x.id === S.goals[0]);
  const inv = todayInv();
  const all = [...p.warm, ...p.main, ...p.extra];
  const mins = 8 + p.main.length * 6 + p.extra.length * 5;
  return `
  <h1>${tr('Сегодня')}</h1><p class="sub">${new Date().toLocaleDateString(I18N.locale, {weekday:'long', day:'numeric', month:'long'})}</p>
  <div class="card"><b>${tr('Где вы сегодня?')}</b><div class="sub">${tr('План перестроится на те же мышцы')}</div>
    <div class="chips">${Object.entries(INV).map(([k, v]) => `<button class="chip ${inv === k ? 'on' : ''}" onclick="setToday('${k}')">${v}</button>`).join('')}</div></div>
  <div class="card hero">
    <div class="sub">${tr('Цель:')} ${esc(g.n)}${S.goals.length > 1 ? ' + ' + S.goals.slice(1).map(x => GOALS.find(y => y.id === x).n).join(', ') : ''}</div>
    <h2 style="margin:4px 0 2px">${tr('Тренировка дня · ~{0} мин', mins)}</h2>
    <div class="sub">${esc(g.p)}</div>
    <div class="list" style="margin-top:8px">
      <div class="note" style="margin:6px 0 0">${tr('Разминка · 6–8 мин')}</div>
      ${p.warm.map(x => itemRow(x.sid, x.i, x.it)).join('')}
      <div class="note" style="margin:6px 0 0">${tr('Основная часть')}</div>
      ${p.main.map(x => itemRow(x.sid, x.i, x.it)).join('')}
      ${p.extra.length ? `<div class="note" style="margin:6px 0 0">${tr('Доп. блок 10–20 мин')}</div>${p.extra.map(x => itemRow(x.sid, x.i, x.it)).join('')}` : ''}
    </div>
    <a class="btn" href="#/start">${tr('Начать тренировку')}</a>
  </div>
  <div class="tipc"><div class="h">${tr('Совет дня')}</div><div style="margin-top:4px">${tipOfDay()}</div></div>
  <div class="card"><div class="row"><div class="grow"><b>${tr('28 дней: бой с тенью')}</b><div class="sub">${tr('Бесплатный челлендж, старт в понедельник')}</div></div><a class="btn small" href="#/challenge">${tr('Открыть')}</a></div></div>
  <div class="card"><b>${tr('Восстановление мышц')}</b><div class="sub">${tr('Следующая тренировка собирается на свежие мышцы')}</div>${bodyMap()}</div>
  <div class="card"><div class="row"><div class="grow"><b>${tr('Подключите часы')}</b><div class="sub">${tr('Пульс и сон помогут подстроить нагрузку')}</div></div><a class="btn small ghost" href="#/devices">${tr('Устройства')}</a></div></div>`;
};
window.setToday = inv => { S.today = {date:new Date().toDateString(), inv}; save(); render(); };

function tipOfDay() {
  const tips = [tr('Почувствовали боль в суставе или связке — сразу прекратите подход и нажмите «Больно».'), tr('Наденьте хотя бы один наушник: поправки приходят голосом во время подхода.'), tr('Поставьте телефон на 2–3 метра, чтобы в кадре был весь рост.'), tr('Техника важнее веса: первые 2–4 недели бот даёт лёгкую адаптацию.'), tr('В боксе подбородок никогда не открыт: плечо с одной стороны, кулак с другой.'), tr('Колени идут по направлению носков во всех приседаниях и выпадах.')];
  return tips[new Date().getDate() % tips.length];
}
const MUSCLES = {
  chest:{n:tr('Грудь'), k:/груд/, f:[[42,26,6,3.5],[58,26,6,3.5]]},
  shoulders:{n:tr('Плечи'), k:/дельт|плеч/, f:[[32.5,23.5,3.5,3.5],[67.5,23.5,3.5,3.5]], b:[[35,22,4.5,4],[65,22,4.5,4]]},
  arms:{n:tr('Руки'), k:/бицепс|трицепс|предплеч|рук|кист|пальц|хват|кулак/, f:[[30,33,2.6,5.5],[70,33,2.6,5.5]], b:[[32,32,3.5,6],[68,32,3.5,6]]},
  core:{n:tr('Кор и пресс'), k:/кор|пресс|косые|устойчив/, f:[[50,38,7,7]]},
  back:{n:tr('Спина'), k:/спин|широч|лопат|разгибат|осанк/, b:[[50,28,12,9]]},
  glutes:{n:tr('Ягодицы'), k:/ягод/, b:[[50,47,10,5]]},
  quads:{n:tr('Передняя поверхность бедра'), k:/квадр|ноги|бёдр|бедр/, f:[[40,62,5.5,10],[60,62,5.5,10]]},
  hams:{n:tr('Задняя поверхность бедра'), k:/задняя поверхность|бицепс бедра/, b:[[42,63,5.5,8],[58,63,5.5,8]]},
  calves:{n:tr('Икры'), k:/икр|голен/, b:[[41,75,4.5,6],[59,75,4.5,6]]},
};
function muscleState() {
  const now = Date.now(), st = {};
  S.log.forEach(l => (l.mus || []).forEach(m => { const h = (now - new Date(l.date)) / 36e5; const v = h < 24 ? 2 : h < 72 ? 1 : 0; st[m] = Math.max(st[m] || 0, v); }));
  return st;
}
function musclesOf(items) { const s = new Set(); items.forEach(x => { const o = x.it._ru || x.it, txt = (o.m || x.it.m || '') + ' ' + (o.n || x.it.n); Object.entries(MUSCLES).forEach(([k, v]) => { if (v.k.test(txt)) s.add(k); }); }); return [...s]; }
function bodyMap() {
  let st = muscleState(), demo = false;
  if (!S.log.length) { st = {chest:2, arms:2, shoulders:1, back:1}; demo = true; }
  const col = ['transparent', 'rgba(34,211,238,.32)', 'rgba(34,211,238,.72)'];
  const fig = (img, side) => `<div class="bm"><img src="img/${img}.webp" alt=""><svg viewBox="0 0 100 100" preserveAspectRatio="none"><defs><filter id="sf${side}"><feGaussianBlur stdDeviation="1"/></filter></defs><g filter="url(#sf${side})">${Object.entries(MUSCLES).flatMap(([k, m]) => (m[side] || []).map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${col[st[k] || 0]}"/>`)).join('')}</g></svg></div>`;
  return `<div class="body-map">${fig('front', 'f')}${fig('back', 'b')}</div><div class="legend"><span><i style="background:${col[2]}"></i>${tr('устали')}</span><span><i style="background:${col[1]}"></i>${tr('восстанавливаются')}</span><span><i style="background:#2a2b31"></i>${tr('свежие')}</span></div>${demo ? `<p class="note" style="text-align:center">${tr('Пример. После первой тренировки карта покажет ваши мышцы.')}</p>` : ''}`;
}

V.welcome = () => `
  <div class="card hero" style="margin-top:6px">
    <div class="heroimg">${turnHtml('')}</div>
    <h1 style="margin-top:14px">${tr('ИИ-тренер для зала и единоборств')}</h1>
    <p class="sub">${tr('Камера телефона видит каждый повтор, тренер поправляет голосом в наушник. Видео не покидает телефон.')}</p>
    <a class="btn" href="#/onboard">${tr('Начать: 2 минуты на анкету')}</a>
    <button class="btn ghost" onclick="guest()">${tr('Посмотреть как гость')}</button>
    <p class="note">${tr('7 дней бесплатно, потом подписка. Оплата на сайте, без магазинов приложений.')}</p>
    <div class="chips" style="justify-content:center">${I18N.list.map(l => `<button class="chip ${l === I18N.lang ? 'on' : ''}" onclick="I18N.set('${l}')">${I18N.names[l]}</button>`).join('')}</div>
  </div>`;
window.guest = () => { S.onboarded = true; S.guest = true; save(); location.hash = '#/today'; };

/* ---------- onboarding ---------- */
let ob = 0;
V.onboard = () => {
  const n = 5, dots = `<div class="steps">${Array.from({length:n}, (_, i) => `<i class="${i <= ob ? 'on' : ''}"></i>`).join('')}</div>`;
  const nav = (ok = true) => `<div class="row" style="gap:10px">${ob ? `<button class="btn ghost" onclick="obGo(-1)">${tr('Назад')}</button>` : ''}<button class="btn" ${ok ? '' : 'disabled'} onclick="obGo(1)">${ob === n - 1 ? tr('Готово') : tr('Дальше')}</button></div>`;
  if (ob === 0) return `${dots}<h1>${tr('Ваши цели')}</h1><p class="sub">${tr('Одна главная и до двух дополнительных. Можно сменить в любой момент, прогресс сохранится.')}</p>
    <div class="chips">${GOALS.map(g => { const i = S.goals.indexOf(g.id); return `<button class="chip ${i === 0 ? 'on' : i > 0 ? 'second' : ''}" onclick="toggleGoal('${g.id}')">${i === 0 ? '★ ' : i > 0 ? '+ ' : ''}${g.n}</button>`; }).join('')}</div>
    <button class="btn ghost" onclick="soon('${trq('Рассказать голосом')}')">🎙 ${tr('Рассказать голосом')}</button>
    <p class="note">${tr('Первая нажатая цель — главная (★), следующие — дополнительные (+).')}</p>${nav(S.goals.length > 0)}`;
  if (ob === 1) return `${dots}<h1>${tr('Где тренируетесь?')}</h1><p class="sub">${tr('Перед каждой тренировкой можно сказать «сегодня другой инвентарь».')}</p>
    <div class="chips">${['gym', 'home', 'band'].map(k => `<button class="chip ${S.inv === k ? 'on' : ''}" onclick="S.inv='${k}';save();render()">${INV[k]}</button>`).join('')}</div>
    <h2>${tr('Уровень')}</h2><div class="chips">${[['easy', tr('Новичок')], ['base', tr('Средний')], ['hard', tr('Опытный')]].map(([k, v]) => `<button class="chip ${S.level === k ? 'on' : ''}" onclick="S.level='${k}';save();render()">${v}</button>`).join('')}</div>${nav()}`;
  if (ob === 2) return `${dots}<h1>${tr('О вас')}</h1><p class="sub">${tr('Нужно для нагрузки и калорий.')}</p>
    <label class="field"><span>${tr('Пол')}</span><select onchange="S.sex=this.value;save()"><option value="">—</option><option ${S.sex === 'm' ? 'selected' : ''} value="m">${tr('Мужской')}</option><option ${S.sex === 'f' ? 'selected' : ''} value="f">${tr('Женский')}</option></select></label>
    ${[['age', tr('Возраст'), 'number'], ['height', tr('Рост, см'), 'number'], ['weight', tr('Вес, {0}', S.units === 'kg' ? tr('кг') : 'lb'), 'number'], ['injuries', tr('Травмы и ограничения'), 'text']].map(([k, l, t]) => { return `<label class="field"><span>${l}</span><input type="${t}" value="${esc(S[k])}" oninput="S['${k}']=this.value;save()"></label>`; }).join('')}
    <label class="field"><span>${tr('Экстренный контакт (по желанию)')}</span><input type="tel" placeholder="+…" value="${esc(S.emergency)}" oninput="S.emergency=this.value;save()"></label>
    <p class="note">${tr('Без экстренного контакта помощь может прийти позже.')}</p>${nav()}`;
  if (ob === 3) return `${dots}<h1>${tr('Анкета здоровья')}</h1><p class="sub">${tr('PAR-Q+, 7 вопросов. Любое «да» — совет показаться врачу и более лёгкий старт.')}</p>
    ${PARQ.map((q, i) => `<div class="card" style="padding:12px"><div style="font-size:14px">${i + 1}. ${q}</div><div class="yn"><button class="${S.parq[i] === true ? 'on' : ''}" onclick="S.parq[${i}]=true;save();render()">${tr('Да')}</button><button class="${S.parq[i] === false ? 'on' : ''}" onclick="S.parq[${i}]=false;save();render()">${tr('Нет')}</button></div></div>`).join('')}
    ${S.parq.includes(true) ? `<div class="warn">${tr('Перед началом покажитесь врачу. Стартовая нагрузка будет снижена.')}</div>` : ''}${nav(PARQ.every((_, i) => typeof S.parq[i] === 'boolean'))}`;
  const c = S.consent;
  return `${dots}<h1>${tr('Согласие')}</h1><p class="sub">${tr('Три отдельные галочки. Без них кнопка неактивна.')}</p>
    <label class="check"><input type="checkbox" ${c.health ? 'checked' : ''} onchange="S.consent.health=this.checked;save();render()"><span>${tr('Я честно ответил на вопросы о здоровье. При сомнениях я покажусь врачу до начала тренировок.')}</span></label>
    <label class="check"><input type="checkbox" ${c.risk ? 'checked' : ''} onchange="S.consent.risk=this.checked;save();render()"><span>${tr('Я понимаю, что упражнения связаны с риском травмы. FormaOptima даёт спортивные рекомендации, не является медицинским учреждением и не ставит диагнозов. Я прекращаю упражнение при боли, головокружении или плохом самочувствии.')}</span></label>
    <label class="check"><input type="checkbox" ${c.data ? 'checked' : ''} onchange="S.consent.data=this.checked;save();render()"><span>${tr('Согласен на обработку моих данных о здоровье для подбора нагрузки (GDPR, ст. 9). Отозвать можно в профиле.')}</span></label>
    <p class="note">${tr('Галочки сохраняются с датой и версией текста.')}</p>${nav(c.health && c.risk && c.data)}`;
};
window.toggleGoal = id => { const i = S.goals.indexOf(id); if (i >= 0) S.goals.splice(i, 1); else if (S.goals.length < 3) S.goals.push(id); else toast(tr('Не больше трёх целей')); save(); render(); };
window.obGo = d => { ob += d; if (ob >= 5) { S.onboarded = true; S.guest = false; S.consent.date = new Date().toISOString(); S.consent.version = 'proto-1'; save(); ob = 0; location.hash = '#/today'; toast(tr('Готово! План собран под ваши цели')); return; } render(); scrollTo(0, 0); };

/* ---------- catalogue ---------- */
let q = '', gf = '';
V.train = () => {
  const total = SECTIONS.reduce((a, s) => a + s.items.length, 0), ready = SECTIONS.reduce((a, s) => a + s.items.filter(it => clipUrl(it.clip)).length, 0);
  const list = SECTIONS.filter(s => !gf || s.goals.includes(gf) || s.goals.includes('all'));
  const hits = q ? SECTIONS.flatMap(s => s.items.map((it, i) => ({s, it, i}))).filter(x => x.it.n.toLowerCase().includes(q.toLowerCase())) : [];
  return `<h1>${tr('Тренировки')}</h1><p class="sub">${tr('{0} движений · {1} с роликом · остальные в разработке', total, ready)}</p>
  <input class="search" placeholder="${tr('Найти упражнение')}" value="${esc(q)}" oninput="q=this.value;render();const s=document.querySelector('.search');s.focus();s.setSelectionRange(q.length,q.length)">
  ${q ? `<div class="card list">${hits.map(x => itemRow(x.s.id, x.i, x.it)).join('') || `<div class="sub">${tr('Ничего не нашли')}</div>`}</div>` : `
  <div class="chips"><button class="chip ${!gf ? 'on' : ''}" onclick="gf='';render()">${tr('Все')}</button>${GOALS.map(g => `<button class="chip ${gf === g.id ? 'on' : ''}" onclick="gf='${g.id}';render()">${g.n}</button>`).join('')}</div>
  <div class="row" style="margin-top:14px;gap:10px"><a class="btn ghost" style="margin:0" href="#/programs">${tr('Готовые программы')}</a><button class="btn ghost" style="margin:0" onclick="machinePhoto()">📷 ${tr('Фото тренажёра')}</button></div>
  <div class="secs">${list.map(s => { const r = s.items.filter(it => clipUrl(it.clip)).length; return `<a class="sec" href="#/sec/${s.id}"><div class="t">${s.t}</div><div class="g">${s.tag}</div><div class="c">${tr('{0} из {1} готово', r, s.items.length)}<div class="bar"><i style="width:${Math.round(r / s.items.length * 100)}%"></i></div></div></a>`; }).join('')}</div>`}`;
};
window.machinePhoto = () => modal(`<h2 style="margin-top:0">${tr('Фото тренажёра')}</h2><p class="sub">${tr('Сфотографируйте тренажёр. ИИ определит, какие мышцы он нагружает, и предложит замену свободным весом. Не то? Выберите вручную.')}</p><div class="warn" style="border-color:rgba(245,158,11,.5);background:rgba(245,158,11,.08)">${SOON}</div><button class="btn ghost" onclick="closeModal()">${tr('Понятно')}</button>`);

V.sec = id => {
  const s = sec(id); if (!s) return V.train();
  return `<a class="back" href="#/train">‹ ${tr('Тренировки')}</a><h1>${s.t}</h1><p class="sub">${s.d}</p>
  ${s.legal ? `<div class="warn">${tr('Перед первым уроком прочитайте правовой блок.')} <a href="#/legal" style="text-decoration:underline">${tr('Открыть')}</a></div>` : ''}
  ${id === 'band' || id === 'bandtech' ? `<div class="warn">${tr('Осмотрите жгут на трещины, крепите к неподвижной опоре, не направляйте натянутый жгут в лицо и не отпускайте резко.')}</div>` : ''}
  <div class="card list">${s.items.map((it, i) => itemRow(id, i, it)).join('')}</div>`;
};

V.ex = (sid, i) => {
  const s = sec(sid), it = s && s.items[+i]; if (!it) return V.train();
  if (it.feature) { setTimeout(machinePhoto); return V.sec(sid); }
  const tips = it.tips || [];
  return `<a class="back" href="#/sec/${sid}">‹ ${s.t}</a><h1>${esc(it.n)}</h1><p class="sub">${esc(it.m || '')}</p>
  ${playerHtml(it)}
  ${clipUrl(it.clip) ? `<div class="ctrl"><button onclick="spd(.25,this)">0.25×</button><button onclick="spd(.5,this)">0.5×</button><button class="on" onclick="spd(1,this)">1×</button><button onclick="mir(this)" class="${S.lefty ? 'on' : ''}">${tr('Левша ⇆')}</button><button onclick="soon('${trq('Вид 360°')}')">360°</button><button onclick="fs()">⛶</button></div>` : ''}
  ${it.adv ? `<div class="warn">${tr('Только продвинутый уровень. Начинайте с колен на мягком мате. При острой боли в запястье или пальцах сразу прекратите.')}</div>` : ''}
  ${tips.length ? `<div class="tipc" onclick="this.querySelector('.more').hidden=!this.querySelector('.more').hidden"><div class="h">${tr('Совет · нажмите')}</div><div style="margin-top:4px">${esc(tips[0])}</div><div class="more" hidden>${tips.slice(1).map(t => `<div style="margin-top:4px">${esc(t)}</div>`).join('')}</div></div>` : ''}
  ${it.lvl ? `<h2>${tr('Ступени сложности')}</h2><div class="lvls">${[tr('Легче'), tr('Базовый'), tr('Сложнее')].map((l, k) => `<div class="${k === ['easy', 'base', 'hard'].indexOf(S.level) ? 'on' : ''}"><b>${l}</b>${esc(it.lvl[k])}</div>`).join('')}</div>` : ''}
  <div class="card"><b>${tr('Нагрузка по амплитуде')}</b><div class="sub">${tr('Где пик напряжения мышц: подсветка бирюзой появится поверх ролика')}</div><div class="prog" style="background:linear-gradient(90deg,#1b2a2e,#22D3EE 55%,#1b2a2e)"><i style="width:0"></i></div><p class="note">${tr('Профиль нагрузки утверждает тренер · подсветка в разработке')}</p></div>
  <div class="kv card"><span>${tr('Мышцы')}</span><span>${esc(it.m || '—')}</span>${it.dose ? `<span>${tr('Дозировка')}</span><span>${esc(it.dose)}</span>` : ''}<span>${tr('Проверка камерой')}</span><span>${it.cam ? tr('скелет + подсчёт повторов') : tr('скелет; подсчёт повторов — скоро')}</span></div>
  <button class="btn" onclick="camStart('${sid}',${i})">📷 ${tr('Начать с камерой')}</button>
  <div class="row" style="gap:10px"><button class="btn ghost" onclick="soon('${trq('Замена упражнения')}')">${tr('Тренажёр занят — заменить')}</button><button class="btn ghost" onclick="addToPlan('${sid}',${i})">${tr('В мою тренировку')}</button></div>`;
};
window.spd = (r, b) => { const v = $('#pl video'); if (v) v.playbackRate = r; b.parentNode.querySelectorAll('button').forEach(x => x.textContent.includes('×') && x.classList.remove('on')); b.classList.add('on'); };
window.mir = b => { S.lefty = !S.lefty; save(); $('#pl') && $('#pl').classList.toggle('mirror', S.lefty); b.classList.toggle('on', S.lefty); };
window.fs = () => { const v = $('#pl video'); if (v && v.requestFullscreen) v.requestFullscreen(); else if (v && v.webkitEnterFullscreen) v.webkitEnterFullscreen(); };
window.addToPlan = () => toast(tr('Добавлено. Собственные тренировки — скоро, пока план собирает бот'));

V.programs = () => `<a class="back" href="#/train">‹ ${tr('Тренировки')}</a><h1>${tr('Программы')}</h1><p class="sub">${tr('Фильтр по цели и инвентарю. Или ответьте на анкету, и бот соберёт личный план.')}</p>
  <div class="chips"><button class="chip ${!gf ? 'on' : ''}" onclick="gf='';render()">${tr('Все')}</button>${GOALS.map(g => `<button class="chip ${gf === g.id ? 'on' : ''}" onclick="gf='${g.id}';render()">${g.n}</button>`).join('')}</div>
  ${PROGRAMS.filter(p => !gf || p.g === gf).map(p => `<div class="card"><div class="row"><div class="grow"><b>${p.n}</b> ${p.free ? `<span class="badge b-ok">${tr('бесплатно')}</span>` : ''}${p.soon ? `<span class="badge b-soon">${tr('скоро')}</span>` : ''}<div class="sub">${INV[p.inv]} · ${GOALS.find(g => g.id === p.g).n}</div></div></div><p style="font-size:14px;margin-top:6px">${p.d}</p>
   ${p.soon ? `<button class="btn ghost" onclick="soon()">${tr('Подробнее')}</button>` : p.free ? `<a class="btn ghost" href="#/challenge">${tr('Открыть')}</a>` : `<a class="btn ghost" href="#/sec/${p.from[0]}">${tr('Упражнения программы')}</a>`}</div>`).join('') || `<div class="card sub">${tr('Программы для этой цели в разработке')}</div>`}`;

V.challenge = () => {
  const start = new Date(); start.setDate(start.getDate() + ((8 - start.getDay()) % 7 || 7));
  const done = S.log.filter(l => l.challenge).length;
  return `<a class="back" href="#/today">‹ ${tr('Сегодня')}</a><h1>${tr('28 дней: бой с тенью')}</h1><p class="sub">${tr('Старт в понедельник, {0}. Бесплатно: видео и календарь.', start.toLocaleDateString(I18N.locale, {day:'numeric', month:'long'}))}</p>
  <div class="card"><div style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px">${Array.from({length:28}, (_, d) => `<div style="aspect-ratio:1;border-radius:9px;display:grid;place-items:center;font-size:13px;font-weight:700;background:${d < done ? 'var(--red)' : 'var(--card2)'};border:1px solid var(--line)">${d + 1}</div>`).join('')}</div></div>
  <div class="card"><b>${tr('День {0}: раунды 3 × 2 мин', Math.min(done + 1, 28))}</b><div class="sub">${tr('Стойка · джеб · кросс · 1–2 · защита после каждой связки')}</div>
   <div class="chips">${['1', '2', '1–2', '1–1–2', '1–2–3'].map((c, k) => `<span class="chip ${k === 2 ? 'on' : ''}">${c}</span>`).join('')}</div>
   ${playerHtml(sec('box').items[1])}
   <a class="btn" href="#/sec/box">${tr('Удары и связки')}</a></div>
  <div class="card"><b>${tr('Полная версия')}</b><p class="sub">${tr('Камера проверяет стойку, возврат рук и защиту подбородка, голосовые поправки и разбор раунда. Перейти можно в любой день, прогресс сохранится.')}</p><button class="btn ghost" onclick="paywall()">${tr('7 дней бесплатно')}</button></div>`;
};

/* ---------- workout player ---------- */
let W = null;
V.start = () => {
  if (!S.onboarded) return V.welcome();
  if (!W) { const p = buildPlan(); W = {steps:[...p.warm.map(x => ({...x, warm:true})), ...p.main, ...p.extra], k:-1, t:0, sets:0}; }
  if (W.k === -1) return `<h1>${tr('Перед началом')}</h1>
    <div class="card"><b>${tr('1. Поставьте телефон')}</b><div class="sub">${tr('На 2–3 метра, на уровне пояса, чтобы весь рост был в кадре.')}</div></div>
    <div class="card"><b>${tr('2. Наденьте наушник')}</b><div class="sub">${tr('Хотя бы один: поправки приходят голосом, 2–4 слова.')}</div><button class="btn ghost" onclick="say('${trq('Проверка звука. Подбородок вниз.')}')">🔊 ${tr('Проверить звук')}</button></div>
    <div class="warn">${tr('Свободные веса нагружают мышцы-стабилизаторы. Почувствовали боль в суставе или связке — сразу прекратите подход и нажмите «Больно».')}</div>
    <div class="card"><b>${tr('План: {0} упражнений', W.steps.length)}</b><div class="list">${W.steps.map(x => `<div class="it">${thumbBox(x.it)}<div class="grow"><b>${esc(x.it.n)}</b><div class="sub">${x.warm ? tr('разминка') : x.extra ? tr('доп.: ') + x.extra : tr('основная часть')}</div></div></div>`).join('')}</div></div>
    <button class="btn" onclick="wNext()">${tr('Поехали')}</button>
    <button class="btn ghost" onclick="wSkipWarm()">${tr('Сократить разминку до 4 минут')}</button>`;
  if (W.k >= W.steps.length) {
    const r = `<h1>${tr('Тренировка завершена')}</h1><div class="stat"><div><b>${W.steps.length}</b><span>${tr('упражнений')}</span></div><div><b>${Math.round(W.t / 60) || 1}</b><span>${tr('минут')}</span></div><div><b>${W.sets}</b><span>${tr('подходов')}</span></div></div>
      <div class="card"><b>${tr('Разбор')}</b><p class="sub">${tr('Что получилось и что исправить, плюс вес на следующий раз. Подробный разбор по камере — в разработке.')}</p></div>
      <div class="tipc"><div class="h">${tr('Совет')}</div><div style="margin-top:4px">${tr('Заминка 3–5 минут: растяжка рабочих мышц.')}</div></div>
      <a class="btn" href="#/progress" onclick="W=null">${tr('Готово')}</a>`;
    return r;
  }
  const x = W.steps[W.k];
  return `<div class="steps">${W.steps.map((_, k) => `<i class="${k <= W.k ? 'on' : ''}"></i>`).join('')}</div>
    <div class="sub">${tr(x.warm ? 'Разминка {0} из {1}' : 'Упражнение {0} из {1}', W.k + 1, W.steps.length)}</div><h1>${esc(x.it.n)}</h1>
    ${playerHtml(x.it)}
    <div class="timer" id="tm">${x.warm ? '0:30' : '—'}</div>
    <div class="sub" style="text-align:center">${x.warm ? (x.it.dose || tr('30 секунд')) : (x.it.lvl ? x.it.lvl[['easy', 'base', 'hard'].indexOf(S.level)] + ' · ' : '') + GOALS.find(g => g.id === S.goals[0]).p.split('·')[0]}</div>
    <div class="row" style="gap:10px"><button class="btn ghost" onclick="camStart('${x.sid}',${x.i},true)">📷 ${tr('Камера')}</button><button class="btn pain" onclick="pain()">${tr('Больно')}</button></div>
    <button class="btn" onclick="wNext(true)">${x.warm ? tr('Дальше') : tr('Подход сделан')}</button>`;
};
window.wNext = set => { if (set) W.sets++; W.k++; if (W.k >= W.steps.length) { S.log.push({date:new Date().toISOString(), n:W.steps.length, sets:W.sets, mus:musclesOf(W.steps.filter(x => !x.warm))}); save(); } render(); scrollTo(0, 0); wTimer(); };
window.wSkipWarm = () => { W.steps = W.steps.filter((x, k) => !x.warm || k === 0); toast(tr('Без полной разминки выше риск травмы')); wNext(); };
function wTimer() {
  clearInterval(wTimer.i); const st = Date.now();
  wTimer.i = setInterval(() => { if (!W) return clearInterval(wTimer.i); W.t++; const el = $('#tm'); const x = W.steps[W.k]; if (!el || !x) return; const s = Math.floor((Date.now() - st) / 1000); el.textContent = x.warm ? `0:${String(Math.max(0, 30 - s)).padStart(2, '0')}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, 1000);
}
window.pain = () => modal(`<h2 style="margin-top:0;color:#f87171">${tr('Подход остановлен')}</h2><p>${tr('Не продолжайте упражнение через боль. Если боль острая, не проходит или есть отёк, обратитесь к врачу.')}</p><p class="sub" style="margin-top:8px">${tr('Где болит? Мы запишем это в журнал и снизим нагрузку на этот сустав.')}</p><div class="chips">${[tr('Плечо'), tr('Локоть'), tr('Запястье'), tr('Спина'), tr('Колено'), tr('Другое')].map(z => `<button class="chip" onclick="closeModal();toast('${trq('Записано: {0}. Нагрузка будет снижена', z)}')">${z}</button>`).join('')}</div><button class="btn ghost" onclick="closeModal()">${tr('Закрыть')}</button>`);
function say(t) { try { const u = new SpeechSynthesisUtterance(t); u.lang = I18N.locale; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { toast(t); } }
window.say = say;

/* ---------- camera + pose tracking (MediaPipe, on-device) ---------- */
let CAM = null;
window.camStart = async (sid, i, inWorkout) => {
  const it = sec(sid).items[+i];
  const el = document.createElement('div'); el.className = 'cam';
  el.innerHTML = `<video playsinline muted autoplay></video><canvas></canvas>
   <div class="hud"><div><div class="reps" id="cr">0</div><div style="font-weight:700;text-shadow:0 1px 6px #000">${esc(it.n)}</div></div><button class="btn small ghost" style="background:rgba(0,0,0,.5)" onclick="camStop()">Закрыть</button></div>
   <div class="msg" id="cm">Включаем камеру… Видео не покидает телефон.</div>
   <div class="bottom"><button class="btn pain" onclick="camStop();pain()">Больно</button><button class="btn" onclick="camStop(true)">Подход сделан</button></div>`;
  document.body.appendChild(el);
  CAM = {el, it, reps:0, phase:'up', inWorkout, stream:null, run:true};
  const msg = (t, red) => { const m = $('#cm'); if (m) { m.textContent = t; m.classList.toggle('red', !!red); } };
  try {
    CAM.stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:'user', width:{ideal:720}, height:{ideal:1280}}, audio:false});
  } catch (e) { msg('Нет доступа к камере. Разрешите камеру в настройках браузера.', true); return; }
  const v = $('video', el); v.srcObject = CAM.stream; await v.play().catch(() => {});
  msg('Загружаем трекинг позы…');
  try {
    const mp = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/vision_bundle.mjs');
    const fs = await mp.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm');
    CAM.pl = await mp.PoseLandmarker.createFromOptions(fs, {baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task', delegate:'GPU'}, runningMode:'VIDEO', numPoses:1});
  } catch (e) { console.error(e); msg('Не удалось загрузить трекинг. Проверьте интернет.', true); return; }
  msg(it.cam ? 'Встаньте так, чтобы весь рост был в кадре' : 'Скелет включён. Подсчёт повторов для этого упражнения — скоро');
  const cv = $('canvas', el), cx = cv.getContext('2d');
  let last = -1, seen = 0;
  const loop = () => {
    if (!CAM || !CAM.run) return;
    if (v.readyState >= 2 && v.currentTime !== last) {
      last = v.currentTime;
      cv.width = v.videoWidth; cv.height = v.videoHeight;
      CAM.pl.detectForVideo(v, performance.now(), r => {
        cx.clearRect(0, 0, cv.width, cv.height);
        const lm = r.landmarks && r.landmarks[0];
        if (!lm) { if (++seen > 30) msg('Не вижу вас. Отойдите дальше от телефона', true); return; }
        seen = 0;
        drawSkeleton(cx, lm, cv.width, cv.height);
        if (it.cam) countRep(lm, msg);
      });
    }
    CAM.raf = requestAnimationFrame(loop);
  };
  loop();
};
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32]];
function drawSkeleton(cx, lm, w, h) {
  const vis = p => (p.visibility ?? 1) > .5;
  cx.lineWidth = Math.max(3, w / 160); cx.lineCap = 'round';
  BONES.forEach(([a, b]) => { if (!vis(lm[a]) || !vis(lm[b])) return; cx.strokeStyle = CAM.bad && CAM.bad.includes(a) ? '#E11D2E' : '#22C55E'; cx.beginPath(); cx.moveTo(lm[a].x * w, lm[a].y * h); cx.lineTo(lm[b].x * w, lm[b].y * h); cx.stroke(); });
  cx.fillStyle = '#fff'; [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28].forEach(k => { if (!vis(lm[k])) return; cx.beginPath(); cx.arc(lm[k].x * w, lm[k].y * h, w / 110, 0, 7); cx.fill(); });
}
function ang(a, b, c) { const r = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x); let d = Math.abs(r * 180 / Math.PI); return d > 180 ? 360 - d : d; }
function countRep(lm, msg) {
  const J = {knee:[[23, 25, 27], [24, 26, 28]], elbow:[[11, 13, 15], [12, 14, 16]], hip:[[11, 23, 25], [12, 24, 26]]}[CAM.it.cam];
  const side = J.map(t => t.reduce((s, k) => s + (lm[k].visibility ?? 1), 0)); const t = J[side[0] >= side[1] ? 0 : 1];
  if (t.some(k => (lm[k].visibility ?? 1) < .5)) return msg('Повернитесь боком или отойдите, чтобы суставы были видны');
  const a = ang(lm[t[0]], lm[t[1]], lm[t[2]]);
  const lo = CAM.it.cam === 'elbow' ? 95 : CAM.it.cam === 'knee' ? 100 : 110, hi = 155;
  if (CAM.phase === 'up' && a < lo) { CAM.phase = 'down'; msg('Хорошо, теперь вверх'); }
  else if (CAM.phase === 'down' && a > hi) { CAM.phase = 'up'; CAM.reps++; S.reps++; S.cleanReps++; save(); $('#cr').textContent = CAM.reps; msg('Повтор засчитан'); if (CAM.reps % 5 === 0) say(CAM.reps + ''); }
}
window.camStop = done => {
  if (!CAM) return; CAM.run = false; cancelAnimationFrame(CAM.raf);
  CAM.stream && CAM.stream.getTracks().forEach(t => t.stop()); try { CAM.pl && CAM.pl.close(); } catch (e) {}
  CAM.el.remove(); const r = CAM.reps, w = CAM.inWorkout; CAM = null;
  if (done && w) wNext(true); else if (done) toast(r ? `Подход: ${r} повторов` : 'Подход записан');
};

/* ---------- nutrition ---------- */
V.food = () => {
  const w = +S.weight * (S.units === 'lb' ? .4536 : 1), h = +S.height, a = +S.age;
  let kcal = null, prot = null;
  if (w && h && a) {
    const bmr = 10 * w + 6.25 * h - 5 * a + (S.sex === 'f' ? -161 : 5); let tdee = bmr * 1.45;
    const g = S.goals[0]; if (g === 'loss') tdee -= 400; if (g === 'mass') tdee += 250;
    kcal = Math.round(tdee / 10) * 10; prot = Math.round(w * (g === 'loss' || g === 'mass' ? 1.8 : 1.4));
  }
  const feats = [[tr('📷 Фото еды → калории'), tr('Сфотографируйте тарелку, ИИ посчитает КБЖУ')], [tr('▥ Сканер штрих-кодов'), tr('Продукт по штрих-коду из базы Open Food Facts')], [tr('🧊 Холодильник и чеки → рецепты'), tr('Фото продуктов или чека, рецепты под вашу норму')], [tr('🍽 Меню ресторана'), tr('Что заказать, чтобы вписаться в норму')], [tr('🛒 Список покупок в один клик'), tr('Instacart, Amazon Fresh (США) · Woolworths, Coles (Австралия) · REWE (Германия)')], [tr('⌚ Пересчёт по активности'), tr('Пропустили тренировку или много шагов — норма пересчитается')]];
  return `<h1>${tr('Питание')}</h1><p class="sub">${tr('Калории и белок под вашу цель')}</p>
   <div class="card hero">${kcal ? `<div class="stat" style="margin-top:0"><div><b>${kcal}</b><span>${tr('ккал в день')}</span></div><div><b>${prot} ${tr('г')}</b><span>${tr('белка')}</span></div><div><b>0</b><span>${tr('съедено')}</span></div></div><p class="note">${tr('Оценка по формуле Миффлина — Сан Жеора для умеренной активности. Ориентир, не медицинская рекомендация.')}</p>` : `<b>${tr('Заполните рост, вес и возраст')}</b><p class="sub">${tr('Тогда мы посчитаем норму калорий и белка.')}</p><a class="btn ghost" href="#/profile/edit">${tr('Заполнить')}</a>`}</div>
   ${feats.map(([t, d]) => `<button class="card row" style="width:100%;text-align:left" onclick="soon('${esc(t.slice(2)).replace(/'/g, '&#92;&#39;')}')"><div class="grow"><b>${t}</b><div class="sub">${d}</div></div><span class="badge b-soon">${tr('скоро')}</span></button>`).join('')}
   <p class="note">${tr('Питание — общие рекомендации EFSA и ISSN, не диетология. При заболеваниях обратитесь к врачу.')}</p>`;
};

/* ---------- progress ---------- */
V.progress = () => {
  const n = S.log.length, streak = (() => { let s = 0; const d = new Date(); for (;;) { const ds = d.toDateString(); if (S.log.some(l => new Date(l.date).toDateString() === ds)) { s++; d.setDate(d.getDate() - 1); } else break; } return s; })();
  return `<h1>${tr('Прогресс')}</h1>
   <div class="stat"><div><b>${n}</b><span>${tr('тренировок')}</span></div><div><b>${streak}</b><span>${tr('дней подряд')}</span></div><div><b>${S.cleanReps * 10}</b><span>${tr('очков')}</span></div></div>
   <div class="card"><b>${tr('Очки за чистую технику')}</b><div class="sub">${tr('Начисляются за повторы, которые камера признала правильными, и за норму белка. Уровни и бейджи — скоро.')}</div></div>
   <div class="card"><b>${tr('Карта восстановления')}</b>${bodyMap()}</div>
   <div class="card"><b>${tr('История')}</b>${n ? `<div class="list">${S.log.slice(-8).reverse().map(l => `<div class="it"><div class="grow">${new Date(l.date).toLocaleDateString(I18N.locale, {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'})}</div><div class="sub">${tr('{0} упр. · {1} подх.', l.n, l.sets)}</div></div>`).join('')}</div>` : `<div class="sub">${tr('Пока пусто. Нажмите «Старт».')}</div>`}</div>
   ${[[tr('Фото «до / после» с контурами'), tr('Фото в одной позе и наложение контуров')], [tr('Рекорды и рабочие веса'), tr('Графики по каждому упражнению')], [tr('Друзья и челленджи'), tr('Лента друзей, челленджи по тоннажу, между залами и отделами')], [tr('Отзывы'), tr('О приложении и о тренере, только после реальной сессии')]].map(([t, d]) => `<button class="card row" style="width:100%;text-align:left" onclick="soon('${t}')"><div class="grow"><b>${t}</b><div class="sub">${d}</div></div><span class="badge b-soon">${tr('скоро')}</span></button>`).join('')}`;
};

/* ---------- profile & settings ---------- */
V.profile = sub => {
  if (sub === 'edit') { ob = 2; return V.onboard(); }
  const g = S.goals.map(x => GOALS.find(y => y.id === x).n).join(', ');
  const li = (h, t, r = '', on = '') => `<${h.startsWith('#') ? `a href="${h}"` : `button onclick="${h}"`}>${t}<span class="r">${r}</span></${h.startsWith('#') ? 'a' : 'button'}>`;
  return `<h1>${tr('Профиль')}</h1><p class="sub">${S.guest ? tr('Гость · данные только на этом устройстве') : tr('Данные хранятся на этом устройстве')}</p>
   <div class="card menu">
    ${li("ob=0;location.hash='#/onboard'", tr('Цели'), esc(g))}
    ${li("ob=1;location.hash='#/onboard'", tr('Инвентарь и уровень'), INV[S.inv])}
    ${li('#/profile/edit', tr('Анкета: рост, вес, травмы, экстренный контакт'), S.weight ? esc(S.weight) + ' ' + S.units : tr('заполнить'))}
    ${li('#/devices', tr('Устройства и часы'), 'Apple Health, Garmin…')}
   </div>
   <h2>${tr('Настройки')}</h2><div class="card menu">
    ${li("S.units=S.units==='kg'?'lb':'kg';save();render()", tr('Единицы'), S.units === 'kg' ? tr('кг, см') : 'lb, ft')}
    ${li("S.theme=S.theme==='black'?'navy':'black';document.body.classList.toggle('navy',S.theme==='navy');save();render()", tr('Тема'), S.theme === 'black' ? tr('чёрная') : tr('тёмно-синяя'))}
    ${li("S.lefty=!S.lefty;save();render()", tr('Левша (зеркальные ролики)'), S.lefty ? tr('да') : tr('нет'))}
    ${li("langs()", tr('Язык'), I18N.names[I18N.lang])}
    ${li(`soon('${trq('Женский аватар')}')`, tr('Аватар'), tr('мужской · женский скоро'))}
    ${li(`soon('${trq('Учёт цикла')}')`, tr('Учёт менструального цикла'), tr('скоро'))}
    ${li("install()", tr('Установить на экран «Домой»'), '')}
   </div>
   <h2>${tr('Тренер и подписка')}</h2><div class="card menu">
    ${li("paywall()", tr('Подписка'), tr('7 дней бесплатно'))}
    ${li("vip()", tr('VIP: живые сессии с тренером'), tr('€200 / час'))}
    ${li(`soon('${trq('Корпоративный доступ')}')`, tr('Корпоративный доступ, HSA/FSA, страховые'), tr('скоро'))}
    ${li(`soon('${trq('Промокоды')}')`, tr('Промокод и пригласить друга'), tr('скоро'))}
   </div>
   <h2>${tr('Помощь и безопасность')}</h2><div class="card menu">
    ${li('#/sos', tr('SOS и экстренный контакт'), S.emergency ? tr('указан') : tr('не указан'))}
    ${li('#/science', tr('Научная база'), '')}
    ${li('#/faq', tr('Частые вопросы'), '')}
    ${li(`soon('${trq('Спросить помощника')}')`, tr('Спросить помощника (голосом)'), tr('скоро'))}
    ${li(`soon('${trq('Блог врачей')}')`, tr('Блог врачей и специалистов'), tr('скоро'))}
    ${li('#/legal', tr('Самооборона: правовой блок'), '')}
   </div>
   <h2>${tr('Данные (GDPR)')}</h2><div class="card menu">
    ${li("consents()", tr('Мои согласия'), S.consent.date ? new Date(S.consent.date).toLocaleDateString(I18N.locale) : tr('нет'))}
    ${li("exportData()", tr('Скачать мои данные'), 'JSON')}
    ${li("wipe()", tr('Удалить все данные'), '')}
   </div><p class="note">${tr('FormaOptima даёт спортивные рекомендации и не является медицинским учреждением.')}</p>`;
};
window.langs = () => modal(`<h2 style="margin-top:0">${tr('Язык')}</h2><div class="menu">${I18N.list.map(l => `<button onclick="I18N.set('${l}')">${I18N.names[l]}<span class="r">${l === I18N.lang ? '✓' : ''}</span></button>`).join('')}</div><p class="note">${tr('Голосовые поправки и синхронный перевод в VIP-сессиях — на языке клиента.')}</p>`);
window.paywall = () => modal(`<h2 style="margin-top:0">FormaOptima Premium</h2><ul style="margin:8px 0 0 18px;font-size:14px;line-height:1.8"><li>${tr('Проверка техники камерой и голосовые поправки')}</li><li>${tr('Все программы и упражнения')}</li><li>${tr('Питание и бот-помощник')}</li></ul><div class="row" style="gap:10px;margin-top:12px"><div class="card grow" style="margin:0;text-align:center"><b>${tr('Месяц')}</b><div class="sub">${tr('цена скоро')}</div></div><div class="card grow" style="margin:0;text-align:center;border-color:var(--red)"><b>${tr('Год')}</b><div class="sub">${tr('выгоднее')}</div></div></div><button class="btn" onclick="soon('${trq('Оплата Stripe')}')">${tr('Попробовать 7 дней бесплатно')}</button><p class="note">${tr('Оплата через Stripe на сайте. Отмена в любой момент.')}</p>`);
window.vip = () => modal(`<h2 style="margin-top:0">${tr('Живые сессии с тренером')}</h2><p class="sub">${tr('Дипломированный тренер, 40 лет стажа: зал и единоборства. Тренер видит вашу камеру со скелетом и рисует прямо на кадре. Синхронный перевод голосом в наушник.')}</p><div class="kv"><span>${tr('Цена')}</span><span>${tr('€200 за час')}</span><span>${tr('Слоты')}</span><span>${tr('по расписанию')}</span><span>${tr('Безопасность')}</span><span>${tr('кнопка «СТОП» у тренера, SOS у клиента')}</span></div><button class="btn" onclick="soon('${trq('Запись на сессию')}')">${tr('Выбрать время')}</button>`);
window.install = () => modal(`<h2 style="margin-top:0">${tr('На экран «Домой»')}</h2><p><b>iPhone (Safari):</b> ${tr('кнопка «Поделиться» → «На экран „Домой“».')}</p><p style="margin-top:8px"><b>Android (Chrome):</b> ${tr('меню ⋮ → «Установить приложение».')}</p>${window._bip ? `<button class="btn" onclick="_bip.prompt()">${tr('Установить')}</button>` : ''}<button class="btn ghost" onclick="closeModal()">${tr('Понятно')}</button>`);
window.consents = () => modal(`<h2 style="margin-top:0">${tr('Мои согласия')}</h2><div class="kv"><span>${tr('Здоровье')}</span><span>${S.consent.health ? '✓' : '—'}</span><span>${tr('Риск')}</span><span>${S.consent.risk ? '✓' : '—'}</span><span>${tr('Данные о здоровье')}</span><span>${S.consent.data ? '✓' : '—'}</span><span>${tr('Дата')}</span><span>${S.consent.date ? new Date(S.consent.date).toLocaleString(I18N.locale) : '—'}</span><span>${tr('Версия текста')}</span><span>${S.consent.version || '—'}</span></div><button class="btn ghost" onclick="S.consent.data=false;save();closeModal();toast('${trq('Согласие на данные о здоровье отозвано')}')">${tr('Отозвать согласие на данные о здоровье')}</button>`);
window.exportData = () => { const b = new Blob([JSON.stringify(S, null, 2)], {type:'application/json'}); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'formaoptima-data.json'; a.click(); };
window.wipe = () => modal(`<h2 style="margin-top:0">${tr('Удалить все данные?')}</h2><p class="sub">${tr('Анкета, согласия и история тренировок будут удалены с этого устройства.')}</p><button class="btn" onclick="localStorage.removeItem('${KEY}');location.hash='#/today';location.reload()">${tr('Удалить')}</button><button class="btn ghost" onclick="closeModal()">${tr('Отмена')}</button>`);
addEventListener('beforeinstallprompt', e => { e.preventDefault(); window._bip = e; });

V.devices = () => `<a class="back" href="#/profile">‹ ${tr('Профиль')}</a><h1>${tr('Устройства')}</h1><p class="sub">${tr('Пульс, сон и шаги помогут подстроить нагрузку: при плохом сне бот предложит облегчить тренировку.')}</p>
  ${DEVICES.map(d => `<div class="card row"><div class="grow"><b>${d.n}</b><div class="sub">${d.d}</div><span class="badge b-soon">${d.when}</span></div><button class="btn small ghost" onclick="soon('${d.n}')">${tr('Подключить')}</button></div>`).join('')}
  <div class="card row"><div class="grow"><b>${tr('Камера телефона')}</b><div class="sub">${tr('Главный датчик: трекинг позы прямо на устройстве')}</div><span class="badge b-ok">${tr('работает')}</span></div><button class="btn small" onclick="camStart('body',1)">${tr('Проверить')}</button></div>
  <p class="note">${tr('Данные с устройств используются только для подбора нагрузки и не передаются третьим лицам. Отключить можно в любой момент.')}</p>`;

V.sos = () => `<a class="back" href="#/profile">‹ ${tr('Профиль')}</a><h1>SOS</h1>
  <div class="card"><b>${tr('Экстренный контакт')}</b><label class="field"><span>${tr('Телефон')}</span><input type="tel" value="${esc(S.emergency)}" oninput="S.emergency=this.value;save()"></label><p class="note">${tr('По кнопке SOS: звонок 112 и SMS этому контакту с геолокацией.')}</p></div>
  <a class="btn" href="tel:112">📞 ${tr('Позвонить 112')}</a><button class="btn ghost" onclick="soon('${trq('SMS с геолокацией')}')">${tr('Отправить SMS с геолокацией')}</button>`;

V.science = () => `<a class="back" href="#/profile">‹ ${tr('Профиль')}</a><h1>${tr('Научная база')}</h1><p class="sub">${tr('Рекомендации бота опираются только на эти источники. В ответах — строка «Источник: …».')}</p>
  <div class="card list">${[tr('ACSM’s Guidelines for Exercise Testing and Prescription, 12 изд. (2025)'), tr('NSCA Essentials of Strength Training and Conditioning, 5 изд.'), tr('ВОЗ: рекомендации по физической активности (2020)'), tr('EFSA: нормы потребления питательных веществ (DRV)'), tr('ISSN: позиции по белку, питанию и добавкам'), tr('МОК: консенсусные заявления'), tr('PubMed и Cochrane: систематические обзоры')].map(t => `<div class="it"><div class="grow">${t}</div></div>`).join('')}</div><p class="note">${tr('Упоминание источника не означает его одобрения FormaOptima.')}</p>`;

V.faq = () => `<a class="back" href="#/profile">‹ ${tr('Профиль')}</a><h1>${tr('Частые вопросы')}</h1>
  ${[[tr('Видео с камеры куда-то отправляется?'), tr('Нет. Трекинг позы работает прямо на телефоне, видео не покидает устройство.')], [tr('Нужны ли датчики или часы?'), tr('Нет, хватает камеры телефона. Часы по желанию: пульс и сон помогают подстроить нагрузку.')], [tr('Это заменяет тренера?'), tr('Это персональный тренер в кармане для техники и плана. Для живого разбора есть VIP-сессии.')], [tr('Можно тренироваться дома?'), tr('Да: разделы «Свой вес» и «Жгуты», с той же проверкой камерой.')], [tr('Как установить?'), tr('Это веб-приложение. Откройте сайт и добавьте на экран «Домой».')], [tr('Что если заболит сустав?'), tr('Сразу прекратите подход и нажмите «Больно». Мы снизим нагрузку, а при острой боли покажитесь врачу.')]].map(([qq, a]) => `<details class="card"><summary style="font-weight:700;cursor:pointer">${qq}</summary><p class="sub" style="margin-top:8px">${a}</p></details>`).join('')}
  <button class="btn ghost" onclick="soon('${trq('Спросить помощника')}')">${tr('Спросить помощника')}</button>`;

V.legal = () => `<a class="back" href="#/sec/selfdef">‹ ${tr('Самооборона')}</a><h1>${tr('Самооборона и закон')}</h1>
  <div class="card"><b>${tr('В большинстве стран самооборона законна, если:')}</b><ul style="margin:8px 0 0 18px;font-size:14px;line-height:1.7"><li>${tr('нападение реальное и происходит сейчас или вот-вот начнётся;')}</li><li>${tr('защита нужна, чтобы остановить нападение, а не наказать;')}</li><li>${tr('сила соразмерна угрозе;')}</li><li>${tr('защита заканчивается, когда закончилось нападение;')}</li><li>${tr('если можно безопасно уйти — это лучший выбор.')}</li></ul></div>
  <div class="warn">${tr('Законы о самообороне в разных странах разные, и суд оценивает каждый случай отдельно. Например, в Германии это Notwehr (§ 32 StGB), в Словакии и Чехии — «nutná obrana», в США правила разные в каждом штате, в Австралии — в каждом штате и территории. Мы не юристы, и этот текст не является юридической консультацией.')}</div>
  <button class="btn" onclick="S.legalOk=true;save();location.hash='#/sec/selfdef';toast('${trq('Подтверждено')}')">${S.legalOk ? tr('Подтверждено ✓') : tr('Прочитал и понял')}</button>`;

/* ---------- router ---------- */
function render() {
  const [r, a, b] = (location.hash.slice(2) || 'today').split('/');
  const tab = ['today', 'train', 'start', 'food', 'progress'].includes(r) ? r : (['sec', 'ex', 'programs'].includes(r) ? 'train' : r === 'challenge' ? 'today' : '');
  document.querySelectorAll('.tabs a').forEach(x => x.classList.toggle('on', x.dataset.tab === tab));
  if (r !== 'start' && W && (W.k < 0 || W.k >= W.steps.length)) W = null;
  const fn = V[r] || V.today;
  $('#view').innerHTML = fn(a, b);
}
addEventListener('hashchange', () => { closeModal(); render(); scrollTo(0, 0); });
render();
