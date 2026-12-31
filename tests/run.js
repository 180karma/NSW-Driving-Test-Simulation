// Scenario test suite: drives the route many ways in headless Chrome and checks the examiner's marks.
// Usage: node tests/run.js [name-filter]
// Env: CHROME (browser path), PLAYWRIGHT (module path), BABYLON_JS (local babylon.js for offline runs)
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');

const has = (list, s) => list.some(x => x.includes(s));
// want: fails / allowFails (substrings), errors (missed signal or observation checks), lost / allowLost
// (zone marks like "2P" = zone 2, road position), title, off, pass
const expectExactly = (want) => r => {
  const p = [];
  for (const w of want.fails || []) if (!has(r.fails, w)) p.push(`expected fail item "${w}"`);
  for (const f of r.fails) if (!(want.fails || []).some(w => f.includes(w)) && !(want.allowFails || []).some(w => f.includes(w))) p.push(`unexpected fail item "${f}"`);
  for (const w of want.errors || []) if (!has(r.errors, w)) p.push(`expected error "${w}"`);
  for (const e of r.errors) if (!(want.errors || []).some(w => e.includes(w))) p.push(`unexpected error "${e}"`);
  for (const l of want.lost || []) if (!r.lost.includes(l)) p.push(`expected zone mark ${l} lost`);
  for (const l of r.lost) if (!(want.lost || []).includes(l) && !(want.allowLost || []).some(a => l === a || (a.length === 1 && l.endsWith(a)))) p.push(`unexpected zone mark ${l} lost`);
  if (want.title && !r.title.startsWith(want.title)) p.push(`expected result "${want.title}", got "${r.title}"`);
  if (want.off !== undefined && !(r.off || '').includes(want.off)) p.push(`expected off route "${want.off}", got "${r.off}"`);
  if (want.pass !== undefined && (r.title.endsWith('Pass') !== want.pass)) p.push(`expected ${want.pass ? 'a pass' : 'a fail'}, got "${r.title}" at ${r.score}%`);
  if (!r.done) p.push('drive did not finish');
  return p;
};
const ok = (extra = {}) => expectExactly({ title: 'Drive complete', pass: true, ...extra });
// After a crash, the driver is knocked off the line, so kerb and position marks may follow.
const crash = { allowFails: ['Collision', 'Mounted the kerb'], allowLost: ['P', 'C'] };

