// Drives the route with a scripted driver in headless Chrome and prints the examiner's marks.
// Usage: node tests/autopilot.js [scenario] [stopCondition]
//   scenario: good | nostop | speed | nocheck | nogw | test
// Needs Playwright and Chrome. Set BABYLON_JS to a local babylon.js to run offline.
const path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const scenario = process.argv[2] || 'good';
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  pg.on('pageerror', e => console.log('pageerror:', e.message));
  if (process.env.BABYLON_JS) await pg.route('**/babylon.js', r => r.fulfill({ path: process.env.BABYLON_JS, contentType: 'application/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', r => r.abort());
  await pg.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await pg.waitForFunction(() => window.__sim, null, { timeout: 60000 });
  await pg.click(scenario === 'test' ? '#bTest' : '#bPrac');
  if (process.argv[3]) await pg.evaluate(c => { window.__stopIf = new Function('return ' + c); }, process.argv[3]);
  const res = await pg.evaluate(async bad => {
    window.__manual = true; window.__auto = true;
    const sim = __sim, P = sim.P, K = sim.KEYS, S = () => sim.S, CXr = -130, R = 11.5;
    const path = [];
    for (let z = 200; z >= 12; z -= 2) path.push([-1.85 + (z > 150 ? -0.75 * (z - 150) / 50 : 0), z]);
    for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI / 2; path.push([-1.85 - 8 + 8 * Math.cos(a), 1.85 + 8 - 8 * Math.sin(a)]); }
    for (let x = -12; x >= CXr + 17; x -= 2) path.push([x, 1.85]);
    for (let th = -0.25; th >= -Math.PI * 1.5 + 0.3; th -= 0.08) path.push([CXr + R * Math.cos(th), -R * Math.sin(th)]);
    for (let z = -17; z >= -130; z -= 2) path.push([CXr - 1.85, z]);
    let wi = 0, stopHeld = 0; const log = [];
    const look = k => { S().look[k] = S().t; }, ind = d => { if (S().ind !== d) { S().ind = d; S().indSince = S().t; } };
    const wrap = a => { a %= 2 * Math.PI; return a < 0 ? a + 2 * Math.PI : a; };
    let maxKmh = 0;
    for (let i = 0; i < 30000 && !S().done; i++) {
      if (window.__stopIf && window.__stopIf()) break;
      const dt = 1 / 30;
      while (wi < path.length - 1 && Math.hypot(path[wi][0] - P.x, path[wi][1] - P.z) < 6) wi++;
      const [tx, tz] = path[wi], fx = -Math.sin(P.psi), fz = -Math.cos(P.psi), dx = tx - P.x, dz = tz - P.z, ld = Math.hypot(dx, dz);
      const alpha = Math.atan2(-(fx * dz - fz * dx), fx * dx + fz * dz);
      P.autoDelta = Math.max(-0.56, Math.min(0.56, Math.atan(2 * 2.6 * Math.sin(alpha) / Math.max(ld, 3))));
      let vt = 11; const ph = S().phase;
      if (ph === 'start' && bad !== 'nocheck') { ind(1); look('4'); look('5'); }
      if (ph === 'toStop') {
        if (P.z < 150 && S().ind === 1) ind(0);
        if (P.z < 30 && bad !== 'nostopind') ind(-1); if (P.z < 20) look('2');
        if (bad !== 'nostop') {
          const fz2 = P.z - 2.1; vt = Math.max(0, Math.min(11, (fz2 - 5.8) * 0.7));
          if (fz2 < 7) { vt = 0; if (Math.abs(P.vx) < 0.1) stopHeld += dt;
            if (stopHeld > 1.5) { const busy = sim.TRAFFIC.ai.some(a => a.vis && (a.kind === 'west' || a.kind === 'east') && (() => { const al = (0 - a.x) * a.dir[0]; return al > -5 && al / Math.max(a.v, 1) < 4.5; })()); vt = busy ? 0 : 4; } }
        }
        if (bad === 'speed') vt = 16;
      }
      if (ph === 'junction') { vt = 4; }
      if (ph === 'toRound') {
        vt = P.x < CXr + 40 ? 5 : 11; if (P.x < -20 && P.x > CXr + 70) ind(0); if (P.x < CXr + 60) ind(1); if (P.x < CXr + 30) look('4');
        const ring = sim.TRAFFIC.ai.filter(a => a.vis && (a.kind === 'ring' || a.kind === 'wring'));
        if (bad !== 'nogw' && P.x < CXr + 24 && ring.some(a => wrap(a.th + 0.3) < 2.4)) vt = Math.max(0, (P.x - (CXr + 19)) * 0.8);
      }
      if (ph === 'inRound') { vt = 6; if (S().rot < -2.6) { ind(-1); look('2'); } }
      if (ph === 'toFinish') { vt = 9; if (P.z < -30) ind(0); }
      K.w = P.vx < vt - 0.3; K.s = vt === 0 || P.vx > vt + 0.8;
      sim.step(dt); maxKmh = Math.max(maxKmh, P.vx * 3.6);
      if (i % 150 === 0) log.push(`${S().t.toFixed(1)} ${ph} x=${P.x.toFixed(1)} z=${P.z.toFixed(1)} v=${(P.vx * 3.6).toFixed(0)} gear=${P.gear} rpm=${P.rpm.toFixed(0)}`);
      if (i % 60 === 0) await new Promise(r => setTimeout(r, 0));
    }
    K.w = K.s = false;
    return { log, done: S().done, phase: S().phase, fails: S().fails, failPos: S().failPos, bad: S().checks.filter(c => !c.ok).map(c => c.label), n: S().checks.length, t: S().t, off: S().offRoute, maxKmh };
  }, scenario);
  console.log(JSON.stringify(res, null, 1));
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: `/tmp/autopilot_${scenario}.png` });
  await b.close();
})();
