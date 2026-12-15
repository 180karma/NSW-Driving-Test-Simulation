// The examiner: route phases, fail items, checks, and the practice-mode hints.
'use strict';
const P = PHYS.create();
let S = null;            // per-drive test state
let mode = 'practice';
const { ang, wrap, onRing } = TRAFFIC;

const looked = (ks, sec) => ks.some(k => S.look[k] !== undefined && S.t - S.look[k] <= sec);
const indFor = (dir, sec) => S.ind === dir && S.t - S.indSince >= sec;
const fwdOf = psi => [-Math.sin(psi), -Math.cos(psi)];
function corners() {
  const [fx, fz] = fwdOf(P.psi), rx = -fz, rz = fx;
  return [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [P.x + fx * 2.1 * a + rx * 0.9 * b, P.z + fz * 2.1 * a + rz * 0.9 * b]);
}

function newDrive() {
  Object.assign(P, PHYS.create(), { x: -2.6, z: 200, psi: 0, yaw: 0, pitchH: -0.06, fov: 1.15 });
  S = { t: 0, phase: 'start', ind: 0, indSince: 0, look: {}, held: {}, pressed: {}, checks: [], fails: [], said: {}, stopped: false,
    over: 0, kerb: false, hit: false, rot: 0, lastAng: 0, wrongT: 0, done: false, paused: false, hintsShown: {}, hint: null };
  TRAFFIC.reset();
}

function check(area, label, ok, why) { if (S.done) return; S.checks.push({ area, label, ok, why }); HUD.log(ok ? 'good' : 'err', ok ? label : `${label}: ${why}`); }
function fail(label) { if (S.done) return; S.fails.push(label); (S.failPos = S.failPos || []).push([label, +P.x.toFixed(1), +P.z.toFixed(1), +(P.vx * 3.6).toFixed(0), S.phase]); HUD.log('fail', 'Fail item: ' + label); if (mode === 'test') HUD.finish('Test ended: fail item'); }
function offRoute(msg) { S.offRoute = msg; HUD.finish('Off route'); }
function once(k, t) { if (!S.said[k]) { S.said[k] = 1; HUD.say(t); } }

function stepRules(dt) {
  const t = S.t, kmh = P.vx * 3.6, [fx, fz] = fwdOf(P.psi), frontZ = P.z + fz * 2.1;
  for (const k in S.held) if (t - S.held[k] >= 0.25) S.look[k] = t;
  // speeding: 3 km/h or more over the 50 limit for 2 seconds
  if (kmh >= 53) { S.over += dt; if (S.over > 2 && !S.speedFlag) { S.speedFlag = true; fail('Exceeded the 50 km/h speed limit'); } }
  else { S.over = 0; if (kmh < 48) S.speedFlag = false; }
  const off = corners().some(([x, z]) => !onRoad(x, z));
  P.offRoad = off;
  if (off && !S.kerb) { S.kerb = true; P.bump = 0.12; fail('Mounted the kerb'); } else if (!off) S.kerb = false;
  let hit = false;
  for (const a of TRAFFIC.ai) {
    if (!a.vis) continue;
    const rx = P.x - a.x, rz = P.z - a.z, ps = Math.atan2(-a.dir[0], -a.dir[1]);
    const along = rx * a.dir[0] + rz * a.dir[1], lat = rx * Math.cos(ps) - rz * Math.sin(ps);
    if (Math.abs(along) < 4 && Math.abs(lat) < 1.8) hit = true;
  }
  if (hit && !S.hit) { S.hit = true; fail('Collision with another vehicle'); P.vx *= -0.3; P.vy = 0; P.r = 0; } else if (!hit) S.hit = false;
  if (S.done) return;

  switch (S.phase) {
    case 'start':
      if (P.vx > 0.6) {
        check('Moving off', 'Right indicator before moving off', S.ind === 1, 'indicate right before pulling out from the kerb');
        check('Moving off', 'Right mirror and blind spot before moving off', looked(['4'], 6) && looked(['5'], 6), 'check the right mirror (4) and over your right shoulder (5)');
        S.phase = 'toStop';
      } break;
    case 'toStop':
      if (P.z < 95) once('stop', 'At the stop sign, turn left.');
      if (frontZ < 14 && frontZ > 5 && Math.abs(P.vx) < 0.15) S.stopped = true;
      if (frontZ <= 5.2 && P.x < 1) {
        if (!S.stopped) fail('Did not stop at the stop sign');
        const late = TRAFFIC.ai.find(a => a.vis && (a.kind === 'west' || a.kind === 'east') && (() => { const along = (0 - a.x) * a.dir[0]; return along > -3 && along / Math.max(a.v, 1) < 3; })());
        if (late) fail('Failed to give way at the stop sign');
        check('Left turn', 'Left indicator in good time (2 s or more)', indFor(-1, 2), 'indicate left earlier on the approach');
        check('Left turn', 'Left mirror or shoulder check before turning', looked(['1', '2'], 10), 'check the left mirror (2) before turning left');
        S.phase = 'junction';
      } break;
    case 'junction':
      if (P.x < -12) { S.phase = 'toRound'; once('rb', 'At the roundabout, take the third exit.'); }
      else if (P.x > 12 || P.z < -12) offRoute('The examiner asked for a left turn at the stop sign.');
      break;
    case 'toRound': {
      const d = Math.hypot(P.x - CX, P.z);
      if (d < RO && P.x > CX) {
        check('Roundabout', 'Right indicator on approach (2 s or more)', indFor(1, 2), 'indicate right on approach for an exit past 12 o\'clock');
        check('Roundabout', 'Right mirror check before entering', looked(['4'], 10), 'check the right mirror (4) on approach');
        if (TRAFFIC.ai.some(a => a.vis && onRing(a) && wrap(a.th + 0.3) < 1.55)) fail('Failed to give way to a vehicle on the roundabout');
        S.phase = 'inRound'; S.rot = 0; S.lastAng = ang(P.x, P.z);
      } else if (P.x > -5) offRoute('You turned back towards the start.');
      break;
    }
    case 'inRound': {
      const d = Math.hypot(P.x - CX, P.z), an = ang(P.x, P.z);
      let da = an - S.lastAng; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
      S.rot += da; S.lastAng = an;
      if (dt > 0 && da / dt > 0.12 && P.vx > 2) { S.wrongT += dt; if (S.wrongT > 0.6 && !S.wrongFlag) { S.wrongFlag = true; fail('Drove the wrong way around the roundabout'); } } else S.wrongT = 0;
      if (d > RO) {
        if (P.z < 0 && Math.abs(P.x - CX) < HW + 1.5) {
          check('Roundabout', 'Left indicator before exiting', S.ind === -1, 'switch to the left indicator before your exit');
          check('Roundabout', 'Left mirror or shoulder check before exiting', looked(['1', '2'], 6), 'check the left mirror (2) before leaving');
          S.phase = 'toFinish'; once('fin', 'Follow the road ahead.');
        } else offRoute(P.x > CX + 5 ? 'You left by the exit you came in on.' : 'The examiner asked for the third exit.');
      } break;
    }
    case 'toFinish':
      if (P.z < -60 && !S.cancelChecked) { S.cancelChecked = true; check('Roundabout', 'Indicator cancelled after the exit', S.ind === 0, 'cancel the indicator once you are straight'); }
      if (P.z < -95) HUD.finish('Drive complete');
      break;
  }
}