// Scoring follows the real test: 7 zones marked for S, P, D, C (and H, R when there is a hazard);
// pass = 90% of marks and no fail items. Missed signals and observations count toward fail items 12 and 19.
const SCENARIOS = [
  // clean drives
  { name: 'clean drive, practice mode', opts: {}, expect: ok() },
  { name: 'clean drive, test mode', opts: { mode: 'test' }, expect: ok() },
  { name: 'clean drive at 35 km/h', opts: { cruise: 35 }, expect: ok() },
  // signals and observation: single misses are recorded but do not fail the drive
  { name: 'moves off without indicating', opts: { moveoff: { ind: false } }, expect: ok({ errors: ['Indicated right for 5 s before moving off'] }) },
  { name: 'moves off without mirror or head check', opts: { moveoff: { mirror: false, shoulder: false } }, expect: ok({ errors: ['Right mirror and blind spot'] }) },
  { name: 'moves off with mirror but no head check', opts: { moveoff: { shoulder: false } }, expect: ok({ errors: ['Right mirror and blind spot'] }) },
  { name: 'indicates left too late', opts: { left: { ind: 'late' } }, expect: ok({ errors: ['Left indicator in good time'] }) },
  { name: 'no mirror check before the left turn (but looks both ways)', opts: { left: { mirror: false } }, expect: ok() },
  { name: 'no mirror or head checks at the stop sign', opts: { left: { mirror: false }, headcheck: false }, expect: ok({ errors: ['Looked both ways at the stop sign', 'Left mirror or shoulder check before turning'] }) },
  { name: 'does not look both ways at the stop sign', opts: { headcheck: false }, expect: ok({ errors: ['Looked both ways at the stop sign'] }) },
  { name: 'no right indicator for the third exit', opts: { round: { ind: false } }, expect: ok({ errors: ['Right indicator on approach'] }) },
  { name: 'no right mirror check before entering', opts: { round: { mirror: false } }, expect: ok({ errors: ['Right mirror check before entering'] }) },
  { name: 'no left mirror before exiting', opts: { exit: { mirror: false } }, expect: ok({ errors: ['Left mirror or shoulder check before exiting'] }) },
  { name: 'leaves the indicator on after the exit', opts: { cancel: false }, expect: ok({ errors: ['Indicator cancelled after the exit'] }) },
  { name: 'two signal errors: still a pass', opts: { exit: { ind: false }, cancel: false }, expect: ok({ errors: ['Left indicator before exiting', 'Indicator cancelled after the exit'] }) },
  { name: 'three signal errors: fail item 12', opts: { moveoff: { ind: false }, left: { ind: 'none' }, round: { ind: false } }, expect: expectExactly({ fails: ['Frequently not signalling'], errors: ['Indicated right for 5 s', 'Left indicator in good time', 'Right indicator on approach'], pass: false }) },
  { name: 'three observation errors: fail item 19', opts: { moveoff: { mirror: false }, headcheck: false, round: { mirror: false } }, expect: expectExactly({ fails: ['Frequently not doing observation checks'], errors: ['Right mirror and blind spot', 'Looked both ways at the stop sign', 'Right mirror check before entering'], pass: false }) },
  // stop sign
  { name: 'rolls through the stop sign', opts: { stop: 'none', noCross: true }, expect: expectExactly({ fails: ['Did not stop at the stop sign'], allowLost: ['C'], pass: false }) },
  { name: 'stops 30 m short, then rolls through', opts: { stop: 'early', noCross: true }, expect: expectExactly({ fails: ['Did not stop at the stop sign'], pass: false }) },
  { name: 'stops 3 m short of the stop line', opts: { stop: 'short' }, expect: ok({ lost: ['3P'] }) },
  { name: 'brakes late and hard for the stop sign', opts: { harsh: true }, expect: ok({ lost: ['3C'], allowLost: ['3P'] }) },
  { name: 'accepts a 2.6 s gap at the stop sign', opts: { cross: 'tight' }, expect: ok({ lost: ['3D'] }) },
  { name: 'pulls out in front of cross traffic', opts: { cross: 'pullout' }, expect: expectExactly({ fails: ['Failed to give way at the stop sign'], lost: ['3D', '3R'], ...crash, pass: false }) },
  // speed
  { name: 'drives at 60 km/h', opts: { spike: { kmh: 60, secs: 5 } }, expect: expectExactly({ fails: ['Exceeded the 50 km/h speed limit'], lost: ['2S'], allowLost: ['1S'], pass: false }) },
  { name: 'brief 55 km/h: speed mark lost, no fail item', opts: { spike: { kmh: 55, secs: 1 } }, expect: ok({ allowLost: ['1S', '2S'] }) },
  { name: 'holds 52 km/h: speed mark lost, no fail item', opts: { spike: { kmh: 52, secs: 5 } }, expect: ok({ allowLost: ['1S', '2S'] }) },
  { name: 'crawls at 20 km/h on clear roads', opts: { cruise: 20 }, expect: expectExactly({ lost: ['2S', '4S', '7S'], title: 'Drive complete' }) },
  // road position
  { name: 'drifts towards the centre line', opts: { weave: true }, expect: ok({ lost: ['2P'] }) },
  // roundabout
  { name: 'enters the roundabout with a 2.5 s gap', opts: { round: { gw: 'tight' } }, expect: ok({ lost: ['5D'] }) },
  { name: 'cuts in front of a car on the roundabout', opts: { round: { gw: 'cut' } }, expect: expectExactly({ fails: ['Failed to give way to a vehicle on the roundabout'], lost: ['5D', '5R'], ...crash, pass: false }) },
  { name: 'drives the wrong way around the roundabout', opts: { round: { wrongWay: true } }, expect: expectExactly({ fails: ['Drove the wrong way around the roundabout'], allowFails: ['Collision', 'Failed to give way', 'Mounted the kerb', 'Frequently'], allowLost: ['P', 'C', 'D', 'R', 'S'], errors: ['Left indicator before exiting', 'Left mirror or shoulder check before exiting'], pass: false }) },
  // wrong route
  { name: 'turns right instead of left', opts: { junction: 'right' }, expect: expectExactly({ off: 'left turn', title: 'Off route', errors: ['Left indicator in good time'], pass: false }) },
  { name: 'goes straight at the stop sign', opts: { junction: 'straight', left: { ind: 'none' } }, expect: expectExactly({ off: 'left turn', title: 'Off route', errors: ['Left indicator in good time'], pass: false }) },
  { name: 'takes the first exit', opts: { round: { exit: 1, ind: false } }, expect: expectExactly({ off: 'third exit', title: 'Off route', errors: ['Right indicator on approach'], pass: false }) },
  { name: 'takes the second exit', opts: { round: { exit: 2, ind: false } }, expect: expectExactly({ off: 'third exit', title: 'Off route', errors: ['Right indicator on approach'], pass: false }) },
  // vehicle control
  { name: 'mounts the kerb on the first straight', opts: { kerb: true }, expect: expectExactly({ fails: ['Mounted the kerb'], lost: ['1C'], allowLost: ['1P', '2P', '2C', '2S'], pass: false }) },
  { name: 'runs into a parked car', opts: { collide: true }, expect: expectExactly({ fails: ['Collision with another vehicle'], ...crash, pass: false }) },
  // test mode: only unsafe fail items end the drive early
  { name: 'test mode: rolled stop sign is recorded, drive goes on', opts: { mode: 'test', stop: 'none', noCross: true }, expect: expectExactly({ fails: ['Did not stop at the stop sign'], allowLost: ['C'], title: 'Drive complete', pass: false }) },
  { name: 'test mode: speeding is recorded, drive goes on', opts: { mode: 'test', spike: { kmh: 62, secs: 6 } }, expect: expectExactly({ fails: ['Exceeded the 50 km/h speed limit'], allowLost: ['S'], title: 'Drive complete', pass: false }) },
  { name: 'test mode: cutting in at the roundabout ends the test', opts: { mode: 'test', round: { gw: 'cut' } }, expect: r => { const p = expectExactly({ fails: ['Failed to give way to a vehicle on the roundabout'], lost: ['5D', '5R'], title: 'Test ended', pass: false })(r); if (r.pos[1] < -20) p.push(`drive went on to ${r.pos}`); return p; } },
  { name: 'test mode: a collision ends the test', opts: { mode: 'test', collide: true }, expect: r => { const p = expectExactly({ fails: ['Collision with another vehicle'], allowLost: ['R'], title: 'Test ended', pass: false })(r); if (r.pos[0] < -60) p.push(`drive went on to ${r.pos}`); return p; } },
];

