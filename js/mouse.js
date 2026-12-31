// Mouse and touch control: click where a driver looks, and swipe the indicator lever on the steering column.
// It writes the same state as the keyboard (S.held for looks, S.ind and S.indSince for the indicator), so the
// examiner treats both the same way.
'use strict';
const MOUSE = (() => {
  const GLANCE = 1.0;                       // seconds a single click keeps the eyes on a mirror or blind spot
  const DETENT = 0.2, DOWN = -1;            // lever travel per click (rad); sign of rotation.y that lowers the tip
  const ready = () => running && S && !S.paused && !S.done;
  const hudEl = $('#hud');

  // ---------- the lever: rubber boot, tapered arm, grip and a printed end cap ----------
  const LEN = 0.25;
  stalk.position.set(0.05, -0.09, -0.07);
  const arm = new B.TransformNode('leverArm', scene); arm.parent = stalk; arm.rotation.y = 0.2; // tip sits a little high
  const tip = new B.TransformNode('leverTip', scene); tip.parent = arm; tip.position.x = LEN;
  {
    const part = (name, len, dIn, dOut, x, mat) => {
      const m = B.MeshBuilder.CreateCylinder(name, { height: len, diameterTop: dIn, diameterBottom: dOut, tessellation: 20 }, scene);
      m.parent = arm; m.rotation.z = Math.PI / 2; m.position.x = x + len / 2; m.material = mat; m.isPickable = false; return m;
    };
    const body = M('#3a3f46', { spec: 0.25 }), ring = M('#c9ced4', { spec: 0.5 });
    part('leverBoot', 0.05, 0.046, 0.03, 0, TEX.rubber);
    part('leverStem', 0.11, 0.018, 0.022, 0.04, body);
    part('leverGrip', 0.085, 0.024, 0.032, 0.15, body);
    part('leverRing', 0.006, 0.0325, 0.0325, 0.196, ring);
    part('leverCap', 0.015, 0.032, 0.024, 0.235, body);
    // arrows printed on the face of the grip that points at the driver
    const t = new B.DynamicTexture('leverIcon', { width: 128, height: 64 }, scene, true), g = t.getContext();
    g.translate(128, 0); g.scale(-1, 1);
    g.fillStyle = '#3a3f46'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#f2f5f8';
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(64 + s * 50, 32); g.lineTo(64 + s * 26, 10); g.lineTo(64 + s * 26, 22); g.lineTo(64 + s * 8, 22); g.lineTo(64 + s * 8, 42); g.lineTo(64 + s * 26, 42); g.lineTo(64 + s * 26, 54); g.fill(); }
    t.update();
    const m = new B.StandardMaterial('leverIconM', scene); m.emissiveTexture = t; m.disableLighting = true; m.diffuseColor = C3.Black(); m.specularColor = C3.Black(); m.backFaceCulling = false;
    const p = B.MeshBuilder.CreatePlane('leverIcon', { width: 0.034, height: 0.017 }, scene);
    p.parent = arm; p.position.set(0.176, 0.0165, 0); p.rotation.x = -Math.PI / 2; p.scaling.x = -1; p.material = m; p.isPickable = false;
  }
  let ang = 0, vel = 0, push = 0;           // lever angle and speed in clicks (+1 = down, right indicator); push = finger load

  function setIndicator(dir) {
    const next = Math.max(-1, Math.min(1, S.ind + dir));
    if (next === S.ind) return false;
    S.ind = next; S.indSince = S.t; AUDIO.tick(1);
    // light the matching step in the hint bar, whichever key it names
    if (next === 0) S.pressed.q = S.pressed.e = S.t; else S.pressed[next < 0 ? 'q' : 'e'] = S.t;
    return true;
  }

  // ---------- world to screen ----------
  let W = 1, H = 1, view = null, proj = null;
  function refresh() {
    W = cv.clientWidth || innerWidth; H = cv.clientHeight || innerHeight;
    car.computeWorldMatrix(true); head.computeWorldMatrix(true); cam.computeWorldMatrix(true);
    view = cam.getViewMatrix(true); proj = cam.getProjectionMatrix(true);
  }
  function toScreen(world) {
    const v = V3.TransformCoordinates(world, view);
    if (v.z > -0.05) return null;           // behind the driver
    const p = V3.TransformCoordinates(v, proj);
    return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H];
  }
  function leverLine() {
    stalk.parent.computeWorldMatrix(true); stalk.computeWorldMatrix(true); arm.computeWorldMatrix(true); tip.computeWorldMatrix(true);
    const a = toScreen(V3.TransformCoordinates(new V3(LEN * 0.35, 0, 0), arm.getWorldMatrix())), b = toScreen(tip.getAbsolutePosition());
    if (!a || !b || b[0] < 0 || b[0] > W || b[1] < 0 || b[1] > H) return null;
    return { a, b, pad: Math.max(36, W * 0.035), half: Math.max(12, H * 0.02) };
  }
  const leverY = (l, x) => { const f = Math.max(0, Math.min(1, (x - l.a[0]) / ((l.b[0] - l.a[0]) || 1))); return l.a[1] + (l.b[1] - l.a[1]) * f; };
  const overLever = (l, x) => x >= Math.min(l.a[0], l.b[0]) - l.pad && x <= Math.max(l.a[0], l.b[0]) + l.pad;

  // ---------- swiping the lever ----------
  // A press can start anywhere above or below. Once the pointer meets the lever it pushes it, and the lever
  // clicks over by one position. Each press moves it one position, like one push of a real lever.
  let swipe = null, lever = null, usedLever = false;
  function swipeStart(e) {
    swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, dir: 0, contact: null, spent: false };
    lever = leverLine();
    if (lever && overLever(lever, e.clientX)) {
      const d = e.clientY - leverY(lever, e.clientX);
      if (Math.abs(d) <= lever.half) swipe.contact = e.clientY;   // took hold of the lever itself
    }
  }
  function swipeMove(e) {
    const s = swipe, x0 = s.x, y0 = s.y, x1 = e.clientX, y1 = e.clientY;
    s.x = x1; s.y = y1;
    if (s.spent) return;
    lever = leverLine(); if (!lever) return;
    if (s.contact === null) {
      const d0 = y0 - leverY(lever, x0), d1 = y1 - leverY(lever, x1), side = Math.sign(d0) || -Math.sign(d1);
      const reach = -side * lever.half;     // touches the near face of the lever, not its centre line
      if (!side || (d1 + reach) * side > 0) return;
      const f = d0 === d1 ? 1 : Math.max(0, Math.min(1, (d0 + reach) / (d0 - d1)));
      const x = x0 + (x1 - x0) * f;
      if (!overLever(lever, x)) { s.spent = true; return; }       // went past beside the lever
      s.contact = y0 + (y1 - y0) * f; s.dir = -side;
    }
    const moved = y1 - s.contact, dir = s.dir || Math.sign(moved);
    const travel = Math.max(18, H * 0.035), load = dir ? Math.max(0, moved * dir) / travel : 0;
    if (S.ind === dir) { push = dir * Math.min(load, 1) * 0.2; return; }   // already at the end stop: it only flexes
    push = dir * Math.min(load, 1);
    if (load >= 1) { setIndicator(dir); push = 0; s.spent = true; usedLever = true; }
  }
  function swipeEnd() { swipe = null; push = 0; }

  // ---------- looking ----------
  const looksOn = {};                       // key -> { t: when it was clicked, id: pointer still holding it }
  function lookStart(k, id) {
    for (const o in looksOn) lookStop(o);
    S.held[k] = S.t; S.pressed[k] = S.t; looksOn[k] = { t: S.t, id };
  }
  function lookStop(k) { delete looksOn[k]; if (S && !KEYS[k]) delete S.held[k]; }
  function stepLooks() {
    for (const k in looksOn) {
      const l = looksOn[k];
      if (!(k in S.held) || S.t < l.t) delete looksOn[k];         // restarted, or the window lost focus
      else if (l.id === null && S.t - l.t >= GLANCE) lookStop(k);
    }
  }

  // clickable areas: the mirror glass where it is in view, otherwise a strip at the side of the screen
  const MIRROR = { 3: 0, 2: 1, 4: 2 };      // look key -> index in CARS.mirrors
  const zones = HUD.LOOKS.map(l => {
    const el = document.createElement('div'); el.className = 'lookzone'; el.dataset.look = l[0]; el.hidden = true;
    el.innerHTML = '<i></i>'; el.firstChild.textContent = l[1]; hudEl.prepend(el);
    return { key: l[0], yaw: l[2], el, box: '' };
  });
  for (const l of HUD.LOOKS) $('#lk' + l[0]).dataset.look = l[0];
  const tipEl = document.createElement('div'); tipEl.id = 'leverTip'; tipEl.hidden = true;
  tipEl.innerHTML = '<span data-d="-1"></span><span data-d="1"></span>'; hudEl.append(tipEl);

  function glassRect(m) {
    m.p.computeWorldMatrix(true);
    const bb = m.p.getBoundingInfo().boundingBox, a = bb.minimum, b = bb.maximum, w = m.p.getWorldMatrix();
    const pts = [[a.x, a.y], [a.x, b.y], [b.x, a.y], [b.x, b.y]].map(([x, y]) => toScreen(V3.TransformCoordinates(new V3(x, y, (a.z + b.z) / 2), w)));
    if (pts.includes(null)) return null;
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const x0 = Math.max(0, Math.min(...xs) - 8), x1 = Math.min(W, Math.max(...xs) + 8), y0 = Math.max(0, Math.min(...ys) - 8), y1 = Math.min(H, Math.max(...ys) + 8);
    return x1 - x0 < 40 || y1 - y0 < 24 ? null : [x0, y0, x1 - x0, y1 - y0];
  }
  // the unfinished steps of the current practice hint
  const wanted = () => mode === 'practice' && S.hint ? S.hint.steps.filter(s => !s.done()) : [];

  function layout() {
    const slotH = Math.min(120, H * 0.17), slotW = Math.max(56, Math.min(110, W * 0.08)), next = { l: 0, r: 0 };
    const want = wanted().map(s => s.key);
    // shoulders first, so they take the upper slot beside the side windows
    for (const z of [zones[0], zones[4], ...zones.slice(1, 4)].filter(Boolean)) {
      const held = z.key in S.held, m = CARS.mirrors[MIRROR[z.key]];
      let r = m ? glassRect(m) : null; const edge = !r;
      if (edge) {
        const side = z.yaw > P.yaw ? 'l' : 'r';
        r = [side === 'l' ? 0 : W - slotW, H * 0.2 + next[side]++ * (slotH + 8), slotW, slotH];
      }
      const box = r.map(Math.round).join();
      if (box !== z.box) { z.box = box; Object.assign(z.el.style, { left: r[0] + 'px', top: r[1] + 'px', width: r[2] + 'px', height: r[3] + 'px' }); }
      z.el.hidden = edge && held;
      z.el.classList.toggle('edge', edge); z.el.classList.toggle('held', held); z.el.classList.toggle('want', want.includes(z.key));
    }
  }

  let hover = null;
  function layoutLever() {
    lever = leverLine();
    const near = lever && hover && overLever(lever, hover[0]) && Math.abs(hover[1] - leverY(lever, hover[0])) < lever.half * 3;
    cv.style.cursor = near ? 'ns-resize' : '';
    // which way the practice hint needs the lever to go
    const st = wanted().find(s => /^[qe]$/i.test(s.key)); let go = 0;
    if (st && /\boff\b/i.test(st.label)) go = -S.ind;
    else if (st) { const d = /e/i.test(st.key) ? 1 : -1; if (S.ind !== d) go = d; }
    tipEl.hidden = !lever || !(near || swipe && swipe.contact !== null || go || !usedLever);
    if (tipEl.hidden) return;
    tipEl.style.left = Math.round(lever.b[0] + 14) + 'px'; tipEl.style.top = Math.round(lever.b[1]) + 'px';
    for (const s of tipEl.children) {
      const d = +s.dataset.d, to = S.ind + d, txt = Math.abs(to) > 1 ? '' : (d < 0 ? '↑ ' : '↓ ') + ['Left', 'Off', 'Right'][to + 1];
      if (s.textContent !== txt) s.textContent = txt;
      s.classList.toggle('want', go === d);
    }
  }

  // ---------- events ----------
  addEventListener('pointerdown', e => {
    if (e.button !== 0 || !ready() || !(e.target instanceof Element)) return;
    const z = e.target.closest('[data-look]');
    if (z) { e.preventDefault(); lookStart(z.dataset.look, e.pointerId); }
    else if (e.target === cv && !swipe) { refresh(); swipeStart(e); }
  });
  addEventListener('pointermove', e => {
    hover = e.target === cv ? [e.clientX, e.clientY] : null;
    if (!swipe || e.pointerId !== swipe.id) return;
    if (!ready()) return swipeEnd();
    refresh(); swipeMove(e);
  });
  const release = e => {
    for (const k in looksOn) if (looksOn[k].id === e.pointerId) looksOn[k].id = null;
    if (swipe && swipe.id === e.pointerId) swipeEnd();
  };
  addEventListener('pointerup', release); addEventListener('pointercancel', release);
  addEventListener('blur', () => { for (const k in looksOn) lookStop(k); swipeEnd(); });

  // ---------- every frame ----------
  function update(dt) {
    if (!S) return;
    // the lever springs into its next position with a small overshoot
    const target = S.ind + push;
    for (let n = Math.ceil(dt / 0.01), h = dt / n; n > 0; n--) { vel += ((target - ang) * 1400 - vel * 48) * h; ang += vel * h; }
    stalk.rotation.y = DOWN * ang * DETENT;
    if (!ready()) return;
    stepLooks(); refresh(); layout(); layoutLever();
  }
  scene.onBeforeRenderObservable.add(() => update(Math.min(0.05, engine.getDeltaTime() / 1000 || 0.016)));
  return { update, leverLine: () => { refresh(); return leverLine(); }, get angle() { return ang; } };
})();
