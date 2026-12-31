// Input, audio, the game loop and the driver's view.
'use strict';
const KEYS = {};
let running = false;

const AUDIO = (() => {
  let ac = null, eng = null;
  function start() {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume();
      if (!eng) {
        const o1 = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
        o1.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 700; g.gain.value = 0;
        o1.connect(f); o2.connect(f); f.connect(g).connect(ac.destination); o1.start(); o2.start();
        eng = { o1, o2, f, g };
      }
    } catch (e) { }
  }
  function engine(rpm, thr, on) {
    if (!eng) return;
    const t = ac.currentTime, hz = rpm / 60 * 2;
    eng.o1.frequency.setTargetAtTime(hz, t, 0.05); eng.o2.frequency.setTargetAtTime(hz / 2, t, 0.05);
    eng.f.frequency.setTargetAtTime(500 + thr * 1400 + rpm * 0.1, t, 0.05);
    eng.g.gain.setTargetAtTime(on ? 0.025 + 0.045 * thr : 0, t, 0.08);
  }
  function tick(hi) {
    if (!ac) return;
    try { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = hi ? 1800 : 1300; g.gain.setValueAtTime(0.05, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.04); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.05); } catch (e) { }
  }
  return { start, engine, tick };
})();

// ---------- input ----------
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  if (e.repeat) return;
  KEYS[k] = true;
  if (!running || !S) return;
  if (S.paused) { if (k === 'enter' || k === 'escape') { e.preventDefault(); HUD.closeHint(); } return; }
  S.pressed[k] = S.t;
  if (k === 'q' || k === 'e') { const d = k === 'q' ? -1 : 1; S.ind = S.ind === d ? 0 : d; S.indSince = S.t; AUDIO.tick(1); }
  if ('12345'.includes(k) && k.length === 1) S.held[k] = S.t;
  if (k === 'g') PHYS.toggleGear(P);
  if (k === 'r' && GAME.restartOk()) GAME.begin(mode);
  if (k === 'n' && course === 'trip' && mode === 'practice') TRIP.skip();
  if (k === 'v') HUD.toggleVoice();
});
addEventListener('keyup', e => { const k = e.key.toLowerCase(); KEYS[k] = false; if (S) delete S.held[k]; });
addEventListener('blur', () => { for (const k in KEYS) KEYS[k] = false; if (S) S.held = {}; });

// ---------- view ----------
const { car, cam, head, wheelSpin, stalk } = CARS;
function stepView(dt) {
  let best = null; for (const k in S.held) if (!best || S.held[k] > S.held[best]) best = k;
  const L = best ? HUD.LOOKS.find(l => l[0] === best) : null;
  const ty = L ? L[2] : 0, tp = L ? L[3] : -0.06, tf = L ? L[4] : 1.15, r = Math.min(1, dt * 11);
  P.yaw += (ty - P.yaw) * r; P.pitchH += (tp - P.pitchH) * r; P.fov += (tf - P.fov) * r;
  // the head leans against g-forces and picks up a little road buzz
  const buzz = Math.min(Math.abs(P.vx), 20) * 0.00012;
  head.position.x = 0.38 + Math.max(-0.05, Math.min(0.05, P.ay * 0.006));
  head.position.z = 0.05 + Math.max(-0.04, Math.min(0.04, -P.ax * 0.004));
  head.rotation.y = P.yaw; cam.rotation.x = P.pitchH + (Math.random() - 0.5) * buzz; cam.fov = P.fov;
  P.bump *= Math.exp(-dt * 5);
  car.position.set(P.x, P.bump + (P.offRoad ? 0.08 : 0), P.z);
  car.rotation.set(P.pitch, P.psi, P.roll);
  wheelSpin.rotation.y = P.delta * PHYS.C.ratio;
  AUDIO.engine(P.rpm, P.thr, running && !S.paused);
  HUD.update();
}

// ---------- loop ----------
function step(dt) {
  S.t += dt;
  const inp = { up: KEYS.w || KEYS.arrowup, down: KEYS.s || KEYS.arrowdown, left: KEYS.a || KEYS.arrowleft, right: KEYS.d || KEYS.arrowright, hand: KEYS[' '], hard: KEYS.shift };
  if (course === 'trip') { inp.long = true; inp.curve = TRIP.curve(); }
  PHYS.step(P, inp, dt, window.__auto ? P.autoDelta : null);
  if (course === 'trip') TRIP.step(dt); else TRAFFIC.step(dt, P);
  stepRules(dt);
  stepHints();
}
const GAME = {
  begin(m, c = course) {
    if (c !== course || (c === 'trip') === WORLD.group.on) { course = c; WORLD.show(c !== 'trip'); TRIPW.show(c === 'trip'); }
    mode = m; $('#mode').textContent = `${COURSES[course].title} · ${m === 'practice' ? 'practice, hints on' : 'test, no hints'}`; $('#prog').hidden = c !== 'trip';
    AUDIO.start();
    $('#start').hidden = true; $('#res').hidden = true; $('#hint').hidden = true; $('#hud').hidden = false;
    newDrive(); $('#log').innerHTML = ''; running = true; cv.focus();
    HUD.say(COURSES[course].hello);
  },
  stop() { running = false; },
  // a road trip is long, so R has to be pressed twice
  restartOk() { if (course !== 'trip') return true; const ok = S.t - (S.rAsk || -9) < 3; S.rAsk = S.t; if (!ok) HUD.say('Press R again to restart the road trip.'); return ok; },
};
let picked = 'standard';
const pick = c => { picked = c; document.querySelectorAll('.course').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === c)); };
document.querySelectorAll('.course').forEach(b => { b.onclick = () => pick(b.dataset.c); });
// the road trip's map is built on its first start, which takes a moment, so show a note first
function launch(m) {
  if (picked !== 'trip' || TRIPW.built) return GAME.begin(m, picked);
  AUDIO.start(); $('#building').hidden = false; setTimeout(() => { GAME.begin(m, picked); $('#building').hidden = true; }, 60);
}
$('#bPrac').onclick = () => launch('practice');
$('#bTest').onclick = () => launch('test');
$('#bAgain').onclick = () => GAME.begin(mode);
$('#bMenu').onclick = () => { $('#res').hidden = true; $('#start').hidden = false; };
$('#bHint').onclick = () => HUD.closeHint();

newDrive();
engine.runRenderLoop(() => {
  const dt = Math.min(0.05, engine.getDeltaTime() / 1000);
  if (running && !S.paused && !window.__manual) step(dt);
  else if (!running && !S.done && course !== 'trip') TRAFFIC.step(dt, P);
  stepView(dt);
  scene.render();
});
addEventListener('resize', () => engine.resize());
$('#load').remove(); $('#start').hidden = false;
// test hooks (used by tests/autopilot.js)
window.__sim = { step, stepView, P, HUD, TRIP, get course() { return course; }, get S() { return S; }, KEYS, TRAFFIC, GAME, scene, engine, get running() { return running; } };
