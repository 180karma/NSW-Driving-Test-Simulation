// Vehicle dynamics: a bicycle model with tyre slip and grip limits, weight transfer, an automatic
// gearbox with a torque converter, brakes, rolling and air resistance. Kinematic at walking pace,
// where slip-based tyre models are unstable, blending to the dynamic model above ~5 km/h.
'use strict';
const PHYS = (() => {
  const g = 9.81;
  const C = {
    m: 1280, Iz: 1950, a: 1.05, b: 1.55,       // mass, yaw inertia, CG to front and rear axle
    hcg: 0.55, Cf: 64000, Cr: 70000, mu: 0.95,  // CG height, cornering stiffness (N/rad), road friction
    rw: 0.31, fd: 4.06, gears: [3.4, 2.0, 1.37, 1.03, 0.8], rev: 3.2, eff: 0.88,
    idle: 780, red: 6300, stall: 2300,          // engine speeds (rpm)
    maxSteer: 0.56, ratio: 15.5,                 // road-wheel lock (rad) and steering ratio
    cda: 0.66, crr: 0.013, brakeMax: 10500, creep: 520, revMax: 3.6,
    gas0: 0.6, gasFull: 28,                      // normal pedal position at rest, and the speed (m/s) where it reaches full
  };
  const L = C.a + C.b;
  const torque = rpm => { const x = Math.min(rpm, C.red) / 1000; return Math.max(0, 0.5 * (118 + 42 * x - 4.8 * x * x)); };

  function create() {
    return { x: 0, z: 0, psi: 0, vx: 0, vy: 0, r: 0, delta: 0, thr: 0, brk: 0, gear: 1, dir: 1, rpm: C.idle,
      ax: 0, ay: 0, pitch: 0, roll: 0, pitchV: 0, rollV: 0, bump: 0, offRoad: false, v: 0 };
  }

  // in: {up, down, left, right, hand, hard} booleans; up drives in the selected direction, down brakes; steerOverride: road-wheel angle or null
  function step(P, inp, dt, steerOverride) {
    const sub = 4, h = dt / sub;
    // pedals ramp like a foot, not a switch
    const gas = inp.up, brake = inp.down;
    // Keyboard accelerator: holding the key presses the pedal part way at low speed and further as the car speeds up,
    // so it pulls away like everyday driving. Shift gives full throttle.
    const gasTgt = !gas ? 0 : inp.hard ? 1 : Math.min(1, C.gas0 + (1 - C.gas0) * Math.pow(Math.abs(P.vx) / C.gasFull, 1.5));
    P.thr += (gasTgt - P.thr) * Math.min(1, dt * (gas ? (inp.hard ? 3.5 : 1.8) : 8));
    P.brakeHold = brake ? (P.brakeHold || 0) + dt : 0;
    // Keyboard brake: a tap brakes gently, a hold firmly (about 5.5 m/s²); full pressure with Shift held (emergency stop) or after a 2.5 s hold.
    // `long` (Road Trip) keeps a long hold firm rather than full, because stopping from 90 km/h takes over 4 s.
    const bh = P.brakeHold || 0;
    const brkTgt = !brake ? 0 : inp.hard ? 1 : Math.min(1, 0.45 + 0.25 * Math.min(bh, 1.2) / 1.2 + (inp.long ? 0 : 0.3) * Math.max(0, bh - 2.5) / 1.0);
    P.brk += (brkTgt - P.brk) * Math.min(1, dt * (brake ? 6 : 9));

    // steering: rate-limited, speed-sensitive lock, self-centring
    const sp = Math.abs(P.vx), lock0 = C.maxSteer / (1 + sp / 11);
    // above about 45 km/h the lock shrinks to what gives roughly 4.5 m/s² of cornering, so a key tap at 90 km/h is a nudge, not a swerve
    const hw = Math.max(0, Math.min(1, (sp - 12.5) / 6)), lock = lock0 + (Math.min(lock0, 4.5 * L / (sp * sp + 1) * 1.35) - lock0) * hw;
    // Road Trip: with no steering key held at speed, the wheel settles at the road's curve instead of dead ahead
    const rest = (inp.curve || 0) * hw;
    if (steerOverride !== null && steerOverride !== undefined) P.delta = steerOverride;
    else {
      const dir = (inp.left ? 1 : 0) - (inp.right ? 1 : 0), tgt = dir ? dir * lock + rest : rest;
      const rate = (dir ? 1.05 : 1.2 + sp * 0.12) * (1 + (lock / lock0 * 1.6 - 1) * hw);
      P.delta += Math.max(-rate * dt, Math.min(rate * dt, tgt - P.delta));
    }

    for (let i = 0; i < sub; i++) integrate(P, inp, h);
    P.v = P.vx;

    // body pitch and roll on a damped spring, driven by acceleration
    const tp = -P.ax * 0.0065, tr = -P.ay * 0.0075;
    P.pitchV += ((tp - P.pitch) * 90 - P.pitchV * 11) * dt; P.pitch += P.pitchV * dt;
    P.rollV += ((tr - P.roll) * 80 - P.rollV * 10) * dt; P.roll += P.rollV * dt;
  }

  function integrate(P, inp, h) {
    const vx = P.vx, sp = Math.abs(vx), dir = P.dir;
    // ---- engine, converter and gearbox ----
    const ratio = dir > 0 ? C.gears[P.gear - 1] : C.rev;
    const wheelRpm = sp / C.rw * 60 / (2 * Math.PI), coupled = wheelRpm * ratio * C.fd;
    const slipRpm = C.idle + P.thr * (C.stall - C.idle);
    P.rpm = Math.max(coupled, slipRpm * Math.max(0, 1 - coupled / slipRpm * 0.8), C.idle);
    const mult = 1 + 0.6 * Math.max(0, 1 - coupled / Math.max(slipRpm, 1)); // torque converter multiplication
    let Fx = 0;
    if ((dir > 0 && vx >= -0.2) || (dir < 0 && vx <= 0.2)) {
      // reverse is held to walking-to-jogging pace, as a learner would use it
      const revCut = dir < 0 ? Math.max(0, Math.min(1, (C.revMax - sp) / 1.5)) : 1;
      Fx += dir * torque(P.rpm) * P.thr * ratio * C.fd * C.eff * mult / C.rw * revCut;
      if (P.thr < 0.05 && P.brk < 0.05 && sp < 2.2) Fx += dir * C.creep * (1 - sp / 2.2);    // idle creep in gear
      if (P.thr < 0.05 && sp > 2.5) Fx -= Math.sign(vx) * Math.min(260, 55 * sp);           // engine braking
    }
    if (dir > 0) {
      const up = 1800 + 1900 * P.thr, down = 1000 + 1000 * P.thr;   // relaxed shift map, like a learner's automatic
      if (P.rpm > up && P.gear < 5 && coupled > up) P.gear++;
      else if (coupled < down && P.gear > 1) P.gear--;
    }
    // ---- resistances and brakes ----
    Fx -= Math.sign(vx) * (C.crr * C.m * g + 0.5 * 1.2 * C.cda * vx * vx);
    if (P.offRoad) Fx -= Math.sign(vx) * 0.12 * C.m * g;
    let brakeF = P.brk * C.brakeMax + (inp.hand ? 7000 : 0);
    // ---- tyre forces ----
    const Fzf = C.m * g * C.b / L - C.m * P.ax * C.hcg / L, Fzr = C.m * g - Fzf;
    let ax, ay, rdot, vydot;
    const blend = Math.min(1, Math.max(0, (sp - 1.2) / 2.5));
    if (blend > 0 && vx > 0) {
      const af = Math.atan2(P.vy + C.a * P.r, vx) - P.delta, ar = Math.atan2(P.vy - C.b * P.r, vx);
      const gripR = inp.hand ? 0.35 : 1;
      let Fyf = -C.Cf * af, Fyr = -C.Cr * ar;
      const capF = C.mu * Math.max(Fzf, 0), capR = C.mu * Math.max(Fzr, 0) * gripR;
      Fyf = Math.max(-capF, Math.min(capF, Fyf)); Fyr = Math.max(-capR, Math.min(capR, Fyr));
      const Fb = Math.min(brakeF, C.mu * C.m * g);
      ax = (Fx - Math.sign(vx) * Fb - Fyf * Math.sin(P.delta)) / C.m + P.vy * P.r;
      vydot = (Fyf * Math.cos(P.delta) + Fyr) / C.m - vx * P.r;
      rdot = (C.a * Fyf * Math.cos(P.delta) - C.b * Fyr) / C.Iz;
      ay = vydot + vx * P.r;
    }
    // kinematic model at low speed and in reverse
    const Fbk = Math.min(brakeF, C.mu * C.m * g);
    const axK = (Fx - (sp > 0.02 ? Math.sign(vx) * Fbk : 0)) / C.m;
    const rK = vx * Math.tan(P.delta) / L;
    if (blend > 0 && vx > 0) {
      P.vx += (ax * blend + axK * (1 - blend)) * h;
      P.vy += vydot * h * blend; P.vy *= (1 - (1 - blend) * 0.5);
      P.r += rdot * h * blend + (rK - P.r) * (1 - blend);
      P.ax = ax * blend + axK * (1 - blend); P.ay = ay * blend + vx * rK * (1 - blend);
    } else {
      // stop cleanly instead of oscillating around zero under braking
      const nv = vx + axK * h;
      P.vx = (Fbk > 0 && Math.sign(nv) !== Math.sign(vx) && vx !== 0) ? 0 : nv;
      if (Fbk > 400 && Math.abs(P.vx) < 0.05 && Math.abs(Fx) < Fbk) P.vx = 0;
      P.vy *= 0.5; P.r = rK; P.ax = axK; P.ay = vx * rK;
    }
    P.psi += P.r * h;
    // world motion: forward (-sin, -cos), left (-cos, sin)
    const fx = -Math.sin(P.psi), fz = -Math.cos(P.psi), lx = -Math.cos(P.psi), lz = Math.sin(P.psi);
    P.x += (fx * P.vx + lx * P.vy) * h; P.z += (fz * P.vx + lz * P.vy) * h;
  }
  // D/R selector: only when (nearly) stopped
  function toggleGear(P) { if (Math.abs(P.vx) < 0.5) { P.dir = -P.dir; P.gear = 1; return true; } return false; }
  return { C, create, step, toggleGear };
})();
