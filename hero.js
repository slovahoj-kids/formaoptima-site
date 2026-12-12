/* FormaOptima landing hero: the avatar turns with muscle labels, then shows moves. Reuses the app clips. */
(function () {
  const root = document.getElementById('hero');
  if (!root) return;
  const B = 'https://videogen.vidiq.com/1078ffdc-9e1c-4409-9dc1-65a8391cc90e/';
  const L = (document.documentElement.lang || 'en').slice(0, 2);
  const T = {
    en: {delts:'Delts', chest:'Chest', core:'Core', biceps:'Biceps', quads:'Quads', back:'Lats', triceps:'Triceps', glutes:'Glutes', hams:'Hamstrings',
      turn:['Real anatomy', 'Working muscles light up'], cross:['Cross', 'Camera checks your guard'], squat:['Squat', 'Depth and knees tracked'], bench:['Bench press', 'Bar path and elbows'], kick:['Head kick', 'Hip turn and hands up'], combo:['1–2–3', 'Combos called out by voice'], knee:['1–2 + knee', 'Self-defence and clinch']},
    de: {delts:'Schultern', chest:'Brust', core:'Rumpf', biceps:'Bizeps', quads:'Quadrizeps', back:'Latissimus', triceps:'Trizeps', glutes:'Gesäß', hams:'Beinbeuger',
      turn:['Echte Anatomie', 'Arbeitende Muskeln leuchten'], cross:['Gerade', 'Die Kamera prüft die Deckung'], squat:['Kniebeuge', 'Tiefe und Knie im Blick'], bench:['Bankdrücken', 'Stangenweg und Ellbogen'], kick:['Kopfkick', 'Hüftdrehung, Hände oben'], combo:['1–2–3', 'Kombinationen per Sprachansage'], knee:['1–2 + Knie', 'Selbstverteidigung und Clinch']},
    ru: {delts:'Дельты', chest:'Грудь', core:'Пресс', biceps:'Бицепс', quads:'Квадрицепс', back:'Широчайшие', triceps:'Трицепс', glutes:'Ягодицы', hams:'Бицепс бедра',
      turn:['Реальная анатомия', 'Рабочие мышцы подсвечиваются'], cross:['Кросс', 'Камера проверяет защиту'], squat:['Присед', 'Глубина и колени под контролем'], bench:['Жим лёжа', 'Путь грифа и локти'], kick:['Маваси в голову', 'Разворот бедра, руки у головы'], combo:['1–2–3', 'Связки голосом в наушник'], knee:['1–2 + колено', 'Самооборона и клинч']},
  }[L] || null;
  const t = T || {};
  // Every clip is framed so the figure runs from ~7% (head, below the progress bar) to ~92% (feet) of the box,
  // the same height in every clip. f = [scale, origin Y %] measured from each clip's frames.
  // Turntable source: head 14%, feet 90%. Stance clips (boxing, kicks, knees): head 5%, feet 95%. Squat: head 17%, feet 94%.
  const FT = [1.118, 73], FB = [0.944, 41], FS = [1.04, 144];
  const S = FT[0], OX = 50, OY = FT[1], map = (x, y) => [OX + (x - OX) * S, OY + (y - OY) * S];
  const FRONT = [['delts', 66, 26, 'r'], ['chest', 44, 30, 'l'], ['biceps', 32, 36, 'l'], ['core', 53, 41, 'r'], ['quads', 42, 62, 'l']];
  const BACK = [['back', 57, 29, 'r'], ['triceps', 31, 34, 'l'], ['glutes', 55, 47, 'r'], ['hams', 43, 63, 'l']];
  const SEQ = [
    {k:'turn', src:'6a70f417-5453-4f53-b747-ef387ac6c25b_106c5e77-61f1-409b-be32-fbdc90d50a71_efee196e-fbbc-4394-90b5-7b9c7b6dda50.mp4', turn:true, f:FT, loops:2},
    {k:'cross', f:FB, src:'3f2c0900-2949-4079-b7d4-e9a3d8e85d72_432d5de8-bc64-47c5-92dd-4d34addd6307_5a435d94-ad27-4442-92be-eb2401381a0d.mp4', loops:2},
    {k:'squat', f:FS, src:'b4165729-455b-45fe-b437-30b681899011_c17aaaeb-a12e-4221-b327-2b3d280e482a_09cebfee-16ec-4093-917b-2291f139cd24.mp4', loops:2},
    {k:'kick', f:FB, src:'056cb367-0580-429a-a2de-3935d3ae914c_e0e75988-5c89-4a2a-9ef5-7b6edc4b0e21_0acfa0e0-d00d-46b3-8d13-9dccdd16912a.mp4', loops:2},
    {k:'bench', f:[1, 50], src:'774ceee5-1698-484c-9b4f-a04b052ac779_eb7b76c1-8c28-4887-9863-d75a603da22d_909ede43-1985-4dfc-a277-46cdf760d076.mp4', loops:2},
    {k:'combo', f:FB, src:'c87f30b3-6de5-4441-a309-80a2c763ee8a_eb1e43ed-ef44-483f-8623-81f67772250e_7e760b07-d4e4-45e9-b260-87b70c8232a7.mp4', loops:2},
    {k:'knee', f:FB, src:'8475f189-93a7-4d96-9fa0-94f8f27c3a71_6b3c9925-3de9-4702-8ced-96bd3d7fe1e6_9cfe1548-787e-450c-8d92-e5f11ec87fb9.mp4', loops:2},
  ];
  const css = document.createElement('style');
  css.textContent = `
#hero .hx{position:absolute;overflow:hidden;border-radius:18px;background:#000}
#hero .hx::before{content:"";position:absolute;inset:0;z-index:1;pointer-events:none;box-shadow:inset 0 0 28px 14px #000}
#hero .hx video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;opacity:0;transition:opacity .6s}
#hero .hx video.on{opacity:1}
#hero .lb{position:absolute;z-index:2;height:0;border-top:1.5px solid #22D3EE;opacity:0;transition:opacity .35s,width .35s;width:0;pointer-events:none}
#hero .lb.on{opacity:1}
#hero .lb::after{content:"";position:absolute;top:-5px;width:8px;height:8px;border-radius:50%;background:#22D3EE;box-shadow:0 0 12px #22D3EE}
#hero .lb.l::after{right:-4px}#hero .lb.r::after{left:-4px}
#hero .lb span{position:absolute;top:-22px;font:800 12px/1 Inter,system-ui,Arial,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#E8FCFF;white-space:nowrap;text-shadow:0 1px 6px #000}
#hero .lb.l span{left:0}#hero .lb.r span{right:0}
#hero .cap{position:absolute;z-index:2;left:10px;right:10px;bottom:10px;background:rgba(10,10,11,.72);backdrop-filter:blur(6px);border:1px solid #2A2B30;border-radius:14px;padding:7px 12px;font-family:Inter,system-ui,Arial,sans-serif;transition:opacity .4s}
#hero .cap b{font-size:14px;color:#fff;margin-right:8px}#hero .cap i{font-style:normal;font-size:12px;color:#9A9CA3}
@media(max-width:560px){#hero .cap i{display:none}}
#hero .dots{position:absolute;z-index:2;top:10px;left:0;right:0;display:flex;gap:5px;padding:0 14px}
#hero .dots i{flex:1;height:3px;border-radius:3px;background:rgba(255,255,255,.18);overflow:hidden}
#hero .dots i b{display:block;height:100%;width:0;background:#E11D2E}`;
  document.head.appendChild(css);
  const old = root.querySelector('video');
  root.innerHTML = '<div class="hx"></div>';
  const hx = root.firstChild;
  // Size the box in JS: a true 9:16 box in every browser (CSS aspect-ratio with insets is not reliable everywhere).
  function fit() {
    const W = root.clientWidth, H = root.clientHeight; let h = H, w = h * 9 / 16;
    if (w > W) { w = W; h = w * 16 / 9; }
    Object.assign(hx.style, {width: w + 'px', height: h + 'px', left: (W - w) / 2 + 'px', top: (H - h) / 2 + 'px'});
  }
  fit(); addEventListener('resize', fit);
  const vids = SEQ.map((s, i) => {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = i < 2 ? 'auto' : 'none';
    v.style.transform = `scale(${s.f[0]})`; v.style.transformOrigin = `50% ${s.f[1]}%`;
    if (s.turn) { v.className = 'turn'; v.poster = (old && old.getAttribute('poster')) || ''; }
    v.dataset.src = B + s.src; if (i < 2) v.src = v.dataset.src;
    hx.appendChild(v); return v;
  });
  const labels = [...FRONT.map(a => [...a, 'f']), ...BACK.map(a => [...a, 'b'])].map(([k, x, y, side, set]) => {
    const [mx, my] = map(x, y), d = document.createElement('div');
    d.className = 'lb ' + side; d.dataset.set = set;
    d.style.top = my + '%';
    if (side === 'l') { d.style.left = '4%'; d.dataset.w = (mx - 4) + '%'; } else { d.style.right = '4%'; d.dataset.w = (96 - mx) + '%'; }
    d.innerHTML = `<span>${t[k] || k}</span>`; hx.appendChild(d); return d;
  });
  const cap = document.createElement('div'); cap.className = 'cap'; hx.appendChild(cap);
  const dots = document.createElement('div'); dots.className = 'dots'; dots.innerHTML = SEQ.map(() => '<i><b></b></i>').join(''); hx.appendChild(dots);
  let cur = -1, loops = 0;
  function show(i) {
    const prev = vids[cur]; cur = i; loops = 0;
    const v = vids[i], s = SEQ[i];
    if (!v.src) v.src = v.dataset.src;
    const nx = vids[(i + 1) % vids.length]; if (!nx.src) { nx.src = nx.dataset.src; nx.preload = 'auto'; }
    v.currentTime = 0; v.play().catch(() => {});
    v.classList.add('on'); if (prev && prev !== v) { prev.classList.remove('on'); setTimeout(() => prev.pause(), 600); }
    const c = t[s.k]; cap.innerHTML = c ? `<b>${c[0]}</b><i>${c[1]}</i>` : ''; cap.style.opacity = c ? 1 : 0;
    dots.querySelectorAll('b').forEach((b, k) => { b.style.width = k < i ? '100%' : '0'; });
    if (!s.turn) labels.forEach(l => { l.classList.remove('on'); l.style.width = 0; });
  }
  vids.forEach((v, i) => {
    v.addEventListener('ended', () => { if (i !== cur) return; if (++loops < SEQ[i].loops) { v.currentTime = 0; v.play().catch(() => {}); } else show((i + 1) % vids.length); });
    v.addEventListener('error', () => { if (i === cur) show((i + 1) % vids.length); });
  });
  function tick() {
    const v = vids[cur], s = SEQ[cur];
    if (v && v.duration) {
      const p = (loops + v.currentTime / v.duration) / s.loops;
      const b = dots.querySelectorAll('b')[cur]; if (b) b.style.width = (p * 100) + '%';
      if (s.turn) {
        const f = v.currentTime / v.duration; // 0 = front, 0.5 = back
        labels.forEach(l => {
          const set = l.dataset.set;
          const on = set === 'f' ? (f < .2 || f > .8) : (f > .35 && f < .65);
          l.classList.toggle('on', on); l.style.width = on ? l.dataset.w : 0;
        });
      }
    }
    requestAnimationFrame(tick);
  }
  show(0); tick();
})();
