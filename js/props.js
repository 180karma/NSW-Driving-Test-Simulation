// Procedural props: trees grown from branching rules, houses and shops assembled from parts, and
// street furniture. Each is built once and then drawn many times with instancing (see kit.js).
'use strict';
const PROPS = (() => {
  const T = TEX, V = (x, y, z) => new V3(x, y, z), lin = hex => { const c = C3.FromHexString(hex).toLinearSpace(); return [c.r, c.g, c.b]; };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const wrap = B.Texture.WRAP_ADDRESSMODE;

  // ---------- geometry builder: faces are added per material, with a movable local frame ----------
  class Geo {
    constructor() { this.b = new Map(); this.f = [0, 0, 0, 0]; }
    at(x, y, z, yaw, fn) { const o = this.f; this.f = [...this.tp([x, y, z]), o[3] + yaw]; fn(this); this.f = o; return this; }
    tp(p) { const [x, y, z, a] = this.f, c = Math.cos(a), s = Math.sin(a); return [x + p[0] * c + p[2] * s, y + p[1], z - p[0] * s + p[2] * c]; }
    tn(p) { const a = this.f[3], c = Math.cos(a), s = Math.sin(a); return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; }
    buf(mat) { if (!this.b.has(mat)) this.b.set(mat, { pos: [], nrm: [], uv: [], col: [], idx: [] }); return this.b.get(mat); }
    // convex polygon, points anticlockwise when seen from outside
    poly(mat, P, o = {}) {
      const b = this.buf(mat), k = b.pos.length / 3, n = norm(cross(sub(P[1], P[0]), sub(P[2], P[0]))), c = o.col || [1, 1, 1], t = o.tile || 1;
      const ux = Math.abs(n[1]) > 0.999 ? [1, 0, 0] : norm(cross([0, 1, 0], n)), uy = cross(n, ux);
      P.forEach((p, i) => {
        b.pos.push(...this.tp(p)); b.nrm.push(...this.tn(o.nrm ? o.nrm[i] : n)); b.col.push(...(Array.isArray(c[0]) ? c[i] : c), 1);
        if (o.uv) b.uv.push(...o.uv[i]); else b.uv.push(dot(p, ux) / t, dot(p, uy) / t);
      });
      for (let i = 1; i + 1 < P.length; i++) b.idx.push(k, k + i + 1, k + i);
      return this;
    }
    // box from its centre-bottom; skip: string of faces to leave out (t b l r f k)
    box(mat, x, y, z, w, h, d, o = {}) {
      const a = x - w / 2, e = x + w / 2, c = z - d / 2, g = z + d / 2, u = y + h, s = o.skip || 'b';
      if (!s.includes('f')) this.poly(mat, [[e, y, c], [a, y, c], [a, u, c], [e, u, c]], o);
      if (!s.includes('k')) this.poly(mat, [[a, y, g], [e, y, g], [e, u, g], [a, u, g]], o);
      if (!s.includes('l')) this.poly(mat, [[a, y, c], [a, y, g], [a, u, g], [a, u, c]], o);
      if (!s.includes('r')) this.poly(mat, [[e, y, g], [e, y, c], [e, u, c], [e, u, g]], o);
      if (!s.includes('t')) this.poly(mat, [[a, u, g], [e, u, g], [e, u, c], [a, u, c]], o);
      if (!s.includes('b')) this.poly(mat, [[a, y, c], [e, y, c], [e, y, g], [a, y, g]], o);
      return this;
    }
    // tapered tube through [x, y, z, radius] points
    tube(mat, pts, seg = 8, o = {}) {
      const b = this.buf(mat), k = b.pos.length / 3, c = o.col || [1, 1, 1]; let along = 0;
      pts.forEach((p, i) => {
        const a = pts[Math.max(0, i - 1)], q = pts[Math.min(pts.length - 1, i + 1)], d = norm(sub(q, a));
        const r = norm(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)), u = cross(d, r); if (i) along += Math.hypot(...sub(p, pts[i - 1]));
        for (let j = 0; j <= seg; j++) {
          const t = j / seg * Math.PI * 2, n = [0, 1, 2].map(m => r[m] * Math.cos(t) + u[m] * Math.sin(t));
          b.pos.push(...this.tp([p[0] + n[0] * p[3], p[1] + n[1] * p[3], p[2] + n[2] * p[3]])); b.nrm.push(...this.tn(n)); b.uv.push(j / seg * (o.ru || 1), along / (o.tile || 1.5)); b.col.push(...c, 1);
        }
      });
      for (let i = 0; i + 1 < pts.length; i++) for (let j = 0; j < seg; j++) { const p = k + i * (seg + 1) + j, q = p + seg + 1; b.idx.push(p, q + 1, p + 1, p, q, q + 1); }
      return this;
    }
    cyl(mat, x, y, z, r0, h, r1 = r0, seg = 12, o = {}) {
      this.tube(mat, [[x, y, z, r0], [x, y + h, z, r1]], seg, o);
      const top = []; for (let j = 0; j < seg; j++) { const t = -j / seg * Math.PI * 2; top.push([x + r1 * Math.cos(t), y + h, z + r1 * Math.sin(t)]); }
      return this.poly(mat, top, o);
    }
    // meshes, one per material. tint: materials that take the per-copy colour
    build(name, tint = []) {
      const out = [];
      for (const [mat, b] of this.b) {
        const vd = new B.VertexData(); vd.positions = b.pos; vd.normals = b.nrm; vd.uvs = b.uv; vd.colors = b.col; vd.indices = b.idx;
        const m = new B.Mesh(name + '-' + mat.name, scene); vd.applyToMesh(m); m.hasVertexAlpha = false; m.material = mat;
        if (tint.includes(mat)) m.metadata = { tint: true };
        out.push(m);
      }
      return out;
    }
  }

  // ---------- materials ----------
  const std = (name, rough, metal = 0, o = {}) => { const m = new B.PBRMaterial(name, scene); m.albedoColor = new C3(1, 1, 1); m.roughness = rough; m.metallic = metal; m.backFaceCulling = !o.two; return m; };
  const trim = std('trim', 0.5), galv = std('galv', 0.42, 0.85), wood = std('wood', 0.85), wire = std('wire', 0.6, 0, { two: true }); wire.albedoColor = new C3(0.03, 0.03, 0.03);
  const solid = (mat, name) => T.variant(mat, name, { cull: true });
  const canvas = (w, h, draw) => { const t = new B.DynamicTexture('cv', { width: w, height: h }, scene, true), g = t.getContext(); g.clearRect(0, 0, w, h); draw(g); t.update(true); t.anisotropicFilteringLevel = 8; t.wrapU = t.wrapV = wrap; return t; };
  // window glass: a mirror-smooth surface over painted blinds, curtains and dark rooms (4 across)
  const glass = new B.PBRMaterial('glass', scene); glass.metallic = 0; glass.roughness = 0.04; glass.backFaceCulling = true; glass.indexOfRefraction = 1.7;
  const rT = rng(77);
  glass.albedoTexture = canvas(1024, 256, g => {
    for (let k = 0; k < 4; k++) {
      const x = k * 256, gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#232a30'); gr.addColorStop(1, '#0d1013'); g.fillStyle = gr; g.fillRect(x, 0, 256, 256);
      if (k === 1) for (let i = 0; i < 26; i++) { g.fillStyle = `rgb(${188 - i % 2 * 22},${184 - i % 2 * 22},${172 - i % 2 * 22})`; g.fillRect(x + 4, i * 7, 248, 5); }
      if (k === 2) for (const s of [0, 1]) for (let i = 0; i < 9; i++) { const b = 150 + (i % 3) * 26; g.fillStyle = `rgb(${b},${b - 6},${b - 20})`; g.fillRect(x + (s ? 246 - i * 9 : i * 9), 0, 9, 256); }
      if (k === 3) { g.fillStyle = '#b9b3a2'; g.fillRect(x, 0, 256, 92); g.fillStyle = '#8d8778'; g.fillRect(x, 88, 256, 5); }
    }
  });
  // leaf sprays, drawn pale so each species can tint them: gum (long sickle leaves), broad leaf
  function leafTex(kind) {
    return canvas(512, 512, g => {
      const r = rng(kind === 'gum' ? 5 : 9);
      const leaf = (x, y, a, l, w, b) => {
        g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `rgb(${b},${b},${b * 0.92 | 0})`; g.beginPath(); g.moveTo(0, 0);
        if (kind === 'gum') { g.quadraticCurveTo(l * 0.4, -w * 1.5, l, w * 0.5); g.quadraticCurveTo(l * 0.45, w * 0.9, 0, 0); } else { g.quadraticCurveTo(l * 0.45, -w * 1.6, l, 0); g.quadraticCurveTo(l * 0.45, w * 1.6, 0, 0); }
        g.fill(); g.strokeStyle = `rgba(255,255,240,.35)`; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.9, 0); g.stroke(); g.restore();
      };
      const N = kind === 'gum' ? 24 : 30;
      for (let i = 0; i < N; i++) {
        const a = r() * 6.28, d = Math.sqrt(r()) * 180, x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d, tw = kind === 'gum' ? 1.57 + (r() - 0.5) * 1.6 : r() * 6.28;
        g.strokeStyle = '#8a7a63'; g.lineWidth = 2; g.beginPath(); g.moveTo(256, 256); g.lineTo(x, y); g.stroke();
        for (let j = 0; j < 7; j++) leaf(x + (r() - 0.5) * 46, y + (r() - 0.5) * 46, tw + (r() - 0.5) * (kind === 'gum' ? 1 : 3), kind === 'gum' ? 60 + r() * 34 : 40 + r() * 24, kind === 'gum' ? 8 : 13, 150 + r() * 105 | 0);
      }
    });
  }
  const leafMat = kind => { const m = T.cutout('leaf-' + kind, leafTex(kind), 0.62, 0.5); m.backFaceCulling = false; m.environmentIntensity = 1.5; m.enableSpecularAntiAliasing = true; m.directIntensity = 1.0; m.specularIntensity = 0.12; new T.SurfacePlugin(m, 'leaf', 0.007); return m; };
  const gumLeaf = leafMat('gum'), broad = leafMat('broad');

  // ---------- trees ----------
  // spec: height, trunk radius, spread, droop, clump count and size, leaf colours
  function growTree(seed, s, lod) {
    const g = new Geo(), r = rng(seed), tips = [], bark = lod.bark;
    function branch(p, d, len, rad, depth) {
      const pts = [[...p, rad]], n = lod.steps; let q = p, dir = d;
      for (let i = 1; i <= n; i++) {
        dir = norm([dir[0] + (r() - 0.5) * s.wob, dir[1] + (depth ? s.lift : 0.04), dir[2] + (r() - 0.5) * s.wob]);
        q = [q[0] + dir[0] * len / n, q[1] + dir[1] * len / n, q[2] + dir[2] * len / n]; pts.push([...q, rad * (1 - 0.42 * i / n)]);
        if (depth >= 1 && i === n || depth >= 2) tips.push(q);
      }
      if (rad > lod.minR) g.tube(bark, pts, depth ? lod.seg - 2 : lod.seg, { ru: Math.max(1, Math.round(rad * 6)), tile: 1.6, col: s.bark });
      if (depth < s.depth) {
        const k = depth ? 2 + (r() > 0.5) : s.forks, a0 = r() * 6.28;
        for (let i = 0; i < k; i++) {
          const a = a0 + i / k * 6.28 + (r() - 0.5) * 0.7, sp = s.spread * (0.75 + r() * 0.5), at = pts[depth || i % 2 ? pts.length - 1 : Math.max(1, pts.length - 2)];
          branch(at.slice(0, 3), norm([dir[0] + Math.cos(a) * sp, dir[1] * 0.8 + 0.25, dir[2] + Math.sin(a) * sp]), len * s.shrink * (0.8 + r() * 0.4), at[3] * 0.62, depth + 1);
        }
      }
    }
    // the root flares a little
    g.tube(bark, [[0, -0.1, 0, s.rad * 1.5], [0, 0.35, 0, s.rad * 1.08]], lod.seg, { col: s.bark });
    branch([0, 0.3, 0], norm([(r() - 0.5) * s.lean, 1, (r() - 0.5) * s.lean]), s.trunk, s.rad, 0);
    const c = [0, 1, 2].map(k => tips.reduce((a, t) => a + t[k], 0) / tips.length), R = Math.max(...tips.map(t => Math.hypot(...sub(t, c)))) + s.size * 0.5;
    const cards = Math.round(s.cards * lod.cards), size = s.size * lod.size, L = s.leaf, b = g.buf(s.mat);
    for (let i = 0; i < cards; i++) {
      const t = tips[Math.floor(r() * tips.length)], o = [t[0] + (r() - 0.5) * s.size * 1.5, t[1] + (r() - 0.5) * s.size * 1.1, t[2] + (r() - 0.5) * s.size * 1.5];
      const out = norm(sub(o, [c[0], c[1] - R * 0.25, c[2]])), deep = Math.min(1, Math.hypot(...sub(o, c)) / R);
      const a = r() * 6.28, tilt = (r() - 0.5) * 1.5, rx = [Math.cos(a), 0, Math.sin(a)], up = norm([-Math.sin(a) * Math.sin(tilt), Math.cos(tilt), Math.cos(a) * Math.sin(tilt)]);
      const h = size * (0.75 + r() * 0.5) / 2, k = b.pos.length / 3, shade = (0.42 + 0.58 * deep) * (0.74 + 0.26 * (out[1] * 0.5 + 0.5)) * (0.8 + r() * 0.4), hue = L[Math.floor(r() * L.length)];
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = [0, 1, 2].map(m => o[m] + rx[m] * x * h + up[m] * y * h);
        b.pos.push(...p); b.nrm.push(...norm([out[0] + (p[0] - o[0]) * 0.25, out[1] + 0.35, out[2] + (p[2] - o[2]) * 0.25])); b.uv.push(x / 2 + 0.5, y / 2 + 0.5); b.col.push(hue[0] * shade, hue[1] * shade, hue[2] * shade, 1);
      }
      b.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    return g;
  }
  const barkHi = solid(T.bark, 'barkHi');
  const hx = a => a.map(lin);
  const SPECIES = {
    gum: { trunk: 4.6, rad: 0.24, lean: 0.25, forks: 3, depth: 2, wob: 0.35, lift: 0.10, spread: 0.75, shrink: 0.62, cards: 300, size: 1.35, mat: gumLeaf, bark: [1, 0.97, 0.92], leaf: hx(['#8b9c62', '#76894f', '#98a672', '#6c7f4c']) },
    gumTall: { trunk: 7.2, rad: 0.30, lean: 0.18, forks: 3, depth: 2, wob: 0.28, lift: 0.16, spread: 0.6, shrink: 0.5, cards: 340, size: 1.5, mat: gumLeaf, bark: [0.95, 0.88, 0.8], leaf: hx(['#7d9156', '#6a7f47', '#8d9b63']) },
    ironbark: { trunk: 4.2, rad: 0.27, lean: 0.2, forks: 4, depth: 2, wob: 0.4, lift: 0.05, spread: 0.85, shrink: 0.6, cards: 340, size: 1.3, mat: gumLeaf, bark: [0.35, 0.29, 0.25], leaf: hx(['#5f7548', '#6d8352', '#55693f']) },
    lillypilly: { trunk: 2.0, rad: 0.17, lean: 0.1, forks: 5, depth: 2, wob: 0.3, lift: 0.14, spread: 0.6, shrink: 0.72, cards: 330, size: 1.0, mat: broad, bark: [0.6, 0.5, 0.42], leaf: hx(['#4f7a34', '#5d8a3c', '#43692e', '#7a9a4a']) },
    jacaranda: { trunk: 2.6, rad: 0.2, lean: 0.3, forks: 4, depth: 2, wob: 0.4, lift: -0.02, spread: 1.05, shrink: 0.72, cards: 330, size: 1.15, mat: broad, bark: [0.5, 0.42, 0.36], leaf: hx(['#8f78c8', '#a48fd8', '#7e68b8', '#8f8f70']) },
    bottlebrush: { trunk: 1.0, rad: 0.09, lean: 0.3, forks: 5, depth: 1, wob: 0.4, lift: 0.1, spread: 0.7, shrink: 0.95, cards: 130, size: 0.85, mat: gumLeaf, bark: [0.5, 0.42, 0.36], leaf: hx(['#66804a', '#5b7442', '#7a9155', '#c2333a']) },
  };
  let sd = 101;
  for (const k in SPECIES) {
    const s = SPECIES[k], a = sd += 37;
    KIT.define(k, [
      { max: 55, shadow: true, parts: growTree(a, s, { steps: 4, seg: 9, minR: 0.02, cards: 1.4, size: 1, bark: barkHi }).build(k, [s.mat]) },
      { max: 150, shadow: true, parts: growTree(a, s, { steps: 4, seg: 6, minR: 0.05, cards: 0.6, size: 1.45, bark: barkHi }).build(k + 'M', [s.mat]) },
      { max: 700, parts: growTree(a, s, { steps: 4, seg: 4, minR: 0.1, cards: 0.24, size: 2.1, bark: barkHi }).build(k + 'L', [s.mat]) }]);
  }
  // shrub: leaf cards on a dome
  function shrub(cards, size) {
    const g = new Geo(), r = rng(31), b = g.buf(broad);
    for (let i = 0; i < cards; i++) {
      const a = r() * 6.28, e = Math.acos(r()), q = 0.55 + r() * 0.4, o = [Math.sin(e) * Math.cos(a) * q, Math.cos(e) * q, Math.sin(e) * Math.sin(a) * q], n = norm(o), t = r() * 6.28, k = b.pos.length / 3, h = size / 2, sh = (0.35 + 0.65 * o[1]) * (0.8 + r() * 0.4);
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { b.pos.push(o[0] + Math.cos(t) * x * h, Math.max(0, o[1] + y * h), o[2] + Math.sin(t) * x * h); b.nrm.push(...norm([n[0], n[1] + 0.4, n[2]])); b.uv.push(x / 2 + 0.5, y / 2 + 0.5); b.col.push(sh, sh, sh, 1); }
      b.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    return g;
  }
  KIT.define('bush', [{ max: 50, shadow: true, parts: shrub(70, 0.75).build('bush', [broad]) }, { max: 220, parts: shrub(16, 1.2).build('bushL', [broad]) }]);

  // ---------- houses ----------
  // Fronts face local -z. Walls take a tint per copy; every type has a lighter version for distance.
  const wallM = { blond: solid(T.blond, 'blondH'), brick: solid(T.brick, 'brickH'), weather: solid(T.weather, 'weatherH'), render: solid(T.render, 'renderH') };
  const roofM = { terracotta: T.terracotta, slate: T.slate, steel: T.steel };
  const TILE = { blond: 1.6, brick: 1.6, weather: 1.5, render: 3, terracotta: 2.4, slate: 2.4, steel: 1.2 };
  function windowAt(g, x, y, z, yaw, w, h, col, k, lo, panes = 2) {
    g.at(x, y, z, yaw, () => {
      const u = k % 4 / 4; g.poly(glass, [[w / 2, 0, -0.03], [-w / 2, 0, -0.03], [-w / 2, h, -0.03], [w / 2, h, -0.03]], { uv: [[u + 0.25, 0], [u, 0], [u, 1], [u + 0.25, 1]] });
      if (lo) return;
      const f = 0.07; for (const s of [-1, 1]) g.box(trim, s * w / 2, -f, -0.04, f, h + f * 2, 0.1, { col });
      g.box(trim, 0, h, -0.04, w, f, 0.1, { col, skip: '' }); g.box(trim, 0, -f, -0.07, w + 0.25, f, 0.18, { col });
      for (let i = 1; i < panes; i++) g.box(trim, -w / 2 + w * i / panes, 0, -0.035, 0.045, h, 0.06, { col });
      if (h > 1.6) g.box(trim, 0, h * 0.62, -0.035, w, 0.045, 0.06, { col, skip: '' });
    });
  }
  function hip(g, mat, x0, x1, z0, z1, y, rise, over, col) {
    const a = x0 - over, b = x1 + over, c = z0 - over, d = z1 + over, W = b - a, D = d - c, o = { tile: TILE[mat], col }, m = roofM[mat], cz = (c + d) / 2, cx = (a + b) / 2, Y = y + rise;
    if (W >= D) { const r0 = [a + D / 2, Y, cz], r1 = [b - D / 2, Y, cz]; g.poly(m, [[b, y, c], [a, y, c], r0, r1], o).poly(m, [[a, y, d], [b, y, d], r1, r0], o).poly(m, [[a, y, c], [a, y, d], r0], o).poly(m, [[b, y, d], [b, y, c], r1], o); g.r = [r0, r1]; }
    else { const r0 = [cx, Y, c + W / 2], r1 = [cx, Y, d - W / 2]; g.poly(m, [[a, y, c], [a, y, d], r1, r0], o).poly(m, [[b, y, d], [b, y, c], r0, r1], o).poly(m, [[b, y, c], [a, y, c], r0], o).poly(m, [[a, y, d], [b, y, d], r1], o); g.r = [r0, r1]; }
    return [a, b, c, d];
  }
  // ridge along x (dir 'x') or z; the gable ends are filled with wall material
  function gable(g, mat, wall, x0, x1, z0, z1, y, rise, over, dir, endCol) {
    const m = roofM[mat], o = { tile: TILE[mat] }, w = { tile: TILE[wall], col: endCol }, wm = wallM[wall];
    const turn = dir === 'z', X0 = turn ? z0 : x0, X1 = turn ? z1 : x1, Z0 = turn ? x0 : z0, Z1 = turn ? x1 : z1, P = (a, h, b) => turn ? [b, h, a] : [a, h, b];
    const flip = L => turn ? L.reverse() : L, cz = (Z0 + Z1) / 2, half = (Z1 - Z0) / 2, k = rise / half, a = X0 - over, b = X1 + over, yo = y - over * k;
    g.poly(m, flip([P(b, yo, Z0 - over), P(a, yo, Z0 - over), P(a, y + rise, cz), P(b, y + rise, cz)]), o).poly(m, flip([P(a, yo, Z1 + over), P(b, yo, Z1 + over), P(b, y + rise, cz), P(a, y + rise, cz)]), o);
    // undersides, then gable walls
    g.poly(trim, flip([P(a, yo - 0.05, Z0 - over), P(b, yo - 0.05, Z0 - over), P(b, y + rise - 0.05, cz), P(a, y + rise - 0.05, cz)]), { col: [0.7, 0.7, 0.68] }).poly(trim, flip([P(b, yo - 0.05, Z1 + over), P(a, yo - 0.05, Z1 + over), P(a, y + rise - 0.05, cz), P(b, y + rise - 0.05, cz)]), { col: [0.7, 0.7, 0.68] });
    g.poly(wm, flip([P(X0, y, Z0), P(X0, y, Z1), P(X0, y + rise, cz)]), w).poly(wm, flip([P(X1, y, Z1), P(X1, y, Z0), P(X1, y + rise, cz)]), w);
    // barge boards
    for (const e of [a, b]) for (const s of [-1, 1]) { const q = s < 0 ? Z0 - over : Z1 + over; g.tube(trim, [[...P(e, yo, q), 0.09], [...P(e, y + rise, cz), 0.09]], 4, { col: [0.85, 0.85, 0.82] }); }
  }
  function eaves(g, [a, b, c, d], y, col) {
    g.poly(trim, [[a, y - 0.02, c], [b, y - 0.02, c], [b, y - 0.02, d], [a, y - 0.02, d]], { col: [0.75, 0.75, 0.72] });
    for (const [x, z, w, e] of [[(a + b) / 2, c, b - a + 0.2, 0.13], [(a + b) / 2, d, b - a + 0.2, 0.13], [a, (c + d) / 2, 0.13, d - c], [b, (c + d) / 2, 0.13, d - c]]) g.box(trim, x, y - 0.12, z, w, 0.17, e, { col, skip: '' });
  }
  function garage(g, x, z, w, h, col, lo) {
    g.poly(trim, [[x + w / 2, 0, z - 0.03], [x - w / 2, 0, z - 0.03], [x - w / 2, h, z - 0.03], [x + w / 2, h, z - 0.03]], { col });
    if (!lo) for (let i = 0; i < 4; i++) g.box(trim, x, i * h / 4 + 0.03, z - 0.045, w - 0.06, h / 4 - 0.05, 0.03, { col: col.map(v => v * 0.93), skip: '' });
  }
  function door(g, x, y, z, col, frame, lo) {
    g.box(trim, x, y, z, 0.92, 2.05, 0.08, { col }); if (lo) return;
    for (const s of [-1, 1]) g.box(trim, x + s * 0.51, y, z - 0.02, 0.09, 2.14, 0.14, { col: frame }); g.box(trim, x, y + 2.05, z - 0.02, 1.1, 0.09, 0.14, { col: frame, skip: '' });
    for (let i = 0; i < 2; i++) g.box(trim, x, y + 0.2 + i * 0.9, z - 0.045, 0.6, 0.7, 0.02, { col: col.map(v => v * 0.75), skip: '' }); g.box(galv, x + 0.36, y + 1, z - 0.07, 0.04, 0.16, 0.05, { skip: '' });
  }
  const W1 = lin('#ece8dc'), W2 = lin('#f5f4ef'), CHAR = lin('#33383c'), CREAM = lin('#d9ccae'), GREEN = lin('#2f4a3a'), RED = lin('#7a2b24'), TIMB = lin('#7a5233');
  // name: [wall, fn(g, lo)]; W is the frontage used for spacing, gx the driveway position
  const HOUSES = {
    veneer: { wall: 'brick', W: 14.5, D: 10, gx: 5.1, build(g, lo) {                       // 1970s brick veneer with a hip roof
      const m = wallM.brick, o = { tile: 1.6 }; g.box(m, -1.6, 0, 0, 11, 2.7, 9, o).box(m, 5.1, 0, 1, 3.4, 2.7, 7, { ...o, skip: 'lb' });
      eaves(g, hip(g, 'terracotta', -7.1, 6.8, -4.5, 4.5, 2.72, 2.1, 0.6), 2.72, CREAM); g.box(trim, 5.1, 2.35, -3.6, 3.5, 0.37, 1.9, { col: CREAM, skip: '' });
      garage(g, 5.1, -2.5, 2.7, 2.2, CREAM, lo); windowAt(g, -4.7, 0.75, -4.5, 0, 2.4, 1.45, W2, 1, lo, 3); windowAt(g, 1.6, 0.9, -4.5, 0, 1.7, 1.3, W2, 2, lo);
      door(g, -1.2, 0.12, -4.5, TIMB, W2, lo); g.box(T.concrete, -1.2, 0, -5.2, 2.4, 0.12, 1.4, o); windowAt(g, -7.1, 0.9, 0, Math.PI / 2, 1.8, 1.2, W2, 0, lo); windowAt(g, 6.8, 0.9, 1.5, -Math.PI / 2, 1.2, 1.2, W2, 3, lo); windowAt(g, -2, 0.9, 4.5, Math.PI, 2.6, 1.3, W2, 1, lo, 3);
      if (!lo) { for (const x of [3.5, 6.75]) g.cyl(galv, x, 0, -4.4, 0.05, 2.4, 0.05, 8); g.box(m, -5.4, 2.7, 2.2, 0.8, 2.3, 0.6, o); antenna(g, 0.5, 4.5, 0); } } },
    lshape: { wall: 'blond', W: 14, D: 11, gx: -4.6, build(g, lo) {                          // cream or blond brick L-shape
      const m = wallM.blond, o = { tile: 1.6 }; g.box(m, 1.5, 0, 1, 10, 2.8, 8, o).box(m, 4.1, 0, -4.2, 4.8, 2.8, 2.6, { ...o, skip: 'kb' });
      g.box(m, -5.2, 0, 1.5, 3.4, 2.8, 7, { ...o, skip: 'rb' }); eaves(g, hip(g, 'slate', -6.9, 6.5, -3, 5, 2.82, 2.2, 0.55), 2.82, W1);
      gable(g, 'slate', 'blond', 1.7, 6.5, -5.5, 0.6, 2.82, 1.5, 0.45, 'z'); garage(g, -4.9, -2, 2.6, 2.2, CHAR, lo);
      windowAt(g, 4.1, 0.7, -5.5, 0, 2.6, 1.5, W1, 2, lo, 3); windowAt(g, -0.9, 0.7, -3, 0, 2.0, 1.4, W1, 3, lo); door(g, 0.95, 0.12, -3, GREEN, W1, lo);
      g.box(T.concrete, -0.4, 0, -3.8, 4.2, 0.12, 1.6, o); windowAt(g, 6.5, 0.9, 1.5, -Math.PI / 2, 1.8, 1.2, W1, 1, lo); windowAt(g, 1, 0.9, 5, Math.PI, 2.4, 1.3, W1, 0, lo, 3);
      if (!lo) { solar(g, 2.0, 5.0); antenna(g, -2, 4.6, 1); } } },
    cottage: { wall: 'weather', W: 11.5, D: 11, gx: 7.2, build(g, lo) {                       // weatherboard cottage, bullnose verandah
      const m = wallM.weather, o = { tile: 1.5 }; g.box(T.brick, 0, 0, 0.8, 9.4, 0.5, 8.6, { tile: 1.6 }).box(m, 0, 0.5, 0.8, 9.4, 3, 8.6, o);
      gable(g, 'steel', 'weather', -4.7, 4.7, -3.5, 5.1, 3.5, 2.5, 0.4, 'x'); g.box(T.concrete, 0, 0, -4.6, 9.4, 0.48, 2.2, { tile: 2 });
      const v = roofM.steel; g.poly(v, [[4.95, 2.65, -5.8], [-4.95, 2.65, -5.8], [-4.95, 3.25, -3.45], [4.95, 3.25, -3.45]], { tile: 1.2 }); g.poly(trim, [[-4.95, 2.61, -5.8], [4.95, 2.61, -5.8], [4.95, 3.2, -3.45], [-4.95, 3.2, -3.45]], { col: W1 });
      g.box(trim, 0, 2.5, -5.62, 9.6, 0.14, 0.1, { col: W2, skip: '' });
      for (let i = 0; i < 5; i++) { const x = -4.6 + i * 2.3; g.box(trim, x, 0.48, -5.62, 0.11, 2.1, 0.11, { col: W2 }); if (!lo) for (const s of [-1, 1]) g.tube(trim, [[x, 2.1, -5.62, 0.03], [x + s * 0.4, 2.5, -5.62, 0.03]], 4, { col: W2 }); }
      if (!lo) for (const [a, b] of [[-4.6, -0.75], [0.75, 4.6]]) { g.box(trim, (a + b) / 2, 1.38, -5.62, b - a, 0.06, 0.08, { col: W2, skip: '' }).box(trim, (a + b) / 2, 0.62, -5.62, b - a, 0.05, 0.06, { col: W2, skip: '' }); for (let x = a + 0.15; x < b; x += 0.16) g.box(trim, x, 0.64, -5.62, 0.035, 0.76, 0.035, { col: W2, skip: 'tb' }); }
      g.box(T.concrete, 0, 0, -6, 1.5, 0.32, 0.6, { tile: 2 }).box(T.concrete, 0, 0, -6.4, 1.5, 0.16, 0.5, { tile: 2 }); door(g, 0, 0.5, -3.5, RED, W2, lo);
      for (const s of [-1, 1]) { windowAt(g, s * 2.6, 1.1, -3.5, 0, 1.3, 1.75, W2, s + 2, lo, 1); windowAt(g, s * 4.7, 1.3, 1.5, -s * Math.PI / 2, 1.2, 1.5, W2, 2, lo, 1); }
      if (!lo) g.box(T.brick, 3.1, 4.2, 1.2, 0.8, 2.3, 0.6, { tile: 1.6 }); } },
    fibro: { wall: 'weather', W: 11.5, D: 9.5, gx: 6.8, build(g, lo) {                        // post-war fibro with a steel hip roof
      const m = wallM.weather, o = { tile: 1.5 }; g.box(T.brick, 0, 0, 0, 10, 0.55, 8, { tile: 1.6 }).box(m, 0, 0.55, 0, 10, 2.75, 8, o); eaves(g, hip(g, 'steel', -5, 5, -4, 4, 3.32, 1.9, 0.55), 3.32, W2);
      windowAt(g, -3, 1.35, -4, 0, 2.5, 1.35, W2, 1, lo, 3); windowAt(g, 3, 1.35, -4, 0, 2.2, 1.35, W2, 3, lo, 3); door(g, 0.4, 0.6, -4, GREEN, W2, lo); g.box(T.concrete, 0.4, 0, -4.8, 2, 0.58, 1.5, { tile: 2 }).box(T.concrete, 0.4, 0, -5.8, 1.3, 0.3, 0.5, { tile: 2 });
      g.poly(roofM.steel, [[1.6, 2.86, -5.8], [-0.8, 2.86, -5.8], [-0.8, 3.1, -3.95], [1.6, 3.1, -3.95]], { tile: 1.2 }); for (const x of [-0.7, 1.5]) g.cyl(trim, x, 0.55, -5.4, 0.035, 2.3, 0.035, 6, { col: W2 });
      windowAt(g, -5, 1.4, 0.5, Math.PI / 2, 1.6, 1.2, W2, 0, lo); windowAt(g, 5, 1.4, 0.5, -Math.PI / 2, 1.6, 1.2, W2, 2, lo); if (!lo) antenna(g, 1, 4.9, 0); } },
    modern: { wall: 'render', W: 13, D: 12, gx: 3.4, build(g, lo) {                           // two-storey project home
      const m = wallM.render, o = { tile: 3 }, dk = { tile: 1.6, col: [0.5, 0.42, 0.4] }; g.box(m, 0, 0, 0.8, 11.6, 2.9, 10.4, o).box(m, -1.2, 2.9, 1.4, 9.2, 2.8, 9, o).box(T.brick, -4.3, 0, -4.75, 2.8, 5.7, 0.9, dk);
      eaves(g, hip(g, 'slate', -5.8, 3.4, -3.1, 5.9, 5.72, 1.7, 0.5), 5.72, CHAR); eaves(g, hip(g, 'slate', 3.35, 5.8, -4.4, 6, 2.92, 0.9, 0.45), 2.92, CHAR); g.box(trim, 0.6, 2.75, -5.1, 7.2, 0.28, 2.6, { col: CHAR, skip: '' });
      garage(g, 3.3, -4.4, 4.6, 2.3, lin('#6a6f73'), lo); windowAt(g, -4.3, 0.5, -5.2, 0, 1.6, 2.0, CHAR, 0, lo); windowAt(g, -4.3, 3.5, -5.2, 0, 1.6, 1.5, CHAR, 2, lo); windowAt(g, 0.4, 3.5, -3.1, 0, 3.0, 1.5, CHAR, 1, lo, 3); door(g, -1.3, 0.1, -4.4, TIMB, CHAR, lo);
      if (!lo) g.box(trim, -2.4, 0, -6.1, 0.28, 2.8, 0.28, { col: W1 }); windowAt(g, -5.8, 0.9, 1.5, Math.PI / 2, 2, 1.3, CHAR, 1, lo); windowAt(g, -5.8, 3.6, 2, Math.PI / 2, 1.6, 1.3, CHAR, 3, lo); windowAt(g, 3.4, 3.6, 2, -Math.PI / 2, 1.6, 1.3, CHAR, 0, lo); windowAt(g, -1, 0.4, 6, Math.PI, 3.6, 2.1, CHAR, 0, lo, 3); } },
    skillion: { wall: 'render', W: 12.5, D: 11, gx: -3.6, build(g, lo) {                      // contemporary, parapet and skillion roof
      const m = wallM.render, o = { tile: 3 }, c2 = { tile: 3, col: [0.42, 0.44, 0.46] }; g.box(m, 1.6, 0, 0.5, 8, 5.9, 9, o).box(m, -4, 0, 0.9, 4.6, 3.2, 8.6, c2).box(trim, -3.9, 3.0, -4.0, 5.0, 0.3, 1.6, { col: CHAR, skip: '' });
      g.box(T.weather, 3.2, 2.9, -4.25, 4.0, 2.7, 0.7, { tile: 1.5, col: [0.42, 0.26, 0.15], skip: '' });
      g.poly(roofM.steel, [[6.2, 5.95, -4.9], [-3, 5.95, -4.9], [-3, 6.7, 5.4], [6.2, 6.7, 5.4]], { tile: 1.2, col: [0.4, 0.42, 0.45] }); g.poly(trim, [[-3, 5.85, -4.9], [6.2, 5.85, -4.9], [6.2, 6.6, 5.4], [-3, 6.6, 5.4]], { col: W2 }); g.box(trim, 1.6, 5.75, -4.9, 9.2, 0.24, 0.12, { col: CHAR, skip: '' });
      g.poly(m, [[5.6, 5.9, 5], [5.6, 5.9, -4], [5.6, 5.95, -4], [5.6, 6.65, 5]], o).poly(m, [[-2.4, 5.9, -4], [-2.4, 5.9, 5], [-2.4, 6.65, 5], [-2.4, 5.95, -4]], o);
      garage(g, -4, -3.4, 3.6, 2.4, TIMB, lo); windowAt(g, 3.2, 3.5, -4.6, 0, 3, 1.6, CHAR, 1, lo, 3); windowAt(g, 3.4, 0.35, -4, 0, 3, 2.1, CHAR, 0, lo, 3); door(g, 0.2, 0.1, -4, CHAR, W1, lo); windowAt(g, -0.9, 3.4, -4, 0, 1, 1.8, CHAR, 0, lo, 1); windowAt(g, 5.6, 3.6, 1, -Math.PI / 2, 2, 1.2, CHAR, 2, lo); } },
    federation: { wall: 'brick', W: 12.5, D: 12, gx: 7.6, build(g, lo) {                       // red brick, terracotta gables
      const m = wallM.brick, o = { tile: 1.6 }; g.box(m, 0, 0, 1.2, 10.6, 3.4, 9.6, o).box(m, -2.9, 0, -4.4, 4.2, 3.4, 1.8, { ...o, skip: 'kb' }); eaves(g, hip(g, 'terracotta', -5.3, 5.3, -3.6, 6, 3.42, 3.1, 0.5), 3.42, W1);
      gable(g, 'terracotta', 'render', -5, -0.8, -5.3, 1, 3.42, 1.9, 0.4, 'z', [0.8, 0.76, 0.62]); if (!lo) for (let i = -2; i < 3; i++) g.box(trim, -2.9 + i * 0.6, 3.45, -5.36, 0.09, 1.65 - Math.abs(i) * 0.5, 0.05, { col: GREEN });
      windowAt(g, -2.9, 0.9, -5.3, 0, 2.3, 1.75, W1, 2, lo, 3); windowAt(g, 3.4, 0.9, -3.6, 0, 1.6, 1.75, W1, 3, lo, 2); door(g, 1.1, 0.25, -3.6, GREEN, W1, lo);
      g.box(T.concrete, 2.3, 0, -4.5, 6, 0.25, 1.9, { tile: 2 }); g.poly(T.terracotta, [[5.7, 2.75, -5.7], [-0.7, 2.75, -5.7], [-0.7, 3.4, -3.6], [5.7, 3.4, -3.6]], { tile: 2.4 }); g.poly(trim, [[-0.7, 2.7, -5.7], [5.7, 2.7, -5.7], [5.7, 3.35, -3.6], [-0.7, 3.35, -3.6]], { col: W1 }); g.box(trim, 2.5, 2.58, -5.5, 6.3, 0.16, 0.12, { col: GREEN, skip: '' });
      for (const x of [-0.4, 2.4, 5.2]) { g.box(m, x, 0, -5.45, 0.45, 1, 0.45, o).box(trim, x, 1, -5.45, 0.14, 1.6, 0.14, { col: W1 }); } for (const x of [-4, 3.6]) if (!lo) { g.box(m, x, 4, 2.4, 0.9, 3.2, 0.6, o); g.cyl(T.terracotta, x, 7.2, 2.4, 0.13, 0.4, 0.1, 8, { tile: 9 }); }
      windowAt(g, 5.3, 1, 1.5, -Math.PI / 2, 1.3, 1.6, W1, 1, lo); windowAt(g, -5.3, 1, 1.5, Math.PI / 2, 1.3, 1.6, W1, 0, lo); } },
  };
  function antenna(g, x, y, z) { g.cyl(galv, x, y, z, 0.02, 2.2, 0.02, 5); g.box(galv, x, y + 2.1, z, 1.3, 0.025, 0.025, { skip: '' }); for (let i = 0; i < 6; i++) g.box(galv, x - 0.6 + i * 0.24, y + 2.1, z, 0.015, 0.015, 0.75 - i * 0.07, { skip: '' }); }
  function solar(g, x, z) { const c = lin('#10182c'), pv = M('#0e1730', { rough: 0.12, metal: 0.2, cull: true }); for (let i = 0; i < 4; i++) { const a = x - 2 + i * 1.05, k = 2.2 / 4.55, Y = q => 2.95 + (5.55 - q) * k; g.poly(pv, [[a, Y(4.7), 4.7], [a + 1, Y(4.7), 4.7], [a + 1, Y(3.1), 3.1], [a, Y(3.1), 3.1]], { col: [1, 1, 1] }); } }
  const TINTS = {
    blond: ['#ffffff', '#fff0d8', '#f0e2d0', '#ffe3c4'],
    brick: ['#ffffff', '#ffe9d8', '#f3d9b0', '#ffdccf', '#d9b8a8', '#e9d0a4', '#fff2e0', '#c9a598'],
    weather: ['#ffffff', '#dfe8e6', '#e9e0c8', '#c4d3d8', '#d5dcc4', '#f0d9c6', '#a9b9bd', '#e6e2da'],
    render: ['#ffffff', '#e8e0d0', '#c9c6bf', '#d8cbb4', '#b9bab8', '#efe9dd'],
  };
  for (const k in HOUSES) {
    const h = HOUSES[k], a = new Geo(), b = new Geo(); h.build(a, false); h.build(b, true); const w = wallM[h.wall];
    KIT.define('house-' + k, [{ max: 95, shadow: true, parts: a.build(k, [w]) }, { max: 520, shadow: true, parts: b.build(k + 'L', [w]) }]);
  }

  // ---------- shops ----------
  const NAMES = [['Wattle St Bakery', '#5b2c1c', '#f7e6c4'], ['Corner Newsagency', '#0e4c92', '#ffffff'], ['Gumtree Cafe', '#22402f', '#f0e7d2'], ['Seaside Fish & Chips', '#0b7285', '#ffffff'], ['Harbour Pharmacy', '#157a3c', '#ffffff'], ['Main St Hardware', '#b3241c', '#fff3c9'], ['Koala Dry Cleaning', '#5a4b8a', '#ffffff'], ['Sunny Fruit Market', '#e08a12', '#1d1d1d']];
  const shopSign = new B.PBRMaterial('shopSign', scene); shopSign.metallic = 0; shopSign.roughness = 0.45; shopSign.backFaceCulling = true;
  shopSign.albedoTexture = canvas(1024, 1024, g => NAMES.forEach(([t, bg, fg], i) => { g.fillStyle = bg; g.fillRect(0, i * 128, 1024, 128); g.fillStyle = fg; g.font = '800 74px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 512, i * 128 + 66, 960); g.fillRect(30, i * 128 + 112, 964, 4); }));
  NAMES.forEach((_, i) => {
    const mk = lo => {
      const g = new Geo(), up = i % 2 === 0, m = i % 3 === 0 ? wallM.brick : wallM.render, o = { tile: i % 3 === 0 ? 1.6 : 3 }, H = up ? 7.2 : 4.6;
      g.box(m, 0, 3.0, 1.5, 7.96, H - 3, 11, o); g.box(m, 0, 0, 2, 7.96, 3, 10, { ...o, skip: 'fb' });
      for (const s of [-1, 1]) g.box(m, s * 3.8, 0, -3.5, 0.36, 3, 1, o); g.box(trim, 0, 0, -3.2, 7.3, 0.45, 0.3, { col: CHAR });
      for (let j = 0; j < 3; j++) { const x = -2.55 + j * 1.95, u = (i + j) % 4 === 1 ? 0 : ((i + j) % 4) / 4; g.poly(glass, [[x + 0.93, 0.45, -3.25], [x - 0.93, 0.45, -3.25], [x - 0.93, 2.8, -3.25], [x + 0.93, 2.8, -3.25]], { uv: [[u + 0.24, 0], [u, 0], [u, 1], [u + 0.24, 1]] }); if (!lo) g.box(trim, x + 0.96, 0.4, -3.27, 0.06, 2.5, 0.08, { col: W2 }); }
      g.poly(glass, [[3.4, 0.05, -3.1], [2.45, 0.05, -3.1], [2.45, 2.4, -3.1], [3.4, 2.4, -3.1]], { uv: [[0.24, 0], [0, 0], [0, 1], [0.24, 1]] }); g.box(trim, 0, 2.8, -3.35, 7.4, 0.22, 0.3, { col: W2, skip: '' });
      // awning over the footpath with a printed fascia
      g.box(trim, 0, 3.0, -5.5, 8, 0.12, 3.3, { col: [0.82, 0.82, 0.8], skip: '' }); const v0 = 1 - (i + 1) / 8, v1 = 1 - i / 8;
      g.poly(shopSign, [[4, 2.92, -7.17], [-4, 2.92, -7.17], [-4, 3.62, -7.17], [4, 3.62, -7.17]], { uv: [[0, v0], [1, v0], [1, v1], [0, v1]] }); g.box(trim, 0, 2.92, -7.1, 8, 0.7, 0.1, { col: CHAR });
      if (!lo) for (const s of [-1, 1]) g.tube(galv, [[s * 3.4, 3.1, -7, 0.02], [s * 3.4, 4.4, -4, 0.02]], 4); g.box(trim, 0, H, 1.5, 8.1, 0.2, 11.2, { col: W1, skip: '' });
      if (up) for (const x of [-2.2, 2.2]) windowAt(g, x, 4.4, -4, 0, 1.5, 1.7, W2, 1 + (i + (x > 0)) % 3, lo);
      return g;
    };
    const w = i % 3 === 0 ? wallM.brick : wallM.render;
    KIT.define('shop-' + i, [{ max: 110, shadow: true, parts: mk(false).build('shop' + i, [w]) }, { max: 520, shadow: true, parts: mk(true).build('shopL' + i, [w]) }]);
  });

  // ---------- street furniture ----------
  const one = (name, max, fn, tint = [], shadow = true) => { const g = new Geo(); fn(g); KIT.define(name, [{ max, shadow, parts: g.build(name, tint) }]); };
  one('post', 260, g => g.cyl(galv, 0, 0, 0, 0.032, 1, 0.032, 10));
  one('streetLight', 420, g => { g.cyl(galv, 0, 0, 0, 0.12, 0.5, 0.1, 10); g.tube(galv, [[0, 0.4, 0, 0.085], [0, 7.6, 0, 0.055], [0, 8.4, -0.35, 0.05], [0, 8.75, -1.2, 0.045], [0, 8.85, -2.3, 0.04]], 8); g.box(trim, 0, 8.74, -2.65, 0.26, 0.12, 0.8, { col: lin('#8b9096'), skip: '' }); g.box(trim, 0, 8.71, -2.7, 0.2, 0.03, 0.6, { col: [1, 1, 0.92], skip: '' }); });
  one('powerPole', 420, g => { const c = lin('#6e5a48'), d = lin('#4e5357'); g.tube(wood, [[0, -0.2, 0, 0.17], [0, 10.2, 0, 0.11]], 10, { col: c }); g.box(wood, 0, 9.5, 0, 2.6, 0.13, 0.12, { col: c, skip: '' }).box(wood, 0, 8.1, 0, 1.4, 0.1, 0.1, { col: c, skip: '' }); for (const x of [-1.2, -0.5, 0.5, 1.2]) g.cyl(trim, x, 9.63, 0, 0.045, 0.16, 0.03, 8, { col: lin('#b8bcb4') }); g.cyl(trim, 0.42, 6.7, 0, 0.24, 0.95, 0.24, 12, { col: d }); g.box(trim, 0, 1.6, -0.17, 0.18, 0.26, 0.02, { col: lin('#e8c22a'), skip: '' }); });
  one('letterbox', 70, g => { g.box(wallM.brick, 0, 0, 0, 0.42, 0.85, 0.36, { tile: 1.6 }).box(trim, 0, 0.85, 0, 0.5, 0.06, 0.44, { col: W1 }); g.box(trim, 0, 0.6, -0.185, 0.26, 0.05, 0.02, { col: CHAR, skip: '' }); });
  one('bin', 90, g => { const c = lin('#2f4636'); g.poly(trim, [[0.27, 0.1, -0.3], [-0.27, 0.1, -0.3], [-0.29, 1, -0.36], [0.29, 1, -0.36]], { col: c }); g.box(trim, 0, 0.1, 0, 0.54, 0.9, 0.6, { col: c }); for (const s of [-1, 1]) g.tube(T.rubber, [[s * 0.2, 0.1, 0.3, 0.1], [s * 0.29, 0.1, 0.3, 0.1]], 10); });
  one('binLid', 90, g => g.box(wood, 0, 1, 0, 0.6, 0.08, 0.74, { skip: '' }), [wood]);
  // 2.4 m fence panels along local x
  const steelF = solid(T.steel, 'steelF');
  one('fenceSteel', 160, g => { g.box(steelF, 0, 0.05, 0, 2.36, 1.75, 0.04, { tile: 0.9 }); for (const y of [0.03, 1.76]) g.box(steelF, 0, y, 0, 2.4, 0.06, 0.07, { tile: 9, skip: '' }); g.box(steelF, 1.2, 0, 0, 0.06, 1.84, 0.07, { tile: 9 }); }, [steelF]);
  one('fencePicket', 110, g => { for (const y of [0.25, 0.75]) g.box(trim, 0, y, 0.03, 2.4, 0.07, 0.04, { col: W2, skip: '' }); for (let i = 0; i < 17; i++) { const x = -1.13 + i * 0.141; g.box(trim, x, 0.05, 0, 0.075, 0.9, 0.02, { col: W2 }); } g.box(trim, 1.2, 0, 0.03, 0.09, 1.02, 0.09, { col: W2 }); });
  one('fenceBrick', 160, g => { g.box(wallM.brick, 0, 0, 0, 2.4, 0.62, 0.22, { tile: 1.6 }).box(wallM.brick, 1.2, 0, 0, 0.36, 0.86, 0.36, { tile: 1.6 }); g.box(T.concrete, 1.2, 0.86, 0, 0.44, 0.06, 0.44, { tile: 2 }); }, [wallM.brick]);
  one('hedge', 160, g => { const r = rng(17), b = g.buf(broad); g.box(T.leaves, 0, 0, 0, 2.4, 0.95, 0.55, { tile: 0.8, col: [0.5, 0.5, 0.5] }); for (let i = 0; i < 60; i++) { const f = r(), x = (r() - 0.5) * 2.5, top = f < 0.4, s = r() > 0.5 ? 1 : -1, o = top ? [x, 0.98, (r() - 0.5) * 0.6] : [x, r() * 0.95, s * 0.3], n = top ? [0, 1, 0] : [0, 0.35, s], a = r() * 6.28, k = b.pos.length / 3, c = 0.55 + r() * 0.45; for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const h = 0.24; b.pos.push(o[0] + Math.cos(a) * p * h, Math.max(0, o[1] + q * h * (top ? 0.45 : 1)), o[2] + Math.sin(a) * p * h * 0.5); b.nrm.push(...norm(n)); b.uv.push(p / 2 + 0.5, q / 2 + 0.5); b.col.push(0.10 * c, 0.2 * c, 0.05 * c, 1); } b.idx.push(k, k + 1, k + 2, k, k + 2, k + 3); } });
  one('busStop', 200, g => { for (const [x, z] of [[-1.7, 0.7], [1.7, 0.7], [-1.7, -0.6], [1.7, -0.6]]) g.box(trim, x, 0, z, 0.08, 2.4, 0.08, { col: CHAR }); g.box(trim, 0, 2.4, 0, 3.9, 0.1, 1.8, { col: CHAR, skip: '' }); g.poly(glass, [[1.7, 0.3, 0.68], [-1.7, 0.3, 0.68], [-1.7, 2.2, 0.68], [1.7, 2.2, 0.68]], { uv: [[0.2, 0], [0, 0], [0, 1], [0.2, 1]] }); g.box(wood, 0, 0.42, 0.35, 2.6, 0.06, 0.4, { col: TIMB, skip: '' }); for (const x of [-1, 1]) g.box(trim, x, 0, 0.35, 0.06, 0.42, 0.3, { col: CHAR }); });

  // ---------- grass blades around the viewer ----------
  // Patches are only outlines; tufts are scattered inside them near the car, from a fixed pattern, so an
  // 8 km map stores almost nothing.
  const blade = std('blade', 0.75, 0, { two: true }); blade.specularIntensity = 0.3; new T.SurfacePlugin(blade, null, 0.09);
  const tuft = (() => { const g = new Geo(), r = rng(3), b = g.buf(blade); for (let i = 0; i < 11; i++) { const a = r() * 6.28, d = r() * 0.17, x = Math.cos(r() * 6.28) * d, z = Math.sin(r() * 6.28) * d, h = 0.05 + r() * 0.075, l = 0.05 * r() + 0.015, w = 0.0055, k = b.pos.length / 3, c = 0.75 + r() * 0.5, ca = Math.cos(a), sa = Math.sin(a), dry = r() > 0.82, col = dry ? [0.42, 0.34, 0.14] : [0.21, 0.30, 0.08];
    for (const [s, y, q] of [[-1, 0, 0], [1, 0, 0], [0.7, h * 0.55, l * 0.3], [-0.7, h * 0.55, l * 0.3], [0, h, l]]) { b.pos.push(x + ca * s * w - sa * q, y, z + sa * s * w + ca * q); b.nrm.push(-sa * 0.25, 0.95, ca * 0.25); b.uv.push(0, 0); const t = c * (0.45 + 0.75 * y / h); b.col.push(col[0] * t, col[1] * t, col[2] * t, 1); } b.idx.push(k, k + 1, k + 2, k, k + 2, k + 3, k + 3, k + 2, k + 4); } return g.build('tuft', [])[0]; })();
  const GMAX = 9000, gm = new Float32Array(GMAX * 16); tuft.isPickable = false; tuft.alwaysSelectAsActiveMesh = true; tuft.receiveShadows = true; tuft.thinInstanceSetBuffer('matrix', gm, 16, false); tuft.setEnabled(false);
  const STEP = 0.36; let gx = 1e9, gz = 1e9, grassR = 24;
  function updateGrass(x, z, groups, force) {
    if (!force && Math.hypot(x - gx, z - gz) < 2) return; gx = x; gz = z; let n = 0; const R = grassR, R2 = R * R;
    if (R > 0) for (const g of groups) if (g.on && g.done) for (const p of g.lawns || []) {
      // p: origin, unit direction along, length, width
      const dx = x - p.x, dz = z - p.z, a = dx * p.ux + dz * p.uz, b = -dx * p.uz + dz * p.ux;
      const a0 = Math.max(0, Math.ceil((a - R) / STEP)), a1 = Math.min(p.len / STEP, (a + R) / STEP), b0 = Math.max(0, Math.ceil((b - R) / STEP)), b1 = Math.min(p.w / STEP, (b + R) / STEP);
      for (let i = a0; i < a1; i++) for (let j = b0; j < b1; j++) {
        const h = T.hash(i, j, p.seed), h2 = T.hash(j, i, p.seed + 1), s = (i + h) * STEP, t = (j + h2) * STEP; if (s > p.len || t > p.w) continue;
        const X = p.x + p.ux * s - p.uz * t, Z = p.z + p.uz * s + p.ux * t, d2 = (X - x) ** 2 + (Z - z) ** 2; if (d2 > R2 || n >= GMAX) continue;
        const k = (0.75 + h * 0.6) * (1 - 0.75 * d2 / R2), c = Math.cos(h2 * 6.28) * k * 1.25, sn = Math.sin(h2 * 6.28) * k * 1.25, o = n++ * 16;
        gm[o] = c; gm[o + 1] = 0; gm[o + 2] = -sn; gm[o + 3] = 0; gm[o + 4] = 0; gm[o + 5] = k; gm[o + 6] = 0; gm[o + 7] = 0; gm[o + 8] = sn; gm[o + 9] = 0; gm[o + 10] = c; gm[o + 11] = 0; gm[o + 12] = X; gm[o + 13] = p.y; gm[o + 14] = Z; gm[o + 15] = 1;
      }
    }
    tuft.setEnabled(n > 0); if (n) { tuft.thinInstanceCount = n; tuft.thinInstanceBufferUpdated('matrix'); }
  }

  // ---------- placing things in a group ----------
  const pick = (a, k) => a[Math.floor(k * a.length) % a.length], h01 = (x, z, s) => T.hash(Math.round(x * 7), Math.round(z * 7), s);
  const fwd = yaw => [-Math.sin(yaw), -Math.cos(yaw)], right = yaw => [Math.cos(yaw), -Math.sin(yaw)];
  const spot = (x, z, yaw, lx, lz) => { const r = right(yaw), f = fwd(yaw); return [x + r[0] * lx - f[0] * lz, z + r[1] * lx - f[1] * lz]; };   // local (x, z) to world
  const place = {
    // kind: gum, gumTall, ironbark, lillypilly, jacaranda, bottlebrush, or left out for a suburban mix
    tree(g, x, z, s = 1, kind) { const k = h01(x, z, 1), v = 0.86 + 0.26 * h01(x, z, 2), c = Math.round(v * 235); g.put(kind || pick(['gum', 'gum', 'gumTall', 'ironbark', 'lillypilly', 'lillypilly', 'jacaranda', 'bottlebrush'], k), x, 0, z, h01(x, z, 3) * 6.28, s * 1.15, s * (1 + 0.3 * h01(x, z, 4)), s * 1.15, '#' + [c, Math.min(255, c + 8), Math.round(c * 0.93)].map(q => q.toString(16).padStart(2, '0')).join('')); },
    bush(g, x, z, s = 1, tint) { const k = h01(x, z, 5); g.put('bush', x, 0, z, k * 6.28, s * 0.8, s * (0.6 + 0.3 * k), s * 0.8, tint || pick(['#5f7f3e', '#6f8f4c', '#4e6e3a', '#8a9a5c', '#7c5a6c'], k)); },
    // opts: type, tint, toKerb (metres from the house centre to the kerb: adds driveway, path, letterbox, front fence and lawn)
    house(g, x, z, yaw, o = {}) {
      const k = h01(x, z, 6), type = o.type || pick(Object.keys(HOUSES), k), H = HOUSES[type], flip = 1, tint = o.tint || pick(TINTS[H.wall], h01(x, z, 7));
      g.put('house-' + type, x, 0, z, yaw, 1, 1, 1, tint);
      if (o.toKerb) {
        const at = (lx, lz) => spot(x, z, yaw, lx, lz), K = -o.toKerb, front = -H.D / 2, line = K + 4.0;     // property line, just behind the footpath
        const drv = (a, b) => g.ribbon([at(H.gx, a), at(H.gx, b)], 1.45, 1.45, 0.055, T.concrete, 2); drv(front + (H.gx > 6 ? 5 : 1.6), K + 0.05);
        g.ribbon([at(type === 'veneer' ? -1.2 : 0.4, front + 0.6), at(type === 'veneer' ? -1.2 : 0.4, line)], 0.55, 0.55, 0.05, T.concrete, 1.5);
        const sty = Math.floor(h01(x, z, 8) * 5), W = (o.lot || H.W + 3) / 2, f = ['fencePicket', 'fenceBrick', 'hedge', null, 'fenceBrick'][sty];
        if (f) for (let a = -W + 1.2; a <= W - 1.1; a += 2.4) { const near = Math.min(Math.abs(a - H.gx), Math.abs(a - (type === 'veneer' ? -1.2 : 0.4)) + 0.9); if (near < 2.9) continue; const p = at(a, line + 0.25); g.put(f, p[0], 0, p[1], yaw, 1, 1, 1, H.wall === 'brick' ? tint : '#e9d0a4'); }
        const lb = at(H.gx + (H.gx > 0 ? -2.0 : 2.0), line); g.put('letterbox', lb[0], 0, lb[1], yaw, 0.9);
        const steelC = pick(['#6f7f6a', '#b8b09a', '#55606a', '#8b9a8e'], h01(x, z, 9)); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const p = at(s * W, front + 2 + i * 2.4); g.put('fenceSteel', p[0], 0, p[1], yaw + Math.PI / 2, 1, 1, 1, steelC); }
        for (let i = 0; i < 6; i++) { const a = -W + 1 + h01(x + i, z, 10) * (W * 2 - 2); if (Math.abs(a - H.gx) < 2.2 || Math.abs(a - 0.2) < 1.8) continue; const p = at(a, front - 0.9 - h01(x, z + i, 11) * 0.5 - (type === 'cottage' ? 1.7 : type === 'federation' || type === 'modern' ? 1.4 : 0)); place.bush(g, p[0], p[1], 0.6 + h01(x + i, z, 12) * 0.7); }
        if (h01(x, z, 13) > 0.55 && Math.abs(H.gx) < 7) { const p = at(H.gx + 2.1, line - 2.4), q = pick(['#b3241c', '#d9b21b', '#4c8a3a'], h01(x, z, 14)); g.put('bin', p[0], 0, p[1], yaw, 1); g.put('binLid', p[0], 0, p[1], yaw, 1, 1, 1, q); }
        if (h01(x, z, 15) > 0.35) { const p = at(H.gx, line + 3 + h01(x, z, 16) * 0.8); if (KIT.props['parked-sedan'] && front - line > 7) g.put(pick(['parked-sedan', 'parked-suv', 'parked-hatch', 'parked-ute'], h01(x, z, 17)), p[0], 0.055, p[1], yaw + (h01(x, z, 18) > 0.4 ? Math.PI : 0), 1, 1, 1, pick(['#e8e8e8', '#20242a', '#8d949b', '#7d1f22', '#24406e', '#c9ccd0', '#4a5a4a'], h01(x, z, 19))); }
        const c0 = at(-W, line), r = right(yaw); g.lawn(c0[0], c0[1], r[0], r[1], W * 2, front - line);
      }
      return { type, w: H.W, d: H.D };
    },
    shop(g, x, z, yaw, o = {}) { const i = o.type !== undefined ? o.type % 8 : Math.floor(h01(x, z, 20) * 8) % 8; g.put('shop-' + i, x, 0, z, yaw, 1, 1, 1, o.tint || pick(i % 3 === 0 ? TINTS.brick : TINTS.render, h01(x, z, 21))); return { w: 8, d: 14 }; },
    // the lamp reaches out over the road along local -z
    streetLight(g, x, z, yaw) { g.put('streetLight', x, 0, z, yaw); },
    powerPole(g, x, z, yaw) { g.put('powerPole', x, 0, z, yaw); },
    // poles along a path with sagging wires between them
    powerLine(g, pts) { pts.forEach((p, i) => { const q = pts[Math.min(pts.length - 1, i + 1)], a = pts[Math.max(0, i - 1)], yaw = Math.atan2(-(q[0] - a[0]), -(q[1] - a[1])); g.put('powerPole', p[0], 0, p[1], yaw); p.yaw = yaw; });
      for (let i = 0; i + 1 < pts.length; i++) for (const [o, y] of [[-1.2, 9.8], [-0.5, 9.8], [0.5, 9.8], [1.2, 9.8], [-0.6, 8.2], [0.6, 8.2]]) { const a = spot(pts[i][0], pts[i][1], pts[i].yaw, o, 0), b = spot(pts[i + 1][0], pts[i + 1][1], pts[i + 1].yaw, o, 0); g.wire([a[0], y, a[1]], [b[0], y, b[1]], wire); } },
    parked(g, x, z, yaw, type = 'sedan', tint = '#c9ccd0') { g.put('parked-' + type, x, 0.03, z, yaw, 1, 1, 1, tint); },
    busStop(g, x, z, yaw) { g.put('busStop', x, 0, z, yaw); },
    // lawn: grass blades near the car inside a rectangle (origin, unit direction, length, width to its right)
    lawn(g, x, z, ux, uz, len, w, y = 0) { (g.lawns = g.lawns || []).push({ x, z, ux, uz, len, w, y, seed: g.lawns.length % 97 }); },
    grassPatch(g, x0, x1, z0, z1) { place.lawn(g, x0, z0, 1, 0, x1 - x0, z1 - z0); },
    // grass blades along a path, offsets as for ribbon
    grassStrip(g, pts, left, r) { for (let i = 0; i + 1 < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / L, uz = (bz - az) / L; place.lawn(g, ax + uz * left, az - ux * left, ux, uz, L, left + r); } },
  };
  scene.onBeforeRenderObservable.add(() => { const c = scene.activeCamera; if (!c) return; const p = c.globalPosition; KIT.update(p.x, p.z); updateGrass(p.x, p.z, KIT.groups, KIT.changed()); });

  // ---------- the land: one big sheet of grass that follows the viewer, and hills on the horizon ----------
  const land = B.MeshBuilder.CreateGround('land', { width: 3000, height: 3000, subdivisions: 60 }, scene);
  { const p = land.getVerticesData('position'), uv = []; for (let i = 0; i < p.length; i += 3) uv.push(p[i] / 5, -p[i + 2] / 5); land.setVerticesData('uv', uv); land.material = T.variant(T.grass, 'landM', { z: 1 }); land.receiveShadows = true; land.isPickable = false; land.alwaysSelectAsActiveMesh = true; }
  const hills = (() => {
    const pos = [], col = [], idx = [], N = 180, ringsH = [[900, 0, 0], [1000, 0.35, 0.6], [1120, 0.75, 1], [1300, 1, 1.3]];
    for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, n = T.fbm(i / N * 14, 3, 14, 4, 91), far = T.fbm(i / N * 7, 9, 7, 3, 95); for (const [r, h] of ringsH) { pos.push(Math.cos(a) * r, h * (n * 95 + far * 60 - 28) - 2, Math.sin(a) * r); const v = 0.7 + 0.6 * T.hash(i, r, 3); col.push(0.055 * v, 0.095 * v, 0.045 * v, 1); } if (i < N) for (let j = 0; j < 3; j++) { const k = i * 4 + j; idx.push(k, k + 5, k + 4, k, k + 1, k + 5); } }
    const nrm = []; B.VertexData.ComputeNormals(pos, idx, nrm); for (let i = 1; i < nrm.length; i += 3) if (nrm[i] < 0) { nrm[i - 1] *= -1; nrm[i] *= -1; nrm[i + 1] *= -1; }
    const m = meshFrom('hills', pos, idx, null, nrm); m.setVerticesData('color', col); m.material = std('hillM', 0.95, 0, { two: true }); m.isPickable = false; m.alwaysSelectAsActiveMesh = true; return m;
  })();
  scene.onBeforeRenderObservable.add(() => { const c = scene.activeCamera; if (!c) return; const p = c.globalPosition; land.position.set(Math.round(p.x / 50) * 50, -0.01, Math.round(p.z / 50) * 50); hills.position.set(p.x, 0, p.z); });
  return { place, Geo, HOUSES, SPECIES, spot, trim, galv, glass, wood, setGrass(r) { grassR = r; gx = 1e9; } };
})();
