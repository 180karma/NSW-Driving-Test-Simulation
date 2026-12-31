// Road Trip scenario tests: a clean full drive, then one zone at a time with a single mistake in each.
// Usage: node tests/trip.js [name-filter]   Env: CHROME, PLAYWRIGHT, BABYLON_JS as in tests/run.js
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const has = (list, s) => list.some(x => x.includes(s));
// want: fails, errors and why are substrings that must appear; anything else that appears is a problem unless listed in allow
const want = w => r => {
  const p = [], miss = (k, list) => (w[k] || []).forEach(s => { if (!has(list, s)) p.push(`expected ${k} "${s}"`); });
  miss('fails', r.fails); miss('errors', r.errors); miss('why', r.why);
  const ok = s => [...(w.fails || []), ...(w.errors || []), ...(w.why || []), ...(w.allow || [])].some(a => s.includes(a));
  for (const s of [...r.fails, ...r.errors, ...r.why]) if (!ok(s)) p.push(`unexpected "${s}"`);
  if (w.done !== undefined && r.done !== w.done) p.push(`done is ${r.done}`);
  if (w.title && !r.title.startsWith(w.title)) p.push(`title "${r.title}"`);
  if (w.check) { const m = w.check(r); if (m) p.push(m); }
  return p;
};
const Z = { move: 0, zebra: 1, bus: 2, l1: 3, school: 4, kids: 5, round: 6, pull: 7, tee: 8, eighty: 9, bike: 10, bend: 11, police: 12, hwy: 13, roo: 14, ot: 15, truck: 16, works: 17, rail: 18, bridge: 19, ball: 20, l2: 21, main: 22, left: 23, park: 24 };
const z = (k, o = {}, n = 1) => ({ from: Z[k], to: Z[k] + n > 24 ? null : Z[k] + n, maxT: 120, ...o });
const crash = ['Collision', 'Collided', 'Ran off', 'Mounted', 'wrong side', 'Drifted', 'unbroken'];
const SC = [
  { name: 'clean full drive, practice', o: {}, e: want({ done: true, title: 'Drive completePass', check: r => r.zones !== 25 ? `${r.zones} zones` : r.score !== 100 ? `${r.score}%` : r.t < 600 || r.t > 900 ? `took ${r.t} s` : r.haz.length < 16 ? `only ${r.haz.length} hazard zones` : '' }) },
  { name: 'clean full drive, test mode', o: { mode: 'test' }, e: want({ done: true, title: 'Drive completePass' }) },
  { name: 'full drive without overtaking the caravan', o: { overtake: false, from: Z.roo, to: Z.works, maxT: 260 }, e: want({}) },
  { name: 'moves off with no signal', o: z('move', { noInd: ['moveoff'] }), e: want({ errors: ['Indicated right for 5 s'] }) },
  { name: 'drives over the crossing in front of a pedestrian', o: z('zebra', { ignore: ['zebra'], v0: 45 }, 2), e: want({ fails: ['pedestrian crossing'], why: ['Did not give way to a pedestrian'], allow: ['Drove onto the crossing', ...crash] }) },
  { name: 'cuts off the bus', o: z('bus', { ignore: ['bus', 'lead'], v0: 45 }), e: want({ fails: ['bus pulling out'], why: ['Did not give way to the bus'], allow: ['Passed a bus', ...crash] }) },
  { name: 'runs the red light', o: z('l1', { ignore: ['lights1'], v0: 35 }), e: want({ fails: ['light'], allow: ['light', ...crash] }) },
  { name: 'does not look both ways at the lights', o: z('l1', { noLook: ['lights1'] }), e: want({ errors: ['Looked both ways through the traffic lights'] }) },
  { name: '50 in the school zone', o: z('school', { over: 9, v0: 48 }, 1), e: want({ fails: ['40 km/h limit (school zone)'], why: ['Went over the 40'] }) },
  { name: 'drives through the children\'s crossing', o: z('kids', { ignore: ['kids'], v0: 38 }), e: want({ fails: ['children\'s crossing'], why: ['children'], allow: crash }) },
  { name: 'goes straight on when asked to turn right', o: z('l2', { wrong: 'lights2' }), e: want({ allow: ['Accepted', 'Drifted'], check: r => r.wrong < 1 ? 'was not sent back' : '' }) },
  { name: 'does not brake for the car that pulls out', o: z('pull', { ignore: ['lead'], v0: 55 }), e: want({ why: ['too late to brake'], allow: [...crash, 'closer than 3', 'following distance'] }) },
  { name: 'does not give way at the T', o: z('tee', { ignore: ['tee'] }, 1), e: want({ fails: ['give way to highway traffic'], allow: ['safe gap', 'Did not give way', ...crash] }) },
  { name: 'no signal or looks at the T', o: z('tee', { noInd: ['tee'], noLook: ['tee'] }, 1), e: want({ errors: ['Right indicator in good time at the T', 'Looked both ways at the Give Way'] }) },
  { name: 'passes the cyclist too close', o: z('bike', { bikeL: 1.15, v0: 60 }), e: want({ fails: ['less than 1.5 m'], why: ['Did not give the cyclist enough room'], allow: ['Passed the cyclist'] }) },
  { name: 'takes the bend at 75', o: z('bend', { curveFast: true, v0: 78 }), e: want({ why: ['Took the 55 km/h bend'], allow: ['Drifted', 'unbroken', 'Ran off'] }) },
  { name: 'passes the police car at 75', o: z('police', { policeFast: true, v0: 75 }), e: want({ fails: ['stopped emergency vehicle'], why: ['Over 40 km/h past'], allow: ['Did not slow'] }) },
  { name: '100 on a learner licence', o: z('hwy', { over: 9, v0: 88 }), e: want({ fails: ['90 km/h learner limit'], why: ['Went over the 90'], allow: ['Over 40', 'emergency'] }) },
  { name: 'hits the kangaroo', o: z('roo', { ignore: ['roo'], v0: 88 }), e: want({ fails: ['kangaroo'], why: ['kangaroo'], allow: crash }) },
  { name: 'swerves around the kangaroo', o: z('roo', { ignore: ['roo'], swerve: true, v0: 85 }), e: want({ why: ['Swerved'], allow: ['kangaroo', ...crash] }) },
  { name: 'stays in the right lane', o: z('ot', { lane: 'right', v0: 85 }), e: want({ why: ['keep left'], allow: ['moving back', 'overtake', 'Cut back'] }) },
  { name: 'overtakes with no checks or signals', o: z('ot', { noLook: ['ot'], noInd: ['ot'] }), e: want({ errors: ['Indicated right before moving out to overtake', 'Mirror and blind spot before moving out to overtake'], allow: ['moving back', 'Frequently'] }) },
  { name: 'tailgates the truck', o: z('truck', { tail: 1.2, v0: 80 }), e: want({ why: ['closer than 3 seconds'], allow: ['following distance'] }) },
  { name: 'ignores the traffic controller', o: z('works', { ignore: ['works'] }), e: want({ fails: ['traffic controller'], allow: ['controller', 'cone', ...crash] }) },
  { name: 'drives through the flashing crossing', o: z('rail', { ignore: ['rail'], v0: 70 }), e: want({ fails: ['level crossing lights'], allow: ['level crossing', ...crash] }) },
  { name: 'does not give way at the bridge', o: z('bridge', { ignore: ['bridge'], v0: 45 }), e: want({ fails: ['one-lane bridge'], allow: ['one-lane bridge', ...crash] }) },
  { name: 'does not stop for the child', o: z('ball', { ignore: ['ball'], v0: 48 }), e: want({ fails: ['a child'], why: ['child'], allow: crash }) },
  { name: 'turns right in front of oncoming cars', o: z('l2', { ignore: ['lights2'] }), e: want({ fails: ['oncoming traffic'], allow: ['safe gap', 'give way', ...crash] }) },
  { name: 'does not stop for the reversing car', o: z('main', { ignore: ['reverse'], v0: 36 }), e: want({ allow: ['reversing out', ...crash], check: r => r.why.length ? '' : 'nothing marked' }) },
  { name: 'turns left through pedestrians', o: z('left', { ignore: ['leftturn'], v0: 30 }), e: want({ fails: ['pedestrians when turning'], allow: ['Turned across', 'give way to pedestrians', ...crash] }) },
  { name: 'stops too far from the kerb', o: z('park', { pullL: 0 }), e: want({ fails: ['within 500 mm'], why: ['from the kerb'], done: true }) },
  { name: 'test mode: running the crossing lights ends the test', o: z('rail', { mode: 'test', ignore: ['rail'], v0: 70 }), e: want({ fails: ['level crossing lights'], allow: ['level crossing'], done: true, title: 'Test ended' }) },
];
(async () => {
  const f = (process.argv[2] || '').toLowerCase(), list = SC.filter(s => !f || s.name.toLowerCase().includes(f)); let failed = 0, ran = 0; const errs = [];
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const report = (ok, name, d) => { ran++; if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  trip: ${name}${d ? '\n      ' + d : ''}`); };
  const pg = await b.newPage({ viewport: { width: 800, height: 450 } }); pg.on('pageerror', e => errs.push(e.message));
  if (process.env.BABYLON_JS) await pg.route('**/babylon.js', r => r.fulfill({ path: process.env.BABYLON_JS, contentType: 'application/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', r => r.abort());
  await pg.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await pg.waitForFunction(() => window.__sim, null, { timeout: 90000 });
  await pg.addScriptTag({ content: fs.readFileSync(path.join(__dirname, 'trip-driver.js'), 'utf8') }); await pg.evaluate(() => __sim.engine.stopRenderLoop());
  if (!f || 'route'.includes(f)) {
    const g = await pg.evaluate(() => {                      // the wanted line must be on the road with the whole car, and zones must be in order
      const R = ROUTE, bad = []; for (let s = 5; s < R.len - 5; s += 2) { const p = R.at(s, R.lane(s)), F = R.fwd(p.psi), G = R.rgt(p.psi); for (const [a, c] of [[2.1, 0.9], [2.1, -0.9], [-2.1, 0.9], [-2.1, -0.9]]) if (!R.onRoad(p.x + F[0] * a + G[0] * c, p.z + F[1] * a + G[1] * c, s)) { bad.push(s); break; } }
      return { bad, len: R.len, order: TRIP.Z.every((z, i, a) => !i || z.from > a[i - 1].from), n: TRIP.Z.length, cards: GUIDE.C.length, signs: GUIDE.C.concat(GUIDE.BOOK.flatMap(b => b[1].map(r => ({ signs: r[0], src: r[3] })))).every(c => (c.signs || []).every(i => SIGNS.all[i]) && (!c.src || GUIDE.SRC[c.src])) };
    });
    report(!g.bad.length && g.order && g.n === 25 && g.cards === 25 && g.signs && g.len > 4500, 'route is drivable, zones in order, every card has its signs and source', `${Math.round(g.len)} m, off-road at ${g.bad.length} points`);
    const u = await pg.evaluate(() => { const s = __sim; window.__auto = false; s.GAME.begin('practice', 'trip'); s.step(1 / 30); const r = { paused: s.S.paused, tip: !document.querySelector('#hTip').hidden }; s.HUD.closeHint(); TRIP.skip(); r.zone = s.S.zones.length; r.sk = TRIP.T.skipped; s.stepView(1 / 30); r.hidden = !WORLD.group.on; s.GAME.begin('practice', 'standard'); r.back = WORLD.group.on && s.S.zones[0].name === 'Moving off' && COURSES[course].zones.length === 7; s.GAME.stop(); return r; });
    report(u.paused && u.tip && u.zone === 2 && u.sk && u.hidden && u.back, 'hint card, skipping a zone, and switching between the two tests', JSON.stringify(u));
  }
  for (const s of list) { const r = await pg.evaluate(o => __trip(o), s.o), p = s.e(r); report(!p.length, s.name, p.length ? p.join('; ') + '\n      ' + JSON.stringify({ s: r.s, t: r.t, fails: r.fails, why: r.why, errors: r.errors, title: r.title }) : ''); }
  if (errs.length) { failed++; console.log('FAIL  page errors:\n      ' + errs.slice(0, 5).join('\n      ')); }
  console.log(`\n${ran - failed} of ${ran} passed`); await b.close(); process.exit(failed ? 1 : 0);
})();
