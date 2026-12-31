// Road Trip: 25 zones of NSW traffic situations, the road users in them and how each one is marked.
// Places are (s, l) on ROUTE: metres along the driving line and metres to its right.
// Each event exposes `hold` (where the car's front should be waiting right now, or null) and `vmax` (m/s it calls for).
'use strict';
const TRIP = (() => {
  const R = ROUTE, M = R.M, L = R.LANE, OPP = 2 * L;             // OPP: centre of the oncoming lane
  const HL = 2.15, HWD = 0.9;                                     // the player's half length and half width
  let T = null, seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const kmhOf = v => v * 3.6;

  // ---------- road users ----------
  const SIZE = { car: [2.15, 0.9], bus: [6, 1.25], truck: [8, 1.25], caravan: [5.4, 1.1], bike: [0.9, 0.3], ped: [0.25, 0.25], kid: [0.25, 0.25], roo: [0.5, 0.3], ball: [0.15, 0.15], police: [2.3, 0.92], train: [48, 1.5], super: [0.3, 0.3], control: [0.3, 0.3], officer: [0.3, 0.3] };
  function mk(kind, n, o = {}) {
    const a = Object.assign({ kind, n, x: 0, z: 0, psi: 0, v: 0, s: null, l: 0, vis: true, solid: true, hl: SIZE[kind][0], hw: SIZE[kind][1], g: TRIPW.node(kind, n) }, o);
    T.acts.push(a); return a;
  }
  const hide = a => { a.vis = false; };
  function put(a, s, l, back) { const p = R.at(s, l); a.s = s; a.l = l; a.x = p.x; a.z = p.z; a.psi = p.psi + (back ? Math.PI : 0); a.back = !!back; }
  const accel = (a, vt, dt, up = 2, down = 5) => { a.v += clamp(vt - a.v, -down * dt, up * dt); if (a.v < 0) a.v = 0; };
  // clear distance from a road user to the player along its own heading, if the player is in its way
  function blocked(a, far, half = 1.9) {
    if (!a.vis) return Infinity;
    const f = R.fwd(a.psi), r = R.rgt(a.psi), dx = P.x - a.x, dz = P.z - a.z, u = dx * f[0] + dz * f[1], v = Math.abs(dx * r[0] + dz * r[1]);
    return u > 0 && u < far + a.hl + HL && v < half ? Math.max(0, u - a.hl - HL) : Infinity;
  }
  const kind = (a, vt) => { const g = blocked(a, 40); return g < 40 ? Math.min(vt, Math.sqrt(2 * 4 * Math.max(0, g - 3))) : vt; };   // brake for the player
  function hits(a) {
    const near = Math.hypot(P.x - a.x, P.z - a.z); if (near > a.hl + 4) return false;
    const inside = (px, pz, ox, oz, psi, hl, hw) => { const f = R.fwd(psi), r = R.rgt(psi), dx = px - ox, dz = pz - oz; return Math.abs(dx * f[0] + dz * f[1]) < hl && Math.abs(dx * r[0] + dz * r[1]) < hw; };
    const cs = (ox, oz, psi, hl, hw) => { const f = R.fwd(psi), r = R.rgt(psi); return [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 0], [0, 1], [0, -1]].map(([p, q]) => [ox + f[0] * hl * p + r[0] * hw * q, oz + f[1] * hl * p + r[1] * hw * q]); };
    return cs(P.x, P.z, P.psi, HL, HWD).some(c => inside(c[0], c[1], a.x, a.z, a.psi, a.hl, a.hw)) || cs(a.x, a.z, a.psi, a.hl, a.hw).some(c => inside(c[0], c[1], P.x, P.z, P.psi, HL, HWD));
  }
  // walk or hop to a point; true once there
  function walk(a, tx, tz, v, dt) {
    const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz); a.v = v;
    if (d <= v * dt) { a.x = tx; a.z = tz; a.v = 0; return true; }
    a.x += dx / d * v * dt; a.z += dz / d * v * dt; a.psi = Math.atan2(-dx, -dz); return false;
  }
  // a left turn off the driving line into a side road: `from` is the s where the turn starts, r its radius
  function turnOff(a, j, r, back) {
    const u = a.s - (a.turnS), f = R.fwd(j.psi), q = R.rgt(j.psi), bx = j.cx - f[0] * (r + L) - q[0] * L, bz = j.cz - f[1] * (r + L) - q[1] * L, arc = r * Math.PI / 2;
    const th = clamp(u, 0, arc) / r, cx = bx - q[0] * r, cz = bz - q[1] * r;
    a.x = cx + q[0] * r * Math.cos(th) + f[0] * r * Math.sin(th); a.z = cz + q[1] * r * Math.cos(th) + f[1] * r * Math.sin(th); a.psi = j.psi + th;
    if (u > arc) { const d = R.fwd(a.psi); a.x += d[0] * (u - arc); a.z += d[1] * (u - arc); }
    return u > arc + 70;
  }

  // ---------- marking helpers ----------
  const did = k => T.did[k] || (T.did[k] = 1, false);
  const chk = (sort, label, ok, why) => { if (!did('c' + label)) check(sort, label, ok, why); };
  const flunk = (label, item, ends) => { if (!did('f' + label)) fail(label, item, ends); };
  const say = (k, t) => { if (!did('s' + k)) HUD.say(t); };
  const tta = (d, v) => d < -3 ? Infinity : Math.max(0, d) / Math.max(v, 1);
  const lookBoth = sec => looked(['4', '5'], sec) && looked(['1', '2'], sec);
  // remembers whether the car came to a full stop within reach of a line, and reports the moment the front crosses it
  function lineWatch(e, line) {
    const d = line - T.sf;
    if (d > -0.4 && d < 12 && Math.abs(P.vx) < 0.15) { e.stopped = true; e.stopGap = Math.max(0, d); e.stopT = (e.stopT || 0) + T.dt; }
    if (d > 0) e.before = true;
    if (e.before && !e.crossed && d <= 0) { e.crossed = true; return true; }
    return false;
  }
  const stopMark = e => { if (e.stopped && e.stopGap > 2.5) lose('P', `Stopped ${e.stopGap.toFixed(1)} m short of the line.`); };
  const stopDist = () => P.vx * 1.1 + P.vx * P.vx / 5;            // a comfortable stop from here, with thinking time
  const giveWay = (gap, need, where, cause) => {
    if (gap < need[0]) { lose('D', 'Went without a safe gap.'); lose('R', `Did not give way ${where}.`); flunk(`Failed to give way ${where}`, 2, true); }
    else if (gap < need[1]) lose('D', `Accepted a gap of ${gap.toFixed(1)} s ${where} (${need[1]} s or more needed).`);
  };

  // ---------- cars on a cross road ----------
  // dir: heading of the traffic; times: seconds until each car reaches the junction centre
  const stream = (j, dir, times, v, n0) => times.map((t, i) => mk('car', n0 + i, { d: t * v, v, vt: v, dir, j }));
  function runStream(list, dt) {
    for (const a of list) {
      if (!a.vis) continue;
      const f = R.fwd(a.dir), r = R.rgt(a.dir);
      a.psi = a.dir; a.x = a.j.cx - f[0] * a.d - r[0] * L; a.z = a.j.cz - f[1] * a.d - r[1] * L;
      const g = blocked(a, 45, 1.7); accel(a, g < 45 ? Math.sqrt(8 * Math.max(0, g - 3)) : a.vt, dt, 2.5, 7);
      a.d -= a.v * dt; if (a.d < -260) hide(a);
    }
  }
  const streamGap = list => Math.min(Infinity, ...list.filter(a => a.vis).map(a => tta(a.d, a.v)));

  // ---------- the events ----------
  const E = {
    moveoff: { from: 0, to: 120, init(e) { e.hold = null; }, step(e) {
      if (S.phase === 'start') {
        if (P.vx > 0.6) {
          chk('signal', 'Indicated right for 5 s before moving off', indFor(1, 5), 'indicate right for at least 5 seconds before pulling out');
          chk('obs', 'Right mirror and blind spot before moving off', looked(['4'], 6) && looked(['5'], 6), 'check the right mirror (4) and over your right shoulder (5)');
          S.phase = 'road';
        }
      } else if (T.s > 85) chk('signal', 'Indicator cancelled after moving off', S.ind === 0, 'cancel the indicator once you are in the lane');
    } },

    zebra: { from: 100, to: 330, init(e) { e.a = mk('ped', 0); e.line = M.zebra - 3; e.l = -4.6; put(e.a, M.zebra, e.l); e.a.psi -= Math.PI / 2; }, step(e, dt) {
      if (T.sf > e.line - 56 && T.sf < e.line + 2) e.go = true;
      if (e.go && !e.done) { const p = R.at(M.zebra, 7.4); e.done = walk(e.a, p.x, p.z, 1.35, dt); e.l = R.locate(e.a.x, e.a.z, M.zebra).l; if (T.sf < e.line + 1) hazard(); }
      const on = e.go && !e.done && e.l > -3.2 && e.l < 3.6;
      e.hold = e.go && !e.done && e.l < 3.6 && T.sf < e.line + 0.5 ? e.line : null;
      if (lineWatch(e, e.line) && on) { lose('D', 'Drove onto the crossing with someone on it.'); lose('R', 'Did not give way to a pedestrian.'); flunk('Failed to give way at the pedestrian crossing', 2, true); }
    } },

    bus: { from: 230, to: 760, init(e) { e.a = mk('bus', 0); put(e.a, M.bus, -3.15); e.j = R.junction('lights1'); }, step(e, dt) {
      const a = e.a, rear = a.s - a.hl;
      if (!e.ind && T.sf > rear - 85) e.ind = S.t;
      TRIPW.blink(a.g, e.ind && !e.out ? 1 : a.turning ? -1 : 0, S.t);
      const sig = e.ind ? S.t - e.ind : 0;
      if (e.ind && !e.out && T.sf < rear + 1) hazard();
      if (!e.passed && !e.out && e.ind && T.sf > rear + 1) { e.passed = true; if (sig > 2.5) { lose('D', 'Passed a bus that was signalling to pull out.'); lose('R', 'Did not give way to the bus.'); flunk('Failed to give way to a bus pulling out', 2, true); } }
      // the bus goes after 5 s of signalling, once the car behind has left it room or has gone past
      const room = rear - T.sf;
      if (!e.out && sig > 5 && (e.passed ? T.s > a.s + 25 : P.vx < 0.4 || room > 14 && P.vx < 9 || room > 30)) e.out = S.t;
      e.hold = e.ind && !e.passed && (!e.out || a.s < M.bus + 24) ? rear - 9 : null;
      if (e.out && a.vis) {
        const g = T.s > a.s ? blocked(a, 40) : Infinity; accel(a, g < 40 ? Math.max(0, (g - 4) * 0.5) : a.s < M.bus + 25 ? 5 : 12.2, dt, 1.5, 5);
        a.s += a.v * dt; const k = clamp((a.s - M.bus) / 22, 0, 1), sm = k * k * (3 - 2 * k), l = -3.15 * (1 - sm);
        if (a.s > e.j.s - 14) { a.v = Math.min(a.v, 6); if (!a.turning) { a.turning = true; a.turnS = a.s; } if (turnOff(a, e.j, 12)) hide(a); }
        else { const s = a.s; put(a, s, l); a.psi -= Math.sin(k * Math.PI) * 0.16; if (a.s > e.j.s - 70) a.turning = false; }
        if (a.s > e.j.s - 70 && !a.turning) { TRIPW.blink(a.g, -1, S.t); accel(a, 6, dt, 1, 2.2); }
      }
    } },

    lights1: { from: 500, to: 860, init(e) { e.j = R.junction('lights1'); e.line = e.j.line; e.col = 'green'; e.x = [stream(e.j, e.j.psi + Math.PI / 2, [900, 903], 11, 1), stream(e.j, e.j.psi - Math.PI / 2, [901], 11, 3)].flat(); e.x.forEach(hide); }, step(e, dt) {
      const d = e.line - T.sf;
      if (e.col === 'green' && !e.t && d < Math.max(14, stopDist() + 3) && d > 0) { e.col = 'yellow'; e.t = S.t; e.could = true; }
      if (e.col === 'yellow' && S.t - e.t > 3.5) { e.col = 'red'; e.t = S.t; e.x.forEach((a, i) => { a.vis = true; a.v = a.vt; a.d = 11 * [3.5, 6, 5][i]; }); }
      if (e.col === 'red' && S.t - e.t > (e.stopped ? 10 : 14)) { e.col = 'green'; }
      runStream(e.x, dt); TRIPW.signal('lights1', 'main', e.col); TRIPW.signal('lights1', 'cross', e.col === 'red' && S.t - e.t > 1.5 && S.t - e.t < 8 ? 'green' : 'red');
      if (e.col !== 'green' && d > 0) hazard();
      e.hold = e.col !== 'green' && T.sf < e.line + 0.5 ? e.line : null;
      if (lineWatch(e, e.line)) {
        if (e.col === 'red') { lose('D', 'Drove through a red light.'); lose('R', 'Did not stop for the red light.'); flunk('Drove through a red light', 1, true); }
        else if (e.col === 'yellow') { lose('D', 'Went through a yellow light with room to stop.'); flunk('Did not stop for a yellow light when it was safe to', 1, false); }
        stopMark(e);
        chk('obs', 'Looked both ways through the traffic lights', lookBoth(12), 'even on green, look right (4 or 5) and left (1 or 2) before entering');
      }
    } },

    kids: { from: M.kids - 170, to: M.kids + 80, init(e) {
      e.line = M.kids - 3.5; e.k = [0, 1, 2].map(i => { const a = mk('kid', i); put(a, M.kids - 0.9 + i * 0.9, 7.2 + i * 0.8); a.psi += Math.PI / 2; return a; });
      e.sup = mk('super', 0); put(e.sup, M.kids - 1.8, -3.0); e.sup.psi += Math.PI;
    }, step(e, dt) {
      if (!e.go && T.sf > e.line - 58) e.go = S.t;
      if (e.go) {
        const mid = R.at(M.kids - 1.8, 1.85), home = R.at(M.kids - 1.8, -3.0), t = S.t - e.go;
        if (!e.clear) { TRIPW.paddle(e.sup.g, true); walk(e.sup, mid.x, mid.z, 1.6, dt); e.sup.psi = R.at(M.kids).psi + Math.PI; }
        else { TRIPW.paddle(e.sup.g, false); e.home = walk(e.sup, home.x, home.z, 1.6, dt); }
        if (t > 2) { let all = true; e.k.forEach((a, i) => { const p = R.at(M.kids - 0.9 + i * 0.9, -4.6 - i * 0.7); if (!walk(a, p.x, p.z, 1.45, dt)) all = false; }); if (all) e.clear = true; }
        if (T.sf < e.line + 0.5) hazard();
      }
      const on = e.go && !e.home; e.hold = on && T.sf < e.line + 0.5 ? e.line : null;
      if (lineWatch(e, e.line)) {
        if (on) { lose('D', 'Drove onto the children\'s crossing while it was in use.'); lose('R', 'Did not wait for the children to clear the crossing.'); flunk('Failed to stop at the children\'s crossing', 2, true); }
        else stopMark(e);
      }
    } },

    round: { from: M.round - 160, to: M.round + 170, init(e) { e.j = R.junction('round'); e.a = mk('car', 5, { th: 2.0, v: 6.6 }); }, step(e, dt) {
      const j = e.j, a = e.a, RB = R.RB, bk = R.fwd(j.psi + Math.PI), rg = R.rgt(j.psi), w = v => TRAFFIC.wrap(v);
      const place = () => { const c = Math.cos(a.th), s = Math.sin(a.th); a.x = j.cx + RB.RR * (c * bk[0] + s * rg[0]); a.z = j.cz + RB.RR * (c * bk[1] + s * rg[1]); a.psi = Math.atan2(-(s * bk[0] - c * rg[0]), -(s * bk[1] - c * rg[1])); };
      const g = blocked(a, 12, 2.4); accel(a, g < 12 ? Math.max(0, g - 3) * 0.8 : 6.6, dt, 2.5, 7); a.th -= a.v / RB.RR * dt; place();
      const arc = w(a.th + 0.35) * RB.RR, gap = arc < 2.6 * RB.RR ? Math.max(0, arc - 0.35 * RB.RR) / Math.max(a.v, 1) : Infinity;
      if (T.sf > e.j.line - 45 && T.sf < e.j.line && gap < 5) hazard();
      e.hold = T.sf < j.line + 0.5 && gap < 3.8 ? j.line : null; e.vmax = T.s > M.round - 25 && T.s < M.round + 45 ? 6 : null;
      const d = Math.hypot(P.x - j.cx, P.z - j.cz);
      if (T.s > M.round - 3 && T.s < M.round + 45 && d < RB.RI + 0.6) lose('P', 'Cut across the roundabout island edge.');
      if (lineWatch(e, j.line)) {
        if (kmhOf(P.vx) > 32) lose('S', `Entered the roundabout at ${Math.round(kmhOf(P.vx))} km/h.`);
        chk('signal', 'No misleading signal for going straight ahead at the roundabout', S.ind === 0, 'going straight ahead needs no signal on the approach');
        chk('obs', 'Right mirror or shoulder check before the roundabout', looked(['4', '5'], 10), 'look right (4 or 5) for traffic on the roundabout');
        giveWay(gap, [2, 3], 'to a vehicle on the roundabout');
      }
      if (T.s > M.round + 38 && !e.sig) { e.sig = 1; if (S.ind === -1) HUD.log('good', 'Signalled left to leave the roundabout'); }
      if (T.s > M.round + 110) chk('signal', 'Indicator off after the roundabout', S.ind === 0, 'cancel the indicator once you have left the roundabout');
    } },

    pullout: { from: M.pullout - 170, to: M.tee + 40, init(e) { e.j = R.junction('pullout'); const j = e.j, f = R.fwd(j.psi + Math.PI / 2), r = R.rgt(j.psi + Math.PI / 2); e.a = mk('car', 6, { psi: j.psi - Math.PI / 2 }); e.a.x = j.cx + f[0] * 7.6 + r[0] * L; e.a.z = j.cz + f[1] * 7.6 + r[1] * L; e.t = 0; e.p = 0; }, step(e, dt) {
      // a car on the left fails to give way and turns left in front of the learner
      const a = e.a, j = e.j, s0 = j.s - 1;
      if (!e.go && T.sf > s0 - Math.max(30, P.vx * 3.6) && T.sf < s0) e.go = true;
      if (!e.go || !a.vis) return;
      if (T.s < a.s || a.s === null) { if (!e.free) hazard(); }
      const r = 7.6 - L, f = R.fwd(j.psi), q = R.rgt(j.psi), len = r * Math.PI / 2;
      accel(a, a.s !== null && a.s > M.tee - 110 ? 5 : a.s === null ? 5.5 : 15, dt, 2.4, 3.5); e.p += a.v * dt;
      if (e.p < len) { const th = e.p / r, cx = j.cx - q[0] * 7.6 + f[0] * (r - L), cz = j.cz - q[1] * 7.6 + f[1] * (r - L); a.x = cx + (-f[0] * Math.cos(th) + q[0] * Math.sin(th)) * (r) ; a.z = cz + (-f[1] * Math.cos(th) + q[1] * Math.sin(th)) * (r); a.psi = j.psi - Math.PI / 2 + th; }
      else { const s = j.s + (r - L) + (e.p - len); if (a.turning || s > M.tee - 3) { if (!a.turning) { a.turning = true; a.turnS = s; } a.s = s; if (turnOff(a, R.junction('tee'), 11.85 - L)) hide(a); } else put(a, s, 0); if (s > M.tee - 110) TRIPW.blink(a.g, -1, S.t); }
      const gap = a.s === null ? Infinity : a.s - a.hl - T.sf;
      if (!e.free && gap < 3.5 && gap > -2 && P.vx > a.v + 1 && Math.abs(T.l) < 1.6) lose('R', 'Left it too late to brake for the car that pulled out.');
      if (a.s > j.s + 40) e.free = true;
      a.lead = e.free;
    } },

    tee: { from: M.tee - 200, to: M.tee + 330, init(e) { e.j = R.junction('tee'); e.line = e.j.line; const p = e.j.psi; e.x = [stream(e.j, p + Math.PI / 2, [900, 900], 21, 1), stream(e.j, p - Math.PI / 2, [900, 900], 21, 3)].flat(); e.x.forEach(hide); }, step(e, dt) {
      if (!e.go && T.sf > e.line - 38) { e.go = true; [4.5, 9.5, 7, 12].forEach((t, i) => { const a = e.x[i]; a.vis = true; a.v = a.vt; a.d = 21 * t; }); }
      runStream(e.x, dt);
      const gap = streamGap(e.x);
      if (e.go && T.sf < e.line && gap < 8) hazard();
      e.hold = T.sf < e.line + 0.5 && (gap < 6 || !e.go) ? e.line : null; e.vmax = T.sf > e.line - 3 && T.s < M.eighty + 2 ? 5 : null;
      if (lineWatch(e, e.line)) {
        chk('signal', 'Right indicator in good time at the T-intersection', indFor(1, 3), 'indicate right for 3 seconds or more before the turn');
        chk('obs', 'Looked both ways at the Give Way sign', looked(['5', '4'], 10) && looked(['1', '2'], 10), 'look right (5) and left (1) along the highway before going');
        giveWay(gap, [2.5, 5], 'to highway traffic'); stopMark(e);
      }
      if (T.s > M.eighty + 120) chk('signal', 'Indicator cancelled after the right turn', S.ind === 0, 'cancel the indicator once you are straight');
    } },

    bike: { from: M.bike - 140, to: M.bend0 + 40, init(e) { e.a = mk('bike', 0); put(e.a, M.bike + 46, -1.15); }, step(e, dt) {
      const a = e.a, dls = T.s - a.s;
      if (T.sf > M.bike - 80) e.go = true;
      if (e.go) { accel(a, a.s > M.bend0 - 75 ? 3 : 5.6, dt, 1.5, 2); const out = clamp((a.s - (M.bend0 - 75)) / 14, 0, 1); put(a, Math.min(a.s + a.v * dt, M.bend0 - 40), -1.15 - out * 4.2); if (out >= 1) { a.v = 0; e.off = true; } }
      const near = !e.off && e.go && dls > -60 && dls < 25; e.free = near; e.near = near;
      if (e.go && !e.off && dls > -45 && dls < 3) hazard();
      if (near && T.l > 0.75 && !e.out && dls < 0) { e.out = true; chk('signal', 'Indicated right before moving out around the cyclist', indFor(1, 1), 'indicate right (E) before you change your line'); chk('obs', 'Mirror and blind spot before moving out', looked(['4', '5'], 6), 'check the right mirror (4) or shoulder (5) before moving out'); }
      if (!e.off && Math.abs(dls) < HL + a.hl) {
        const gap = Math.abs(T.l - a.l) - HWD - a.hw; e.gap = Math.min(e.gap === undefined ? 9 : e.gap, gap);
        const on = Math.min(Infinity, ...T.amb.filter(o => o.vis && o.s > T.s).map(o => (o.s - T.s) / Math.max(1, o.v + P.vx)));
        if (T.l > 1.2 && on < 2.5) lose('D', 'Moved out to pass with a vehicle coming the other way.');
      }
      if (e.gap !== undefined && dls > HL + a.hl && !e.judged) { e.judged = true; if (e.gap < 1.45) { lose('P', `Passed the cyclist with ${Math.max(0, e.gap).toFixed(1)} m of space.`); lose('R', 'Did not give the cyclist enough room.'); flunk('Passed a cyclist with less than 1.5 m of space', 4, false); } else HUD.log('good', `Gave the cyclist ${e.gap.toFixed(1)} m of space`); }
    } },

    bend: { from: M.bend0 - 160, to: M.bend1 + 30, init() { }, step(e) {
      e.vmax = T.s > M.bend0 - 25 && T.s < M.bend1 ? 15 : null;
      if (T.s > M.bend0 + 8 && T.s < M.bend1 && kmhOf(P.vx) > 62) lose('S', `Took the 55 km/h bend at ${Math.round(kmhOf(P.vx))} km/h.`);
    } },

    police: { from: M.police - 300, to: M.police + 90, init(e) { e.a = mk('police', 0); put(e.a, M.police, -4.75); e.o = mk('officer', 0); put(e.o, M.police - 5.5, -4.4); e.o.psi += Math.PI; e.fast = 0; }, step(e, dt) {
      TRIPW.beacon(e.a.g, S.t);
      const d = M.police - T.s, k = kmhOf(P.vx);
      if (d < 120 && d > -8) hazard();
      e.vmax = d < 24 && d > -12 ? 10.6 : null; e.free = d < 60 && d > -30;
      if (d < 13 && d > -8) { if (k > 40.5) { e.fast += dt; if (e.fast > 0.3) lose('S', 'Over 40 km/h past a stopped emergency vehicle.'); } if (k >= 43 && e.fast > 0.5) { lose('R', 'Did not slow down for the emergency vehicle.'); flunk('Passed a stopped emergency vehicle at more than 40 km/h', 5, false); } }
    } },

    roo: { from: M.roo - 330, to: M.roo + 160, init(e) { e.a = [mk('roo', 0), mk('roo', 1)]; e.a.forEach((a, i) => { put(a, M.roo + i * 2.2, -15 - i * 9); a.psi -= Math.PI / 2; }); }, step(e, dt) {
      const d = M.roo - T.sf;
      if (!e.go && d < Math.max(50, P.vx * 4.6) && d > 0) e.go = S.t;
      if (!e.go) return;
      e.a.forEach((a, i) => {
        if (a.gone) return;
        const l = i ? 1.2 : 0.2, wait = i ? 1.6 : 2.4, p = R.at(M.roo + i * 2.2, a.st ? 22 : l);
        if (a.pause > 0) { a.pause -= dt; a.v = 0; return; }
        if (walk(a, p.x, p.z, 6.8, dt)) { if (!a.st) { a.st = 1; a.pause = wait; } else { a.gone = true; hide(a); } }
      });
      const on = e.a.some(a => a.vis && !a.gone && R.locate(a.x, a.z, M.roo).l < 3); e.busy = on;
      if (on && d > -2) hazard();
      e.hold = on && d > 0 ? M.roo - 6 : null;
      if (on && d < 60 && d > -3 && Math.abs(T.l) > 1.5) { e.sw = (e.sw || 0) + dt; if (e.sw > 0.25) lose('R', 'Swerved around the kangaroo instead of braking in a straight line.'); }
    } },

    ot: { from: M.ot0 - 220, to: M.truck + 20, init(e) { e.a = mk('caravan', 0, { v: 16, lead: true }); put(e.a, Math.max(M.ot0 - 40, T.s + 190), 0); if (T.s > M.ot0 - 40) hide(e.a); e.lane = 0; e.right = 0; }, step(e, dt) {
      const a = e.a, inZone = T.s > M.ot0 && T.s < M.ot1 - 90, two = T.s > M.ot0 - 60 && T.s < M.ot1;
      if (!e.go && T.s > M.ot0 - 210) e.go = true;
      if (e.go && a.vis) {
        const inRest = a.s > M.rest - 75; const ahead = T.s > a.s && Math.abs(T.l - a.l) < 2 ? T.s - HL - a.s - a.hl : Infinity;
        accel(a, a.s > M.rest - 48 ? Math.max(0, (M.rest + 8 - a.s) * 0.36) : ahead < 45 ? Math.min(17, Math.max(0, ahead * 0.6)) : a.s < M.ot0 + 60 ? 16 : 17, dt, 1.5, 4);
        const k = clamp((a.s - (M.rest - 55)) / 30, 0, 1); put(a, a.s + a.v * dt, R.lane(a.s) - 4.6 * k * k * (3 - 2 * k)); a.lead = k < 0.5;
        TRIPW.blink(a.g, inRest && k < 1 ? -1 : 0, S.t);
      } else if (!e.go) a.v = 0;
      e.free = two;
      if (inZone) {
        const inRight = T.l > -1.75, beside = a.vis && a.s - T.s < (P.vx > a.v + 0.5 || P.ax > 0.35 ? 160 : 70) && a.s - T.s > -38;   // passing it, or catching it up to pass
        if (inRight && !beside) { e.right += dt; if (e.right > 7) lose('P', 'Stayed in the right lane when not overtaking (keep left).'); } else e.right = 0;
        if (e.lane === 0 && T.s > M.ot0 + 25 && !inRight) e.lane = -1;
        if (e.lane !== 1 && T.s > M.ot0 + 25 && T.l > -1.4) { e.lane = 1; e.moved = true; chk('signal', 'Indicated right before moving out to overtake', indFor(1, 1.5), 'indicate right (E) before changing lanes'); chk('obs', 'Mirror and blind spot before moving out to overtake', looked(['5'], 6) && looked(['3', '4'], 8), 'check a mirror (3 or 4) and your right shoulder (5)'); }
        if (e.lane === 1 && T.l < -2.1) { e.lane = -1; if (e.moved) { chk('signal', 'Indicated left before moving back in', indFor(-1, 1), 'indicate left (Q) before moving back'); chk('obs', 'Mirror and blind spot before moving back in', looked(['1'], 6) && looked(['2', '3'], 8), 'check a mirror (2 or 3) and your left shoulder (1)'); const gap = T.s - HL - a.s - a.hl; if (gap < 14 && gap > -10) lose('D', 'Cut back in too close to the caravan.'); } }
        if (a.vis && a.s > T.s - 10 && a.s - T.s < 60) hazard();
      }
    } },

    truck: { from: M.truck - 60, to: M.truckoff + 130, init(e) { e.a = mk('truck', 0, { v: 9, lead: true }); put(e.a, Math.max(M.truck + 150, T.s + 150), 0); e.j = R.junction('truckoff'); }, step(e, dt) {
      const a = e.a;       if (!a.vis) return;
      const near = a.s - T.s < 90 && a.s > T.s; if (near) { hazard(); e.settled = true; }
      const stT = e.j.s - 15; accel(a, a.s > stT - 90 ? 6.5 : !e.settled ? 12 : 20.5, dt, 0.5, 1.9);
      a.s += a.v * dt; if (a.s > stT) { if (!a.turning) { a.turning = true; a.turnS = a.s; a.lead = false; } if (turnOff(a, e.j, 13)) hide(a); } else put(a, a.s, 0);
      TRIPW.blink(a.g, a.s > stT - 110 ? -1 : 0, S.t);
    } },

    works: { from: M.rwstop - 260, to: M.rwend + 160, init(e) {
      e.line = M.rwstop; e.c = mk('control', 0); put(e.c, M.rwstop + 1.5, 1.7); e.c.psi += Math.PI; TRIPW.paddle(e.c.g, true); e.stop = true;
      e.x = [0, 1].map(i => { const a = mk(i ? 'car' : 'truck', i ? 7 : 1); put(a, M.rwstop + 128 + i * 26, OPP, true); return a; }); TRIPW.cones(true); e.hit = {};
    }, step(e, dt) {
      if (!e.go && T.sf > e.line - 110) e.go = S.t;
      if (e.go) for (const a of e.x) { if (!a.vis) continue; accel(a, kind(a, 10.5), dt, 1.6, 5); put(a, a.s - a.v * dt, OPP, true); if (a.s < M.rwstop - 260) hide(a); }
      const clear = e.x.every(a => a.s < M.rwstop - 8 || !a.vis);
      if (e.stop && e.go && clear && (e.stopT > 2 || S.t - e.go > 30)) { e.stop = false; TRIPW.paddle(e.c.g, false); const p = R.at(M.rwstop + 1.5, -3.2); e.c.x = p.x; e.c.z = p.z; }
      if (e.stop && T.sf > e.line - 90 && T.sf < e.line) hazard();
      e.hold = e.stop && T.sf < e.line + 0.5 ? e.line - 1 : null; e.vmax = T.s > R.RW[0] - 30 && T.s < M.rwend ? 10.4 : null;
      const over = lineWatch(e, e.line);
      if (over && e.stop) { lose('D', 'Drove past a Stop sign held by a traffic controller.'); lose('R', 'Did not stop for the traffic controller.'); flunk('Disobeyed a traffic controller', 11, true); }
      else if (over) stopMark(e);
      if (T.s > M.rwstop && T.s < M.rwend + 5) for (const c of TRIPW.conesAt()) {
        if (e.hit[c.i]) continue; const f = R.fwd(P.psi), r = R.rgt(P.psi), dx = c.x - P.x, dz = c.z - P.z;
        if (Math.abs(dx * f[0] + dz * f[1]) < HL + 0.12 && Math.abs(dx * r[0] + dz * r[1]) < HWD + 0.12) { e.hit[c.i] = 1; TRIPW.knock(c.i); lose('C', 'Hit a roadwork cone.'); flunk('Hit a roadwork cone', 3, false); }
      }
    } },

    rail: { from: M.rail - 330, to: M.rail + 100, init(e) { e.line = M.rail - 7.5; e.boom = 1; e.tr = mk('train', 0, { vis: false }); e.d = 210; }, step(e, dt) {
      const d = e.line - T.sf;
      if (!e.t && d < Math.max(60, stopDist() + 14) && d > 0) e.t = S.t;
      const p = e.t ? S.t - e.t : 0; e.flash = !!e.t && !e.up;
      if (e.t && !e.up) {
        e.boom = clamp(1 - (p - 4) / 4, 0, 1);
        if (p > 5) { const q = R.at(M.rail), f = R.fwd(q.psi + Math.PI / 2); e.tr.vis = true; e.tr.v = 24; e.d -= 24 * dt; e.tr.psi = q.psi + Math.PI / 2; e.tr.x = q.x - f[0] * e.d; e.tr.z = q.z - f[1] * e.d; if (e.d < -90) e.rise = e.rise || S.t; }
        if (e.rise) { e.boom = clamp((S.t - e.rise) / 3, 0, 1); if (e.boom >= 1) { e.up = true; } }
      } else if (e.up && e.tr.vis) { const f = R.fwd(e.tr.psi); e.tr.x += f[0] * 24 * dt; e.tr.z += f[1] * 24 * dt; if (S.t - e.rise > 14) hide(e.tr); }
      TRIPW.crossing(e.flash, e.boom, S.t);
      if (e.flash && d > 0) hazard();
      e.hold = e.flash && T.sf < e.line + 0.5 ? e.line : null;
      if (lineWatch(e, e.line)) {
        if (e.flash) { lose('D', 'Drove onto a level crossing with the lights flashing.'); lose('R', 'Did not stop for the level crossing signals.'); flunk('Drove through flashing level crossing lights', 1, true); } else stopMark(e);
        chk('obs', 'Looked both ways at the level crossing', lookBoth(12), 'look right (4 or 5) and left (1 or 2) along the track, even after the booms go up');
      }
      if (T.s > M.rail - 5 && T.s < M.rail + 5 && Math.abs(P.vx) < 0.15) { e.onT = (e.onT || 0) + dt; if (e.onT > 1.5) lose('D', 'Stopped on the level crossing.'); }
    } },

    bridge: { from: M.bridge0 - 210, to: M.bridge1 + 160, init(e) { e.line = M.bridge0 - 34; e.a = mk('car', 2); put(e.a, M.bridge1 + 100, OPP, true); }, step(e, dt) {
      const a = e.a;
      if (!e.go && T.sf > e.line - 62) { e.go = true; }
      if (e.go && a.vis) { accel(a, kind(a, a.s > M.bridge1 + 40 ? 13 : 9.5), dt, 1.5, 5); const s = a.s - a.v * dt; const w = clamp(Math.min(s - (M.bridge0 - 29), M.bridge1 + 32 - s) / 16, 0, 1); put(a, s, OPP - L * w, true); if (s < M.bridge0 - 180) hide(a); }
      const coming = e.go && a.vis && a.s > M.bridge0 - 27; const gap = coming ? Math.max(0, a.s - M.bridge1 - 14) / Math.max(a.v, 9.5) : Infinity;
      if (coming && T.sf < e.line) hazard();
      e.hold = coming && T.sf < e.line + 0.5 ? e.line : null; e.vmax = T.s > M.bridge0 - 35 && T.s < M.bridge1 + 10 ? 9.5 : null;
      if (lineWatch(e, e.line)) { if (coming && gap < 9) { lose('D', 'Drove onto the one-lane bridge with a vehicle coming.'); lose('R', 'Did not give way at the one-lane bridge.'); flunk('Failed to give way at the one-lane bridge', 2, true); } else stopMark(e); }
    } },

    ball: { from: M.ball - 220, to: M.ball + 90, init(e) { e.b = mk('ball', 0, { solid: false }); e.a = mk('kid', 3); put(e.b, M.ball, -6.4); put(e.a, M.ball + 0.6, -8.2); e.a.psi -= Math.PI / 2; e.p = [0, 1, 2].map(i => { const a = mk('car', 8 + i); put(a, M.ball + [-62, -9.5, 9][i], -3.05); return a; }); }, step(e, dt) {
      const d = M.ball - T.sf; if (!e.go && d < Math.max(24, P.vx * 3.7) && d > 0) e.go = S.t;
      if (!e.go) return;
      const t = S.t - e.go, bl = R.at(M.ball - 0.4, 7.8); walk(e.b, bl.x, bl.z, 4.5, dt);
      if (!e.back && t > 0.7) { const p = R.at(M.ball + 0.4, 0.1); if (walk(e.a, p.x, p.z, 3.9, dt)) { e.w = (e.w || 0) + dt; if (e.w > 2.2) e.back = true; } }
      if (e.back) { const p = R.at(M.ball + 0.6, -8.2); e.home = walk(e.a, p.x, p.z, 2.6, dt); }
      const on = !e.home && R.locate(e.a.x, e.a.z, M.ball).l > -9 && !(e.back && R.locate(e.a.x, e.a.z, M.ball).l < -2.3); e.busy = on;
      if (on && d > -1) hazard(); e.hold = on && d > 0 ? M.ball - 4 : null;
      if (on && d < 1.2 && d > -4 && P.vx > 2) lose('R', 'Did not stop in time for the child.');
    } },

    lights2: { from: M.lights2 - 220, to: M.lights2 + 130, init(e) { e.j = R.junction('lights2'); e.line = e.j.line; TRIPW.signal('lights2', 'main', 'green'); TRIPW.signal('lights2', 'cross', 'red'); e.x = stream(e.j, e.j.psi + Math.PI, [900, 900, 900, 900], 12, 1); e.x.forEach(hide); }, step(e, dt) {
      if (!e.go && T.sf > e.line - 42) { e.go = true; [4.5, 7.5, 10.5, 24].forEach((t, i) => { const a = e.x[i]; a.vis = true; a.v = a.vt; a.d = 12 * t; }); }
      runStream(e.x, dt); const gap = streamGap(e.x), conf = M.lights2 + 7.2;        // front reaches the oncoming lane about here
      if (e.go && T.sf < conf && gap < 6) hazard();
      e.hold = e.go && gap < 5.2 && T.sf < conf - 1 ? conf - 2.2 : !e.go && T.sf < e.line ? e.line : null; e.vmax = T.sf > e.line && T.s < M.lights2 + 20 ? 5.2 : null;
      if (lineWatch(e, e.line)) { chk('signal', 'Right indicator in good time at the traffic lights', indFor(1, 3), 'indicate right for 3 seconds or more before the turn'); chk('obs', 'Mirror check before the right turn', looked(['3', '4', '5'], 10), 'check the right mirror (4) before the turn'); }
      const f = R.fwd(P.psi), nose = R.local(e.j, P.x + f[0] * HL, P.z + f[1] * HL, e.j.psi);     // the nose has crossed the centre line inside the intersection
      if (!e.turned && nose[1] > 0.2 && nose[0] > -9 && T.s < M.lights2 + 20) { e.turned = true; giveWay(gap, [2, 4], 'to oncoming traffic when turning right'); }
    } },

    reverse: { from: M.reverse - 190, to: M.reverse + 90, init(e) {
      e.a = mk('car', 11); e.u = 0; e.pose = () => { const ang = Math.PI / 4, p = R.at(M.reverse, -4.75 + e.u * Math.sin(ang)), q = R.at(M.reverse - e.u * Math.cos(ang), -4.75 + e.u * Math.sin(ang)); e.a.x = q.x; e.a.z = q.z; e.a.psi = p.psi + ang; e.a.s = M.reverse - e.u * 0.7; e.a.l = -4.75 + e.u * 0.7; };
      e.pose(); e.p = [-3, -2, -1, 1, 2].map((k, i) => { const a = mk('car', [8, 9, 10, 12, 13][i]), p = R.at(M.reverse + k * 7.4 * 1.0, -4.75); a.x = p.x; a.z = p.z; a.psi = p.psi + Math.PI / 4; return a; });
    }, step(e, dt) {
      const d = M.reverse - 6 - T.sf; if (!e.go && d < Math.max(22, P.vx * 4.6) && d > 0) e.go = S.t;
      const t = e.go ? S.t - e.go : 0; TRIPW.revLight(e.a.g, !!e.go && !e.in);
      if (e.go) { if (!e.in) { if (t > 1.2 && e.u < 3.4) e.u = Math.min(3.4, e.u + 1.5 * dt); if (t > 6) e.in = true; } else e.u = Math.max(0, e.u - 1.6 * dt); e.pose(); }
      const on = e.go && !(e.in && e.u < 0.3); e.busy = on; if (on && d > -1) hazard(); e.hold = on && d > 0 ? M.reverse - 9.5 : null;
      if (on && e.u > 1.2 && d < 0.5 && d > -8 && P.vx > 1.5) lose('R', 'Drove past a car that was reversing out.');
    } },

    leftturn: { from: M.leftturn - 190, to: M.leftturn + 90, init(e) { e.j = R.junction('leftturn'); const j = e.j, ex = j.psi + Math.PI / 2, f = R.fwd(ex), r = R.rgt(ex); e.pt = v => [j.cx + f[0] * 14.2 + r[0] * v, j.cz + f[1] * 14.2 + r[1] * v]; e.a = [mk('ped', 1), mk('ped', 2)]; e.a.forEach((a, i) => { const p = e.pt(5.6 + i * 1.1); a.x = p[0]; a.z = p[1]; a.psi = ex + Math.PI / 2; }); e.v = 5.6; }, step(e, dt) {
      // two people cross the side road from its far kerb as the learner arrives to turn into it
      const conf = M.leftturn + 15.7 + (14.2 - 11.85) - 1.6;
      if (!e.go && T.sf > e.j.line - 30) e.go = true;
      if (e.go) { let all = true; e.a.forEach((a, i) => { const p = e.pt(-5.6 - i * 1.1); if (!walk(a, p[0], p[1], 1.35, dt)) all = false; }); e.done = all; const j = e.j, r = R.rgt(j.psi + Math.PI / 2); e.v = Math.max(...e.a.map(a => (a.x - j.cx) * r[0] + (a.z - j.cz) * r[1])); }
      const on = e.go && !e.done && e.v > -4.1; if (e.go && !e.done && T.sf < conf) hazard();
      e.hold = on && T.sf < conf + 0.5 ? conf - 0.8 : null; e.vmax = T.s > M.leftturn - 6 && T.s < M.leftturn + 18 ? 4.4 : null;
      if (lineWatch(e, e.j.line)) { chk('signal', 'Left indicator in good time for the left turn', indFor(-1, 3), 'indicate left for 3 seconds or more before the turn'); chk('obs', 'Left mirror or shoulder check before turning left', looked(['1', '2'], 10), 'check the left mirror (2) and shoulder (1) for bikes and people'); }
      if (!e.through && T.sf > conf && T.s < M.leftturn + 25) { e.through = true; if (on) { lose('D', 'Turned across people who were crossing.'); lose('R', 'Did not give way to pedestrians while turning.'); flunk('Failed to give way to pedestrians when turning', 2, true); } }
    } },

    pull: { from: M.leftturn + 60, to: R.len, init(e) { e.t = 0; }, step(e, dt) {
      if (T.s < M.pull0 - 30) return;
      say('pull', 'Pull over on the left when it is safe, and stop at the kerb.');
      e.free = T.s > M.pull0 - 25;
      const kerb = T.l - HWD + L;
      if (e.free && T.l < -0.45 && !e.moved) { e.moved = true; chk('signal', 'Left indicator before pulling over', indFor(-1, 3), 'indicate left for 3 seconds or more before moving to the kerb'); chk('obs', 'Left mirror and shoulder check before pulling over', looked(['2'], 10) && looked(['1'], 10), 'check the left mirror (2) and left shoulder (1)'); }
      if (T.s > M.pull0 - 10 && Math.abs(P.vx) < 0.08) { e.t += dt; if (e.t > 1.2) { e.kerb = kerb; if (kerb > 0.5) { lose('P', `Stopped ${kerb.toFixed(2)} m from the kerb (0.5 m or less needed).`); flunk('Did not park within 500 mm of the kerb', 17, false); } HUD.finish(T.skipped ? 'Practice ended' : 'Drive complete'); } } else e.t = 0;
      if (T.s > R.len - 14) { flunk('Did not pull over when asked', 13, false); HUD.finish(T.skipped ? 'Practice ended' : 'Drive complete'); }
    } },
  };

  // ---------- zones ----------
  // from: where the zone starts. ev: its event. slow: stretch where dawdling loses the S mark.
  const Z = [
    { name: 'Moving off', from: 0, ev: 'moveoff' },
    { name: 'Pedestrian crossing', from: 90, ev: 'zebra' },
    { name: 'Bus pulling out', from: 262, ev: 'bus' },
    { name: 'Traffic lights', from: 520, ev: 'lights1' },
    { name: 'School zone', from: 770, ev: 'kids' },
    { name: 'Children\'s crossing', from: M.kids - 85, ev: 'kids' },
    { name: 'Roundabout, straight ahead', from: M.school1, ev: 'round' },
    { name: 'Car pulls out ahead', from: M.round + 90, ev: 'pullout' },
    { name: 'Give Way sign, turn right', from: M.tee - 170, ev: 'tee' },
    { name: 'Onto the 80 road', from: M.eighty + 12, ev: 'tee', slow: [M.eighty + 130, M.bike - 60] },
    { name: 'Passing a cyclist', from: M.bike - 45, ev: 'bike' },
    { name: 'Sharp bend', from: M.bend0 - 118, ev: 'bend' },
    { name: 'Stopped police car', from: M.bend1 + 20, ev: 'police' },
    { name: 'Highway at learner speed', from: M.hundred - 40, ev: 'police', slow: [M.hundred + 150, M.roo - 190] },
    { name: 'Kangaroos', from: M.roo - 185, ev: 'roo' },
    { name: 'Overtaking lane', from: M.roo + 130, ev: 'ot', slow: [M.ot0 - 40, M.ot1 - 100] },
    { name: 'Following a truck', from: M.rest + 30, ev: 'truck', slow: [M.truck + 60, M.truckoff - 130] },
    { name: 'Roadworks', from: M.truckoff + 70, ev: 'works' },
    { name: 'Level crossing', from: M.rwend + 50, ev: 'rail', slow: [M.rwend + 180, M.rail - 160] },
    { name: 'One-lane bridge', from: M.rail + 60, ev: 'bridge' },
    { name: 'Child after a ball', from: M.bridge1 + 90, ev: 'ball' },
    { name: 'Right turn at the lights', from: M.ball + 60, ev: 'lights2' },
    { name: 'Main street', from: M.lights2 + 45, ev: 'reverse' },
    { name: 'Left turn past pedestrians', from: M.reverse + 70, ev: 'leftturn' },
    { name: 'Pulling over', from: M.leftturn + 62, ev: 'pull' },
  ];

  // Other traffic coming the other way on the open stretches, [from, to].
  const AMBIENT = [[30, 640], [735, M.kids - 60], [M.kids + 40, M.round - 45], [M.round + 75, M.pullout - 25], [M.pullout + 30, M.tee - 60], [M.eighty + 330, M.truckoff - 30], [M.truckoff + 40, M.rwstop - 270], [M.rwend + 170, M.rail - 25], [M.bridge1 + 170, M.lights2 - 60], [M.lights2 + 60, M.leftturn - 40]];
  function ambient(dt) {
    const w = AMBIENT.find(r => T.s > r[0] - 40 && T.s < r[1]);
    if (w && (T.nextAmb -= dt) < 0) {
      const s = Math.min(w[1], T.s + 380), a = T.amb.find(q => !q.vis);
      if (a && s - T.s > 110) { a.vis = true; a.v = R.limit(s) / 3.6 * 0.93; a.w = w; put(a, s, OPP, true); }
      T.nextAmb = 6 + rnd() * 7;
    }
    for (const a of T.amb) {
      if (!a.vis) continue;
      accel(a, kind(a, R.limit(a.s) / 3.6 * 0.93), dt, 1.6, 6);
      put(a, a.s - a.v * dt, OPP, true);
      if (a.s < Math.max(a.w[0], T.s - 160)) hide(a);
    }
  }

  // ---------- drive state ----------
  function clearActs() { for (const a of T ? T.acts : []) a.g.setEnabled(false); }
  function startEvent(k) { const e = T.ev[k] = { k, on: true, first: T.acts.length }; E[k].init(e); e.acts = T.acts.slice(e.first); return e; }
  function endEvent(e) { e.on = false; e.hold = e.vmax = null; e.free = e.busy = false; for (const a of e.acts) { a.vis = false; a.g.setEnabled(false); } T.acts = T.acts.filter(a => !e.acts.includes(a)); }
  function begin() {
    clearActs(); seed = 5;
    T = { s: 8, l: -0.75, sf: 10, acts: [], ev: {}, did: {}, amb: [], nextAmb: 1, wrong: 0, backT: 0, laneT: 0, crossT: 0, gapT: 0, tailT: 0, dt: 0, skipped: false, lim: 50, over: 0 };
    TRIPW.reset();
    T.amb = [0, 1, 2, 3].map(i => mk('car', 14 + i, { vis: false }));
    place(8, -0.75); step(0);
  }
  function place(s, l) { const p = R.at(s, l); Object.assign(P, { x: p.x, z: p.z, psi: p.psi, vx: 0, vy: 0, r: 0, delta: 0, gear: 1, dir: 1, thr: 0, brk: 0, ax: 0, ay: 0, offRoad: false }); T.s = s; T.l = l; T.sf = s + 2.1; }
  // move the car to a place and set up the situations around it afresh
  function jump(s) {
    for (const k in T.ev) if (T.ev[k].on) endEvent(T.ev[k]);
    T.ev = {}; for (const a of T.amb) a.vis = false;
    place(s, R.lane(s)); if (S.phase === 'start') S.phase = 'road'; S.ind = 0; S.kerb = false; S.hit = false; T.laneT = T.crossT = T.backT = 0; T.over = 0; S.over = 0;
    TRIPW.reset(); step(0);
  }
  function skip() {
    const i = zone().i; if (S.done || i >= Z.length - 1) return;
    T.skipped = true; const s = Z[i + 1].from + 3; S.zones.push(newZone(i + 1)); jump(s); HUD.say(`Skipped to zone ${i + 2}: ${Z[i + 1].name}.`);
  }

  // traffic and people: runs before the rules each step
  function step(dt) {
    T.dt = dt;
    for (const k in E) {
      const d = E[k], e = T.ev[k], near = T.s > d.from - 60 && T.s < d.to;
      if (!e && near) startEvent(k); else if (e && e.on && T.s > d.to) endEvent(e);
    }
    if (dt > 0) ambient(dt);
    for (const a of T.acts) { a.g.setEnabled(a.vis); if (a.vis) TRIPW.pose(a, dt); }
  }

  function rules(dt) {
    T.dt = dt;
    const q = R.locate(P.x, P.z, T.s), kmh = kmhOf(P.vx);
    T.s = q.s; T.l = q.l; T.k = q.k; T.d = q.d; T.sf = q.s + 2.1;
    let ang = P.psi - q.psi; ang = Math.atan2(Math.sin(ang), Math.cos(ang)); T.ang = ang;
    const zi = zone().i; if (zi < Z.length - 1 && T.s >= Z[zi + 1].from) S.zones.push(newZone(zi + 1));
    const z = zone(), Zi = Z[z.i], j = R.inJunction(T.s);

    // ---- off the route: put the car back, as an examiner would redirect ----
    T.backT = Math.abs(ang) > 2.2 && P.vx > 1.5 && !(j && j.type === 'round') ? T.backT + dt : 0;
    const w = R.wrongArm(P.x, P.z, T.s);
    if (w || T.d > 32 || T.backT > 2) {
      const to = w ? w.line - 42 : Math.max(8, T.s - 30); T.wrong++;
      HUD.say('That was not the way I asked for. Let\'s go back and try it again.'); HUD.log('err', 'Wrong way: taken back to try again');
      if (T.wrong === 3) fail('Did not follow directions (3 times)', 14, false);
      jump(to); return;
    }
    // ---- events ----
    for (const k in T.ev) if (T.ev[k].on) { E[k].step(T.ev[k], dt); if (S.done) return; }
    const evs = Object.values(T.ev).filter(e => e.on);
    T.hold = Math.min(Infinity, ...evs.map(e => e.hold === null || e.hold === undefined ? Infinity : e.hold)); T.vmax = Math.min(Infinity, ...evs.map(e => e.vmax || Infinity));
    const free = evs.some(e => e.free), busy = T.hold < Infinity || evs.some(e => e.busy);

    // ---- fail items checked everywhere ----
    const lim = R.limit(T.s); if (lim !== T.lim) { T.lim = lim; T.sinceLim = 0; } T.sinceLim = (T.sinceLim || 0) + dt;
    if (kmh >= lim + 3) { S.over += dt; if (S.over > 2 && !S.speedFlag) { S.speedFlag = true; const why = R.signed(T.s); flunk(why[1] > R.LEARNER ? 'Exceeded the 90 km/h learner limit' : `Exceeded the ${lim} km/h limit${why[2] ? ` (${why[2]})` : ''}`, 5, false); } }
    else { S.over = 0; if (kmh < lim) S.speedFlag = false; }
    const cs = corners(), off = T.s < R.len - 4 && cs.some(([x, zz]) => !R.onRoad(x, zz, T.s)); P.offRoad = off;
    if (off && !S.kerb) { S.kerb = true; P.bump = 0.1; const r = R.rural(T.s); lose('C', r ? 'Ran off the edge of the road.' : 'Mounted the kerb.'); flunk(r ? 'Ran off the road' : 'Mounted the kerb', 3, false); } else if (!off) S.kerb = false;
    for (const a of T.acts) {
      if (!a.vis || !a.solid || a.ghost || !hits(a)) continue;
      a.ghost = true; const who = { ped: 'a pedestrian', kid: 'a child', roo: 'a kangaroo', bike: 'a cyclist', train: 'a train' }[a.kind] || (['super', 'control', 'officer'].includes(a.kind) ? 'a person on the road' : 'another vehicle');
      lose('R', `Collided with ${who}.`); fail(`Collision with ${who}`, 3, true); P.vx *= -0.2; P.vy = 0; P.r = 0; a.v = 0; if (S.done) return;
    }

    // ---- zone marks ----
    if (kmh > lim + 0.5 && T.sinceLim > 1) { z.overT += dt; if (z.overT > 1) lose('S', `Went over the ${lim} km/h limit.`); }
    // the vehicle ahead in our lane: following gap, and whether it is holding us up
    let lead = null, gap = Infinity;
    for (const a of T.acts) if (a.vis && a.s !== null && !a.back && a.s > T.s && Math.min(Math.abs(a.l - T.l), Math.abs(a.l - R.lane(a.s) - T.l + R.lane(T.s))) < 1.7 && !(free && Math.abs(a.l - T.l) > 2.6 && Math.abs(a.l - R.lane(a.s) - T.l + R.lane(T.s)) > 1.7) && ['car', 'bus', 'truck', 'caravan', 'bike'].includes(a.kind)) { const g = a.s - a.hl - T.sf; if (g < gap) { gap = g; lead = a; } }
    T.gap = gap; T.lead = lead;
    if (lead && lead.lead && P.vx > 6 && gap / P.vx < 2.9 && P.vx > lead.v - 2.5 && !(S.ind === 1 && free)) {
      T.gapT += dt; if (T.gapT > 2) lose('D', 'Followed closer than 3 seconds.');
      if (gap / P.vx < 2) { T.tailT += dt; if (T.tailT > 2) flunk('Did not keep a safe following distance', 18, false); } else T.tailT = 0;
    } else T.gapT = T.tailT = 0;
    if (Zi.slow && T.s > Zi.slow[0] && T.s < Zi.slow[1] && kmh < lim - 20 && P.ax < 0.35 && !busy && !(lead && gap < 110)) { z.slowT += dt; if (z.slowT > 6) lose('S', 'More than 20 km/h under the limit on a clear road.'); } else z.slowT = 0;
    // lane position: near the middle of the wanted lane, except while passing or turning
    const tgt = R.lane(T.s), offc = T.l - tgt;
    if (!j && !free && T.s > 75 && P.vx > 2 && Math.abs(offc) > 1.3) { z.laneT += dt; if (z.laneT > 1.5) lose('P', 'Drifted out of position in the lane.'); } else z.laneT = 0;
    // over the centre line
    const over = T.l + HWD - L - tgt * (tgt > 0 ? 1 : 0), mayCross = !!j || (T.ev.bike && T.ev.bike.on && T.ev.bike.near) || T.s < 75 || (T.s > M.bridge0 - 36 && T.s < M.bridge1 + 30);
    if (!mayCross && over > 0.35 && P.vx > 1) { T.crossT += dt; if (T.crossT > 0.6 && R.solid(T.s)) { lose('P', 'Crossed an unbroken centre line.'); flunk('Crossed an unbroken centre line', 1, false); } if (T.crossT > 4) { lose('P', 'Drove on the wrong side of the road.'); flunk('Drove on the wrong side of the road', 4, false); } } else T.crossT = 0;
    if (P.rpm > 4000) lose('C', 'Over-revved the engine (above 4,000 rpm).');
    if (P.ax < -6.2 && P.vx > 1) { z.harshT += dt; const need = evs.some(e => ['roo', 'ball', 'pullout'].includes(e.k) && (e.busy || (e.go && !e.free))); if (z.harshT > 0.3 && !need) lose('C', 'Braked harshly (over 6 m/s²).'); } else z.harshT = 0;
    // directions
    if (T.s > M.lights1 - 130 && T.s < M.lights1) say('l1', 'Go straight ahead at the traffic lights.');
    if (T.s > M.round - 120 && T.s < M.round) say('r1', 'At the roundabout, go straight ahead. That is the second exit.');
    if (T.s > M.tee - 160 && T.s < M.tee) say('t1', 'At the end of the road, turn right onto the highway.');
    if (T.s > M.lights2 - 150 && T.s < M.lights2) say('l2', 'At the traffic lights, turn right.');
    if (T.s > M.leftturn - 105 && T.s < M.leftturn) say('lt', 'Take the next street on the left.');
  }

  // steering help at speed: the wheel angle that follows the road's curve (see js/physics.js)
  function curve() { if (!T || Math.abs(T.ang || 0) > 0.6 || R.inJunction(T.s)) return 0; const k = R.at(T.s + P.vx * 0.15).k; return 2.6 * k * (1 + 0.00175 * P.vx * P.vx); }
  return { Z, E, begin, step, rules, skip, jump, curve, get T() { return T; }, limit: () => R.limit(T.s), sign: () => R.signed(T.s) };
})();
