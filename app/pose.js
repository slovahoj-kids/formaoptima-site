/* FormaOptima camera screen: MediaPipe Pose on the device, colored skeleton, rep counter,
   technique cues by voice and banner, set review. Uses PoseEngine (pose-engine.js) and PoseRules (pose-rules.js).
   Video never leaves the device: frames go only to the on-device model. */
'use strict';
(function () {
const {PoseSession} = window.PoseEngine;
const {MSG, PUNCH, SETUP, UI, ruleFor} = window.PoseRules;
const MP_VER = '1.4.0';
const MP_CDN = [`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}`, `https://unpkg.com/@mediapipe/tasks-vision@${MP_VER}`];
const MODEL = v => `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_${v}/float16/1/pose_landmarker_${v}.task`;
const VOICE = {ru:'ru-RU', en:'en-US', de:'de-DE'};
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32]];
const DOTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 31, 32];

const lang = () => (typeof S !== 'undefined' && S.lang && VOICE[S.lang]) ? S.lang : 'ru';
const tr = o => o ? (o[lang()] || o.ru) : '';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const q = (s, r = document) => r.querySelector(s);
function speak(t) {
  try { const u = new SpeechSynthesisUtterance(t); u.lang = VOICE[lang()]; u.rate = 1.05; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {}
}

let MP = null;   // loaded MediaPipe module + fileset, shared between sets
async function loadMP() {
  if (MP) return MP;
  let err;
  for (const base of MP_CDN) {
    try {
      const mod = await import(`${base}/vision_bundle.mjs`);
      const fs = await mod.FilesetResolver.forVisionTasks(`${base}/wasm`);
      return (MP = {mod, fs});
    } catch (e) { err = e; }
  }
  throw err;
}
async function makeLandmarker() {
  const {mod, fs} = await loadMP();
  const opts = d => ({baseOptions:{modelAssetPath:MODEL('full'), delegate:d}, runningMode:'VIDEO', numPoses:1, minPoseDetectionConfidence:.5, minTrackingConfidence:.5});
  try { return await mod.PoseLandmarker.createFromOptions(fs, opts('GPU')); }
  catch (e) { return await mod.PoseLandmarker.createFromOptions(fs, opts('CPU')); }
}

let CAM = null;
// src: optional video URL (recorded set) instead of the live camera
async function start(sid, i, inWorkout, src) {
  const it = sec(sid).items[+i];
  const rule = ruleFor(it);
  const box = rule && rule.kind === 'box';
  const el = document.createElement('div'); el.className = 'cam' + (src ? ' file' : '');
  el.innerHTML = `<video playsinline muted autoplay ${src ? 'loop' : ''}></video><canvas></canvas>
   <div class="hud"><div><div class="reps" id="cr">0</div><div class="cl" id="cc"></div><div style="font-weight:700;text-shadow:0 1px 6px #000">${esc(it.n)}</div></div><button class="btn small ghost" style="background:rgba(0,0,0,.5)" onclick="camStop()">✕</button></div>
   ${box ? '<div class="seq" id="cq"></div>' : ''}
   <div class="msg" id="cm">${esc(tr(UI.camOn))}</div>
   <div class="bottom"><button class="btn pain" onclick="camStop();pain()">${esc(tr(UI.pain))}</button><button class="btn" onclick="camStop(true)">${esc(tr(UI.setDone))}</button></div>`;
  document.body.appendChild(el);
  CAM = {el, it, rule, box, inWorkout, run:true, bad:new Map(), log:[], hidden:0, view:0, spokeRep:-1, spokeT:-9, stanceT:0, src};
  const msg = (t, cls) => { const m = q('#cm', el); if (m) { m.textContent = t; m.className = 'msg' + (cls ? ' ' + cls : ''); } };
  CAM.msg = msg;
  const v = q('video', el);
  if (src) { v.src = src; v.crossOrigin = 'anonymous'; }
  else {
    try { CAM.stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:'user', width:{ideal:720}, height:{ideal:1280}}, audio:false}); }
    catch (e) { msg(tr(UI.noCam), 'red'); return; }
    v.srcObject = CAM.stream;
  }
  await v.play().catch(() => {});
  msg(tr(UI.loading));
  try { CAM.pl = await makeLandmarker(); } catch (e) { console.error(e); msg(tr(UI.noNet), 'red'); return; }
  if (!CAM || !CAM.run) return;
  CAM.sess = rule ? new PoseSession(rule, {lefty:!!(typeof S !== 'undefined' && S.lefty)}) : null;
  msg(rule ? tr(box ? SETUP.box : SETUP[rule.view || 'side']) + (rule.generic ? ' ' + tr(UI.genericNote) : '') : tr(UI.skeletonOnly));
  const cv = q('canvas', el), cx = cv.getContext('2d');
  let last = -1;
  const loop = () => {
    if (!CAM || !CAM.run) return;
    if (v.readyState >= 2 && v.currentTime !== last) {
      last = v.currentTime;
      if (cv.width !== v.videoWidth) { cv.width = v.videoWidth; cv.height = v.videoHeight; }
      const now = performance.now();
      const r = CAM.pl.detectForVideo(v, now);
      onResult(r, now / 1000, cv, cx);
    }
    CAM.raf = requestAnimationFrame(loop);
  };
  loop();
}

