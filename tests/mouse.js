// Mouse control tests: real pointer events for the look areas and the indicator lever.
// Usage: node tests/mouse.js   (same CHROME, PLAYWRIGHT and BABYLON_JS settings as tests/run.js)
const path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  let ran = 0, failed = 0;
  pg.on('pageerror', e => { failed++; console.log('FAIL  page error: ' + e.message); });
  if (process.env.BABYLON_JS) await pg.route('**/babylon.js', r => r.fulfill({ path: process.env.BABYLON_JS, contentType: 'application/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', r => r.abort());
  await pg.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await pg.waitForFunction(() => window.__sim, null, { timeout: 90000 });
  await pg.evaluate(() => {
    __sim.engine.stopRenderLoop(); window.__manual = true;
    window.__run = n => { for (let i = 0; i < n; i++) { __sim.step(1 / 30); __sim.stepView(1 / 30); MOUSE.update(1 / 30); } };
  });
  const check = (name, got, want) => { ran++; const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n      got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`); };
  const run = n => pg.evaluate(n => __run(n), n);
  const begin = async m => { await pg.evaluate(m => { __sim.GAME.begin(m); __sim.step(1 / 30); __sim.HUD.closeHint(); }, m); await run(20); };
  const ind = () => pg.evaluate(() => __sim.S.ind);
  const lever = () => pg.evaluate(() => { const l = MOUSE.leverLine(); return { x: (l.a[0] + l.b[0]) / 2, y: (l.a[1] + l.b[1]) / 2, tipY: l.b[1] }; });
  // press at (x, y0), drag to y1 in the given number of pointer events, release, let the lever settle
  const drag = async (x, y0, y1, steps = 8) => { await pg.mouse.move(x, y0); await pg.mouse.down(); await pg.mouse.move(x, y1, { steps }); await pg.mouse.up(); await run(15); };
  const swipe = async (dir, steps) => { const l = await lever(); await drag(l.x, l.y - dir * 90, l.y + dir * 90, steps); return ind(); };

  await begin('test');
  const y0 = (await lever()).tipY;
  check('swipe down from off: right indicator', await swipe(1), 1);
  check('the lever moves down on screen', (await lever()).tipY > y0 + 20, true);
  check('swipe down again stays on right', await swipe(1), 1);
  check('swipe up from right: off', await swipe(-1), 0);
  check('swipe up again: left indicator', await swipe(-1), -1);
  check('the lever moves up on screen', (await lever()).tipY < y0 - 20, true);
  check('swipe down from left: off', await swipe(1), 0);
  check('a fast flick (one pointer event) counts', await swipe(1, 1), 1);
  await swipe(-1);
  let l = await lever();
  await drag(l.x, l.y - 250, l.y + 60); check('press can start well above the lever', await ind(), 1); await swipe(-1);
  l = await lever(); await drag(l.x, l.y, l.y + 50); check('grabbing the lever itself and pulling down', await ind(), 1); await swipe(-1);
  l = await lever(); await drag(l.x, l.y - 120, l.y - 40); check('a drag that stops above the lever does nothing', await ind(), 0);
  l = await lever(); await drag(300, l.y - 90, l.y + 90); check('a drag away from the lever does nothing', await ind(), 0);
  l = await lever(); await pg.mouse.move(l.x, l.y - 90); await pg.mouse.down();
  for (const y of [90, -90, 90]) await pg.mouse.move(l.x, l.y + y, { steps: 6 });
  await pg.mouse.up(); await run(15); check('one press moves the lever one position only', await ind(), 1); await swipe(-1);
  l = await lever(); await pg.mouse.move(l.x, l.y - 90); await pg.mouse.move(l.x, l.y + 90, { steps: 6 }); check('moving without pressing does nothing', await ind(), 0);

  // looking: click each area, check the eyes move there, it counts, and they return to the road
  const zone = k => pg.evaluate(k => { const e = document.querySelector(`.lookzone[data-look="${k}"]`), r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, edge: e.classList.contains('edge') }; }, k);
  const looks = await pg.evaluate(() => __sim.HUD.LOOKS.map(l => [l[0], l[1], l[2]]));
  for (const [k, name, yaw] of looks) {
    await begin('test'); const z = await zone(k);
    await pg.mouse.click(z.x, z.y); await run(18);
    const r = await pg.evaluate(k => ({ yaw: __sim.P.yaw, seen: __sim.S.look[k] !== undefined }), k); await run(40);
    const back = await pg.evaluate(() => ({ held: Object.keys(__sim.S.held).length, yaw: __sim.P.yaw }));
    check(`click ${name.toLowerCase()}: looks there, counts, and returns`, [Math.abs(r.yaw - yaw) < 0.1, r.seen, back.held, Math.abs(back.yaw) < 0.05], [true, true, 0, true]);
  }
  await begin('test');
  check('rear and right mirrors are clicked on the glass itself', [(await zone('3')).edge, (await zone('4')).edge], [false, false]);
  let z = await zone('4'); await pg.mouse.move(z.x, z.y); await pg.mouse.down(); await run(75);
  check('holding the button keeps looking', await pg.evaluate(() => '4' in __sim.S.held), true);
  await pg.mouse.up(); await run(2); check('letting go looks back at the road', await pg.evaluate(() => '4' in __sim.S.held), false);
  const chip = await pg.locator('#lk2').boundingBox(); await pg.mouse.click(chip.x + 10, chip.y + 10); await run(10);
  check('the check list on screen is clickable too', await pg.evaluate(() => __sim.S.look['2'] !== undefined), true);

  // practice hints and paused drives
  await begin('practice');
  check('practice: the areas to check are highlighted', await pg.evaluate(() => [...document.querySelectorAll('.lookzone.want')].map(e => e.dataset.look).sort()), ['4', '5']);
  check('practice: the lever label points down for a right signal', await pg.evaluate(() => document.querySelector('#leverTip .want').textContent), '↓ Right');
  await swipe(1); check('practice: the label clears once signalling', await pg.evaluate(() => !document.querySelector('#leverTip:not([hidden]) .want')), true);
  check('hint bar: a step that is not done yet stays steady', await pg.evaluate(() => {
    const keep = __sim.S.hint, seen = new Set();
    __sim.S.hint = { title: 'x', steps: [{ key: 'S', label: 'y', done: () => undefined }] };
    for (let i = 0; i < 6; i++) { __sim.HUD.update(); seen.add(document.querySelector('#hintbar .chip').classList.contains('done')); }
    __sim.S.hint = keep; return [...seen];
  }), [false]);
  await pg.evaluate(() => { __sim.S.paused = true; }); check('a paused drive ignores the lever', await swipe(-1), 1);
  await b.close();
  console.log(`\n${ran - failed} of ${ran} passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