// Practice-mode hints. A hint with modal pauses the drive the first time it appears; afterwards its
// steps stay in the bar at the top and light up as the driver does them.
const HINTS = [
  { id: 'moveoff', when: () => S.phase === 'start', title: 'Moving off from the kerb', text: 'Before you pull out, signal and make sure the lane beside and behind you is clear.', steps: [
    { key: 'E', label: 'Right indicator on', done: () => S.ind === 1 },
    { key: '4', label: 'Check the right mirror', done: () => looked(['4'], 8) },
    { key: '5', label: 'Right shoulder check', done: () => looked(['5'], 8) },
    { key: 'W', label: 'Move off gently', done: () => S.phase !== 'start' }] },
  { id: 'cancel0', modal: false, when: () => S.phase === 'toStop' && P.z > 110 && S.ind === 1, title: 'You are in the lane', steps: [
    { key: 'E', label: 'Indicator off', done: () => S.ind === 0 }] },
  { id: 'stop', when: () => S.phase === 'toStop' && P.z < 78, title: 'Stop sign ahead: turn left', text: 'A stop sign means a full stop behind the line, even when the road looks clear.', steps: [
    { key: 'Q', label: 'Left indicator on', done: () => S.ind === -1 },
    { key: '2', label: 'Check the left mirror', done: () => looked(['2', '1'], 10) },
    { key: 'S', label: 'Stop fully behind the line', done: () => S.stopped }] },
  { id: 'giveway', when: () => S.phase === 'toStop' && S.stopped, title: 'Give way, then turn left', text: 'Give way to traffic from both directions on the cross road. Look both ways and go when there is a safe gap.', steps: [
    { key: '5', label: 'Look right', done: () => looked(['5', '4'], 8) },
    { key: '1', label: 'Look left', done: () => looked(['1'], 8) },
    { key: 'W', label: 'Turn left when clear', done: () => S.phase !== 'toStop' }] },
  { id: 'cancel1', modal: false, when: () => S.phase === 'toRound' && P.x > CX + 80 && S.ind !== 0, title: 'Turn complete', steps: [
    { key: 'Q', label: 'Indicator off', done: () => S.ind === 0 }] },
  { id: 'round', when: () => S.phase === 'toRound' && P.x < CX + 75, title: 'Roundabout: third exit', text: 'For an exit past twelve o\'clock, signal right on the approach. Give way to every vehicle already on the roundabout.', steps: [
    { key: 'E', label: 'Right indicator on', done: () => S.ind === 1 },
    { key: '4', label: 'Check the right mirror', done: () => looked(['4'], 10) },
    { key: 'S', label: 'Slow to about 20 km/h', done: () => P.vx * 3.6 < 25 },
    { key: 'W', label: 'Enter when the way is clear', done: () => S.phase !== 'toRound' }] },
  { id: 'exit', when: () => S.phase === 'inRound' && S.rot < -2.2, title: 'Your exit is next', text: 'Signal left before you leave the roundabout, and check your left mirror.', steps: [
    { key: 'Q', label: 'Left indicator on', done: () => S.ind === -1 },
    { key: '2', label: 'Check the left mirror', done: () => looked(['2', '1'], 6) }] },
  { id: 'cancel2', modal: false, when: () => S.phase === 'toFinish' && S.ind !== 0, title: 'Exit complete', steps: [
    { key: 'Q', label: 'Indicator off', done: () => S.ind === 0 }] },
];
function stepHints() {
  if (mode !== 'practice' || S.done) return;
  for (const h of HINTS) {
    if (S.hintsShown[h.id] || !h.when()) continue;
    S.hintsShown[h.id] = true; S.hint = h;
    if (h.modal !== false) HUD.openHint(h);
    break;
  }
}
