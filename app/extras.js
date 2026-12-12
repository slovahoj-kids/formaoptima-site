/* FormaOptima prototype: features that used to be "coming soon" stubs.
   Loaded after app.js; uses its helpers (tr, trq, esc, modal, toast, S, save, SECTIONS, clipUrl). */
'use strict';
(() => {
  const ru = it => (it._ru && it._ru.n) || it.n;
  const ruM = it => (it._ru && it._ru.m) || it.m || '';
  function findEx(name) {
    for (const s of SECTIONS) { const i = s.items.findIndex(it => ru(it) === name); if (i >= 0) return {sid: s.id, i, it: s.items[i]}; }
    return null;
  }
  const exLink = x => x ? `<a class="it" href="#/ex/${x.sid}/${x.i}" onclick="closeModal()"><div class="th" ${x.it.th ? `style="background-image:url(img/${x.it.th}.webp)"` : ''}>${x.it.th ? '' : '▶'}</div><div class="grow"><b>${esc(x.it.n)}</b><div class="sub">${esc(x.it.m || '')}</div></div><span class="sub">›</span></a>` : '';

  /* ---- photo of a machine: manual choice now, AI recognition later ---- */
  const MACHINES = [
    ['Жим ногами', 'квадрицепсы, ягодицы', ['Присед со штангой', 'Выпады']],
    ['Разгибание ног', 'квадрицепсы', ['Выпады', 'Присед со штангой']],
    ['Сгибание ног', 'бицепс бедра', ['Румынская тяга с гантелями', 'Становая тяга']],
    ['Тяга верхнего блока', 'широчайшие, бицепс', ['Подтягивания', 'Тяга гантели одной рукой']],
    ['Горизонтальная тяга блока', 'середина спины, задние дельты', ['Тяга штанги в наклоне', 'Тяга гантели одной рукой']],
    ['Жим от груди в тренажёре', 'грудь, трицепс', ['Жим лёжа', 'Жим гантелей на наклонной']],
    ['Бабочка (пек-дек)', 'грудь', ['Жим гантелей на наклонной', 'Отжимания на брусьях']],
    ['Жим вверх в тренажёре', 'плечи, трицепс', ['Жим штанги стоя', 'Махи гантелями в стороны']],
    ['Блок на трицепс', 'трицепс', ['Французский жим лёжа', 'Отжимания на брусьях']],
    ['Бицепс в тренажёре', 'бицепс', ['Подъём штанги на бицепс']],
    ['Машина Смита', 'зависит от упражнения', ['Присед со штангой', 'Жим лёжа']],
    ['Гиперэкстензия', 'разгибатели спины, ягодицы', ['Румынская тяга с гантелями', 'Становая тяга']],
  ];
  window.machinePhoto = () => modal(`<h2 style="margin-top:0">${tr('Фото тренажёра')}</h2>
    <p class="sub">${tr('Выберите тренажёр: покажем, какие мышцы он нагружает, и чем заменить его свободным весом. Распознавание по фото подключим после запуска.')}</p>
    <label class="btn ghost" style="display:block;text-align:center">📷 ${tr('Сфотографировать')}<input type="file" accept="image/*" capture="environment" hidden onchange="toast('${trq('Распознавание по фото — после запуска. Пока выберите тренажёр из списка.')}',4000)"></label>
    <div class="card list">${MACHINES.map((m, k) => `<button class="it" style="width:100%;text-align:left;background:none;border:0;color:inherit" onclick="machineShow(${k})"><div class="grow"><b>${tr(m[0])}</b><div class="sub">${tr(m[1])}</div></div><span class="sub">›</span></button>`).join('')}</div>
    <button class="btn ghost" onclick="closeModal()">${tr('Закрыть')}</button>`);
  window.machineShow = k => {
    const m = MACHINES[k];
    modal(`<h2 style="margin-top:0">${tr(m[0])}</h2><div class="kv card"><span>${tr('Мышцы')}</span><span>${tr(m[1])}</span></div>
      <h2>${tr('Замена свободным весом')}</h2><div class="card list">${m[2].map(n => exLink(findEx(n))).join('')}</div>
      <p class="note">${tr('Свободный вес сильнее включает мышцы-стабилизаторы. Начните с веса на 20–30% легче, чем в тренажёре.')}</p>
      <div class="row" style="gap:10px"><button class="btn ghost" onclick="machinePhoto()">‹ ${tr('Другой тренажёр')}</button><button class="btn ghost" onclick="closeModal()">${tr('Закрыть')}</button></div>`);
  };

  /* ---- machine is busy: same muscles, another exercise ---- */
  window.swapEx = (sid, i) => {
    const s = SECTIONS.find(x => x.id === sid), it = s.items[i];
    const words = ruM(it).toLowerCase().split(/[,;\s]+/).filter(w => w.length > 3).map(w => w.slice(0, 5));
    const all = [];
    SECTIONS.forEach(x => x.items.forEach((o, k) => { if (o === it || o.feature || !clipUrl(o.clip)) return; const m = ruM(o).toLowerCase(); const sc = words.filter(w => m.includes(w)).length + (x.id === sid ? .5 : 0); if (sc >= 1) all.push({sid: x.id, i: k, it: o, sc}); }));
    all.sort((a, b) => b.sc - a.sc);
    modal(`<h2 style="margin-top:0">${tr('Замена упражнения')}</h2><p class="sub">${tr('Те же мышцы, другой снаряд или свой вес.')}</p>
      ${all.length ? `<div class="card list">${all.slice(0, 5).map(exLink).join('')}</div>` : `<p class="sub">${tr('Похожих упражнений пока нет.')}</p>`}
      <button class="btn ghost" onclick="closeModal()">${tr('Закрыть')}</button>`);
  };

  /* ---- 360° view ---- */
  window.open360 = () => modal(`<h2 style="margin-top:0">360°</h2><div style="position:relative;aspect-ratio:9/16;max-height:62vh;margin:0 auto;border-radius:14px;overflow:hidden;background:#000">${turnHtml('')}</div>
    <p class="note">${tr('Пока вращается базовая фигура. Вращение в каждом упражнении появится вместе с 3D-моделью.')}</p><button class="btn ghost" onclick="closeModal()">${tr('Закрыть')}</button>`);
  document.addEventListener('play', e => { const v = e.target; if (v.closest && v.closest('#modal') && !v.style.width) Object.assign(v.style, {width: '100%', height: '100%', objectFit: 'cover'}); }, true);

  /* ---- read the technique aloud ---- */
  window.speakEx = (sid, i) => {
    const it = SECTIONS.find(x => x.id === sid).items[i];
    if (!('speechSynthesis' in window)) return toast(tr('Озвучка не поддерживается этим браузером'));
    if (speechSynthesis.speaking) { speechSynthesis.cancel(); return; }
    const txt = [it.n, it.m, ...(it.steps || []), ...(it.tips || [])].filter(Boolean).join('. ');
    const u = new SpeechSynthesisUtterance(txt); u.lang = I18N.locale; u.rate = .95;
    speechSynthesis.speak(u); toast(tr('Озвучиваю · нажмите ещё раз, чтобы остановить'));
  };

  /* ---- say your goals ---- */
  window.voiceGoals = () => {
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!R) return toast(tr('Распознавание голоса не поддерживается этим браузером. Выберите цели кнопками.'), 4000);
    const r = new R(); r.lang = I18N.locale; r.interimResults = false;
    toast(tr('Слушаю… назовите цели, например «похудение и самооборона»'), 6000);
    r.onresult = e => {
      const t = e.results[0][0].transcript.toLowerCase(); const found = [];
      GOALS.forEach(g => { const keys = [g.n, ...((g._ru && g._ru.n) ? [g._ru.n] : [])].map(x => x.toLowerCase().split(/\s+/)[0].slice(0, 5)); if (keys.some(k => t.includes(k))) found.push(g.id); });
      if (!found.length) return toast(tr('Не расслышал цель. Попробуйте ещё раз или выберите кнопками.'), 4000);
      S.goals = found.slice(0, 3); save(); render(); toast(tr('Цели: {0}', S.goals.map(id => GOALS.find(g => g.id === id).n).join(', ')));
    };
    r.onerror = () => toast(tr('Микрофон недоступен. Выберите цели кнопками.'));
    r.start();
  };

  /* ---- SOS SMS with location ---- */
  window.smsSos = () => {
    if (!S.emergency) return toast(tr('Сначала укажите телефон экстренного контакта'));
    const go = loc => { const body = tr('Мне нужна помощь (FormaOptima SOS).') + (loc ? ' ' + loc : ''); location.href = `sms:${S.emergency.replace(/[^\d+]/g, '')}${/iP(hone|ad)/.test(navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(body)}`; };
    if (!navigator.geolocation) return go('');
    toast(tr('Определяю место…'));
    navigator.geolocation.getCurrentPosition(p => go(`https://maps.google.com/?q=${p.coords.latitude.toFixed(5)},${p.coords.longitude.toFixed(5)}`), () => go(''), {timeout: 8000, maximumAge: 60000});
  };

  /* ---- invite a friend / promo code ---- */
  window.invite = () => modal(`<h2 style="margin-top:0">${tr('Промокод и пригласить друга')}</h2>
    <p class="sub">${tr('Друг получает 14 дней бесплатно вместо 7, вы — месяц в подарок после его первой оплаты.')}</p>
    <button class="btn" onclick="shareInvite()">${tr('Пригласить друга')}</button>
    <label class="field"><span>${tr('Промокод')}</span><input id="promo" placeholder="FORMA2027" style="text-transform:uppercase"></label>
    <button class="btn ghost" onclick="toast(($('#promo').value.trim() ? '${trq('Промокоды заработают вместе с оплатой')}' : '${trq('Введите промокод')}'))">${tr('Применить')}</button>
    <button class="btn ghost" onclick="closeModal()">${tr('Закрыть')}</button>`);
  window.shareInvite = () => {
    const d = {title: 'FormaOptima', text: tr('Тренируюсь с ИИ-тренером, который видит технику через камеру. Попробуй:'), url: 'https://formaoptima.com/'};
    if (navigator.share) navigator.share(d).catch(() => {});
    else navigator.clipboard && navigator.clipboard.writeText(d.text + ' ' + d.url).then(() => toast(tr('Ссылка скопирована')));
  };

  /* ---- food: manual log for today ---- */
  window.foodToday = () => { const d = new Date().toDateString(); if (!S.food || S.food.date !== d) S.food = {date: d, kcal: 0, prot: 0}; return S.food; };
  window.foodAdd = () => modal(`<h2 style="margin-top:0">${tr('Добавить еду')}</h2>
    <label class="field"><span>${tr('Что съели')}</span><input id="fn" placeholder="${tr('Например, курица с рисом')}"></label>
    <div class="row" style="gap:10px"><label class="field grow"><span>${tr('ккал')}</span><input id="fk" type="number" inputmode="numeric" min="0"></label><label class="field grow"><span>${tr('белок, г')}</span><input id="fp" type="number" inputmode="numeric" min="0"></label></div>
    <div class="chips">${[['Яйцо', 75, 6], ['Куриная грудка 150 г', 250, 46], ['Творог 200 г', 200, 34], ['Протеиновый коктейль', 120, 24], ['Банан', 105, 1]].map(([n, k, p]) => `<button class="chip" onclick="$('#fn').value='${trq(n)}';$('#fk').value=${k};$('#fp').value=${p}">${tr(n)}</button>`).join('')}</div>
    <button class="btn" onclick="foodSave()">${tr('Добавить')}</button><button class="btn ghost" onclick="closeModal()">${tr('Отмена')}</button>`);
  window.foodSave = () => { const f = foodToday(); f.kcal += Math.max(0, +$('#fk').value || 0); f.prot += Math.max(0, +$('#fp').value || 0); save(); closeModal(); render(); toast(tr('Добавлено')); };
})();