function onResult(r, t, cv, cx) {
  cx.clearRect(0, 0, cv.width, cv.height);
  const lm = r.landmarks && r.landmarks[0], wl = r.worldLandmarks && r.worldLandmarks[0];
  if (!lm) { if (++CAM.hidden === 30) CAM.msg(tr(UI.notSeen), 'red'); return; }
  CAM.hidden = 0;
  if (CAM.sess) handle(CAM.sess.push(lm, wl, t, cv.width, cv.height), t);
  for (const [k, exp] of CAM.bad) if (exp < t) CAM.bad.delete(k);
  draw(cx, lm, cv.width, cv.height);
}

function cue(id, t, extra) {
  const m = MSG[id]; if (!m) return;
  CAM.msg(tr(m.say) + (extra ? ' · ' + extra : ''), 'red');
  const reps = CAM.sess.reps;
  // one voice cue per rep (gym) or per 2.5 s (boxing), so the athlete is not flooded
  if (CAM.box ? t - CAM.spokeT > 2.5 : CAM.spokeRep !== reps) { speak(tr(m.say)); CAM.spokeRep = reps; CAM.spokeT = t; }
}

function handle(evs, t) {
  const s = CAM.sess;
  for (const e of evs) {
    if (e.type === 'hidden') { if (++CAM.hidden === 20) CAM.msg(tr(MSG.hidden.why), 'red'); continue; }
    if (e.type === 'view') { if (++CAM.view === 60) { CAM.msg(tr(MSG['view' + e.want].why), 'warn'); speak(tr(MSG['view' + e.want].say)); } continue; }
    if (e.type === 'err' || e.type === 'partial') {
      s.joints(e.j).forEach(k => CAM.bad.set(k, t + 1.5));
      let extra = '';
      if (e.id === 'kind') extra = `${tr(UI.got)}: ${tr(PUNCH[e.got])}, ${tr(UI.want)}: ${tr(PUNCH[e.want])}`;
      if (e.id === 'combo') extra = `${tr(UI.got)}: ${e.got.join('–') || '—'}, ${tr(UI.want)}: ${e.want.join('–')}`;
      cue(e.id, t, extra);
      if (e.type === 'partial') CAM.log.push({id:'rom'});
      continue;
    }
    if (e.type === 'punch') {
      const sq = q('#cq', CAM.el);
      if (sq) { const b = document.createElement('b'); b.className = e.errs.length ? 'bad' : 'ok'; b.textContent = e.kind || '?'; b.title = tr(PUNCH[e.kind]); sq.appendChild(b); while (sq.children.length > 8) sq.firstChild.remove(); }
      s.joints(e.j).forEach(k => CAM.bad.set(k, t + 1.2));
      continue;
    }
    if (e.type === 'stance') {
      const dt = CAM.lastT ? Math.min(.2, t - CAM.lastT) : 0;
      if (e.ok) CAM.stanceT += dt;
      if (CAM.rule.stanceOnly) { q('#cr', CAM.el).textContent = Math.floor(CAM.stanceT); if (e.ok && !CAM.bad.size && Math.floor(CAM.stanceT) % 10 === 0 && dt) CAM.msg(tr(UI.stanceOk), 'ok'); }
      continue;
    }
    if (e.type === 'rep') {
      q('#cr', CAM.el).textContent = s.reps;
      q('#cc', CAM.el).textContent = `${s.clean} ${tr(UI.clean)}`;
      if (typeof S !== 'undefined') { S.reps++; if (e.ok) S.cleanReps++; }
      if (e.ok) { CAM.msg(tr(UI.counted) + ' · ' + tr(UI.good), 'ok'); if (s.reps % 5 === 0) speak(String(s.reps)); }
    }
  }
  CAM.lastT = t;
}

