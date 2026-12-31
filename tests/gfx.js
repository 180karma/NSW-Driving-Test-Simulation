// Graphics checks: every quality level renders without shader errors, ambient occlusion darkens creases,
// and hiding a world group hides its instances. Env: CHROME, PLAYWRIGHT, BABYLON_JS as in run.js.
const path = require('path'), { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 320, height: 180 } }), errors = [];
  pg.on('pageerror', e => errors.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errors.push(m.text().slice(0, 400)); });
  if (process.env.BABYLON_JS) await pg.route('**/babylon.js', r => r.fulfill({ path: process.env.BABYLON_JS, contentType: 'application/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', r => r.abort());
  await pg.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await pg.waitForFunction(() => window.__sim, null, { timeout: 90000 });
  const r = await pg.evaluate(async () => {
    const { scene, engine } = __sim, out = { levels: [] }; window.__manual = true; engine.stopRenderLoop();
    for (let i = 0; i < 16; i++) __sim.stepView(0.05);
    const frame = async n => { for (let i = 0; i < n; i++) { scene.render(); await new Promise(q => { scene.executeWhenReady(q, true); setTimeout(q, 4000); }); } scene.render(); };
    const mean = async () => { const w = engine.getRenderWidth(), h = engine.getRenderHeight(), p = await engine.readPixels(0, 0, w, h); let s = 0, lo = 255; for (let i = 0; i < p.length; i += 4) { s += p[i + 1]; lo = Math.min(lo, p[i + 1]); } return [s / (p.length / 4), lo]; };
    for (const q of ['low', 'medium', 'high']) { GFX.set(q); await frame(2); out.levels.push([q, ...(await mean())]); }
    GFX.debugAO(true); await frame(1); out.ao = await mean(); GFX.debugAO(false);
    for (let i = 0; i < 95; i++) scene.onBeforeRenderObservable.notifyObservers(scene); await frame(1); out.frozen = await mean(); out.nFrozen = scene.materials.filter(m => m.isFrozen).length;
    const count = () => Object.values(KIT.props).reduce((a, p) => a + p.items.length, 0); out.shown = count(); WORLD.show(false); KIT.update(0, 0, true); out.hidden = count(); WORLD.show(true); KIT.update(0, 0, true); out.back = count();
    return out;
  });
  let failed = 0; const report = (ok, n, d) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${d}`); };
  for (const [q, m] of r.levels) report(m > 25 && m < 220, `${q} quality draws a lit scene`, `mean ${m.toFixed(0)}`);
  report(r.ao[0] > 120 && r.ao[0] < 254 && r.ao[1] < 140, 'GTAO darkens creases and leaves open areas alone', `mean ${r.ao[0].toFixed(0)}, darkest ${r.ao[1]}`);
  report(r.nFrozen > 20 && Math.abs(r.frozen[0] - r.levels[2][1]) < 6, 'freezing materials does not change the picture', `${r.nFrozen} frozen, mean ${r.frozen[0].toFixed(0)}`);
  report(r.shown > 1000 && r.hidden === 0 && r.back === r.shown, 'hiding a world removes its instances', `${r.shown} / ${r.hidden} / ${r.back}`);
  report(!errors.length, 'no page or shader errors', errors.join('\n').slice(0, 1500)); await b.close(); process.exit(failed ? 1 : 0);
})();
