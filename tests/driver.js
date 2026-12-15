// In-page scripted driver used by tests/run.js. It is injected into the page as a string, so it must not
// use Node APIs. window.__drive(opts) drives one route and resolves with the examiner's marks.
window.__drive = async function drive(o = {}) {
  const sim = __sim, P = sim.P, K = sim.KEYS, S = () => sim.S;
  const opt = Object.assign({
    mode: 'practice', cruise: 40, spike: null,
    moveoff: { ind: true, mirror: true, shoulder: true },
    stop: 'full',            // full | none | early (stops 30 m short, then rolls through)
    cross: 'wait',           // wait | pullout (a car is placed so the driver pulls out in front of it)
    left: { ind: 'early', mirror: true },   // ind: early | late | none
    junction: 'left',        // left | right | straight
    round: { ind: true, mirror: true, gw: 'wait', exit: 3, wrongWay: false },  // gw: wait | cut
    exit: { ind: true, mirror: true }, cancel: true,
    kerb: false, collide: false, maxT: 120,
  }, o);
  for (const k of ['moveoff', 'left', 'round', 'exit']) opt[k] = Object.assign({}, drive.defaults[k], o[k] || {});

  sim.GAME.begin(opt.mode);
  window.__manual = true; window.__auto = true;
  // hint cards pause the real game loop; the test steps the simulation directly, so close them
  const closeHints = () => { if (S().paused) sim.HUD.closeHint(); };

  const CXr = -130, R = 11.5, TA = sim.TRAFFIC;
  const wrap = a => { a %= 2 * Math.PI; return a < 0 ? a + 2 * Math.PI : a; };
  // ---- build the path for the chosen route ----
  const path = [];
  for (let z = 200; z >= 14; z -= 2) path.push([-1.85 + (z > 150 ? -0.75 * (z - 150) / 50 : 0), z]);
  if (opt.kerb) path.splice(10, 30, ...Array.from({ length: 30 }, (_, i) => [-1.85 - Math.min(i, 8) * 0.6, 180 - i * 2]));
  if (opt.junction === 'left') {
    for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2, r = 10; path.push([-1.85 - r + r * Math.cos(a), 1.85 + r - r * Math.sin(a)]); }
    for (let x = -14; x >= CXr + 19; x -= 2) path.push([x, 1.85]);
    if (opt.round.wrongWay) {
      for (let th = 0.3; th <= Math.PI / 2 - 0.3; th += 0.08) path.push([CXr + R * Math.cos(th), -R * Math.sin(th)]);
    } else {
      const exitTh = [null, -Math.PI / 2, -Math.PI, -Math.PI * 1.5][opt.round.exit];
      for (let th = -0.25; th >= exitTh + 0.3; th -= 0.08) path.push([CXr + R * Math.cos(th), -R * Math.sin(th)]);
    }
    const ex = opt.round.wrongWay ? 3 : opt.round.exit;
    if (ex === 3) for (let z = -17; z >= -130; z -= 2) path.push([CXr - 1.85, z]);
    if (ex === 2) for (let x = CXr - 17; x >= CXr - 120; x -= 2) path.push([x, 1.85]);
    if (ex === 1) for (let z = 17; z <= 120; z += 2) path.push([CXr + 1.85, z]);
  } else if (opt.junction === 'right') {
    for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2, r = 9.85; path.push([8 - r * Math.cos(a), 8 - r * Math.sin(a)]); }
    for (let x = 10; x <= 120; x += 2) path.push([x, -1.85]);
  } else for (let z = 12; z >= -120; z -= 2) path.push([-1.85, z]);

  if (opt.collide) { const e = TA.ai.find(a => a.kind === 'east'); Object.assign(e, { kind: 'parked', x: -45, z: 1.85, dir: [-1, 0], v: 0, vmax: 0, vis: true }); }

  let wi = 0, stopHeld = 0, earlyStopped = false, spikeT = 0, cut = false, pulled = false, maxKmh = 0;
  const look = k => { S().look[k] = S().t; }, ind = d => { if (S().ind !== d) { S().ind = d; S().indSince = S().t; } };
  for (let i = 0; i < opt.maxT * 30 && !S().done; i++) {
    closeHints();
    const dt = 1 / 30;
    while (wi < path.length - 1 && Math.hypot(path[wi][0] - P.x, path[wi][1] - P.z) < 6) wi++;
    const [tx, tz] = path[wi], fx = -Math.sin(P.psi), fz = -Math.cos(P.psi), dx = tx - P.x, dz = tz - P.z, ld = Math.hypot(dx, dz);
    const alpha = Math.atan2(-(fx * dz - fz * dx), fx * dx + fz * dz);
    P.autoDelta = Math.max(-0.56, Math.min(0.56, Math.atan(2 * 2.6 * Math.sin(alpha) / Math.max(ld, 3))));
    let vt = opt.cruise / 3.6; const ph = S().phase, front = P.z - 2.1;
    if (ph === 'start') {
      if (opt.moveoff.ind) ind(1); if (opt.moveoff.mirror) look('4'); if (opt.moveoff.shoulder) look('5');
    }
    if (opt.spike && P.z < 185 && spikeT < opt.spike.secs) { vt = opt.spike.kmh / 3.6; if (P.vx * 3.6 >= Math.min(opt.spike.kmh - 1, 53)) spikeT += dt; }
    if (ph === 'toStop') {
      if (P.z < 150 && S().ind === 1) ind(0);
      if (opt.left.ind === 'early' && P.z < 40 && opt.junction === 'left') ind(-1);
      if (opt.junction === 'right' && P.z < 40) ind(1);
      if (opt.left.mirror && P.z < 22) look('2');
      if (opt.stop === 'early' && !earlyStopped) { vt = Math.max(0, Math.min(vt, (front - 32) * 0.7)); if (front < 33 && Math.abs(P.vx) < 0.1) earlyStopped = true; }
      else if (opt.stop === 'early') vt = 3;
      if (opt.stop === 'full') {
        vt = Math.max(0, Math.min(vt, (front - 5.8) * 0.7));
        if (front < 7) {
          vt = 0; if (Math.abs(P.vx) < 0.1) stopHeld += dt;
          if (stopHeld > 1.5) {
            if (opt.cross === 'pullout') { if (!pulled) { const w = TA.ai.find(a => a.kind === 'west' || a.kind === 'south' || a.kind === 'wring'); Object.assign(w, { kind: 'west', x: 22, z: 1.85, v: 12.5, vis: true }); pulled = true; } vt = 4; }
            else { const busy = TA.ai.some(a => a.vis && (a.kind === 'west' || a.kind === 'east') && (() => { const al = (0 - a.x) * a.dir[0]; return al > -5 && al / Math.max(a.v, 1) < 4.5; })()); vt = busy ? 0 : 4; }
            if (opt.left.ind === 'late' && vt > 0) ind(-1);
          }
        }
      }
    }
    if (ph === 'junction') vt = 4;
    if (ph === 'toRound') {
      vt = P.x < CXr + 40 ? 5 : Math.min(vt, 11);
      if (P.x < -20 && P.x > CXr + 70) ind(0);
      if (P.x < CXr + 60 && opt.round.ind) ind(opt.round.wrongWay || opt.round.exit === 3 ? 1 : opt.round.exit === 1 ? -1 : 0);
      if (P.x < CXr + 30 && opt.round.mirror) look('4');
      const ring = TA.ai.filter(a => a.vis && (a.kind === 'ring' || a.kind === 'wring'));
      if (opt.round.gw === 'cut') { if (!cut && P.x < CXr + 19.5) { const r = TA.ai.find(a => a.kind === 'ring'); r.th = 0.7; r.v = 7; cut = true; } }
      else if (P.x < CXr + 24 && ring.some(a => wrap(a.th + 0.3) < 2.4)) vt = Math.max(0, (P.x - (CXr + 19)) * 0.8);
    }
    if (ph === 'inRound') { vt = 6; if (S().rot < -2.6 || (opt.round.exit < 3 && S().rot < -0.6)) { if (opt.exit.ind) ind(-1); if (opt.exit.mirror) look('2'); } }
    if (ph === 'toFinish') { vt = 9; if (P.z < -30 && opt.cancel) ind(0); }
    K.w = P.vx < vt - 0.3; K.s = vt === 0 || P.vx > vt + 0.8;
    sim.step(dt); maxKmh = Math.max(maxKmh, P.vx * 3.6);
    if (i % 90 === 0) await new Promise(r => setTimeout(r, 0));
  }
  K.w = K.s = false;
  const s = S();
  return { done: s.done, phase: s.phase, fails: s.fails, failPos: s.failPos, errors: s.checks.filter(c => !c.ok).map(c => c.label), checks: s.checks.length,
    off: s.offRoute || null, pos: [+P.x.toFixed(1), +P.z.toFixed(1)], title: document.querySelector('#rTitle').textContent, t: +s.t.toFixed(1), maxKmh: +maxKmh.toFixed(1) };
};
window.__drive.defaults = {
  moveoff: { ind: true, mirror: true, shoulder: true },
  left: { ind: 'early', mirror: true },
  round: { ind: true, mirror: true, gw: 'wait', exit: 3, wrongWay: false },
  exit: { ind: true, mirror: true },
};

