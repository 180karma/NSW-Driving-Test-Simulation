// Car bodies (player and traffic), the player's cockpit, mirrors, instruments and steering wheel.
'use strict';
const CARS = (() => {
  const T = TEX;
  const WIND = -1; // winding that Babylon treats as front-facing in this right-handed scene

  // Extrude a side profile [[z, y], ...] across the car's width, with outward-facing flat-shaded faces.
  function extrude(name, prof, w, x0 = 0) {
    const pos = [], idx = [], nrm = [], uv = [];
    const cz = prof.reduce((s, p) => s + p[0], 0) / prof.length, cy = prof.reduce((s, p) => s + p[1], 0) / prof.length;
    const C = [x0, cy, cz];
    function tri(a, b, c, uvs) {
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
      const fc = [(a[0] + b[0] + c[0]) / 3 - C[0], (a[1] + b[1] + c[1]) / 3 - C[1], (a[2] + b[2] + c[2]) / 3 - C[2]];
      if (n[0] * fc[0] + n[1] * fc[1] + n[2] * fc[2] < 0) { [b, c] = [c, b]; uvs = [uvs[0], uvs[2], uvs[1]]; n = n.map(v => -v); }
      const l = Math.hypot(...n) || 1, k = pos.length / 3;
      for (const [p, t] of [[a, uvs[0]], [b, uvs[1]], [c, uvs[2]]]) { pos.push(...p); nrm.push(n[0] / l, n[1] / l, n[2] / l); uv.push(...t); }
      if (WIND > 0) idx.push(k, k + 1, k + 2); else idx.push(k, k + 2, k + 1);
    }
    for (const s of [-1, 1]) {
      const x = x0 + s * w / 2;
      for (let i = 0; i < prof.length; i++) {
        const p = prof[i], q = prof[(i + 1) % prof.length];
        tri([x, cy, cz], [x, p[1], p[0]], [x, q[1], q[0]], [[cz, cy], [p[0], p[1]], [q[0], q[1]]]);
      }
    }
    let along = 0;
    for (let i = 0; i < prof.length; i++) {
      const p = prof[i], q = prof[(i + 1) % prof.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const a = [x0 - w / 2, p[1], p[0]], b = [x0 + w / 2, p[1], p[0]], c = [x0 + w / 2, q[1], q[0]], d = [x0 - w / 2, q[1], q[0]];
      tri(a, b, c, [[0, along], [w, along], [w, along + L]]); tri(a, c, d, [[0, along], [w, along + L], [0, along + L]]);
      along += L;
    }
    return meshFrom(name, pos, idx, uv, nrm);
  }
  const box = (w, h, d, x, y, z, mat, parent) => { const b = B.MeshBuilder.CreateBox('b', { width: w, height: h, depth: d }, scene); b.position.set(x, y, z); b.material = mat; b.parent = parent; return b; };

  const LOWER = [[-2.12, 0.3], [-2.18, 0.5], [-2.12, 0.72], [-1.95, 0.8], [-1.15, 0.95], [0.9, 0.98], [1.95, 0.95], [2.1, 0.85], [2.13, 0.5], [2.08, 0.3]];
  const CABIN = [[-1.12, 0.94], [-0.4, 1.4], [1.2, 1.42], [1.9, 0.96]];
  const ROOF = [[-0.45, 1.39], [1.22, 1.41], [1.2, 1.47], [-0.38, 1.46]];
  const glass = M('#18222c', { spec: 1, power: 160, cull: true });
  const trimDark = M('#16181b', { spec: 0.15, cull: true });
  const rim = M('#b9bec4', { spec: 0.8, power: 96 });
  const headL = M('#fff7da', { unlit: true }), tailL = M('#c3121b', { unlit: true }), plateM = M('#f4f4f0', { spec: 0.2 });
  function paintMat(hex) { const m = new B.StandardMaterial('paint' + hex, scene); m.diffuseColor = C3.FromHexString(hex); m.specularColor = new C3(0.75, 0.75, 0.75); m.specularPower = 110; m.backFaceCulling = true; return m; }

  function wheelSet(parent) {
    const tyre = B.MeshBuilder.CreateCylinder('tyre', { diameter: 0.64, height: 0.22, tessellation: 20 }, scene); tyre.material = T.rubber; tyre.isVisible = false;
    const hub = B.MeshBuilder.CreateCylinder('rim', { diameter: 0.42, height: 0.235, tessellation: 12 }, scene); hub.material = rim; hub.isVisible = false;
    const out = [];
    for (const [x, z] of [[-0.8, -1.32], [0.8, -1.32], [-0.8, 1.3], [0.8, 1.3]]) {
      const n = new B.TransformNode('wheel', scene); n.parent = parent; n.position.set(x, 0.32, z);
      for (const src of [tyre, hub]) { const i = src.createInstance('wi'); i.parent = n; i.rotation.z = Math.PI / 2; castShadow(i); }
      out.push(n);
    }
    return out;
  }

  // Traffic car (and the player's own exterior, minus glass and wheels).
  function model(hex, player = false) {
    const root = new B.TransformNode('car', scene), paint = paintMat(hex);
    // traffic cars are solid; the player's car is open over the cabin so the cockpit is visible
    const shell = player
      ? [extrude('nose', [[-2.12, 0.3], [-2.18, 0.5], [-2.12, 0.72], [-1.95, 0.8], [-1.15, 0.95], [-1.1, 0.95], [-1.1, 0.3]], 1.78),
         extrude('tail', [[1.88, 0.96], [1.95, 0.95], [2.1, 0.85], [2.13, 0.5], [2.08, 0.3], [1.88, 0.3]], 1.78),
         extrude('sideL', LOWER, 0.05, -0.865), extrude('sideR', LOWER, 0.05, 0.865)]
      : [extrude('body', LOWER, 1.78)];
    for (const b of shell) { b.parent = root; b.material = paint; castShadow(b); b.receiveShadows = true; }
    if (!player) { const g = extrude('glass', CABIN, 1.58); g.parent = root; g.material = glass; castShadow(g); }
    const r = extrude('roofp', ROOF, 1.5); r.parent = root; r.material = paint; castShadow(r);
    box(1.82, 0.22, 0.14, 0, 0.42, -2.14, trimDark, root); box(1.82, 0.22, 0.14, 0, 0.42, 2.12, trimDark, root);
    for (const s of [-1, 1]) {
      box(0.42, 0.13, 0.06, s * 0.6, 0.72, -2.13, headL, root);
      box(0.36, 0.14, 0.06, s * 0.63, 0.78, 2.13, tailL, root);
      if (!player) box(0.08, 0.1, 0.18, s * 0.95, 1.0, -0.9, paint, root);
    }
    box(0.52, 0.13, 0.03, 0, 0.55, 2.19, plateM, root);
    if (!player) root.wheels = wheelSet(root);
    return root;
  }

  // ---------- the player's car ----------
  const car = model('#1d4f91', true);
  const P_PAINT = car.getChildMeshes()[0].material;
  box(1.66, 0.04, 3.0, 0, 0.32, 0.4, T.fabric, car); // floor carpet
  // cockpit
  const dash = extrude('dash', [[-1.15, 0.95], [-0.8, 0.98], [-0.66, 0.93], [-0.62, 0.75], [-0.72, 0.55], [-1.15, 0.5]], 1.62); dash.parent = car; dash.material = T.plastic;
  const binn = extrude('binnacle', [[-0.9, 1.06], [-0.77, 1.09], [-0.64, 1.08], [-0.66, 1.06], [-0.77, 1.07], [-0.88, 1.04]], 0.48, 0.38); binn.parent = car; binn.material = T.plastic;
  const trim = T.plastic;
  for (const s of [-1, 1]) {
    const a = box(0.09, 0.885, 0.12, s * 0.77, 1.17, -0.76, trim, car); a.rotation.x = 1.01;     // A-pillar
    box(0.05, 0.5, 1.9, s * 0.84, 0.72, 0.2, trim, car);                                           // door card
    box(0.08, 0.03, 1.9, s * 0.83, 0.96, 0.2, P_PAINT, car);                                       // window sill
    box(0.1, 0.06, 0.32, s * 0.79, 0.84, 0.1, T.fabric, car);                                       // armrest
    box(0.08, 0.45, 0.12, s * 0.8, 1.18, 0.45, trim, car);                                          // B-pillar
    const c = box(0.1, 0.55, 0.4, s * 0.74, 1.15, 1.6, trim, car); c.rotation.x = -0.55;           // C-pillar
    const v = box(0.6, 0.025, 0.24, s * 0.38, 1.37, -0.32, T.headliner, car); v.rotation.x = 0.1;  // sun visor
  }
  box(1.5, 0.03, 2.05, 0, 1.385, 0.55, T.headliner, car);   // headliner
  box(1.5, 0.04, 0.4, 0, 0.95, 1.85, trim, car);              // parcel shelf
  box(0.26, 0.32, 0.95, 0, 0.5, -0.35, trim, car);            // centre console
  box(0.05, 0.12, 0.05, 0, 0.72, -0.05, T.leather, car);       // gear selector
  // seats
  for (const s of [-1, 1]) {
    box(0.52, 0.12, 0.52, s * 0.38, 0.45, 0.3, T.fabric, car);
    const bk = box(0.52, 0.66, 0.12, s * 0.38, 0.84, 0.6, T.fabric, car); bk.rotation.x = -0.18;
    box(0.28, 0.18, 0.1, s * 0.38, 1.27, 0.7, T.fabric, car);
  }
  box(1.34, 0.12, 0.5, 0, 0.45, 1.35, T.fabric, car); const rb = box(1.34, 0.6, 0.12, 0, 0.8, 1.62, T.fabric, car); rb.rotation.x = -0.2;

  // steering wheel: tilted frame, then a spin node turning about the column axis (local Y)
  const wheelTilt = new B.TransformNode('wheelTilt', scene); wheelTilt.parent = car; wheelTilt.position.set(0.38, 0.84, -0.48); wheelTilt.rotation.x = 1.15;
  const wheelSpin = new B.TransformNode('wheelSpin', scene); wheelSpin.parent = wheelTilt;
  { const r = B.MeshBuilder.CreateTorus('rim', { diameter: 0.36, thickness: 0.032, tessellation: 40 }, scene); r.parent = wheelSpin; r.material = T.leather; }
  { const h = B.MeshBuilder.CreateCylinder('hub', { diameter: 0.13, height: 0.06, tessellation: 20 }, scene); h.parent = wheelSpin; h.position.y = 0.01; h.material = T.leather; }
  box(0.3, 0.02, 0.045, 0, 0, -0.01, T.plastic, wheelSpin);                       // left-right spoke
  { const sp = box(0.045, 0.02, 0.15, 0, 0, 0.09, T.plastic, wheelSpin); }        // lower spoke
  box(0.06, 0.012, 0.03, 0, 0.012, -0.165, M('#8a8f96', { spec: 0.4 }), wheelSpin); // top marker so the turn is visible
  { const col = B.MeshBuilder.CreateCylinder('column', { diameter: 0.07, height: 0.36, tessellation: 12 }, scene); col.parent = wheelTilt; col.position.y = -0.2; col.material = T.plastic; }
  const stalk = new B.TransformNode('stalk', scene); stalk.parent = wheelTilt; stalk.position.set(0.05, -0.1, 0);
  box(0.16, 0.016, 0.016, 0.08, 0, 0, T.plastic, stalk);                         // indicator stalk (right of column)

  // head and camera
  const head = new B.TransformNode('head', scene); head.parent = car; head.position.set(0.38, 1.17, 0.05);
  const cam = new B.FreeCamera('cam', V3.Zero(), scene); cam.parent = head; cam.minZ = 0.05; cam.maxZ = 1600; cam.fov = 1.15; cam.inputs.clear(); cam.rotation.set(0, 0, 0);
  scene.activeCamera = cam;

  // mirrors: render targets shown on planes; negative x scale makes them read like real mirrors
  const mirrors = [];
  function mirror(w, h, px, py, pz, ry, cpos, cry, fov) {
    const rt = new B.RenderTargetTexture('rt', { width: 320, height: Math.round(320 * h / w) }, scene, false);
    const mc = new B.FreeCamera('mc', new V3(...cpos), scene); mc.parent = car; mc.rotation.set(0, cry, 0); mc.fov = fov; mc.minZ = 0.3; mc.maxZ = 400; mc.inputs.clear();
    rt.activeCamera = mc; scene.customRenderTargets.push(rt);
    const m = new B.StandardMaterial('mirrorM', scene); m.emissiveTexture = rt; m.disableLighting = true; m.diffuseColor = C3.Black(); m.fogEnabled = false; m.backFaceCulling = false;
    const p = B.MeshBuilder.CreatePlane('mirror', { width: w, height: h }, scene); p.parent = car; p.position.set(px, py, pz); p.rotation.y = ry; p.scaling.x = -1; p.material = m;
    const fr = B.MeshBuilder.CreateBox('mirrorCase', { width: w + 0.04, height: h + 0.04, depth: 0.05 }, scene); fr.parent = car; fr.position.set(px, py, pz); fr.rotation.y = ry; fr.translate(B.Axis.Z, -0.03, B.Space.LOCAL);
    fr.material = Math.abs(px) > 0.5 ? P_PAINT : T.plastic;
    mirrors.push({ rt, mc, p });
  }
  mirror(0.28, 0.08, 0.02, 1.32, -0.55, 0.35, [0, 1.25, 1.4], Math.PI, 0.32);
  mirror(0.2, 0.13, -1.0, 1.0, -0.78, 1.0, [-1.05, 1.0, -0.6], Math.PI - 0.12, 0.42);
  mirror(0.2, 0.13, 1.0, 1.0, -0.78, -0.6, [1.05, 1.0, -0.6], Math.PI + 0.12, 0.42);
  { const st = B.MeshBuilder.CreateCylinder('stem', { diameter: 0.02, height: 0.07, tessellation: 6 }, scene); st.parent = car; st.position.set(0.02, 1.37, -0.56); st.material = T.plastic; }

  // instrument cluster and centre screen (canvas textures redrawn a few times a second)
  function screen(name, w, h, px, py, pz, rx, ry, cw, ch) {
    const t = new B.DynamicTexture(name, { width: cw, height: ch }, scene, true);
    const m = new B.StandardMaterial(name + 'M', scene); m.emissiveTexture = t; m.disableLighting = true; m.diffuseColor = C3.Black(); m.specularColor = C3.Black(); m.backFaceCulling = false;
    const p = B.MeshBuilder.CreatePlane(name, { width: w, height: h }, scene); p.parent = car; p.position.set(px, py, pz); p.rotation.set(rx, ry, 0); p.material = m; p.scaling.x = -1;
    return t;
  }
  const clusterT = screen('cluster', 0.4, 0.125, 0.38, 1.0, -0.76, -0.3, 0, 512, 160);
  const navT = screen('nav', 0.2, 0.12, 0, 0.86, -0.67, -0.5, 0, 256, 154);
  function drawCluster(kmh, rpm, gear, ind, blink) {
    const g = clusterT.getContext(); g.save(); g.setTransform(-1, 0, 0, 1, 512, 0);
    g.fillStyle = '#05070a'; g.fillRect(0, 0, 512, 160);
    const dial = (cx, val, max, label, red) => {
      g.strokeStyle = '#2b3440'; g.lineWidth = 6; g.beginPath(); g.arc(cx, 92, 62, Math.PI * 0.75, Math.PI * 2.25); g.stroke();
      if (red) { g.strokeStyle = '#a3141c'; g.beginPath(); g.arc(cx, 92, 62, Math.PI * (0.75 + 1.5 * red / max), Math.PI * 2.25); g.stroke(); }
      g.fillStyle = '#9fb3c8'; g.font = '600 12px Arial'; g.textAlign = 'center';
      for (let i = 0; i <= max; i += max / 6) { const a = Math.PI * (0.75 + 1.5 * i / max); g.fillText(String(Math.round(label === 'rpm' ? i / 1000 : i)), cx + Math.cos(a) * 46, 96 + Math.sin(a) * 46); }
      const a = Math.PI * (0.75 + 1.5 * Math.min(val, max) / max);
      g.strokeStyle = '#ff6a2b'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx, 92); g.lineTo(cx + Math.cos(a) * 58, 92 + Math.sin(a) * 58); g.stroke();
      g.fillStyle = '#5d6b7a'; g.font = '600 11px Arial'; g.fillText(label === 'rpm' ? 'x1000 rpm' : 'km/h', cx, 140);
    };
    dial(96, kmh, 180, 'km/h'); dial(416, rpm, 7000, 'rpm', 6000);
    g.fillStyle = '#e8f1fa'; g.font = '800 44px Arial'; g.textAlign = 'center'; g.fillText(String(Math.round(kmh)), 256, 84);
    g.fillStyle = '#9fb3c8'; g.font = '700 22px Arial'; g.fillText(gear, 256, 122);
    g.fillStyle = ind === -1 && blink ? '#38e070' : '#16301f'; g.beginPath(); g.moveTo(186, 40); g.lineTo(206, 26); g.lineTo(206, 54); g.fill();
    g.fillStyle = ind === 1 && blink ? '#38e070' : '#16301f'; g.beginPath(); g.moveTo(326, 40); g.lineTo(306, 26); g.lineTo(306, 54); g.fill();
    g.restore(); clusterT.update();
  }
  function drawNav(px, pz, psi) {
    const g = navT.getContext(); g.save(); g.setTransform(-1, 0, 0, 1, 256, 0);
    g.fillStyle = '#0d1724'; g.fillRect(0, 0, 256, 154);
    const sx = x => 200 + x * 0.85, sz = z => 120 + z * 0.42;
    g.strokeStyle = '#3b4f68'; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(sx(0), sz(220)); g.lineTo(sx(0), sz(-150)); g.moveTo(sx(60), sz(0)); g.lineTo(sx(CX), sz(0)); g.moveTo(sx(CX), sz(-230)); g.lineTo(sx(CX), sz(130)); g.stroke();
    g.strokeStyle = '#4fb3e8'; g.lineWidth = 3; g.beginPath(); g.moveTo(sx(0), sz(200)); g.lineTo(sx(0), sz(0)); g.lineTo(sx(CX), sz(0)); g.lineTo(sx(CX), sz(-100)); g.stroke();
    g.strokeStyle = '#3b4f68'; g.lineWidth = 4; g.beginPath(); g.arc(sx(CX), sz(0), 9, 0, 7); g.stroke();
    g.fillStyle = '#ff7a1a'; g.beginPath(); g.arc(sx(px), sz(pz), 5, 0, 7); g.fill();
    g.restore(); navT.update();
  }
  const exteriorMeshes = car.getChildMeshes();
  return { car, cam, head, wheelSpin, stalk, mirrors, model, wheelSet, drawCluster, drawNav };
})();