function draw(cx, lm, w, h) {
  const vis = p => (p.visibility ?? 1) > .5;
  const bad = CAM.bad, one = bad.size === 1;
  cx.lineWidth = Math.max(4, w / 140); cx.lineCap = 'round';
  BONES.forEach(([a, b]) => {
    if (!vis(lm[a]) || !vis(lm[b])) return;
    const red = (bad.has(a) && bad.has(b)) || (one && (bad.has(a) || bad.has(b)));
    cx.strokeStyle = red ? '#E11D2E' : '#22C55E';
    cx.beginPath(); cx.moveTo(lm[a].x * w, lm[a].y * h); cx.lineTo(lm[b].x * w, lm[b].y * h); cx.stroke();
  });
  DOTS.forEach(k => {
    if (!vis(lm[k])) return;
    const red = bad.has(k);
    cx.fillStyle = red ? '#E11D2E' : '#fff';
    cx.beginPath(); cx.arc(lm[k].x * w, lm[k].y * h, (red ? 1.7 : 1) * w / 110, 0, 7); cx.fill();
  });
}

function stop(done) {
  if (!CAM) return;
  const C = CAM; C.run = false; cancelAnimationFrame(C.raf);
  C.stream && C.stream.getTracks().forEach(t => t.stop()); try { C.pl && C.pl.close(); } catch (e) {}
  C.el.remove(); CAM = null;
  try { speechSynthesis.cancel(); } catch (e) {}
  const s = C.sess;
  if (typeof save === 'function') save();
  if (!s || (!s.reps && !Object.keys(s.errs).length && !C.stanceT)) { if (done && C.inWorkout) wNext(true); else if (done) toast(tr(UI.setSaved)); return; }
  // set review
  const errs = Object.entries(s.errs).sort((a, b) => b[1] - a[1]);
  const unit = C.box ? (C.rule.combo && C.rule.combo.length > 1 ? UI.combos : C.rule.stanceOnly ? UI.sec : UI.punches) : UI.reps;
  const main = C.rule.stanceOnly ? Math.floor(C.stanceT) : s.reps;
  const html = `<h2 style="margin-top:0">${esc(tr(UI.review))}: ${esc(C.it.n)}</h2>
   <div class="stat"><div><b>${main}</b><span>${esc(tr(unit))}</span></div>${C.rule.stanceOnly ? '' : `<div><b>${s.clean}</b><span>${esc(tr(UI.clean))}</span></div>`}<div><b>${errs.reduce((t, e) => t + e[1], 0)}</b><span>${esc(tr(UI.errors))}</span></div></div>
   ${errs.length ? errs.map(([id, n]) => `<div class="card" style="margin-top:10px"><b style="color:#f87171">${esc(tr(MSG[id] && MSG[id].say))}</b> <span class="sub">× ${n}</span><div class="sub" style="margin-top:4px">${esc(tr(MSG[id] && MSG[id].why))}</div></div>`).join('') : `<div class="card" style="margin-top:10px"><b style="color:#4ade80">${esc(tr(UI.noErr))}</b></div>`}
   <p class="note">${esc(tr(UI.beta))}</p>
   <button class="btn" onclick="closeModal();${done && C.inWorkout ? 'wNext(true)' : ''}">${esc(tr(UI.done))}</button>`;
  if (typeof S !== 'undefined' && S.log) { S.camSets = S.camSets || []; S.camSets.push({date:new Date().toISOString(), ex:C.it.n, rule:C.rule.key, reps:main, clean:s.clean, errs:s.errs}); if (S.camSets.length > 200) S.camSets.shift(); save(); }
  modal(html);
}

window.camStart = (sid, i, inWorkout) => start(sid, i, inWorkout);
window.camStartVideo = (sid, i, url) => start(sid, i, false, url);   // check a recorded video (tests, later: from gallery)
window.camStop = stop;
window.PoseCam = {get state() { return CAM; }, tr};
})();
