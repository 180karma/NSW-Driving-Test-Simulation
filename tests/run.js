// Scenario test suite: drives the route many ways in headless Chrome and checks the examiner's marks.
// Usage: node tests/run.js [name-filter]
// Env: CHROME (browser path), PLAYWRIGHT (module path), BABYLON_JS (local babylon.js for offline runs)
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');

const has = (list, s) => list.some(x => x.includes(s));
const expectExactly = (want) => r => {
  const p = [];
  for (const w of want.fails || []) if (!has(r.fails, w)) p.push(`expected fail item "${w}"`);
  for (const f of r.fails) if (!(want.fails || []).some(w => f.includes(w)) && !(want.allowFails || []).some(w => f.includes(w))) p.push(`unexpected fail item "${f}"`);
  for (const w of want.errors || []) if (!has(r.errors, w)) p.push(`expected error "${w}"`);
  for (const e of r.errors) if (!(want.errors || []).some(w => e.includes(w))) p.push(`unexpected error "${e}"`);
  if (want.title && !r.title.startsWith(want.title)) p.push(`expected result "${want.title}", got "${r.title}"`);
  if (want.off !== undefined && !(r.off || '').includes(want.off)) p.push(`expected off route "${want.off}", got "${r.off}"`);
  if (want.pass !== undefined && (r.title.endsWith('Pass') !== want.pass)) p.push(`expected ${want.pass ? 'a pass' : 'a fail'}, got "${r.title}"`);
  if (!r.done) p.push('drive did not finish');
  return p;
};

// Scoring note: this short route has 9 checks and a pass needs 90%, so a single missed check
// (8 of 9 = 89%) already fails the drive. The scenarios below assert that current rule.
const SCENARIOS = [
  // clean drives
  { name: 'clean drive, practice mode', opts: {}, expect: expectExactly({ title: 'Drive complete', pass: true }) },
  { name: 'clean drive, test mode', opts: { mode: 'test' }, expect: expectExactly({ title: 'Drive complete', pass: true }) },
  { name: 'clean drive at 30 km/h', opts: { cruise: 30 }, expect: expectExactly({ title: 'Drive complete', pass: true }) },
  // moving off
  { name: 'moves off without indicating', opts: { moveoff: { ind: false } }, expect: expectExactly({ errors: ['Right indicator before moving off'], pass: false }) },
  { name: 'moves off without mirror or head check', opts: { moveoff: { mirror: false, shoulder: false } }, expect: expectExactly({ errors: ['Right mirror and blind spot'], pass: false }) },
  { name: 'moves off with mirror but no head check', opts: { moveoff: { shoulder: false } }, expect: expectExactly({ errors: ['Right mirror and blind spot'], pass: false }) },
  { name: 'skips all move-off checks (below 90%)', opts: { moveoff: { ind: false, mirror: false, shoulder: false }, cancel: false }, expect: expectExactly({ errors: ['Right indicator before moving off', 'Right mirror and blind spot', 'Indicator cancelled'], pass: false }) },
  // stop sign
  { name: 'rolls through the stop sign', opts: { stop: 'none' }, expect: expectExactly({ fails: ['Did not stop at the stop sign'], pass: false }) },
  { name: 'stops 30 m short, then rolls through', opts: { stop: 'early' }, expect: expectExactly({ fails: ['Did not stop at the stop sign'], pass: false }) },
  { name: 'pulls out in front of cross traffic', opts: { cross: 'pullout' }, expect: expectExactly({ fails: ['Failed to give way at the stop sign'], allowFails: ['Collision', 'Mounted the kerb'], pass: false }) },
  { name: 'indicates left too late', opts: { left: { ind: 'late' } }, expect: expectExactly({ errors: ['Left indicator in good time'], pass: false }) },
  { name: 'never indicates left', opts: { left: { ind: 'none' } }, expect: expectExactly({ errors: ['Left indicator in good time'], pass: false }) },
  { name: 'no mirror check before the left turn', opts: { left: { mirror: false } }, expect: expectExactly({ errors: ['Left mirror or shoulder check before turning'], pass: false }) },
  // speed
  { name: 'drives at 60 km/h', opts: { spike: { kmh: 60, secs: 5 } }, expect: expectExactly({ fails: ['Exceeded the 50 km/h speed limit'], pass: false }) },
  { name: 'brief 55 km/h for one second (allowed)', opts: { spike: { kmh: 55, secs: 1 } }, expect: expectExactly({ title: 'Drive complete', pass: true }) },
  { name: 'holds 52 km/h (under the 3 km/h margin)', opts: { spike: { kmh: 52, secs: 5 } }, expect: expectExactly({ title: 'Drive complete', pass: true }) },
  // roundabout
  { name: 'no right indicator for the third exit', opts: { round: { ind: false } }, expect: expectExactly({ errors: ['Right indicator on approach'], pass: false }) },
  { name: 'no right mirror check before entering', opts: { round: { mirror: false } }, expect: expectExactly({ errors: ['Right mirror check before entering'], pass: false }) },
  { name: 'cuts in front of a car on the roundabout', opts: { round: { gw: 'cut' } }, expect: expectExactly({ fails: ['Failed to give way to a vehicle on the roundabout'], allowFails: ['Collision'], pass: false }) },
  { name: 'no left indicator before exiting', opts: { exit: { ind: false }, cancel: false }, expect: expectExactly({ errors: ['Left indicator before exiting', 'Indicator cancelled after the exit'], pass: false }) },
  { name: 'no left mirror before exiting', opts: { exit: { mirror: false } }, expect: expectExactly({ errors: ['Left mirror or shoulder check before exiting'], pass: false }) },
  { name: 'leaves the indicator on after the exit', opts: { cancel: false }, expect: expectExactly({ errors: ['Indicator cancelled after the exit'], pass: false }) },
  { name: 'drives the wrong way around the roundabout', opts: { round: { wrongWay: true }, mode: 'practice' }, expect: expectExactly({ fails: ['Drove the wrong way around the roundabout'], allowFails: ['Collision', 'Failed to give way', 'Mounted the kerb'], errors: ['Left indicator before exiting', 'Left mirror or shoulder check before exiting'], pass: false }) },
  // wrong route
  { name: 'turns right instead of left', opts: { junction: 'right' }, expect: expectExactly({ off: 'left turn', title: 'Off route', errors: ['Left indicator in good time'], pass: false }) },
  { name: 'goes straight at the stop sign', opts: { junction: 'straight', left: { ind: 'none' } }, expect: expectExactly({ off: 'left turn', title: 'Off route', errors: ['Left indicator in good time'], pass: false }) },
  { name: 'takes the first exit', opts: { round: { exit: 1, ind: false } }, expect: expectExactly({ off: 'third exit', title: 'Off route', errors: ['Right indicator on approach'], pass: false }) },
  { name: 'takes the second exit', opts: { round: { exit: 2, ind: false } }, expect: expectExactly({ off: 'third exit', title: 'Off route', errors: ['Right indicator on approach'], pass: false }) },
  // vehicle control
  { name: 'mounts the kerb on the first straight', opts: { kerb: true }, expect: expectExactly({ fails: ['Mounted the kerb'], pass: false }) },
  { name: 'runs into a parked car', opts: { collide: true }, expect: expectExactly({ fails: ['Collision with another vehicle'], allowFails: ['Mounted the kerb'], pass: false }) },
  // test mode ends at the first fail item
  { name: 'test mode stops the drive at a rolled stop sign', opts: { mode: 'test', stop: 'none' }, expect: r => { const p = expectExactly({ fails: ['Did not stop at the stop sign'], title: 'Test ended', pass: false })(r); if (r.pos[1] < -5 || r.pos[0] < -15) p.push(`drive went on to ${r.pos}`); if (r.checks > 2) p.push(`${r.checks} checks recorded after the test ended`); return p; } },
  { name: 'test mode stops the drive when speeding', opts: { mode: 'test', spike: { kmh: 62, secs: 6 } }, expect: r => { const p = expectExactly({ fails: ['Exceeded the 50 km/h speed limit'], title: 'Test ended', pass: false })(r); if (r.fails.length !== 1) p.push('more than one fail item recorded'); return p; } },
];

