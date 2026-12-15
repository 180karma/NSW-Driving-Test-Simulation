// Roads, kerbs, footpaths, the roundabout, signs and the suburb around them.
'use strict';
// Drivable surface: straight road rectangles, the filleted junction and the roundabout ring.
const rects = [[-HW, HW, -150, 230], [CX + 16, 170, -HW, HW], [CX - HW, CX + HW, -230, -15], [CX - HW, CX + HW, 15, 130], [CX - 130, CX - 15, -HW, HW]];
function onRoad(x, z) {
  for (const r of rects) if (x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3]) return true;
  const ax = Math.abs(x), az = Math.abs(z);
  if (ax <= J && az <= J && !(ax > HW && az > HW && Math.hypot(ax - J, az - J) < F)) return true;
  const d = Math.hypot(x - CX, z); if (d <= RO && d >= RI) return true;
  for (const [ux, uz] of ARMS) {
    const sa = (x - CX) * ux + z * uz, l = Math.abs((x - CX) * uz - z * ux);
    if (sa >= RO - 3 && sa <= FL1 && l <= HW + FLW * Math.min(1, Math.max(0, (FL1 - sa) / (FL1 - FL0)))) return true;
  }
  return false;
}

const WORLD = (() => {
  const T = TEX;
  // flat rectangle with world-space UVs so textures keep their real size
  function quad(name, x0, x1, z0, z1, y, mat, tile) {
    const pos = [x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1];
    const uv = [x0 / tile, -z0 / tile, x1 / tile, -z0 / tile, x1 / tile, -z1 / tile, x0 / tile, -z1 / tile];
    const m = meshFrom(name, pos, [0, 1, 2, 0, 2, 3], uv, [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]);
    m.material = mat; m.receiveShadows = true; m.isPickable = false; m.freezeWorldMatrix(); return m;
  }
  function fan(name, cx, cz, pts, y, mat, tile) {
    const pos = [cx, y, cz], uv = [cx / tile, -cz / tile], idx = [], nrm = [0, 1, 0];
    pts.forEach(p => { pos.push(p[0], y, p[1]); uv.push(p[0] / tile, -p[1] / tile); nrm.push(0, 1, 0); });
    for (let i = 1; i <= pts.length; i++) idx.push(0, i, i % pts.length + 1);
    const m = meshFrom(name, pos, idx, uv, nrm); m.material = mat; m.receiveShadows = true; return m;
  }
  function ring(name, cx, cz, r0, r1, y, mat, tile, seg = 96) {
    const pos = [], uv = [], idx = [], nrm = [];
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      for (const r of [r0, r1]) { const x = cx + r * c, z = cz + r * s; pos.push(x, y, z); uv.push(x / tile, -z / tile); nrm.push(0, 1, 0); }
      if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); }
    }
    const m = meshFrom(name, pos, idx, uv, nrm); m.material = mat; m.receiveShadows = true; return m;
  }

  // ground and roads
  quad('grass', -800, 800, -800, 800, 0, T.grass, 5);
  rects.forEach((r, i) => quad('road' + i, r[0], r[1], r[2], r[3], 0.02, T.road, 5));
  {
    const pts = [], arc = (cx, cz, a0, a1) => { for (let i = 0; i <= 10; i++) { const a = a0 + (a1 - a0) * i / 10; pts.push([cx + F * Math.cos(a), cz + F * Math.sin(a)]); } };
    arc(J, J, Math.PI * 1.5, Math.PI); arc(-J, J, 0, -Math.PI / 2); arc(-J, -J, Math.PI / 2, 0); arc(J, -J, Math.PI, Math.PI / 2);
    fan('junction', 0, 0, pts, 0.03, T.road, 5);
  }
  ring('roundabout', CX, 0, RI - 0.2, RO, 0.03, T.road, 5);
  // flared approaches: paved trapezoids and angled kerbs where each arm meets the ring
  const flareKerbs = [];
  for (const [ux, uz] of ARMS) {
    const pt = (sa, l) => [CX + ux * sa + uz * l, uz * sa - ux * l];
    const poly = [pt(FL1, HW), pt(FL0, HW + FLW), pt(RO - 3, HW + FLW), pt(RO - 3, -HW - FLW), pt(FL0, -HW - FLW), pt(FL1, -HW)];
    const c = poly.reduce((a, p) => [a[0] + p[0] / 6, a[1] + p[1] / 6], [0, 0]);
    fan('flare', c[0], c[1], poly, 0.025, T.road, 5);
    flareKerbs.push([pt(FL1, HW + 0.15), pt(FL0, HW + FLW + 0.15)], [pt(FL1, -HW - 0.15), pt(FL0, -HW - FLW - 0.15)]);
  }
  {
    const kerb = B.MeshBuilder.CreateCylinder('islandKerb', { diameter: RI * 2, height: 0.2, tessellation: 64 }, scene);
    kerb.position.set(CX, 0.1, 0); kerb.material = T.concrete; kerb.receiveShadows = true;
    const isl = B.MeshBuilder.CreateCylinder('island', { diameter: RI * 2 - 0.6, height: 0.22, tessellation: 64 }, scene);
    isl.position.set(CX, 0.12, 0); isl.material = T.grass; isl.receiveShadows = true;
  }

  // line markings
  const paint = M('#f1f1ec', { spec: 0.1 });
  const lineMeshes = [];
  function stripe(w, d, x, z) { const g = B.MeshBuilder.CreateGround('ln', { width: w, height: d }, scene); g.position.set(x, 0.045, z); lineMeshes.push(g); }
  function dashes(x0, z0, x1, z1, on = 3, off = 5, w = 0.12) {
    const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, hor = Math.abs(ux) > 0.5;
    for (let s = 0; s + on <= L; s += on + off) { const c = s + on / 2; stripe(hor ? on : w, hor ? w : on, x0 + ux * c, z0 + uz * c); }
  }
  dashes(0, 12, 0, 230); dashes(0, -150, 0, -12); dashes(12, 0, 170, 0); dashes(CX + 18, 0, -12, 0);
  dashes(CX, -230, CX, -18); dashes(CX, 18, CX, 130); dashes(CX - 130, 0, CX - 18, 0);
  stripe(HW, 0.45, -HW / 2, 5.2);                                   // stop line
  dashes(CX + 16.7, 0.2, CX + 16.7, 3.6, 0.6, 0.35, 0.35);           // give way line
  { const lines = B.Mesh.MergeMeshes(lineMeshes, true, true); lines.material = paint; lines.receiveShadows = true; }
  // "STOP" painted on the approach
  {
    const t = new B.DynamicTexture('stopText', { width: 256, height: 512 }, scene, true), g = t.getContext();
    g.clearRect(0, 0, 256, 512); g.save(); g.translate(256, 0); g.scale(-1, 1);
    g.fillStyle = '#f1f1ec'; g.font = '800 150px Arial'; g.textAlign = 'center';
    g.save(); g.translate(128, 256); g.scale(0.55, 2.6); g.fillText('STOP', 0, 40); g.restore(); g.restore(); t.update(); t.hasAlpha = true;
    const m = new B.StandardMaterial('stopTextM', scene); m.diffuseTexture = t; m.useAlphaFromDiffuseTexture = true; m.specularColor = C3.Black();
    const p = B.MeshBuilder.CreateGround('stopWord', { width: 3, height: 4.5 }, scene); p.position.set(-HW / 2, 0.046, 9.5); p.material = m; p.receiveShadows = true;
  }

  // kerbs (raised concrete edge) and footpaths beyond a grass nature strip
  const kerbs = [], paths = [];
  function kerb(x0, z0, x1, z1) {
    const L = Math.hypot(x1 - x0, z1 - z0);
    const b = B.MeshBuilder.CreateBox('kb', { width: 0.3, height: 0.15, depth: L, faceUV: Array(6).fill(new B.Vector4(0, 0, L / 1.5, 0.2)) }, scene);
    b.position.set((x0 + x1) / 2, 0.075, (z0 + z1) / 2); b.rotation.y = Math.atan2(x1 - x0, z1 - z0); kerbs.push(b);
  }
  const edges = [];
  for (const s of [-1, 1]) {
    edges.push([s * HW, J, s * HW, 230, s, 0], [s * HW, -150, s * HW, -J, s, 0]);                       // main road
    edges.push([J, s * HW, 170, s * HW, 0, s], [CX + FL1, s * HW, -J, s * HW, 0, s]);                 // cross road
    edges.push([CX + s * HW, -230, CX + s * HW, -FL1, s, 0], [CX + s * HW, FL1, CX + s * HW, 130, s, 0]); // north and south arms
    edges.push([CX - 130, s * HW, CX - FL1, s * HW, 0, s]);                                         // west arm
  }
  for (const [x0, z0, x1, z1, nx, nz] of edges) {
    const o = 0.15; kerb(x0 + nx * o, z0 + nz * o, x1 + nx * o, z1 + nz * o);
    const a = 2.3, b = 3.8;   // footpath from 2.3 m to 3.8 m beyond the kerb
    const xs = [x0 + nx * a, x0 + nx * b, x1 + nx * a, x1 + nx * b], zs = [z0 + nz * a, z0 + nz * b, z1 + nz * a, z1 + nz * b];
    paths.push(quad('path', Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), 0.06, T.concrete, 1.5));
  }
  // kerbs round the junction fillets and the roundabout's outer edge
  for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    const cx = sx * J, cz = sz * J, a0 = Math.atan2(-sz, -sx) - Math.PI / 4;
    for (let i = 0; i < 6; i++) {
      const a = a0 + i / 6 * Math.PI / 2, b = a0 + (i + 1) / 6 * Math.PI / 2, r = F - 0.15;
      kerb(cx + r * Math.cos(a), cz + r * Math.sin(a), cx + r * Math.cos(b), cz + r * Math.sin(b));
    }
  }
  {
    const gap = Math.atan2(HW + FLW, FL0) + 0.02, arms = [0, Math.PI / 2, Math.PI, -Math.PI / 2], n = 72, r = RO + 0.15;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2, mid = (a + b) / 2;
      if (arms.some(t => Math.abs(Math.atan2(Math.sin(mid - t), Math.cos(mid - t))) < gap)) continue;
      kerb(CX + r * Math.cos(a), r * Math.sin(a), CX + r * Math.cos(b), r * Math.sin(b));
    }
  }
  for (const [a, b] of flareKerbs) kerb(a[0], a[1], b[0], b[1]);
  { const k = B.Mesh.MergeMeshes(kerbs, true, true); k.material = T.concrete; k.receiveShadows = true; }

  // ---- signs ----
  function tex(draw, w = 256, h = 256) {
    const t = new B.DynamicTexture('sign', { width: w, height: h }, scene, true), g = t.getContext();
    g.clearRect(0, 0, w, h); g.save(); g.translate(w, 0); g.scale(-1, 1); draw(g, w, h); g.restore(); t.update(); t.hasAlpha = true; return t;
  }
  const metal = M('#a7adb3', { spec: 0.5, power: 64 });
  const backMat = new B.StandardMaterial('signBack', scene); backMat.diffuseColor = new C3(0.6, 0.62, 0.64); backMat.specularColor = new C3(0.3, 0.3, 0.3);
  function sign(t, x, z, face, w = 0.9, h = 0.9, y = 2.2) {
    const ph = y - h / 2 + 0.05, post = B.MeshBuilder.CreateCylinder('post', { diameter: 0.07, height: ph, tessellation: 10 }, scene);
    post.position.set(x, ph / 2, z); post.material = metal; castShadow(post);
    const m = new B.StandardMaterial('signM', scene);
    m.diffuseTexture = t; m.emissiveTexture = t; m.emissiveColor = new C3(0.35, 0.35, 0.35); m.useAlphaFromDiffuseTexture = true; m.backFaceCulling = true;
    m.specularColor = new C3(0.2, 0.2, 0.2);
    const p = B.MeshBuilder.CreatePlane('sign', { width: w, height: h }, scene); p.material = m; p.position.set(x, y, z); p.rotation.y = face + Math.PI;
    const back = B.MeshBuilder.CreatePlane('signB', { width: w * 0.9, height: h * 0.9 }, scene); back.material = backMat; back.position.set(x, y, z); back.rotation.y = face;
    back.translate(B.Axis.Z, 0.01, B.Space.LOCAL); castShadow(back);
  }
  const txt = (g, s, size, col, y) => { g.fillStyle = col; g.font = `800 ${size}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 128, y); };
  const stopT = tex(g => { const oct = r => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; g.lineTo(128 + r * Math.cos(a), 128 + r * Math.sin(a)); } g.closePath(); }; oct(124); g.fillStyle = '#fff'; g.fill(); oct(112); g.fillStyle = '#c8102e'; g.fill(); txt(g, 'STOP', 74, '#fff', 132); });
  const giveT = tex(g => { const tri = (a, b, c) => { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.closePath(); }; tri([6, 20], [250, 20], [128, 240]); g.fillStyle = '#c8102e'; g.fill(); tri([40, 40], [216, 40], [128, 192]); g.fillStyle = '#fff'; g.fill(); txt(g, 'GIVE', 34, '#000', 72); txt(g, 'WAY', 34, '#000', 108); });
  function circArrows(g, cx, cy, r, col) { g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 16; for (let i = 0; i < 3; i++) { const a0 = i * 2 * Math.PI / 3 + 0.25, a1 = a0 + 1.5; g.beginPath(); g.arc(cx, cy, r, a0, a1); g.stroke(); const ex = cx + r * Math.cos(a1), ey = cy + r * Math.sin(a1), tx = -Math.sin(a1), ty = Math.cos(a1), nx = Math.cos(a1), ny = Math.sin(a1); g.beginPath(); g.moveTo(ex + tx * 24, ey + ty * 24); g.lineTo(ex + nx * 20, ey + ny * 20); g.lineTo(ex - nx * 20, ey - ny * 20); g.closePath(); g.fill(); } }
  const roundT = tex(g => { g.fillStyle = '#fff'; g.fillRect(8, 8, 240, 240); g.lineWidth = 8; g.strokeStyle = '#000'; g.strokeRect(12, 12, 232, 232); circArrows(g, 128, 128, 70, '#000'); });
  const aheadT = tex(g => { g.translate(128, 128); g.rotate(Math.PI / 4); g.fillStyle = '#111'; g.fillRect(-88, -88, 176, 176); g.fillStyle = '#ffc61e'; g.fillRect(-80, -80, 160, 160); g.rotate(-Math.PI / 4); g.translate(-128, -128); circArrows(g, 128, 128, 52, '#111'); });
  const speedT = tex(g => { g.fillStyle = '#fff'; g.fillRect(28, 0, 200, 256); g.lineWidth = 18; g.strokeStyle = '#c8102e'; g.beginPath(); g.arc(128, 128, 80, 0, 7); g.stroke(); txt(g, '50', 80, '#000', 132); });
  sign(stopT, -5.8, 8.2, 0);
  sign(speedT, -5.6, 185, 0, 0.75, 0.95);
  sign(speedT, -24, 6.2, Math.PI / 2, 0.75, 0.95);
  sign(aheadT, CX + 75, 6.2, Math.PI / 2);
  sign(giveT, CX + 19.5, 6.4, Math.PI / 2, 0.9, 0.9, 2.5);
  sign(roundT, CX + 19.5, 6.4, Math.PI / 2, 0.62, 0.62, 1.75);

  // ---- scenery ----
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function clearOf(x, z, m) {
    for (let dx = -m; dx <= m; dx += m) for (let dz = -m; dz <= m; dz += m) if (onRoad(x + dx, z + dz)) return false;
    return Math.hypot(x - CX, z) > RO + m;
  }
  // trees: bark trunk plus clustered leaf blobs, as thin instances
  const trunk = B.MeshBuilder.CreateCylinder('trunk', { diameterTop: 0.3, diameterBottom: 0.5, height: 3, tessellation: 8 }, scene); trunk.material = T.bark;
  const leaf = B.MeshBuilder.CreateIcoSphere('leaf', { radius: 1.6, subdivisions: 2 }, scene); leaf.material = T.leaves;
  const Q0 = B.Quaternion.Identity();
  function tree(x, z, s) {
    trunk.thinInstanceAdd(B.Matrix.Compose(new V3(s, s, s), Q0, new V3(x, 1.5 * s, z)));
    for (let i = 0; i < 4; i++) {
      const a = rnd() * 6.3, r = (i ? 1.1 : 0) * s, k = s * (0.8 + rnd() * 0.5);
      leaf.thinInstanceAdd(B.Matrix.Compose(new V3(k, k * 0.8, k), B.Quaternion.RotationYawPitchRoll(rnd() * 6, 0, 0), new V3(x + Math.cos(a) * r, (3.4 + (i ? 0 : 0.8) + rnd() * 0.6) * s, z + Math.sin(a) * r)));
    }
  }
  for (let i = 0; i < 5; i++) { const a = i * 1.26; leaf.thinInstanceAdd(B.Matrix.Compose(new V3(0.6, 0.45, 0.6), Q0, new V3(CX + Math.cos(a) * 3.4, 0.6, Math.sin(a) * 3.4))); }
  for (let i = 0; i < 900; i++) { const x = rnd() * 560 - 330, z = rnd() * 560 - 280; if (clearOf(x, z, 5.5)) tree(x, z, 0.7 + rnd() * 0.8); }
  [trunk, leaf].forEach(m => { m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.receiveShadows = true; castShadow(m); });

  // houses: brick or weatherboard walls, hip roofs, windows, door, driveway and a front fence
  const parts = { brick: [], weather: [], terra: [], slate: [], glass: [], frame: [], door: [], fence: [], drive: [] };
  function hipRoof(W, D, H) {
    const p = [], idx = [], uv = [], tile = 1.2;
    const r = W >= D ? [[-(W - D) / 2, H, 0], [(W - D) / 2, H, 0]] : [[0, H, -(D - W) / 2], [0, H, (D - W) / 2]];
    const A = [-W / 2, 0, -D / 2], Bc = [W / 2, 0, -D / 2], C = [W / 2, 0, D / 2], Dd = [-W / 2, 0, D / 2];
    const faces = W >= D ? [[A, Bc, r[1], r[0]], [C, Dd, r[0], r[1]], [Dd, A, r[0]], [Bc, C, r[1]]] : [[Dd, A, r[0], r[1]], [Bc, C, r[1], r[0]], [A, Bc, r[0]], [C, Dd, r[1]]];
    for (const f of faces) {
      const e = V3.FromArray(f[1]).subtract(V3.FromArray(f[0])).normalize(), base = p.length / 3;
      const nrm = V3.Cross(V3.FromArray(f[1]).subtract(V3.FromArray(f[0])), V3.FromArray(f[2]).subtract(V3.FromArray(f[0]))).normalize();
      const up = V3.Cross(nrm, e).normalize();
      f.forEach(q => { p.push(...q); const v = V3.FromArray(q); uv.push(V3.Dot(v, e) / tile, V3.Dot(v, up) / tile); });
      idx.push(base, base + 1, base + 2); if (f.length === 4) idx.push(base, base + 2, base + 3);
    }
    return meshFrom('roof', p, idx, uv);
  }
  function house(x, z, yaw, w, d, h, front) {
    const root = new B.TransformNode('h', scene); root.position.set(x, 0, z); root.rotation.y = yaw;
    const add = (m, list, px, py, pz) => { m.parent = root; m.position.set(px, py, pz); parts[list].push(m); return m; };
    const brick = rnd() > 0.45;
    const fu = (a, b) => new B.Vector4(0, 0, a / 1.6, b / 1.6);
    add(B.MeshBuilder.CreateBox('w', { width: w, height: h, depth: d, faceUV: [fu(w, h), fu(w, h), fu(d, h), fu(d, h), fu(w, d), fu(w, d)] }, scene), brick ? 'brick' : 'weather', 0, h / 2, 0);
    add(hipRoof(w + 0.9, d + 0.9, 2.1), rnd() > 0.5 ? 'terra' : 'slate', 0, h, 0);
    const fx = front * (w / 2 + 0.03);
    for (const wz of [-d * 0.28, d * 0.28]) {
      add(B.MeshBuilder.CreateBox('fr', { width: 0.08, height: 1.35, depth: 1.75 }, scene), 'frame', fx, h * 0.55, wz);
      add(B.MeshBuilder.CreateBox('gl', { width: 0.1, height: 1.2, depth: 1.6 }, scene), 'glass', fx + front * 0.005, h * 0.55, wz);
    }
    add(B.MeshBuilder.CreateBox('dr', { width: 0.1, height: 2.1, depth: 0.95 }, scene), 'door', fx, 1.05, 0);
    return root;
  }
  const roots = [];
  function houseRow(x0, z0, x1, z1, side) {
    const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, nx = -uz * side, nz = ux * side;
    for (let s = 10; s < L; s += 17 + rnd() * 6) {
      const off = 17 + rnd() * 4, x = x0 + ux * s + nx * off, z = z0 + uz * s + nz * off;
      if (!clearOf(x, z, 7)) continue;
      const w = 9 + rnd() * 3, d = 8 + rnd() * 2, h = 2.9 + rnd() * 0.5, yaw = Math.atan2(ux, uz);
      // local +x points back to the road when side is 1
      roots.push(house(x, z, yaw, w, d, h, side === 1 ? 1 : -1));
      // driveway from the kerb to the house front, on one side of the house
      const dz = (rnd() > 0.5 ? 1 : -1) * (d / 2 + 1.8), cx = x0 + ux * (s + dz), cz = z0 + uz * (s + dz);
      const a = HW + 0.3, b = off - w / 2 + 6, xs = [cx + nx * a, cx + nx * b], zs = [cz + nz * a, cz + nz * b];
      const wide = 1.5, X0 = Math.min(...xs) - Math.abs(ux) * wide, X1 = Math.max(...xs) + Math.abs(ux) * wide, Z0 = Math.min(...zs) - Math.abs(uz) * wide, Z1 = Math.max(...zs) + Math.abs(uz) * wide;
      if (clearOf((X0 + X1) / 2 + nx * 3, (Z0 + Z1) / 2 + nz * 3, 0.1)) parts.drive.push(quad('drive', X0, X1, Z0, Z1, 0.055, T.concrete, 1.5));
      // low front fence along the property line
      const fxp = x0 + ux * s + nx * (off - 7), fzp = z0 + uz * s + nz * (off - 7);
      if (clearOf(fxp, fzp, 1.5)) { const f = B.MeshBuilder.CreateBox('fence', { width: 0.12, height: 1, depth: 12 }, scene); f.position.set(fxp, 0.5, fzp); f.rotation.y = yaw; f.translate(B.Axis.Z, -dz * 0.45, B.Space.LOCAL); parts.fence.push(f); }
    }
  }
  [[0, 230, 0, 12], [0, -12, 0, -150], [170, 0, 12, 0], [-12, 0, CX + 18, 0], [CX, -18, CX, -230], [CX, 130, CX, 18], [CX - 18, 0, CX - 130, 0]]
    .forEach(r => { houseRow(...r, 1); houseRow(...r, -1); });
  const pm = { brick: T.brick, weather: T.weather, terra: T.terracotta, slate: T.slate, glass: M('#1d2a36', { spec: 0.9, power: 128 }), frame: M('#f2f0ea', { spec: 0.2 }), door: M('#5b3a26', { spec: 0.15 }), fence: M('#d8d2c4', { spec: 0.1 }) };
  for (const k in pm) {
    if (!parts[k].length) continue;
    const m = B.Mesh.MergeMeshes(parts[k], true, true); m.material = pm[k]; m.receiveShadows = true; m.isPickable = false; castShadow(m); m.freezeWorldMatrix();
  }
  roots.forEach(r => r.dispose());
  return { onRoad };
})();