const PHYSICS = [
  ['idle creep in drive', r => r.creepKmh > 3 && r.creepKmh < 9, r => `${r.creepKmh.toFixed(1)} km/h (want 3 to 9)`],
  ['holding the brake keeps the car still', r => Math.abs(r.heldKmh) < 0.1, r => `${r.heldKmh.toFixed(2)} km/h`],
  ['0 to 50 km/h at the normal pedal', r => r.to50 > 10 && r.to50 < 14, r => `${r.to50.toFixed(1)} s (want 10 to 14, everyday driving)`],
  ['0 to 50 km/h at full throttle (Shift)', r => r.to50full > 5 && r.to50full < 9, r => `${r.to50full.toFixed(1)} s (want 5 to 9, a small automatic hatch)`],
  ['upshifts by 50 km/h', r => r.gearAt50 >= 2, r => `gear ${r.gearAt50}`],
  ['stopping distance from 50 km/h', r => r.brakeDist > 9 && r.brakeDist < 22, r => `${r.brakeDist.toFixed(1)} m (want 9 to 22)`],
  ['reverse engages at rest and drives backwards', r => r.gearToggleAtRest && r.reverseKmh < -2, r => `toggle ${r.gearToggleAtRest}, ${r.reverseKmh.toFixed(1)} km/h`],
  ['reverse speed is limited', r => r.reverseKmh > -16, r => `${r.reverseKmh.toFixed(1)} km/h after 3 s (want slower than 16)`],
  ['reverse refused while moving', r => r.gearToggleMoving === false, r => `toggle ${r.gearToggleMoving}`],
  ['steering left turns the car left', r => r.leftTurnDpsi > 0.5, r => `heading change ${r.leftTurnDpsi.toFixed(2)} rad`],
  ['cornering grip is limited', r => r.maxLatG < 1.05, r => `${r.maxLatG.toFixed(2)} g`],
  ['revs stay under 4,000 rpm at full throttle', r => r.maxRpm < 4000, r => `${r.maxRpm.toFixed(0)} rpm`],
  ['a tap on the brake slows gently', r => r.tapDecel > 2 && r.tapDecel < 5.5, r => `${r.tapDecel.toFixed(1)} m/s² after 0.3 s`],
  ['handbrake stops the car from 40 km/h', r => r.handbrakeTime < 4, r => `${r.handbrakeTime.toFixed(1)} s`],
  ['top speed is plausible and reaches top gear', r => r.topKmh > 120 && r.topKmh < 230 && r.topGear === 5, r => `${r.topKmh.toFixed(0)} km/h in gear ${r.topGear}`],
];

