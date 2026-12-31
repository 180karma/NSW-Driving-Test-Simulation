// In-page scripted driver for the Road Trip, used by tests/trip.js. window.__trip(opts) drives a stretch and returns the marks.
// The driver follows each event's `hold` and `vmax`; opts switch single good habits off so a test can check what the examiner notices.
window.__trip = async function (o = {}) {
  const sim = __sim, P = sim.P, K = sim.KEYS, R = ROUTE, M = R.M, S = () => sim.S, HL = 2.1;
  const opt = Object.assign({ mode: 'practice', from: null, to: null, over: 0, ignore: [], noLook: [], noInd: [], bikeL: 2.35, overtake: true, lane: null, curveFast: false, policeFast: false, tail: 0, wrong: null, swerve: false, maxT: 1500, v0: 0, pullL: -0.72 }, o);
  window.__manual = true; window.__auto = true; sim.GAME.begin(opt.mode, 'trip');
  const T = () => sim.TRIP.T, ev = k => (T().ev[k] && T().ev[k].on ? T().ev[k] : {});
  if (opt.from !== null) { S().zones = [newZone(opt.from)]; sim.TRIP.jump(sim.TRIP.Z[opt.from].from + 2); P.vx = opt.v0 / 3.6; if (opt.from === 0) S().phase = 'start'; }
  const look = k => { if (!opt.noLook.includes(T().tag)) S().look[k] = S().t; }, ind = d => { if (d && opt.noInd.includes(T().tag)) return; if (S().ind !== d) { S().ind = d; S().indSince = S().t; } };
  let maxKmh = 0, l0 = 0, trace = [], n = 0; const dt = 1 / 30, t0 = S().t, zt = {};
  const end = opt.toS ? opt.toS : opt.to !== null ? sim.TRIP.Z[opt.to].from : 1e9;
  for (let i = 0; i < opt.maxT * 30 && !S().done && T().s < end; i++) {
    if (S().paused) sim.HUD.closeHint();
    const t = T(), s = t.s, e = ev;
    zt[S().zones[S().zones.length - 1].i + 1] = +S().t.toFixed(0);
    let lt = R.lane(s + 4 + P.vx * 0.35), vt = Math.min(R.limit(s), R.limit(s + 1.5 + P.vx * 0.5 + Math.max(0, P.vx * P.vx - (R.limit(s + 90) / 3.6) ** 2) / 3.6)) / 3.6 - 0.5 + opt.over / 3.6;
    // look ahead for the lowest speed needed soon
    for (let d = 5; d < 140; d += 5) { const L = R.limit(s + d) / 3.6 - 0.5 + opt.over / 3.6; vt = Math.min(vt, Math.sqrt(L * L + 2 * 1.7 * Math.max(0, d - 4))); }
    const near = (p, v, a = 1.7) => { if (s < p) vt = Math.min(vt, Math.sqrt(v * v + 2 * a * Math.max(0, p - s))); };
    if (!opt.curveFast) near(M.bend0 - 5, 14.5); if (s > M.bend0 - 6 && s < M.bend1) vt = Math.min(vt, opt.curveFast ? 21 : 14.5);
    if (!opt.policeFast) near(M.police - 24, 10.4);
    near(M.round - 8, 6.5); near(M.tee - 4, 5); near(M.lights2 - 1, 6); near(M.leftturn - 2, 4.3); near(M.bridge0 - 30, 9); near(R.RW[0] - 25, 10);
    if (t.vmax < 1e6 && !(opt.policeFast && e('police').vmax) && !(opt.curveFast && e('bend').vmax)) vt = Math.min(vt, t.vmax);
    if (s > M.tee - 1 && s < M.tee + 18) vt = Math.min(vt, 5.5);
    // stop where the situation asks for it
    let hold = Infinity; for (const k in t.ev) { const q = t.ev[k]; if (q.on && q.hold != null && !opt.ignore.includes(k)) hold = Math.min(hold, q.hold); }
    if (hold < Infinity) { const d = hold - 0.7 - t.sf; vt = d < 0.15 ? 0 : Math.min(vt, Math.sqrt(2 * (['roo', 'ball', 'reverse'].some(k => e(k).go && e(k).hold) ? 5 : 2.4) * d)); }
    // keep 3.4 s behind anything in our lane
    if (t.lead && t.gap < 200 && !(t.lead.kind === 'bike') && !opt.ignore.includes('lead')) { const want = opt.tail || 3.6; vt = Math.min(vt, Math.max(0, t.lead.v + (t.gap - 4 - t.lead.v * want) * 0.25)); if (t.gap < 5) vt = 0; }
    T().tag = 'other';
    // moving off
    if (S().phase === 'start') { t.tag = 'moveoff'; ind(1); if ((opt.noInd.includes('moveoff') ? S().t > 1 : S().t - S().indSince > 5.2 && S().ind === 1)) { look('4'); look('5'); } else vt = 0; }
    else if (s < 85) ind(0);
    if (s < 45) lt = -0.75 * Math.max(0, 1 - Math.max(0, s - 12) / 28);
    if (n++ % 60 === 0) { t.tag = 'scan'; look('3'); }
    if (s > M.lights1 - 40 && s < M.lights1) { t.tag = 'lights1'; look('5'); look('1'); }
    if (s > M.round - 30 && s < M.round + 5) { t.tag = 'round'; look('5'); }
    if (s > M.round + 18 && s < M.round + 45) { ind(-1); } else if (s > M.round + 45 && s < M.round + 100) ind(0);
    if (s > M.tee - 55 && s < M.tee + 10) { t.tag = 'tee'; ind(1); look('5'); look('1'); } else if (s > M.tee + 40 && s < M.tee + 90) ind(0);
    const b = e('bike');
    if (b.go && !b.off) {
      const d = b.a.s - s; t.tag = 'bike'; const onc = t.amb.filter(a => a.vis && a.s > s && a.s - s < 260), clear = !onc.length;
      if (b.pass || (clear && d < 34 && d > 0 && b.a.s < M.bend0 - 130)) { if (!b.pass) { b.pass = S().t; ind(1); } look('4'); look('5'); if (S().t - b.pass > 1.6 && d > -10) lt = opt.bikeL; if (d <= -10) ind(0); vt = Math.min(vt, d > 6 && S().t - b.pass < 2.6 ? 8 : 15); }
      else if (d > 0) vt = Math.min(vt, Math.max(4.5, 5.6 + (d - 22) * 0.3));
    }
    if (b.off && s < M.bend0) ind(0);
    const q = e('ot');
    if (q.go && q.a && opt.overtake) {
      const d = q.a.s - s; t.tag = 'ot';
      if (s > M.ot0 - 40 && s < M.ot1 - 250 && d < 75 && d > 0 && !q.pass) { q.pass = S().t; }
      if (q.pass && !q.back) { if (d < -26) { q.back = S().t; } else { lt = s > M.ot0 ? 0 : lt; vt = Math.min(R.limit(s) / 3.6 - 0.4, 24.7); if (q.lane !== 1 || d > 0) { if (S().t - q.pass < 7) ind(1); look('4'); look('5'); if (S().t - q.pass > 7) ind(0); } } }
      if (q.back) { look('1'); look('2'); if (S().t - q.back < 5) ind(-1); else ind(0); if (S().t - q.back < 1.6) lt = 0; }
      if (opt.lane === 'right' && s > M.ot0 && s < M.ot1 - 100) lt = 0;
      if (q.pass && !q.back && t.lead === q.a) vt = Math.max(vt, q.a.v + 1);
    }
    if (s > M.rail - 40 && s < M.rail) { t.tag = 'rail'; look('5'); look('1'); }
    if (s > M.lights2 - 60 && s < M.lights2 + 12) { t.tag = 'lights2'; ind(1); look('4'); } else if (s > M.lights2 + 20 && s < M.leftturn - 80) ind(0);
    if (s > M.leftturn - 60 && s < M.leftturn + 14) { t.tag = 'leftturn'; ind(-1); look('2'); look('1'); } else if (s > M.leftturn + 18 && s < M.pull0 - 40) ind(0);
    if (s > M.pull0 - 30) { t.tag = 'pull'; ind(-1); look('2'); look('1'); near(M.pull0 + 70, 0, 1.4); if (s > M.pull0 + 68) vt = 0; if (s > M.pull0 + 10) lt = opt.pullL; }
    if (opt.wrong && s > R.junction(opt.wrong).line - 25 && !t.wentWrong) { if (t.wrong) t.wentWrong = true; }
    if (opt.swerve && e('roo').go) { lt = 2.2; vt = 15; }
    // aim point on the wanted line
    l0 += Math.max(-1.9 * dt * Math.max(1, P.vx / 9), Math.min(1.9 * dt * Math.max(1, P.vx / 9), lt - l0));
    const la = 4 + P.vx * 0.42; let a;
    if (opt.wrong && !t.wentWrong && s > R.junction(opt.wrong).line - 6) { const j = R.junction(opt.wrong), f = R.fwd(j.psi), r = R.rgt(j.psi), u = R.local(j, P.x, P.z, j.psi)[0] + 9; a = { x: j.cx + f[0] * u - r[0] * R.LANE, z: j.cz + f[1] * u - r[1] * R.LANE }; vt = Math.max(vt, 6); }
    else a = R.at(Math.min(R.len, s + la), l0);
    const fx = -Math.sin(P.psi), fz = -Math.cos(P.psi), dx = a.x - P.x, dz = a.z - P.z, ld = Math.hypot(dx, dz), al = Math.atan2(-(fx * dz - fz * dx), fx * dx + fz * dz);
    P.autoDelta = Math.max(-0.56, Math.min(0.56, Math.atan(2 * 2.6 * Math.sin(al) / Math.max(ld, 3)) * (1 + 0.00175 * P.vx * P.vx)));
    K.w = P.vx < vt - 0.25; K.s = vt === 0 ? true : P.vx > vt + (vt < 7 ? 0.35 : 0.7); if (K.s) K.w = false;
    K.shift = K.w && t.tag === 'ot' && !!ev('ot').pass && (!ev('ot').back || opt.lane === 'right');   // full throttle to overtake
    sim.step(dt); maxKmh = Math.max(maxKmh, P.vx * 3.6);
    if (opt.trace && i % 15 === 0) trace.push([+S().t.toFixed(1), +T().s.toFixed(0), +T().l.toFixed(2), +(P.vx * 3.6).toFixed(0), +vt.toFixed(1), T().hold === Infinity ? '-' : +T().hold.toFixed(0), T().lead ? T().lead.kind + T().gap.toFixed(0) : '']);
    if (i % 300 === 0) await new Promise(r => setTimeout(r, 0));
  }
  K.w = K.s = false; const s = S(), lost = [];
  for (const z of s.zones) { for (const a of ['S', 'P', 'D', 'C']) if (!z.box[a]) lost.push(`${z.i + 1}${a}`); if (z.box.H && !z.box.R) lost.push(`${z.i + 1}R`); }
  return { done: s.done, title: document.querySelector('#rTitle').textContent, s: +T().s.toFixed(0), l: +T().l.toFixed(2), t: +(s.t - t0).toFixed(0), fails: s.fails, failItems: s.failItems.map(f => f.item), lost, why: s.zones.flatMap(z => Object.values(z.why).map(w => `${z.i + 1}: ${w}`)), errors: s.checks.filter(c => !c.ok).map(c => c.label), checks: s.checks.length, haz: s.zones.filter(z => z.box.H).map(z => z.i + 1), zones: s.zones.length, score: s.result ? s.result.pct : null, wrong: T().wrong, maxKmh: +maxKmh.toFixed(0), zt, trace };
};
