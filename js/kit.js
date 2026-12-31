// World-building kit. Every map draws into a KIT group; flat surfaces are merged per material and
// map cell, and repeated objects (trees, houses, poles, grass) are drawn with GPU instancing and
// distance-based levels of detail.
//
//   const g = KIT.group('name');
//   g.quad / fan / ring / ribbon / kerb / kerbLine / stripe / line / sign / tree / house / shop ...
//   g.finish();  g.setEnabled(true | false);
'use strict';
const KIT = (() => {
  const T = TEX, CELL = 200;
  const groups = [], props = {};

  // ---------- instanced props ----------
  // define(name, lods): lods = [{ max: metres, parts: [mesh, ...], shadow: bool }], nearest first.
  // Each part is one mesh with one material; all copies of it are drawn in one call.
  function define(name, lods) {
    for (const l of lods) for (const m of l.parts) {
      m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.setEnabled(false);
      if (l.receive !== false) m.receiveShadows = true;
      if (l.shadow) castShadow(m);
    }
    props[name] = { name, lods, cap: 0, items: [] };
  }
  function grow(p, n) {
    p.cap = Math.max(16, Math.ceil(n * 1.25));
    for (const l of p.lods) {
      l.mats = new Float32Array(p.cap * 16); l.cols = new Float32Array(p.cap * 4);
      for (const m of l.parts) {
        m.thinInstanceSetBuffer('matrix', l.mats, 16, false);
        if (m.metadata && m.metadata.tint) m.thinInstanceSetBuffer('color', l.cols, 4, false);
      }
    }
  }
  let lastX = 1e9, lastZ = 1e9, dirty = true, detail = 1, changed = true;
  // Sort every copy into its level of detail around the viewer. Runs when the viewer has moved a few metres.
  function update(x, z, force) {
    if (!force && !dirty && Math.hypot(x - lastX, z - lastZ) < 6) return;
    if (dirty) {
      changed = true;
      for (const k in props) props[k].items = [];
      for (const g of groups) if (g.on && g.done) for (const k in g.items) props[k].items.push(...g.items[k]);
      for (const k in props) if (props[k].items.length > props[k].cap) grow(props[k], props[k].items.length);
      dirty = false;
    }
    lastX = x; lastZ = z;
    for (const k in props) {
      const p = props[k]; if (!p.cap) continue;
      for (const l of p.lods) { l.n = 0; l.r2 = (l.max * detail) ** 2; }
      for (const it of p.items) {
        const d = (it.x - x) ** 2 + (it.z - z) ** 2;
        for (const l of p.lods) if (d < l.r2) { l.mats.set(it.m, l.n * 16); l.cols.set(it.c, l.n * 4); l.n++; break; }
      }
      for (const l of p.lods) for (const m of l.parts) {
        m.setEnabled(l.n > 0); if (!l.n) continue;
        m.thinInstanceCount = l.n; m.thinInstanceBufferUpdated('matrix');
        if (m.metadata && m.metadata.tint) m.thinInstanceBufferUpdated('color');
      }
    }
  }

  // ---------- sign faces ----------
  // draw(g, w, h) paints on an unmirrored canvas
  function signTex(draw, w = 256, h = 256) {
    const t = new B.DynamicTexture('sign', { width: w, height: h }, scene, true), g = t.getContext();
    g.clearRect(0, 0, w, h); g.save(); g.translate(w, 0); g.scale(-1, 1); draw(g, w, h); g.restore(); t.update(); t.hasAlpha = true;
    t.anisotropicFilteringLevel = 8; return t;
  }
  const signMats = new Map();
  function signMat(t) {
    let m = signMats.get(t);
    if (!m) { m = T.sheet('signM', t); signMats.set(t, m); }
    return m;
  }

  const WHITE = [1, 1, 1, 1];
  const rgba = hex => { if (!hex) return WHITE; const c = C3.FromHexString(hex).toLinearSpace(); return [c.r, c.g, c.b, 1]; };
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function group(name) {
    const root = new B.TransformNode(name, scene), buf = new Map(), items = {}, meshes = [];
    const g = { name, root, items, on: true, done: false };
    // ---- merged flat geometry ----
    function bucket(mat, x, z) {
      const k = mat.uniqueId + ':' + Math.floor(x / CELL) + ':' + Math.floor(z / CELL);
      if (!buf.has(k)) buf.set(k, { mat, pos: [], idx: [], uv: [], nrm: [] });
      return buf.get(k);
    }
    function push(mat, pos, idx, uv, nrm) {
      const b = bucket(mat, pos[0], pos[2]), o = b.pos.length / 3;
      for (const v of pos) b.pos.push(v); for (const v of uv) b.uv.push(v); for (const v of nrm) b.nrm.push(v); for (const i of idx) b.idx.push(i + o);
    }
    const UP = n => { const a = []; for (let i = 0; i < n; i++) a.push(0, 1, 0); return a; };
    g.quad = (x0, x1, z0, z1, y, mat, tile = 5) => {
      // long strips are cut so each piece lands in its own cell and can be culled
      const nx = Math.max(1, Math.ceil((x1 - x0) / CELL)), nz = Math.max(1, Math.ceil((z1 - z0) / CELL));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const a = x0 + (x1 - x0) * i / nx, b = x0 + (x1 - x0) * (i + 1) / nx, c = z0 + (z1 - z0) * j / nz, d = z0 + (z1 - z0) * (j + 1) / nz;
        push(mat, [a, y, c, b, y, c, b, y, d, a, y, d], [0, 1, 2, 0, 2, 3], [a / tile, -c / tile, b / tile, -c / tile, b / tile, -d / tile, a / tile, -d / tile], UP(4));
      }
    };
    g.fan = (cx, cz, pts, y, mat, tile = 5) => {
      const pos = [cx, y, cz], uv = [cx / tile, -cz / tile], idx = [];
      let area = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; });
      const P = area > 0 ? pts : pts.slice().reverse();
      P.forEach(p => { pos.push(p[0], y, p[1]); uv.push(p[0] / tile, -p[1] / tile); });
      for (let i = 1; i <= P.length; i++) idx.push(0, i, i % P.length + 1);
      push(mat, pos, idx, uv, UP(P.length + 1));
    };
    g.ring = (cx, cz, r0, r1, y, mat, tile = 5, seg = 96) => {
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= seg; i++) {
        const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        for (const r of [r0, r1]) { const x = cx + r * c, z = cz + r * s; pos.push(x, y, z); uv.push(x / tile, -z / tile); }
        if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); }
      }
      push(mat, pos, idx, uv, UP((seg + 1) * 2));
    };
    // mitred offsets along a path: [x, z, nx, nz, s] where n points to the right of travel
    function frames(pts) {
      let s = 0;
      return pts.map((p, i) => {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        const d0 = [p[0] - a[0], p[1] - a[1]], d1 = [b[0] - p[0], b[1] - p[1]], l0 = Math.hypot(...d0), l1 = Math.hypot(...d1);
        s += l0;
        const u0 = l0 ? [d0[0] / l0, d0[1] / l0] : [d1[0] / l1, d1[1] / l1], u1 = l1 ? [d1[0] / l1, d1[1] / l1] : u0;
        let tx = u0[0] + u1[0], tz = u0[1] + u1[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
        const k = 1 / Math.max(0.5, tx * u0[0] + tz * u0[1]);
        return [p[0], p[1], -tz * k, tx * k, s];
      });
    }
    // strip along a path. left and right are distances from the path to each edge; a negative value
    // moves that edge across the path, so left = -2.3, right = 3.8 is a footpath 2.3 to 3.8 m to the right.
    // along: map the texture along the path instead of in world space (for wheel tracks, planks etc.)
    g.ribbon = (pts, left, right, y, mat, tile = 5, along = false) => {
      const f = frames(pts);
      for (let i = 0; i + 1 < f.length; i++) {
        const pos = [], uv = [];
        for (const [e, q] of [[-left, f[i]], [right, f[i]], [right, f[i + 1]], [-left, f[i + 1]]]) {
          const x = q[0] + q[2] * e, z = q[1] + q[3] * e; pos.push(x, y, z);
          if (along) uv.push((e + left) / tile, q[4] / tile); else uv.push(x / tile, -z / tile);
        }
        push(mat, pos, [0, 1, 2, 0, 2, 3], uv, UP(4));
      }
    };
    // extrude a cross-section [[offset right, y], ...] along a path, flat shaded
    g.extrude = (pts, prof, mat, tile = 1.5) => {
      const f = frames(pts);
      for (let i = 0; i + 1 < f.length; i++) {
        const A = f[i], Bq = f[i + 1];
        for (let j = 0; j + 1 < prof.length; j++) {
          const [o0, y0] = prof[j], [o1, y1] = prof[j + 1], len = Math.hypot(o1 - o0, y1 - y0), nr = -(y1 - y0) / len, ny = (o1 - o0) / len;
          const pos = [], nrm = [];
          for (const [q, o, yy] of [[A, o0, y0], [A, o1, y1], [Bq, o1, y1], [Bq, o0, y0]]) { pos.push(q[0] + q[2] * o, yy, q[1] + q[3] * o); nrm.push(q[2] * nr, ny, q[3] * nr); }
          push(mat, pos, [0, 1, 2, 0, 2, 3], [0, A[4] / tile, len / tile, A[4] / tile, len / tile, Bq[4] / tile, 0, Bq[4] / tile].map((v, k) => k % 2 ? v : v + j * 0.23), nrm);
        }
      }
    };
    const KERB = [[-0.15, 0], [-0.13, 0.12], [-0.09, 0.15], [0.09, 0.15], [0.13, 0.12], [0.15, 0]];
    g.kerbLine = pts => g.extrude(pts, KERB, T.concrete, 1.5);
    g.kerb = (x0, z0, x1, z1) => g.kerbLine([[x0, z0], [x1, z1]]);
    // ---- road paint ----
    const paintMat = c => !c || c === 'white' ? T.paint : c === 'yellow' ? T.paintYellow : M(c, { rough: 0.7 });
    g.stripe = (w, d, x, z, colour) => g.quad(x - w / 2, x + w / 2, z - d / 2, z + d / 2, 0.045, paintMat(colour), 1);
    // painted line along a path: on/off are dash and gap lengths in metres (on = 0 for a solid line)
    g.line = (pts, width = 0.12, on = 0, off = 0, colour) => {
      const mat = paintMat(colour);
      if (!on) return g.ribbon(pts, width / 2, width / 2, 0.045, mat, 1);
      const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const at = s => { let i = 1; while (i < cum.length - 1 && cum[i] < s) i++; const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1]); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]; };
      for (let s = 0; s + on <= cum[cum.length - 1] + 1e-6; s += on + off) {
        const dash = [at(s)]; for (let i = 0; i < cum.length; i++) if (cum[i] > s + 0.01 && cum[i] < s + on - 0.01) dash.push(pts[i]); dash.push(at(s + on));
        g.ribbon(dash, width / 2, width / 2, 0.045, mat, 1);
      }
    };
    // flat artwork on the road (words, arrows): w across, d along, yaw as for signs
    g.decal = (tex, x, z, w, d, yaw = 0) => {
      const p = B.MeshBuilder.CreateGround('decal', { width: w, height: d }, scene);
      p.position.set(x, 0.046, z); p.rotation.y = yaw; p.material = T.decal('decalM', tex); p.receiveShadows = true; p.isPickable = false; p.parent = root; p.freezeWorldMatrix(); meshes.push(p); return p;
    };
    // sagging wire between two [x, y, z] points
    g.wire = (a, b, mat, sag = 0.7, w = 0.012) => {
      const n = 8, P = i => { const t = i / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; };
      const L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, sx = -(b[2] - a[2]) / L * w, sz = (b[0] - a[0]) / L * w, pos = [], idx = [];
      for (let i = 0; i <= n; i++) { const p = P(i); pos.push(p[0], p[1] + w, p[2], p[0] + sx, p[1] - w, p[2] + sz, p[0] - sx, p[1] - w, p[2] - sz); if (i < n) for (let j = 0; j < 3; j++) { const k = i * 3 + j, q = i * 3 + (j + 1) % 3; idx.push(k, q, q + 3, k, q + 3, k + 3); } }
      push(mat, pos, idx, new Array(pos.length / 3 * 2).fill(0), UP(pos.length / 3));
    };
    // ---- instanced props ----
    // tint multiplies the material colour on parts that accept it
    g.put = (type, x, y, z, yaw = 0, sx = 1, sy = sx, sz = sx, tint) => {
      if (!props[type]) throw new Error('KIT: no prop called ' + type);
      const m = B.Matrix.Compose(new V3(sx, sy, sz), B.Quaternion.RotationYawPitchRoll(yaw, 0, 0), new V3(x, y, z));
      (items[type] = items[type] || []).push({ x, z, m: Float32Array.from(m.asArray()), c: rgba(tint) });
      if (g.done && g.on) dirty = true;
    };
    g.sign = (tex, x, z, face, w = 0.9, h = 0.9, y = 2.2) => {
      g.put('post', x, 0, z, 0, 1, y - h / 2 + 0.05 + h * 0.6, 1);
      const p = B.MeshBuilder.CreatePlane('sign', { width: w, height: h }, scene);
      p.material = signMat(tex); p.rotation.y = face + Math.PI; p.position.set(x + Math.sin(face) * 0.05, y, z + Math.cos(face) * 0.05);
      p.parent = root; p.receiveShadows = true; p.isPickable = false; castShadow(p); meshes.push(p);
      const b = p.clone('signB', root); b.rotation.y = face; b.scaling.x = -1; b.position.set(x + Math.sin(face) * 0.044, y, z + Math.cos(face) * 0.044);
      b.material = T.signBack(tex); meshes.push(b); return p;
    };
    for (const k in PROPS.place) g[k] = (...a) => PROPS.place[k](g, ...a);

    g.finish = () => {
      for (const b of buf.values()) {
        const m = meshFrom(name + '-' + b.mat.name, b.pos, b.idx, b.uv, b.nrm);
        m.material = b.mat; m.receiveShadows = true; m.isPickable = false; m.parent = root; m.freezeWorldMatrix(); meshes.push(m);
        if (b.mat.metadata && b.mat.metadata.cast) castShadow(m);
      }
      buf.clear(); g.done = true; dirty = true; g.meshes = meshes; return g;
    };
    g.setEnabled = v => { if (g.on === v) return; g.on = v; root.setEnabled(v); dirty = true; };
    groups.push(g); return g;
  }
  return { group, define, update, signTex, rnd, props, groups, setDetail(d) { detail = d; dirty = true; }, refresh() { dirty = true; }, changed() { const c = changed; changed = false; return c; } };
})();