const PHYSICS = [
  ['idle creep in drive', r => r.creepKmh > 3 && r.creepKmh < 9, r => `${r.creepKmh.toFixed(1)} km/h (want 3 to 9)`],
  ['holding the brake keeps the car still', r => Math.abs(r.heldKmh) < 0.1, r => `${r.heldKmh.toFixed(2)} km/h`],
  ['0 to 50 km/h time', r => r.to50 > 5 && r.to50 < 10, r => `${r.to50.toFixed(1)} s (want 5 to 10, a small automatic hatch)`],
  ['upshifts by 50 km/h', r => r.gearAt50 >= 2, r => `gear ${r.gearAt50}`],
  ['stopping distance from 50 km/h', r => r.brakeDist > 9 && r.brakeDist < 22, r => `${r.brakeDist.toFixed(1)} m (want 9 to 22)`],
  ['reverse engages at rest and drives backwards', r => r.gearToggleAtRest && r.reverseKmh < -2, r => `toggle ${r.gearToggleAtRest}, ${r.reverseKmh.toFixed(1)} km/h`],
  ['reverse speed is limited', r => r.reverseKmh > -16, r => `${r.reverseKmh.toFixed(1)} km/h after 3 s (want slower than 16)`],
  ['reverse refused while moving', r => r.gearToggleMoving === false, r => `toggle ${r.gearToggleMoving}`],
  ['steering left turns the car left', r => r.leftTurnDpsi > 0.5, r => `heading change ${r.leftTurnDpsi.toFixed(2)} rad`],
  ['cornering grip is limited', r => r.maxLatG < 1.05, r => `${r.maxLatG.toFixed(2)} g`],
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
      sim.S.ind = 1; sim.S.indSince = sim.S.t; sim.stepView(1 / 30);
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
    report(!problems.length, sc.name, problems.length ? problems.join('; ') + `\n      got: ${JSON.stringify({ title: r.title, fails: r.fails, errors: r.errors, off: r.off, phase: r.phase, failPos: r.failPos })}` : '');
  }
  if (pageErrors.length) { failed++; console.log('FAIL  page errors:\n      ' + pageErrors.join('\n      ')); }
  console.log(`\n${ran - failed} of ${ran} passed`);
  await b.close();
  process.exit(failed ? 1 : 0);
})();
