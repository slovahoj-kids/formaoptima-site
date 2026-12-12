/* FormaOptima movement check engine. Pure logic, no DOM: works in the browser and in Node tests.
   Input per frame: 33 MediaPipe Pose landmarks (image, normalised 0..1) + 33 world landmarks (metres).
   Output: events (rep done, error found, punch, combo) for the camera screen to show and say. */
'use strict';
(function (G) {

const SIDE = {
  L: {ear:7, sh:11, el:13, wr:15, hip:23, kn:25, an:27, he:29, to:31},
  R: {ear:8, sh:12, el:14, wr:16, hip:24, kn:26, an:28, he:30, to:32},
};
const NOSE = 0;
const DEG = 180 / Math.PI;

const sub = (a, b) => ({x:a.x - b.x, y:a.y - b.y, z:(a.z || 0) - (b.z || 0)});
const dot = (a, b) => a.x * b.x + a.y * b.y + (a.z || 0) * (b.z || 0);
const len = a => Math.sqrt(dot(a, a));
const dist = (a, b) => len(sub(a, b));
const mid = (a, b) => ({x:(a.x + b.x) / 2, y:(a.y + b.y) / 2, z:((a.z || 0) + (b.z || 0)) / 2, visibility:Math.min(a.visibility ?? 1, b.visibility ?? 1)});
// angle at b between a and c, degrees; 2D when points have no z
function ang(a, b, c) {
  const u = sub(a, b), v = sub(c, b), d = len(u) * len(v);
  if (!d) return 180;
  return Math.acos(Math.max(-1, Math.min(1, dot(u, v) / d))) * DEG;
}
// angle between two vectors, degrees
function vang(u, v) { const d = len(u) * len(v); return d ? Math.acos(Math.max(-1, Math.min(1, dot(u, v) / d))) * DEG : 0; }
const flat = p => ({x:p.x, y:p.y, visibility:p.visibility});

/* ---------- per-frame features ---------- */
// p: image landmarks scaled to pixels (x*W, y*H); w: world landmarks (metres, y down, origin at hips)
class Frame {
  constructor(p, w, t, side) {
    this.p = p; this.w = w; this.t = t; this.side = side;
    const sh = mid(p[11], p[12]), hp = mid(p[23], p[24]);
    this.torso2 = dist(flat(sh), flat(hp)) || 1;
    this.sw2 = dist(flat(p[11]), flat(p[12]));
    this.sw3 = w ? (dist(w[11], w[12]) || .35) : .35;
    // camera angle from the 3D shoulder line: 0° = facing the camera, 90° = side on
    if (w) { const d = sub(w[12], w[11]); this.yaw = Math.abs(Math.atan2(Math.abs(d.z), Math.abs(d.x)) * DEG); }
    else { const r = this.sw2 / this.torso2; this.yaw = r > .6 ? 10 : r < .3 ? 80 : 45; }
    this.view = this.yaw < 30 ? 'front' : this.yaw > 60 ? 'side' : 'oblique';
  }
  i(name, s) { if (typeof name === 'number') return name; if (name === 'nose') return NOSE; const [sd, n] = name.includes('.') ? name.split('.') : [s || this.side, name]; return SIDE[sd][n]; }
  pt(name, s) { return flat(this.p[this.i(name, s)]); }
  wp(name, s) { return this.w ? this.w[this.i(name, s)] : null; }
  vis(name, s) { return this.p[this.i(name, s)].visibility ?? 1; }
  // 2D angle on the chosen (or given) side, e.g. a('hip','kn','an')
  a(n1, n2, n3, s) { return ang(this.pt(n1, s), this.pt(n2, s), this.pt(n3, s)); }
  aBoth(n1, n2, n3) { return (this.a(n1, n2, n3, 'L') + this.a(n1, n2, n3, 'R')) / 2; }
  a3(n1, n2, n3, s) { return this.w ? ang(this.wp(n1, s), this.wp(n2, s), this.wp(n3, s)) : this.a(n1, n2, n3, s); }
  // best available angle: exact 2D when filmed from the side, 3D estimate otherwise
  A(n1, n2, n3, s) { return this.view === 'side' ? this.a(n1, n2, n3, s) : this.a3(n1, n2, n3, s); }
  A2(n1, n2, n3) { return (this.A(n1, n2, n3, 'L') + this.A(n1, n2, n3, 'R')) / 2; }
  // 3D lean of the trunk from vertical (front/back sway), degrees
  lean3() { if (!this.w) return this.lean(); const v = sub(mid(this.w[11], this.w[12]), mid(this.w[23], this.w[24])); return Math.atan2(Math.hypot(v.x, v.z), -v.y) * DEG; }
  // body lean: angle of hip->shoulder from vertical, 2D
  lean(s) { const v = sub(this.pt('sh', s), this.pt('hip', s)); return Math.atan2(Math.abs(v.x), -v.y) * DEG; }
  // facing direction in the image: +1 toes to the right, -1 to the left
  get face() {
    if (this._face) return this._face;
    const to = this.pt('to'), he = this.pt('he');
    let d = to.x - he.x;
    if (Math.abs(d) < this.torso2 * .05) d = this.pt('nose').x - this.pt('ear').x;
    return (this._face = d >= 0 ? 1 : -1);
  }
  // signed lean: + shoulders ahead of hips (in facing direction), - leaning back
  slean(s) { const v = sub(this.pt('sh', s), this.pt('hip', s)); return Math.atan2(v.x * this.face, -v.y) * DEG; }
  // trunk lean: exact 2D from the side, 3D estimate from other angles
  leanX(s) { return this.view === 'side' ? this.lean(s) : this.lean3(); }
  // how far point a is below point b (negative = above), in lengths of a-b; 2D from the side, 3D otherwise
  dy(a, b, s) {
    if (this.view === 'side' || !this.w) return (this.pt(a, s).y - this.pt(b, s).y) / (this.seg(a, b, s) || 1);
    const A = this.wp(a, s), B = this.wp(b, s); return (A.y - B.y) / (dist(A, B) || 1);
  }
  seg(a, b, s) { return dist(this.pt(a, s), this.pt(b, s)); }
  // position of point x along the shoulder->hip axis: 0 at shoulder, 1 at hip
  along(name, s) { const a = this.pt('sh', s), b = this.pt('hip', s), v = sub(b, a), q = sub(this.pt(name, s), a); return dot(q, v) / (dot(v, v) || 1); }
  midfoot(s) { return mid(this.pt('he', s), this.pt('to', s)); }
}

function pickSide(p, prev) {
  const sum = s => ['sh', 'el', 'wr', 'hip', 'kn', 'an'].reduce((t, n) => t + (p[SIDE[s][n]].visibility ?? 1), 0);
  const l = sum('L'), r = sum('R');
  if (!prev) return l >= r ? 'L' : 'R';
  if (prev === 'L' && r > l + .8) return 'R';
  if (prev === 'R' && l > r + .8) return 'L';
  return prev;
}

/* ---------- landmark smoothing ---------- */
class Smoother {
  constructor(alpha = .55) { this.a = alpha; this.p = null; this.w = null; }
  run(prev, cur) {
    if (!prev) return cur.map(q => ({...q}));
    return cur.map((q, k) => ({x:prev[k].x + this.a * (q.x - prev[k].x), y:prev[k].y + this.a * (q.y - prev[k].y), z:(prev[k].z || 0) + this.a * ((q.z || 0) - (prev[k].z || 0)), visibility:q.visibility}));
  }
  push(p, w) { this.p = this.run(this.p, p); this.w = w ? this.run(this.w, w) : null; return [this.p, this.w]; }
}

/* ---------- gym: repetition counter with technique checks ---------- */
// rule: {metric(F), lo, hi, ecc:'down'|'up', minEcc, need:[names], view, track:{name:F=>v}, checks:[{id, f?(F,ctx), r?(R), n, j:[names], view}]}
class RepCoach {
  constructor(rule) {
    this.rule = rule; this.home = null; this.cur = null; this.reps = 0; this.clean = 0; this.errs = {};
    this.dwell = {min:Infinity, max:-Infinity}; this.lastErr = null; this.pending = new Set(); this.run = {};
  }
  // checks marked "always" also run between reps (lockout at the top, dumbbells clashing)
  live(F, inRep, out) {
    const c = this.cur;
    for (const ch of this.rule.checks) {
      if (!ch.f || (!inRep && !ch.always) || (ch.view && !viewOk(ch.view, F.view))) continue;
      if ((c && c.errs.has(ch.id)) || (!c && this.pending.has(ch.id))) continue;
      const bad = ch.f(F, c);
      this.run[ch.id] = bad ? (this.run[ch.id] || 0) + 1 : 0;
      if (this.run[ch.id] >= (ch.n || 4)) {
        this.run[ch.id] = 0;
        if (c) c.errs.add(ch.id); else { this.pending.add(ch.id); this.errs[ch.id] = (this.errs[ch.id] || 0) + 1; }
        this.lastErr = {id:ch.id, t:F.t}; out.push({type:'err', id:ch.id, j:ch.j});
      }
    }
  }
  push(F) {
    const R = this.rule, out = [];
    const need = R.need || [];
    if (need.some(n => F.vis(n) < .5)) { out.push({type:'hidden'}); return out; }
    if (R.view && R.view !== F.view && !(R.view === 'side' && F.view === 'oblique') && !(R.view === 'front' && F.view === 'oblique')) out.push({type:'view', want:R.view});
    let m = R.metric(F);
    if (m == null || isNaN(m)) return out;
    // relative metric (pull-ups): distance travelled up from the lowest position seen, in % of trunk length
    if (R.rel) { this.base = Math.max(this.base ?? m, m); m = (this.base - m) * 100; }
    const st = m >= R.hi ? 'hi' : m <= R.lo ? 'lo' : 'mid';
    if (!this.home) { if (st !== 'mid') this.home = R.home || st; return out; }
    const far = this.home === 'hi' ? 'lo' : 'hi';
    const tv = () => Object.fromEntries(Object.entries(R.track || {}).map(([k, fn]) => [k, fn(F)]));
    if (!this.cur) {
      if (st === this.home) {
        if (m < this.dwell.min) { this.dwell.min = m; this.dwell.minF = F; }
        if (m > this.dwell.max) { this.dwell.max = m; this.dwell.maxF = F; }
        this.lastHomeF = F; this.live(F, false, out); return out;
      }
      if (st === 'mid' && Math.abs(m - (this.home === 'hi' ? R.hi : R.lo)) < 3) return out;
      const t0 = tv();
      this.cur = {s:this.lastHomeF || F, t0:F.t, pk:F, pkm:m, tp:F.t, reached:false, errs:new Set(), t:{}, pre:{...this.dwell}, frames:0};
      // a lockout error seen between reps belongs to the previous rep if it just ended, else to this one
      this.pending.clear();
      for (const k in t0) this.cur.t[k] = {s:t0[k], min:t0[k], max:t0[k], pk:t0[k], p1:{min:t0[k], max:t0[k]}, p2:{min:Infinity, max:-Infinity}};
      this.dwell = {min:Infinity, max:-Infinity};
    }
    const c = this.cur; c.frames++;
    if (st === far) c.reached = true;
    const better = this.home === 'hi' ? m < c.pkm : m > c.pkm;
    const vals = tv();
    if (better) { c.pkm = m; c.pk = F; c.tp = F.t; }
    for (const k in vals) {
      const v = vals[k], T = c.t[k]; if (v == null || isNaN(v)) continue;
      T.min = Math.min(T.min, v); T.max = Math.max(T.max, v);
      if (better) {   // everything before the new extreme belongs to phase 1
        T.pk = v; T.p1.min = Math.min(T.p1.min, T.p2.min, v); T.p1.max = Math.max(T.p1.max, T.p2.max, v);
        T.p2 = {min:Infinity, max:-Infinity};
      } else { T.p2.min = Math.min(T.p2.min, v); T.p2.max = Math.max(T.p2.max, v); }
    }
    this.live(F, true, out);
    if (st === this.home) {
      this.cur = null; this.lastHomeF = F;
      const amp = Math.abs(c.pkm - (this.home === 'hi' ? R.hi : R.lo));
      if (!c.reached) {
        if (amp > Math.abs(R.hi - R.lo) * .4) { this.errs.rom = (this.errs.rom || 0) + 1; out.push({type:'partial', id:'rom', j:R.romJ}); }
        return out;
      }
      const Rr = {s:c.s, pk:c.pk, e:F, t:c.t, pre:c.pre, d1:c.tp - c.t0, d2:F.t - c.tp, home:this.home, pkm:c.pkm, n:this.reps};
      // the lowest and the highest position of this rep, wherever it was (in the rep or while resting between reps)
      Rr.lowF = this.home === 'hi' ? c.pk : (c.pre.minF || c.s);
      Rr.highF = this.home === 'lo' ? c.pk : (c.pre.maxF || c.s);
      Rr.lowM = this.home === 'hi' ? c.pkm : c.pre.min; Rr.highM = this.home === 'lo' ? c.pkm : c.pre.max;
      const eccFirst = (this.home === 'hi') === (R.ecc === 'down');
      Rr.ecc = eccFirst ? Rr.d1 : Rr.d2; Rr.conc = eccFirst ? Rr.d2 : Rr.d1;
      for (const ch of R.checks) {
        if (!ch.r || c.errs.has(ch.id) || (ch.view && !viewOk(ch.view, c.pk.view))) continue;
        if (ch.r(Rr)) { c.errs.add(ch.id); out.push({type:'err', id:ch.id, j:ch.j, late:true}); }
      }
      if (R.ecc && Rr.ecc < (R.minEcc ?? .4) && !c.errs.has('tempo')) { c.errs.add('tempo'); out.push({type:'err', id:'tempo', late:true}); }
      this.reps++; const ok = c.errs.size === 0; if (ok) this.clean++;
      c.errs.forEach(id => this.errs[id] = (this.errs[id] || 0) + 1);
      out.push({type:'rep', ok, errs:[...c.errs], n:this.reps});
    }
    return out;
  }
}
const viewOk = (want, got) => want === got || got === 'oblique';

/* ---------- boxing: stance, guard and punches ---------- */
const BOX = {
  leadGuard:1.0,   // lead fist to nose, in shoulder widths: in guard if closer
  rearGuard:.75,   // rear fist to nose
  start:.45,       // fist leaves its guard spot by this many shoulder widths: a punch starts
  back:.3,         // fist is back within this distance of its guard spot: returned
  speed:1.1,       // m/s wrist speed that starts a punch
  straightExt:.84, // arm extension (shoulder-wrist / arm length) for a straight punch
  minFrames:3,     // a punch lasts at least this many frames (free shadow boxing; 2 in drills)
  extGain:.15,     // or starts when the arm straightens by this much from its guard shape
  returnMax:.7,    // seconds from peak back to guard
  elbowFlare:.5,   // elbow out to the side, shoulder widths, during a straight punch
  chinUp:.12,      // nose above the ear line, shoulder widths
  feetMin:.8, feetMax:2.2, // ankle distance, shoulder widths
  comboGap:1.1,    // seconds without punches that close a combination
  hipTurn:12, shTurn:20, // cross: the hips (or shoulders) must turn at least this many degrees
  hookTurn:12,     // hook: shoulders turn at least this many degrees
};
const lerp3 = (a, b, t) => ({x:a.x + (b.x - a.x) * t, y:a.y + (b.y - a.y) * t, z:(a.z || 0) + ((b.z || 0) - (a.z || 0)) * t});
function guessType(a, up, c) {
  if (up > .6 && a.ext < .93) return 'upper';
  if (a.ext >= c.straightExt && a.ea >= 115) return 'straight';
  if (up > .35 && a.elH > .1) return 'upper';
  if (Math.abs(a.elH) < .35 && a.ea > 55 && a.ea < 125) return 'hook';
  return a.ext >= c.straightExt - .04 ? 'straight' : '?';
}
const yaw = (a, b) => Math.atan2(b.z - a.z, b.x - a.x) * DEG;
const dyaw = (a, b) => { let d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

class BoxCoach {
  constructor(rule, opts = {}) {
    this.rule = rule; this.lead = opts.lefty ? 'R' : 'L'; this.rear = this.lead === 'L' ? 'R' : 'L';
    this.buf = []; this.act = {L:null, R:null}; this.prevW = null; this.punches = []; this.group = [];
    this.reps = 0; this.clean = 0; this.errs = {}; this.run = {}; this.lastPunchT = -9; this.rest = {L:null, R:null}; this.restExt = {L:null, R:null};
    this.cfg = Object.assign({}, BOX, rule.cfg || {});
  }
  guardThr(s) { return s === this.lead ? this.cfg.leadGuard : this.cfg.rearGuard; }
  armState(F, s) {
    const w = F.w, sw = F.sw3;
    const wr = F.wp('wr', s), sh = F.wp('sh', s), el = F.wp('el', s), nose = w[NOSE];
    const armLen = dist(sh, el) + dist(el, wr) || 1;
    // outward unit vector along the shoulder axis for this side
    const ax = sub(F.wp('sh', s), F.wp('sh', s === 'L' ? 'R' : 'L')); const al = len(ax) || 1;
    return {d:dist(wr, nose) / sw, ext:dist(sh, wr) / armLen, ea:ang(sh, el, wr), elOut:dot(sub(el, sh), ax) / al / sw,
      elH:(el.y - sh.y) / sw, wrH:(wr.y - nose.y) / sw, wr, el, sh};
  }
  push(F) {
    const out = [], c = this.cfg; if (!F.w) return out;
    const need = ['L.sh', 'R.sh', 'L.wr', 'R.wr', 'L.el', 'R.el'];
    if (need.some(n => F.vis(n) < .5)) { out.push({type:'hidden'}); return out; }
    const st = {L:this.armState(F, 'L'), R:this.armState(F, 'R')};
    const fr = {F, st, hipYaw:yaw(F.w[23], F.w[24]), shYaw:yaw(F.w[11], F.w[12]), hipY:(F.p[23].y + F.p[24].y) / 2 / F.torso2};
    this.buf.push(fr); if (this.buf.length > 40) this.buf.shift();
    const prev = this.buf[this.buf.length - 2];
    for (const s of ['L', 'R']) {
      const a = st[s], A = this.act[s];
      const v = prev ? dist(a.wr, prev.st[s].wr) / Math.max(.008, F.t - prev.F.t) : 0;
      // rest position of each fist: where it sits in guard while still
      if (!A && v < .5 && a.ext < .8) { this.rest[s] = this.rest[s] ? lerp3(this.rest[s], a.wr, .2) : {...a.wr}; this.restExt[s] = this.restExt[s] == null ? a.ext : this.restExt[s] + .2 * (a.ext - this.restExt[s]); }
      const rp = this.rest[s] || a.wr, mv = sub(a.wr, rp), disp = len(mv) / F.sw3;
      a.disp = disp;
      if (!A) {
        // a punch: the fist leaves its guard spot fast, and not mostly downward (that is a dropped hand)
        const gain = a.ext - (this.restExt[s] ?? a.ext);
        if (this.rest[s] && F.t > (this.quietUntil || 0) && (disp > c.start || gain > c.extGain) && v > c.speed * .8 && mv.y < .6 * len(mv) && F.t - this.lastPunchT > .12) {
          const back = this.buf.slice(-10).reverse().find(b => (b.st[s].disp ?? 0) < .15) || this.buf[Math.max(0, this.buf.length - 10)];
          this.act[s] = {s, start:back, frames:[fr], t0:F.t, otherOut:0, maxElOut:a.elOut, rest:rp};
        }
      } else {
        A.frames.push(fr);
        const o = s === 'L' ? 'R' : 'L';
        if (st[o].d > this.guardThr(o) + .1) A.otherOut++;
        const back = (disp < c.back && a.ext - (this.restExt[s] ?? 0) < c.extGain * .5) || a.d <= this.guardThr(s) - .1;
        if (back || F.t - A.t0 > 1.6) { const cand = this.finish(A, back ? F.t : null); if (cand) out.push(...this.addCand(cand)); this.act[s] = null; this.lastPunchT = F.t; }
      }
    }
    out.push(...this.flushCand(F.t));
    // stance checks when no punch is in the air
    if (!this.act.L && !this.act.R && F.t - this.lastPunchT > .45) out.push(...this.stance(F, st));
    // close a combination
    if (this.group.length && !this.pend && !this.act.L && !this.act.R && F.t - this.lastPunchT > this.cfg.comboGap) out.push(...this.closeGroup());
    return out;
  }
  stance(F, st) {
    const out = [], c = this.cfg, w = F.w;
    const tests = {
      guardLead:[st[this.lead].d > c.leadGuard + .1, [this.lead + '.wr', this.lead + '.el']],
      guardRear:[st[this.rear].d > c.rearGuard + .1, [this.rear + '.wr', this.rear + '.el']],
      elbows:[st.L.elOut > .45 || st.R.elOut > .45, ['L.el', 'R.el']],
      chin:[((F.p[7].y + F.p[8].y) / 2 - F.p[0].y) / (F.sw2 || 1) > c.chinUp && F.vis(7) > .5 && F.vis(8) > .5, ['nose']],
    };
    if (F.vis('L.an') > .5 && F.vis('R.an') > .5) {
      const fw = dist(w[27], w[28]) / F.sw3;
      tests.feetNarrow = [fw < c.feetMin, ['L.an', 'R.an']];
      tests.feetWide = [fw > c.feetMax, ['L.an', 'R.an']];
    }
    for (const [id, [bad, j]] of Object.entries(tests)) {
      this.run[id] = bad ? (this.run[id] || 0) + 1 : 0;
      if (this.run[id] === 10) { this.errs[id] = (this.errs[id] || 0) + 1; out.push({type:'err', id, j}); }
    }
    out.push({type:'stance', ok:Object.keys(tests).every(id => !this.run[id])});
    return out;
  }
  finish(A, tBack) {
    // peak: the first frame where the fist is (almost) at its farthest point
    const maxD = Math.max(...A.frames.map(f => f.st[A.s].disp));
    A.peak = A.frames.find(f => f.st[A.s].disp >= maxD - .06);
    for (const f of A.frames) { if (f.F.t > A.peak.F.t) break; A.maxElOut = Math.max(A.maxElOut, f.st[A.s].elOut); }
    const s = A.s, P = A.peak, S = A.start, a = P.st[s], a0 = S.st[s], sw = P.F.sw3, c = this.cfg, errs = [];
    const lead = s === this.lead;
    // the most the hips and shoulders turned during the punch, compared with the start
    const turnSh = Math.max(...A.frames.map(f => dyaw(f.shYaw, S.shYaw))), turnHip = Math.max(...A.frames.map(f => dyaw(f.hipYaw, S.hipYaw)));
    const up = (a0.wr.y - a.wr.y) / sw;
    if (A.frames.length < (this.rule.combo ? 2 : c.minFrames)) return null;   // a twitch of the tracker, not a punch
    // which punch: in a drill we know what is asked (the n-th punch of the combination), so the camera only
    // has to confirm the hand. Telling a hook from a straight from one camera is unreliable (beta), so the
    // guess from the arm shape is used only in free shadow boxing.
    const want = this.rule.combo, wantK = want ? want[Math.min(this.group.length, want.length - 1)] : 0;
    let type = guessType(a, up, c), kind;
    if (wantK && ((wantK % 2 === 1) === lead)) { kind = wantK; type = ['straight', 'hook', 'upper'][(wantK - 1) >> 1]; }
    else {
      if (type === '?') { if (!wantK) return null; type = 'straight'; }   // unclear shape: not counted in free boxing
      kind = {straight:1, hook:3, upper:5}[type] + (lead ? 0 : 1);
      if (wantK) {
        // the other hand moved: in a one-punch drill that is usually the guard hand adjusting; only a clear
        // straight punch with the wrong hand is reported (and not counted)
        if (want.length === 1 && a.ext < c.straightExt + .04) return null;
        errs.push({id:'hand', j:[s + '.wr', s + '.el']});
      }
    }
    const J = n => [s + '.' + n];
    if (A.otherOut > Math.max(2, A.frames.length * .25)) { const o = s === 'L' ? 'R' : 'L'; errs.push({id:'guardOther', j:[o + '.wr', o + '.el']}); }
    if (!tBack || tBack - P.F.t > c.returnMax) errs.push({id:'return', j:J('wr')});
    if (type === 'straight' && A.maxElOut > c.elbowFlare) errs.push({id:'elbowFlare', j:J('el')});
    if (kind === 2 && turnHip < c.hipTurn && turnSh < c.shTurn) errs.push({id:'hipTurn', j:[this.rear + '.hip', this.rear + '.sh']});
    if (type === 'hook') {
      if (Math.abs(a.elH) > .35) errs.push({id:'hookElbow', j:J('el')});
      if (a.ea < 60 || a.ea > 130) errs.push({id:'hookAngle', j:J('el')});
      if (turnSh < c.hookTurn) errs.push({id:'bodyTurn', j:['L.sh', 'R.sh', 'L.hip', 'R.hip']});
    }
    if (type === 'upper') {
      if (a.wrH < -.35) errs.push({id:'upperHigh', j:J('wr')});
      const win = this.buf.filter(b => b.F.t >= S.F.t - .5 && b.F.t <= P.F.t);
      const ys = win.map(b => b.hipY);
      if (ys.length > 3 && Math.max(...ys) - Math.min(...ys) < .035) errs.push({id:'legs', j:['L.kn', 'R.kn']});
    }
    const p = {type:'punch', kind, s, errs:errs.map(e => e.id), j:errs.flatMap(e => e.j), t:P.F.t};
    const score = maxD + 2 * Math.max(0, a.ext - (this.restExt[s] ?? a.ext));
    return {p, errs, score, t0:A.t0, tEnd:tBack ?? P.F.t};
  }
  // both fists often move at once (the guard hand shifts while the other punches): of punches that overlap
  // in time only the bigger one counts
  addCand(c) {
    const out = [];
    const P = this.pend, want = this.rule.combo;
    if (P && c.t0 < P.tEnd + .1) {
      // both fists moved at once. In a drill we know which hand should punch next; otherwise the bigger move wins
      const i = this.group.length, side = k => k ? (k % 2 === 1 ? this.lead : this.rear) : null;
      const w0 = want && side(want[Math.min(i, want.length - 1)]), w1 = want && want.length > 1 && i + 1 < want.length ? side(want[i + 1]) : null;
      if (want) {
        if (P.p.s === w0 && c.p.s === w1) { out.push(...this.emit(P)); this.pend = c; }
        else if (c.p.s === w0 && P.p.s !== w0) this.pend = c;
        else if (P.p.s !== w0 && c.score > P.score) this.pend = c;
      } else if (Math.min(c.score, P.score) >= .6 * Math.max(c.score, P.score)) { out.push(...this.emit(P)); this.pend = c; }
      else if (c.score > P.score) this.pend = c;
    }
    else { if (P) out.push(...this.emit(P)); this.pend = c; }
    return out;
  }
  flushCand(t) {
    if (!this.pend || this.act.L || this.act.R || t - this.pend.tEnd < .2) return [];
    const c = this.pend; this.pend = null; return this.emit(c);
  }
  emit({p, errs}) {
    const want = this.rule.combo;
    // the n-th punch of a combination: re-check the hand now that the group position is final
    if (want && want.length > 1) {
      const wk = want[Math.min(this.group.length, want.length - 1)], lead = p.s === this.lead;
      if ((wk % 2 === 1) === lead) { p.kind = wk; errs = errs.filter(e => e.id !== 'hand'); }
      else if (!errs.some(e => e.id === 'hand')) errs.push({id:'hand', j:[p.s + '.wr', p.s + '.el']});
      p.errs = errs.map(e => e.id); p.j = errs.flatMap(e => e.j);
    }
    errs.forEach(e => this.errs[e.id] = (this.errs[e.id] || 0) + 1);
    this.punches.push(p); this.group.push(p);
    const out = [p];
    if (errs.length) out.push({type:'err', id:errs[0].id, j:errs[0].j});
    if (want && want.length > 1 && this.group.length === want.length) { out.push(...this.closeGroup()); this.quietUntil = p.t + .5; }
    if (want && want.length === 1) {   // single punch drill: every punch is a rep
      this.group = [];
      if (p.errs.includes('hand')) return out;
      this.reps++; const ok = !errs.length; if (ok) this.clean++; out.push({type:'rep', ok, errs:p.errs, n:this.reps});
    }
    return out;
  }
  closeGroup() {
    const g = this.group; this.group = []; const want = this.rule.combo;
    if (want && want.length > 1 && g.length === 1) return [];   // one stray movement, not an attempt at the combination
    if (!want || want.length === 1) {
      if (!want) { this.reps += g.length; const okN = g.filter(p => !p.errs.length).length; this.clean += okN; return [{type:'rep', ok:okN === g.length, errs:[...new Set(g.flatMap(p => p.errs))], n:this.reps}]; }
      return [];
    }
    const got = g.map(p => p.kind);
    // the combination must have the same number of punches with the right hands in the right order
    const sideOk = got.length === want.length && got.every((k, i) => (k % 2) === (want[i] % 2));
    if (!sideOk) { this.errs.combo = (this.errs.combo || 0) + 1; return [{type:'err', id:'combo', got, want}]; }
    this.reps++; const errs = [...new Set(g.flatMap(p => p.errs))]; const ok = !errs.length; if (ok) this.clean++;
    return [{type:'rep', ok, errs, n:this.reps, seq:got}];
  }
}

/* ---------- session wrapper used by the camera screen ---------- */
class PoseSession {
  constructor(rule, opts = {}) {
    this.rule = rule; this.sm = new Smoother(opts.alpha ?? .55); this.side = null;
    this.coach = rule.kind === 'box' ? new BoxCoach(rule, opts) : new RepCoach(rule);
  }
  // lm: image landmarks (0..1), wl: world landmarks, t: seconds, W/H: frame size in pixels
  push(lm, wl, t, W, H) {
    const [p0, w] = this.sm.push(lm, wl);
    const p = p0.map(q => ({x:q.x * W, y:q.y * H, z:q.z, visibility:q.visibility}));
    if (this.rule.armAuto) this.side = this.workingArm(p, w);
    else if (this.rule.side) this.side = this.rule.side;
    else if (this.rule.metric) this.side = this.movingSide(p, w, t);
    else this.side = pickSide(p, this.side);
    const F = new Frame(p, w, t, this.side);
    this.F = F;
    return this.coach.push(F);
  }
  // the side whose counting joint moves more is the one the camera sees well (the far side is often hidden)
  movingSide(p, w, t) {
    const h = this.sideHist = this.sideHist || {L:[], R:[]};
    for (const s of ['L', 'R']) {
      const F = new Frame(p, w, t, s);
      if ((this.rule.need || []).some(n => F.vis(n) < .5)) continue;   // that side is hidden now
      const m = this.rule.metric(F); if (m != null && !isNaN(m)) { h[s].push(m); if (h[s].length > 90) h[s].shift(); }
    }
    const rng = a => a.length ? Math.max(...a) - Math.min(...a) : 0, l = rng(h.L), r = rng(h.R);
    if (l < 15 && r < 15) return pickSide(p, this.side);
    if (!h.L.length || !h.R.length) return h.L.length ? 'L' : 'R';
    if (!this.side) return l >= r ? 'L' : 'R';
    if (this.side === 'L' && r > l + 10) return 'R';
    if (this.side === 'R' && l > r + 10) return 'L';
    return this.side;
  }
  // one-arm exercises: the working arm is the one whose elbow moves more
  workingArm(p, w) {
    const src = w || p, h = this.armHist = this.armHist || {L:[], R:[]};
    for (const s of ['L', 'R']) { const S = SIDE[s]; h[s].push(ang(src[S.sh], src[S.el], src[S.wr])); if (h[s].length > 60) h[s].shift(); }
    const rng = a => Math.max(...a) - Math.min(...a), l = rng(h.L), r = rng(h.R);
    if (!this.side) return l >= r ? 'L' : 'R';
    if (this.side === 'L' && r > l + 15) return 'R';
    if (this.side === 'R' && l > r + 15) return 'L';
    return this.side;
  }
  get reps() { return this.coach.reps; }
  get clean() { return this.coach.clean; }
  get errs() { return this.coach.errs; }
  joints(names) { return (names || []).map(n => this.F ? this.F.i(n) : null).filter(k => k != null); }
}

G.PoseEngine = {Frame, RepCoach, BoxCoach, PoseSession, Smoother, ang, vang, dist, sub, mid, SIDE, BOX};
if (typeof module !== 'undefined') module.exports = G.PoseEngine;
})(typeof window !== 'undefined' ? window : globalThis);
