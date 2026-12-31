// Road Trip: the route as one long driving line, plus the road widths, speed zones and junctions along it.
// Everything on the trip is placed by (s, l): s = metres along the driving line, l = metres to its right.
// The driving line is the centre of the lane the examiner wants. No Babylon code here, so tests can read it.
'use strict';
const ROUTE = (() => {
  const HWr = 3.7, LANE = 1.85, FIL = 9, JR = HWr + FIL;     // half road width, half lane, kerb radius, junction half size
  const RB = { RI: 7.6, RO: 16.5, RR: 11.5, IN: 18.976 };     // roundabout island, outer edge, driving radius, entry distance
  const STEP = 1, pts = [], M = {}, J = [];
  let x = -315, z = -405, psi = 0, S0 = 0;
  const fwd = p => [-Math.sin(p), -Math.cos(p)], rgt = p => [Math.cos(p), -Math.sin(p)];
  function push(len, k) {                                    // k: curvature, positive turns left (psi grows)
    const n = Math.max(1, Math.round(len / STEP)), h = len / n;
    for (let i = 0; i < n; i++) {
      pts.push({ s: S0, x, z, psi, k });
      const pm = psi + k * h / 2, f = fwd(pm); x += f[0] * h; z += f[1] * h; psi += k * h; S0 += h;
    }
  }
  const straight = len => push(len, 0), left = (r, deg) => push(r * deg * Math.PI / 180, 1 / r), right = (r, deg) => push(r * deg * Math.PI / 180, -1 / r);
  const to = s => straight(s - S0), mark = n => { M[n] = S0; };
  // point `ahead` metres in front and at the road centre line, as seen from the current end of the line
  const centre = ahead => { const f = fwd(psi), r = rgt(psi); return [x + f[0] * ahead + r[0] * LANE, z + f[1] * ahead + r[1] * LANE]; };
  // junction: arms are headings relative to the approach (0 ahead, +90 left, -90 right, 180 back). `line` is the approach stop line.
  function junction(name, c, arms, o) { J.push(Object.assign({ name, cx: c[0], cz: c[1], psi, arms: arms.map(a => ({ a: psi + a * Math.PI / 180, rel: a, len: 90 })) }, o)); return J[J.length - 1]; }

  // ---- Wattle Creek, a small town (50 km/h) ----
  to(230); mark('zebra');
  to(395); mark('bus');
  to(690); mark('lights1');
  { const c = centre(0); junction('lights1', c, [0, 90, -90, 180], { type: 'lights', s: S0, line: S0 - JR - 1.2, exit: 0, sa: S0 - JR, sb: S0 + JR }); }
  to(820); mark('school0'); to(990); mark('kids'); to(1120); mark('school1');
  to(1250); mark('round');
  { const c = centre(RB.IN); const j = junction('round', c, [0, 90, -90, 180], { type: 'round', s: S0 + 20, line: S0 - 0.5, exit: 0, sa: S0 - 2 });
    left(12, 53.9); right(RB.RR, 107.8); left(12, 53.9); j.sb = S0 + 2; }
  straight(150); mark('sixty'); straight(80); mark('pullout');
  { const c = centre(0); junction('pullout', c, [0, 90, 180], { type: 'side', s: S0, exit: 0, sa: S0 - JR, sb: S0 + JR }); }
  straight(60); right(420, 14); straight(130);
  // ---- give way T onto the highway, turning right ----
  mark('tee');
  { const r = 11, c = centre(r - LANE); const j = junction('tee', c, [90, -90, 180], { type: 'tee', s: S0, line: S0 + r - LANE - 5.3, exit: -90, sa: S0 - 5 });
    j.arms[0].len = 330; right(r, 90); j.sb = S0 + 6; }
  mark('eighty'); straight(260); mark('bike'); straight(420);
  mark('bend0'); right(120, 70); mark('bend1');
  straight(290); mark('police'); straight(130); mark('hundred');
  left(650, 28); straight(260); mark('roo'); straight(120); right(700, 26);
  straight(80); mark('ot0'); straight(860); mark('ot1'); straight(140); mark('rest'); straight(90);
  mark('truck'); right(600, 30); straight(380); mark('truckoff');
  { const c = centre(0); junction('truckoff', c, [0, 90, 180], { type: 'side', s: S0, exit: 0, sa: S0 - JR, sb: S0 + JR, rural: true }); }
  straight(110); mark('rw80'); straight(170); mark('rw40'); straight(80); mark('rwstop'); straight(190); mark('rwend');
  straight(60); right(220, 62); straight(220); mark('rail'); straight(140); mark('sixty2'); straight(150);
  mark('bridge0'); straight(34); mark('bridge1'); straight(90); left(260, 24); straight(60);
  // ---- Ironbark, a village (50, then a 40 main street) ----
  mark('town2'); straight(190); mark('ball'); straight(200);
  mark('lights2');
  { const r = 12, c = centre(r - LANE); const j = junction('lights2', c, [0, 90, -90, 180], { type: 'lights', s: S0, line: S0 + r - LANE - JR - 1.2, exit: -90, sa: S0 + r - LANE - JR });
    right(r, 90); j.sb = S0 + JR - r + LANE; }
  straight(70); mark('forty2'); straight(170); mark('reverse'); straight(150); mark('forty3'); straight(60);
  mark('leftturn');
  { const r = 10, c = centre(r + LANE); const j = junction('leftturn', c, [0, 90, -90, 180], { type: 'cross', s: S0, line: S0 - 1, exit: 90, sa: S0 + r + LANE - JR });
    left(r, 90); j.sb = S0 + JR - r - LANE; }
  straight(110); mark('pull0'); straight(120); mark('pull1'); straight(120); mark('end');
  pts.push({ s: S0, x, z, psi, k: 0 });
  const len = S0;

  // ---- widths and lane line along the route ----
  const ramp = (s, a, b, t) => s <= a - t || s >= b + t ? 0 : s < a ? smooth((s - a + t) / t) : s > b ? smooth((b + t - s) / t) : 1;
  const smooth = t => t * t * (3 - 2 * t);
  const RW = [M.rwstop + 32, M.rwend - 28];
  const WIDE = [                                             // [from, to, taper, change of left edge, change of right edge, change of lane line]
    [M.bus - 10, M.bus + 10, 9, -2.9, 0, 0],
    [M.ot0, M.ot1 - 90, 90, -3.5, 0, -3.5],
    [M.rest - 45, M.rest + 25, 25, -5.5, 0, 0],
    [RW[0], RW[1], 20, 0, 0, 3.7],
    [M.bridge0, M.bridge1, 16, 1.85, -1.85, 1.85],
    [M.ball - 75, M.ball + 45, 4, -2.3, 0, 0],
    [M.reverse - 95, M.reverse + 70, 4, -4.6, 0, 0],
  ];
  const sum = (s, i) => { let v = 0; for (const w of WIDE) if (s > w[0] - w[2] && s < w[1] + w[2]) v += w[i] * ramp(s, w[0], w[1], w[2]); return v; };
  const edgeL = s => -LANE + sum(s, 3), edgeR = s => 3 * LANE + sum(s, 4), lane = s => sum(s, 5);
  const RURAL = [M.tee + 20, M.town2 - 40];                  // no kerb: a 1 m sealed shoulder each side
  const rural = s => s > RURAL[0] && s < RURAL[1];
  const shoulder = s => rural(s) && !(s > M.bridge0 - 18 && s < M.bridge1 + 18) ? 1 : 0;

  // ---- speed zones: [from, limit, reason]; a learner may not go over 90 whatever the sign says ----
  const LIMITS = [[0, 50], [M.school0, 40, 'school zone'], [M.school1, 50], [M.sixty, 60], [M.eighty, 80], [M.hundred, 100], [M.rw80, 80], [M.rw40, 40, 'roadworks'], [M.rwend, 80], [M.sixty2, 60], [M.town2, 50], [M.forty2, 40, 'high pedestrian activity area'], [M.forty3, 50]];
  const LEARNER = 90;
  const signed = s => { let v = LIMITS[0]; for (const l of LIMITS) if (s >= l[0]) v = l; return v; };
  const limit = s => Math.min(LEARNER, signed(s)[1]);

  // ---- centre line: solid stretches (no crossing) and broken ones; junction gaps are cut out when painted ----
  const SOLID = [[M.kids - 40, M.kids + 25], [M.tee - 60, M.tee], [M.bend0 - 130, M.bend1 + 60], [M.police - 40, M.police + 40], [M.roo + 100, M.ot1 + 60], [M.truck - 20, M.truckoff - 120], [M.rw40 - 40, M.rwend + 330], [M.rail - 90, M.rail + 40], [M.bridge0 - 90, M.bridge0], [M.bridge1, M.bridge1 + 200], [M.forty2, M.forty3]];
  const solid = s => SOLID.some(a => s >= a[0] && s <= a[1]);

  // ---- lookups ----
  const idx = s => { s = Math.max(0, Math.min(len - 0.001, s)); let i = Math.min(pts.length - 2, Math.floor(s / len * (pts.length - 1))); while (i > 0 && pts[i].s > s) i--; while (i < pts.length - 2 && pts[i + 1].s <= s) i++; return i; };
  function at(s, l = 0) {
    const i = idx(s), a = pts[i], b = pts[i + 1], t = (s - a.s) / (b.s - a.s), p = a.psi + (b.psi - a.psi) * t, r = rgt(p);
    return { x: a.x + (b.x - a.x) * t + r[0] * l, z: a.z + (b.z - a.z) * t + r[1] * l, psi: p, k: a.k };
  }
  // nearest point of the driving line to (px, pz), searched around `hint`
  function locate(px, pz, hint, back = 40, ahead = 60) {
    let best = 1e9, bi = 0; const i0 = idx(hint - back), i1 = idx(hint + ahead);
    for (let i = i0; i <= i1; i++) { const d = (pts[i].x - px) ** 2 + (pts[i].z - pz) ** 2; if (d < best) { best = d; bi = i; } }
    const p = pts[bi], f = fwd(p.psi), r = rgt(p.psi), dx = px - p.x, dz = pz - p.z, ds = dx * f[0] + dz * f[1];
    let l = dx * r[0] + dz * r[1]; if (p.k) l += p.k * ds * ds / 2;
    return { s: Math.max(0, Math.min(len, p.s + ds)), l, d: Math.sqrt(best), psi: p.psi + p.k * ds, k: p.k };
  }
  const local = (j, px, pz, a) => { const f = fwd(a), r = rgt(a), dx = px - j.cx, dz = pz - j.cz; return [dx * f[0] + dz * f[1], dx * r[0] + dz * r[1]]; };
  const inJunction = s => J.find(j => s > j.sa && s < j.sb);
  const FL1 = RB.RO + 9, FL0 = RB.RO - 1.2, FLW = 2.6;
  function onJunction(j, px, pz) {
    const d = Math.hypot(px - j.cx, pz - j.cz);
    if (d > 420) return false;
    for (const arm of j.arms) {
      const [u, v] = local(j, px, pz, arm.a), main = arm.rel === 180 || arm.rel === j.exit;
      if (u < 0 || u > (main ? 34 : arm.len)) continue;
      if (j.type === 'round') { if (u >= RB.RO - 3 && Math.abs(v) <= HWr + (u < FL1 ? FLW * Math.min(1, (FL1 - u) / (FL1 - FL0)) : 0)) return true; }
      else if (Math.abs(v) <= HWr + (j.rural ? 1 : 0)) return true;
    }
    if (j.type === 'round') return d <= RB.RO && d >= RB.RI;
    // kerb returns: the corner between two neighbouring arms is cut by a circle
    const [u, v] = local(j, px, pz, j.psi), au = Math.abs(u), av = Math.abs(v);
    if (au > JR || av > JR) return false;
    if (au <= HWr || av <= HWr) return j.arms.some(a => { const [p, q] = local(j, px, pz, a.a); return p >= 0 && Math.abs(q) <= HWr; }) || (au <= HWr && av <= HWr);
    const has = rel => j.arms.some(a => a.rel === rel);
    if (!has(u > 0 ? 0 : 180) || !has(v > 0 ? -90 : 90)) return false;
    return Math.hypot(au - JR, av - JR) >= FIL;
  }
  function onRoad(px, pz, hint) {
    const q = locate(px, pz, hint);
    if (!inJunction(q.s) && q.l >= edgeL(q.s) - shoulder(q.s) && q.l <= edgeR(q.s) + shoulder(q.s) && q.d < 30) return true;
    return J.some(j => Math.abs(j.s - hint) < 450 && onJunction(j, px, pz));
  }
  // stop for a wrong turn: distance along an arm that is neither the way in nor the way out
  function wrongArm(px, pz, hint) {
    for (const j of J) {
      if (Math.abs(j.s - hint) > 80) continue;
      for (const a of j.arms) { if (a.rel === 180 || a.rel === j.exit) continue; const [u, v] = local(j, px, pz, a.a); if (u > 21 && u < a.len + 40 && Math.abs(v) < 9) return j; }
    }
    return null;
  }
  return { pts, len, M, J, RB, HW: HWr, LANE, FIL, JR, FL1, FL0, FLW, RW, WIDE, LIMITS, LEARNER, at, locate, local, onRoad, onJunction, inJunction, wrongArm, SOLID, solid, edgeL, edgeR, lane, rural, shoulder, signed, limit, fwd, rgt, junction: n => J.find(j => j.name === n) };
})();
if (typeof module !== 'undefined') module.exports = ROUTE;