// Physics checks run straight against PHYS with a fresh car, no world involved.
window.__physics = function () {
  const out = {}, dt = 1 / 60, run = (P, inp, secs, until) => { for (let t = 0; t < secs; t += dt) { PHYS.step(P, inp, dt, null); if (until && until(P)) return t; } return secs; };
  const none = { up: false, down: false, left: false, right: false, hand: false };
  { const P = PHYS.create(); run(P, none, 6); out.creepKmh = P.vx * 3.6; }
  { const P = PHYS.create(); run(P, { ...none, down: true }, 6); out.heldKmh = P.vx * 3.6; }
  { const P = PHYS.create(); out.to50 = run(P, { ...none, up: true }, 30, p => p.vx * 3.6 >= 50); out.gearAt50 = P.gear; out.rpmAt50 = P.rpm; }
  { const P = PHYS.create(); run(P, { ...none, up: true }, 30, p => p.vx * 3.6 >= 50); const z0 = P.z; out.brakeTime = run(P, { ...none, down: true }, 10, p => p.vx <= 0); out.brakeDist = Math.abs(P.z - z0); }
  { const P = PHYS.create(); out.gearToggleAtRest = PHYS.toggleGear(P); run(P, { ...none, up: true }, 3); out.reverseKmh = P.vx * 3.6; }
  { const P = PHYS.create(); run(P, { ...none, up: true }, 30, p => p.vx * 3.6 >= 30); out.gearToggleMoving = PHYS.toggleGear(P); }
  { const P = PHYS.create(); run(P, { ...none, up: true }, 30, p => p.vx * 3.6 >= 30); const psi0 = P.psi; let maxAy = 0;
    for (let t = 0; t < 3; t += dt) { PHYS.step(P, { ...none, left: true }, dt, null); maxAy = Math.max(maxAy, Math.abs(P.ay)); }
    out.leftTurnDpsi = P.psi - psi0; out.maxLatG = maxAy / 9.81; }
  { const P = PHYS.create(); run(P, { ...none, up: true }, 30, p => p.vx * 3.6 >= 40); out.handbrakeTime = run(P, { ...none, hand: true }, 10, p => p.vx <= 0.05); }
  { const P = PHYS.create(); run(P, { ...none, up: true }, 60); out.topKmh = P.vx * 3.6; out.topGear = P.gear; }
  return out;
};
