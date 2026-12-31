// The examiner: route phases, zone marking, fail items, signal and observation checks, practice hints.
// Rules follow the project's scoring spec (TfNSW Guide to the Driving Test); thresholds marked as guesses there are guesses here.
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

// ---- zones: the route is split like the real test sheet, and each zone is marked for five areas ----
// S speed management, P road position, D decision making, H/R hazard present / responded, C vehicle control.
const AREAS = ['S', 'P', 'D', 'H', 'R', 'C'];
const AREA_NAMES = { S: 'Speed management', P: 'Road position', D: 'Decision making', H: 'Hazard present', R: 'Responding to hazards', C: 'Vehicle control' };
const frontZ = () => P.z + fwdOf(P.psi)[1] * 2.1;
const ZONES = [
  { name: 'Moving off', next: () => S.phase !== 'start' && P.z < 172 },
  { name: 'Approach to the stop sign', straight: 'main', next: () => frontZ() < 40 },
  { name: 'Stop sign and left turn', next: () => S.phase === 'toRound' && P.x < -24 },
  { name: 'Road to the roundabout', straight: 'west', next: () => P.x < CX + 45 },
  { name: 'Roundabout approach and entry', next: () => S.phase === 'inRound' },
  { name: 'Around the roundabout and exit', next: () => S.phase === 'toFinish' && P.z < -32 },
  { name: 'Road ahead', straight: 'north', next: () => false },
];
// The two tests share the marking below. A course supplies its zones, hints, road surface and rules (js/trip-events.js adds 'trip').
const COURSES = { standard: { zones: ZONES, title: 'Standard test', onRoad: (x, z) => onRoad(x, z), limit: () => 50, hello: 'When you are ready, move off and drive straight ahead.' } };
let course = 'standard';
const newZone = i => ({ i, name: COURSES[course].zones[i].name, box: { S: true, P: true, D: true, C: true, H: false, R: true }, why: {}, overT: 0, slowT: 0, laneT: 0, harshT: 0 });
const zone = () => S.zones[S.zones.length - 1];
function lose(area, why) {
  const z = zone();
  if (S.done || !z.box[area]) return;
  z.box[area] = false; z.why[area] = why;
  HUD.log('err', `${z.name}: ${AREA_NAMES[area].toLowerCase()}. ${why}`);
}
function hazard() { zone().box.H = true; }
function score() {
  let actual = 0, possible = 0;
  for (const z of S.zones) {
    for (const a of ['S', 'P', 'D', 'C']) { possible++; if (z.box[a]) actual++; }
    if (z.box.H) { possible += 2; actual += 1 + (z.box.R ? 1 : 0); }   // H counts as a tick (guess in the spec)
  }
  return { actual, possible, pct: possible ? Math.round(actual / possible * 1000) / 10 : 0 };
}

function newDrive() {
  Object.assign(P, PHYS.create(), { x: -2.6, z: 200, psi: 0, yaw: 0, pitchH: -0.06, fov: 1.15 });
  S = { t: 0, phase: 'start', ind: 0, indSince: 0, look: {}, held: {}, pressed: {}, checks: [], fails: [], failItems: [], said: {}, stopped: false,
    stopChecked: false, over: 0, kerb: false, hit: false, rot: 0, lastAng: 0, wrongT: 0, done: false, paused: false, hintsShown: {}, hint: null,
    counts: { signal: 0, obs: 0 }, zones: [newZone(0)] };
  if (course === 'trip') TRIP.begin(); else TRAFFIC.reset();
}

// Signal and observation checks don't cost zone boxes; each miss adds to a counter, and the third
// miss of either kind records fail item 12 (signalling) or 19 (observation), as on the real test.
function check(kind, label, ok, why) {
  if (S.done) return;
  S.checks.push({ kind, label, ok, why });
  if (ok) { HUD.log('good', label); return; }
  HUD.log('err', `${label}: ${why}`);
  if (++S.counts[kind] === 3) fail(kind === 'signal' ? 'Frequently not signalling (3 signal errors)' : 'Frequently not doing observation checks (3 observation errors)', kind === 'signal' ? 12 : 19, false);
}
// ends: whether this fail item ends the test early in test mode (unsafe acts, per the spec's "Ends test" column)
function fail(label, item, ends) {
  if (S.done) return;
  S.fails.push(label); S.failItems.push({ label, item, ends, zone: zone().name });
  (S.failPos = S.failPos || []).push([label, +P.x.toFixed(1), +P.z.toFixed(1), +(P.vx * 3.6).toFixed(0), S.phase]);
  HUD.log('fail', `Fail item ${item}: ${label}`);
  if (mode === 'test' && ends) HUD.finish('Test ended: fail item');
}
function offRoute(msg) { S.offRoute = msg; HUD.finish('Off route'); }
function once(k, t) { if (!S.said[k]) { S.said[k] = 1; HUD.say(t); } }
// time for a traffic car to reach the conflict point, in seconds (Infinity if it has passed or is far away)
function crossTTA(a) { const along = (0 - a.x) * a.dir[0]; return along > -3 ? Math.max(0, along) / Math.max(a.v, 1) : Infinity; }
function ringTTA(a) { const arc = wrap(a.th + 0.3) * RR; return arc < 2.6 * RR ? Math.max(0, arc - 0.3 * RR) / Math.max(a.v, 1) : Infinity; }