(async () => {
  const filter = (process.argv[2] || '').toLowerCase();
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 800, height: 450 } });
  const pageErrors = [];
  pg.on('pageerror', e => pageErrors.push(e.message));
  if (process.env.BABYLON_JS) await pg.route('**/babylon.js', r => r.fulfill({ path: process.env.BABYLON_JS, contentType: 'application/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', r => r.abort());
  await pg.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await pg.waitForFunction(() => window.__sim, null, { timeout: 90000 });
  await pg.addScriptTag({ content: fs.readFileSync(path.join(__dirname, 'driver.js'), 'utf8') });
  // stop the render loop: tests step the simulation directly and rendering in software is slow
  await pg.evaluate(() => __sim.engine.stopRenderLoop());

  let failed = 0, ran = 0;
  const report = (ok, name, detail) => { ran++; if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '\n      ' + detail : ''}`); };

  // UI and hint behaviour
  if (!filter || 'hints'.includes(filter) || filter === 'ui') {
    const h = await pg.evaluate(() => {
      const sim = __sim; window.__manual = true; window.__auto = false;
      sim.GAME.begin('practice'); sim.step(1 / 30);
      const r = { pausedAtStart: sim.S.paused, cardShown: !document.querySelector('#hint').hidden, title: document.querySelector('#hTitle').textContent };
      const t0 = sim.S.t; sim.HUD.closeHint(); r.resumed = !sim.S.paused;
      sim.S.ind = 1; sim.S.indSince = sim.S.t - 6; sim.stepView(1 / 30);
      const chips = [...document.querySelectorAll('#hintbar .chip')];
      r.chips = chips.length; r.firstChipDone = chips[0] && chips[0].classList.contains('done');
      sim.KEYS['4'] = true; sim.stepView(1 / 30); r.mirrorChipLive = chips[1] && chips[1].classList.contains('live'); sim.KEYS['4'] = false;
      sim.GAME.begin('test'); for (let i = 0; i < 30; i++) sim.step(1 / 30); sim.stepView(1 / 30);
      r.testModeNoCard = document.querySelector('#hint').hidden && !sim.S.paused; r.testModeNoBar = document.querySelector('#hintbar').hidden;
      sim.GAME.stop(); return r;
    });
    report(h.pausedAtStart && h.cardShown, 'practice: first hint card pauses the drive', `paused ${h.pausedAtStart}, card ${h.cardShown} "${h.title}"`);
    report(h.resumed, 'practice: closing the card resumes the drive');
    report(h.chips === 4 && h.firstChipDone, 'practice: hint bar ticks a step once done', `chips ${h.chips}, indicator chip done ${h.firstChipDone}`);
    report(h.mirrorChipLive, 'practice: a step lights up while its key is pressed');
    report(h.testModeNoCard && h.testModeNoBar, 'test mode: no hint card or bar');
  }

  // vehicle physics
  if (!filter || 'physics'.includes(filter)) {
    const r = await pg.evaluate(() => __physics());
    for (const [name, ok, detail] of PHYSICS) report(ok(r), 'physics: ' + name, detail(r));
  }

  // driving scenarios
  for (const sc of SCENARIOS) {
    if (filter && !sc.name.toLowerCase().includes(filter) && !['hints', 'ui', 'physics'].includes(filter)) continue;
    if (['hints', 'ui', 'physics'].includes(filter)) continue;
    const r = await pg.evaluate(o => __drive(o), sc.opts);
    const problems = sc.expect(r);
    report(!problems.length, sc.name, problems.length ? problems.join('; ') + `\n      got: ${JSON.stringify({ title: r.title, score: r.score, fails: r.fails, errors: r.errors, lost: r.lost, why: r.why, off: r.off, failPos: r.failPos })}` : `${r.score}%${r.lost.length ? ', lost ' + r.lost.join(' ') : ''}`);
  }
  if (pageErrors.length) { failed++; console.log('FAIL  page errors:\n      ' + pageErrors.join('\n      ')); }
  console.log(`\n${ran - failed} of ${ran} passed`);
  await b.close();
  process.exit(failed ? 1 : 0);
})();