function stepRules(dt) {
  const t = S.t, kmh = P.vx * 3.6, fz = frontZ();
  for (const k in S.held) if (t - S.held[k] >= 0.25) S.look[k] = t;
  if (course === 'trip') { TRIP.rules(dt); return; }

  // move to the next zone when its boundary is crossed
  const zi = zone().i;
  if (zi < ZONES.length - 1 && ZONES[zi].next()) S.zones.push(newZone(zi + 1));
  const z = zone(), Z = ZONES[z.i];

  // ---- fail items checked everywhere ----
  if (kmh >= 53) { S.over += dt; if (S.over > 2 && !S.speedFlag) { S.speedFlag = true; fail('Exceeded the 50 km/h speed limit', 5, false); } }
  else { S.over = 0; if (kmh < 48) S.speedFlag = false; }
  const off = corners().some(([x, zz]) => !onRoad(x, zz));
  P.offRoad = off;
  if (off && !S.kerb) { S.kerb = true; P.bump = 0.12; lose('C', 'Mounted the kerb.'); fail('Mounted the kerb', 3, false); } else if (!off) S.kerb = false;
  let hit = false;
  for (const a of TRAFFIC.ai) {
    if (!a.vis) continue;
    const rx = P.x - a.x, rz = P.z - a.z, ps = Math.atan2(-a.dir[0], -a.dir[1]);
    const along = rx * a.dir[0] + rz * a.dir[1], lat = rx * Math.cos(ps) - rz * Math.sin(ps);
    if (Math.abs(along) < 4 && Math.abs(lat) < 1.8) hit = true;
  }
  if (hit && !S.hit) { S.hit = true; lose('R', 'Collided with another vehicle.'); fail('Collision with another vehicle', 3, true); P.vx *= -0.3; P.vy = 0; P.r = 0; } else if (!hit) S.hit = false;
  if (S.done) return;

  // ---- zone marks ----
  // S: over the limit for more than a second (below the fail-item margin), or holding up traffic on a clear straight
  if (kmh > 50.5) { z.overT += dt; if (z.overT > 1) lose('S', 'Went over 50 km/h.'); }
  if (Z.straight && kmh < 30 && !(S.phase === 'start')) {
    const [fx, fzz] = fwdOf(P.psi);  // held up only by a vehicle ahead in our lane
    const blocked = TRAFFIC.ai.some(a => { if (!a.vis) return false; const dx = a.x - P.x, dz = a.z - P.z, ahead = dx * fx + dz * fzz; return ahead > 0 && ahead < 30 && Math.abs(dx * fzz - dz * fx) < 3; });
    if (!blocked) { if (P.ax < 0.35) z.slowT += dt; /* not while still picking up speed */ if (z.slowT > 6) lose('S', 'More than 20 km/h under the limit on a clear road.'); } else z.slowT = 0;
  } else z.slowT = 0;
  // P: keep near the centre of the left lane on the straights
  if (Z.straight && Math.abs(P.vx) > 2) {
    const offset = Z.straight === 'main' ? P.x + 1.85 : Z.straight === 'west' ? P.z - 1.85 : P.x - (CX - 1.85);
    if (Math.abs(offset) > 1.3) { z.laneT += dt; if (z.laneT > 1.5) lose('P', 'Drifted out of position in the lane.'); } else z.laneT = 0;
  }
  // C: smooth control, no over-revving or harsh braking
  if (P.rpm > 4000) lose('C', 'Over-revved the engine (above 4,000 rpm).');
  if (P.ax < -6 && P.vx > 1) { z.harshT += dt; if (z.harshT > 0.3) lose('C', 'Braked harshly (over 6 m/s²).'); } else z.harshT = 0;
  // H: a vehicle the driver has to deal with is around
  if (z.i === 2 && TRAFFIC.ai.some(a => a.vis && (a.kind === 'west' || a.kind === 'east') && crossTTA(a) < 5)) hazard();
  if (z.i === 4 && P.x < CX + 35 && TRAFFIC.ai.some(a => a.vis && onRing(a) && ringTTA(a) < 5)) hazard();

  switch (S.phase) {
    case 'start':
      if (P.vx > 0.6) {
        check('signal', 'Indicated right for 5 s before moving off', indFor(1, 5), 'indicate right for at least 5 seconds before pulling out');
        check('obs', 'Right mirror and blind spot before moving off', looked(['4'], 6) && looked(['5'], 6), 'check the right mirror (4) and over your right shoulder (5)');
        S.phase = 'toStop';
      } break;
    case 'toStop':
      if (P.z < 95) once('stop', 'At the stop sign, turn left.');
      if (fz < 14 && fz > 5 && Math.abs(P.vx) < 0.15) {
        S.stopped = true;
        if (!S.stopChecked) { S.stopChecked = true; if (fz - 5.2 > 1.0) lose('P', `Stopped ${(fz - 5.2).toFixed(1)} m short of the stop line (within 1 m).`); }
      }
      if (fz <= 5.2 && P.x < 1) {
        if (!S.stopped) fail('Did not stop at the stop sign', 1, false);
        const tta = Math.min(...TRAFFIC.ai.filter(a => a.vis && (a.kind === 'west' || a.kind === 'east')).map(crossTTA));
        if (tta < 2) { lose('D', 'Pulled out in front of approaching traffic.'); lose('R', 'Did not give way to approaching traffic.'); fail('Failed to give way at the stop sign', 2, true); }
        else if (tta < 3) lose('D', `Accepted a gap of ${tta.toFixed(1)} s (3 s or more needed).`);
        check('obs', 'Looked both ways at the stop sign', looked(['5'], 10) && looked(['1'], 10), 'look right (5) and left (1) along the cross road before going');
        check('signal', 'Left indicator in good time (3 s or more)', indFor(-1, 3), 'indicate left earlier on the approach');
        check('obs', 'Left mirror or shoulder check before turning', looked(['1', '2'], 10), 'check the left mirror (2) before turning left');
        if (!S.done) S.phase = 'junction';
      } break;
    case 'junction':
      if (P.x < -12) {
        if (P.z < 0) lose('P', 'Turned into the far side of the road.');
        S.phase = 'toRound'; once('rb', 'At the roundabout, take the third exit.');
      } else if (P.x > 12 || P.z < -12) offRoute('The examiner asked for a left turn at the stop sign.');
      break;
    case 'toRound': {
      const d = Math.hypot(P.x - CX, P.z);
      if (d < RO && P.x > CX) {
        if (kmh > 30) lose('S', `Entered the roundabout at ${Math.round(kmh)} km/h.`);
        check('signal', 'Right indicator on approach (3 s or more)', indFor(1, 3), 'indicate right on approach for an exit past 12 o\'clock');
        check('obs', 'Right mirror check before entering', looked(['4'], 10), 'check the right mirror (4) on approach');
        const tta = Math.min(...TRAFFIC.ai.filter(a => a.vis && onRing(a)).map(ringTTA));
        if (tta < 2) { lose('D', 'Entered in front of a vehicle on the roundabout.'); lose('R', 'Did not give way to a vehicle on the roundabout.'); fail('Failed to give way to a vehicle on the roundabout', 2, true); }
        else if (tta < 3) lose('D', `Entered with a gap of ${tta.toFixed(1)} s (3 s or more needed).`);
        if (!S.done) { S.phase = 'inRound'; S.rot = 0; S.lastAng = ang(P.x, P.z); }
      } else if (P.x > -5) offRoute('You turned back towards the start.');
      break;
    }
    case 'inRound': {
      const d = Math.hypot(P.x - CX, P.z), an = ang(P.x, P.z);
      let da = an - S.lastAng; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
      S.rot += da; S.lastAng = an;
      if (d < RI + 0.6) lose('P', 'Cut across the roundabout apron.');
      if (dt > 0 && da / dt > 0.12 && P.vx > 2) { S.wrongT += dt; if (S.wrongT > 0.6 && !S.wrongFlag) { S.wrongFlag = true; lose('P', 'Went the wrong way around the roundabout.'); fail('Drove the wrong way around the roundabout', 4, false); } } else S.wrongT = 0;
      if (d > RO) {
        if (P.z < 0 && Math.abs(P.x - CX) < HW + 1.5) {
          check('signal', 'Left indicator before exiting', S.ind === -1, 'switch to the left indicator before your exit');
          check('obs', 'Left mirror or shoulder check before exiting', looked(['1', '2'], 6), 'check the left mirror (2) before leaving');
          S.phase = 'toFinish'; once('fin', 'Follow the road ahead.');
        } else offRoute(P.x > CX + 5 ? 'You left by the exit you came in on.' : 'The examiner asked for the third exit.');
      } break;
    }
    case 'toFinish':
      if (P.z < -60 && !S.cancelChecked) { S.cancelChecked = true; check('signal', 'Indicator cancelled after the exit', S.ind === 0, 'cancel the indicator once you are straight'); }
      if (P.z < -95) HUD.finish('Drive complete');
      break;
  }
}

// Practice-mode hints. A hint with modal pauses the drive the first time it appears; afterwards its
// steps stay in the bar at the top and light up as the driver does them.
const HINTS = [
  { id: 'moveoff', when: () => S.phase === 'start', title: 'Moving off from the kerb', text: 'Signal right for at least 5 seconds before you pull out, and make sure the lane beside and behind you is clear.', steps: [
    { key: 'E', label: 'Right indicator on for 5 s', done: () => indFor(1, 5) || (S.phase !== 'start' && S.ind === 1) },
    { key: '4', label: 'Check the right mirror', done: () => looked(['4'], 8) },
    { key: '5', label: 'Right shoulder check', done: () => looked(['5'], 8) },
    { key: 'W', label: 'Move off gently', done: () => S.phase !== 'start' }] },
  { id: 'cancel0', modal: false, when: () => S.phase === 'toStop' && P.z > 110 && S.ind === 1, title: 'You are in the lane', steps: [
    { key: 'E', label: 'Indicator off', done: () => S.ind === 0 }] },
  { id: 'stop', when: () => S.phase === 'toStop' && P.z < 78, title: 'Stop sign ahead: turn left', text: 'A stop sign means a full stop just behind the line (within 1 m), even when the road looks clear. Brake smoothly.', steps: [
    { key: 'Q', label: 'Left indicator on', done: () => S.ind === -1 },
    { key: '2', label: 'Check the left mirror', done: () => looked(['2', '1'], 10) },
    { key: 'S', label: 'Stop fully, within 1 m of the line', done: () => S.stopped }] },
  { id: 'giveway', when: () => S.phase === 'toStop' && S.stopped, title: 'Give way, then turn left', text: 'Give way to traffic from both directions on the cross road. Look both ways and wait for a gap of at least 3 seconds.', steps: [
    { key: '5', label: 'Look right', done: () => looked(['5', '4'], 8) },
    { key: '1', label: 'Look left', done: () => looked(['1'], 8) },
    { key: 'W', label: 'Turn left when clear', done: () => S.phase !== 'toStop' }] },
  { id: 'cancel1', modal: false, when: () => S.phase === 'toRound' && P.x > CX + 80 && S.ind !== 0, title: 'Turn complete', steps: [
    { key: 'Q', label: 'Indicator off', done: () => S.ind === 0 }] },
  { id: 'round', when: () => S.phase === 'toRound' && P.x < CX + 75, title: 'Roundabout: third exit', text: 'For an exit past twelve o\'clock, signal right on the approach. Give way to every vehicle already on the roundabout.', steps: [
    { key: 'E', label: 'Right indicator on', done: () => S.ind === 1 },
    { key: '4', label: 'Check the right mirror', done: () => looked(['4'], 10) },
    { key: 'S', label: 'Slow to about 20 km/h', done: () => P.vx * 3.6 < 25 },
    { key: '—', label: 'Wait for a 3 s gap', done: () => S.phase !== 'toRound' },
    { key: 'W', label: 'Enter when the way is clear', done: () => S.phase !== 'toRound' }] },
  { id: 'exit', when: () => S.phase === 'inRound' && S.rot < -2.2, title: 'Your exit is next', text: 'Signal left before you leave the roundabout, and check your left mirror.', steps: [
    { key: 'Q', label: 'Left indicator on', done: () => S.ind === -1 },
    { key: '2', label: 'Check the left mirror', done: () => looked(['2', '1'], 6) }] },
  { id: 'cancel2', modal: false, when: () => S.phase === 'toFinish' && S.ind !== 0, title: 'Exit complete', steps: [
    { key: 'Q', label: 'Indicator off', done: () => S.ind === 0 }] },
];
function stepHints() {
  if (mode !== 'practice' || S.done) return;
  for (const h of COURSES[course].hints || HINTS) {
    if (S.hintsShown[h.id] || !h.when()) continue;
    S.hintsShown[h.id] = true; S.hint = h;
    if (h.modal !== false) HUD.openHint(h);
    break;
  }
}
