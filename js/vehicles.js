// Car bodies (player and traffic), the player's cockpit, mirrors, instruments and steering wheel.
// Bodies are lofted from side and plan curves, so every type shares one set of modelling rules.
'use strict';
const CARS = (() => {
  const T = TEX, Geo = PROPS.Geo, trimM = PROPS.trim, lin = hex => { const c = C3.FromHexString(hex).toLinearSpace(); return [c.r, c.g, c.b]; };
  // ---------- materials ----------
  const paintM = new B.PBRMaterial('carPaint', scene);           // metallic flake under a clear coat; colour comes from each copy
  paintM.albedoColor = new C3(1, 1, 1); paintM.metallic = 0.35; paintM.roughness = 0.42; paintM.backFaceCulling = true;
  paintM.clearCoat.isEnabled = true; paintM.clearCoat.intensity = 1; paintM.clearCoat.roughness = 0.04;
  const glassM = M('#0b0f12', { rough: 0.03, cull: true }); glassM.indexOfRefraction = 1.65;
  const dark = M('#111315', { rough: 0.62, cull: true }), chrome = M('#d9dde0', { rough: 0.16, metal: 1, cull: true }), alloy = M('#b4b9be', { rough: 0.3, metal: 0.9, cull: true });
  const headL = M('#f4f7ff', { rough: 0.05, glow: 0.55, coat: 1, cull: true }), tailL = M('#a30d16', { rough: 0.08, glow: 0.35, coat: 1, cull: true }), amberL = M('#e07a10', { rough: 0.1, glow: 0.2, cull: true }), plateM = M('#e8c21a', { rough: 0.4, cull: true });
  const tyreM = T.variant(T.rubber, 'tyreM', { cull: true });

  // smooth curve through [z, value] points
  function curve(p) { return z => { if (z <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (z <= p[i][0]) { const a = p[i - 1], b = p[i], t = (z - a[0]) / (b[0] - a[0]), m = (q, r) => (q[1] - r[1]) / (q[0] - r[0]), s0 = i > 1 ? (m(a, p[i - 2]) + m(b, a)) / 2 : m(b, a), s1 = i + 1 < p.length ? (m(b, a) + m(p[i + 1], b)) / 2 : m(b, a), h = b[0] - a[0], t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * h * s0 + (3 * t2 - 2 * t3) * b[1] + (t3 - t2) * h * s1; } return p[p.length - 1][1]; }; }
  // surface from a grid of points, smooth normals, material chosen per cell (null leaves a hole)
  function skin(g, rows, matAt, flip) {
    const N = rows.length, K = rows[0].length, nr = rows.map(r => r.map(() => [0, 0, 0]));
    for (let i = 0; i + 1 < N; i++) for (let j = 0; j + 1 < K; j++) {
      const a = rows[i][j], b = rows[i + 1][j], c = rows[i + 1][j + 1], d = rows[i][j + 1], e = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], f = [d[0] - b[0], d[1] - b[1], d[2] - b[2]], s = flip ? -1 : 1;
      const n = [(e[1] * f[2] - e[2] * f[1]) * s, (e[2] * f[0] - e[0] * f[2]) * s, (e[0] * f[1] - e[1] * f[0]) * s]; for (const q of [nr[i][j], nr[i + 1][j], nr[i + 1][j + 1], nr[i][j + 1]]) for (let m = 0; m < 3; m++) q[m] += n[m];
    }
    const maps = new Map(), vert = (mat, i, j) => { if (!maps.has(mat)) maps.set(mat, new Map()); const m = maps.get(mat), k = i * K + j; if (!m.has(k)) { const b = g.buf(mat), p = rows[i][j], n = nr[i][j], l = Math.hypot(...n) || 1; m.set(k, b.pos.length / 3); b.pos.push(...g.tp(p)); b.nrm.push(...g.tn([n[0] / l, n[1] / l, n[2] / l])); b.uv.push(p[2], p[1] + p[0]); b.col.push(1, 1, 1, 1); } return m.get(k); };
    for (let i = 0; i + 1 < N; i++) for (let j = 0; j + 1 < K; j++) { const mat = matAt(i, j); if (!mat) continue; const q = [vert(mat, i, j), vert(mat, i + 1, j), vert(mat, i + 1, j + 1), vert(mat, i, j + 1)]; if (flip) g.buf(mat).idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else g.buf(mat).idx.push(q[0], q[2], q[1], q[0], q[3], q[2]); }
  }
  // box with rounded edges, centred at x, y, z; tilt rotates it about X (the car's width)
  let fine = false;   // more facets on the edges for things seen up close
  function rbox(g, mat, x, y, z, w, h, d, r, o = {}) {
    const H = [w / 2, h / 2, d / 2]; r = Math.min(r, ...H); const ax = H.map(a => fine ? [-a, -a + r * 0.29, -a + r, a - r, a - r * 0.29, a] : [-a, -a + r, a - r, a]), S = fine ? 6 : 4, ct = Math.cos(o.tilt || 0), st = Math.sin(o.tilt || 0), cy = Math.cos(o.yaw || 0), sy = Math.sin(o.yaw || 0), b = g.buf(mat), col = o.col || [1, 1, 1];
    const rot = p => { const y1 = p[1] * ct - p[2] * st, z1 = p[1] * st + p[2] * ct; return [p[0] * cy + z1 * sy, y1, -p[0] * sy + z1 * cy]; };
    for (const [m, u, v] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) for (const s of [-1, 1]) {
      const k = b.pos.length / 3;
      for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) {
        const p = [0, 0, 0]; p[m] = s * H[m]; p[u] = ax[u][i]; p[v] = ax[v][j]; const q = p.map((c, a) => Math.max(-H[a] + r, Math.min(H[a] - r, c))), n = p.map((c, a) => c - q[a]), l = Math.hypot(...n) || 1, nn = n.map(c => c / l), P = rot(q.map((c, a) => c + nn[a] * r));
        b.pos.push(...g.tp([P[0] + x, P[1] + y, P[2] + z])); b.nrm.push(...g.tn(rot(nn))); b.uv.push(p[u] * (o.tile || 1), p[v] * (o.tile || 1)); b.col.push(...col, 1);
      }
      for (let i = 0; i < S - 1; i++) for (let j = 0; j < S - 1; j++) { const a = k + i * S + j, c = a + S; if (s > 0) b.idx.push(a, c + 1, c, a, a + 1, c + 1); else b.idx.push(a, c, c + 1, a, c + 1, a + 1); }
    }
  }
  // spun profile [[x, radius], ...] about the X axis
  function lathe(g, mat, prof, cx, cy, cz, seg = 28, flip = false) { const rows = []; for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; rows.push(prof.map(([x, r]) => [cx + x, cy + r * Math.cos(a), cz + r * Math.sin(a)])); } skin(g, rows, () => mat, flip); }

  // ---------- body types ----------
  // z runs from the front (negative) to the back. deck: bonnet, belt and boot line; roof: roofline;
  // glassZ: where the screens meet the roof; pillars: painted posts between the side windows.
  const TYPES = {
    sedan: { L: [-2.2, 2.2], w: 0.89, fa: -1.32, ra: 1.3, rw: 0.32, deck: [[-2.2, 0.6], [-2.1, 0.71], [-1.8, 0.79], [-1.15, 0.91], [-0.5, 0.94], [0.9, 0.98], [1.6, 1.0], [2.05, 0.97], [2.2, 0.88]], roof: [[-1.16, 0.9], [-0.35, 1.36], [0.1, 1.45], [0.6, 1.45], [1.05, 1.36], [1.78, 0.98]], glassZ: [-0.38, 1.02], pillars: [[-0.42, -0.34], [0.36, 0.46], [1.1, 1.8]], sill: 0.24 },
    hatch: { L: [-2.05, 2.0], w: 0.875, fa: -1.24, ra: 1.24, rw: 0.31, deck: [[-2.05, 0.6], [-1.95, 0.72], [-1.65, 0.82], [-1.1, 0.95], [-0.5, 0.98], [0.9, 1.02], [1.7, 1.04], [2.0, 0.98]], roof: [[-1.14, 0.94], [-0.32, 1.4], [0.1, 1.5], [0.8, 1.49], [1.45, 1.42], [1.93, 1.0]], glassZ: [-0.35, 1.5], pillars: [[-0.38, -0.3], [0.38, 0.48], [1.12, 2]], sill: 0.24 },
    suv: { L: [-2.3, 2.3], w: 0.93, fa: -1.38, ra: 1.38, rw: 0.37, deck: [[-2.3, 0.72], [-2.22, 0.88], [-1.9, 0.99], [-1.15, 1.08], [-0.5, 1.1], [1.0, 1.13], [2.1, 1.14], [2.3, 1.06]], roof: [[-1.2, 1.07], [-0.42, 1.58], [0.0, 1.69], [1.0, 1.7], [1.75, 1.64], [2.18, 1.12]], glassZ: [-0.44, 1.82], pillars: [[-0.48, -0.4], [0.36, 0.47], [1.2, 1.3], [1.95, 2.3]], sill: 0.32 },
    ute: { L: [-2.55, 2.6], w: 0.93, fa: -1.55, ra: 1.5, rw: 0.38, deck: [[-2.55, 0.76], [-2.46, 0.92], [-2.1, 1.02], [-1.35, 1.1], [-0.7, 1.12], [0.8, 1.13], [0.95, 1.16], [2.5, 1.16], [2.6, 1.12]], roof: [[-1.4, 1.09], [-0.65, 1.6], [-0.25, 1.73], [0.35, 1.73], [0.68, 1.65], [0.95, 1.12]], glassZ: [-0.67, 0.7], pillars: [[-0.71, -0.63], [0.0, 0.1], [0.66, 1]], sill: 0.36, tray: [1.05, 2.5] },
    van: { L: [-2.5, 2.5], w: 0.97, fa: -1.6, ra: 1.55, rw: 0.35, deck: [[-2.5, 0.7], [-2.44, 0.95], [-2.2, 1.08], [-1.7, 1.16], [-1.2, 1.18], [2.3, 1.18], [2.5, 1.15]], roof: [[-2.05, 1.12], [-1.45, 1.75], [-1.1, 1.93], [0, 1.97], [2.2, 1.95], [2.42, 1.86], [2.49, 1.2]], glassZ: [-1.47, 2.46], pillars: [[-1.5, -1.42], [-0.62, 2.5]], sill: 0.3 },
  };
  function carGeo(name, o = {}) {
    const s = TYPES[name], g = new Geo(), [z0, z1] = s.L, deck = curve(s.deck), roof = curve(s.roof), rz0 = s.roof[0][0], rz1 = s.roof[s.roof.length - 1][0], lo = o.lo;
    const W = z => { const a = Math.min(1, Math.max(0, (z - z0) / 0.75)), b = Math.min(1, Math.max(0, (z1 - z) / 0.6)); return s.w * (1 - 0.20 * (1 - a) ** 2.6 - 0.13 * (1 - b) ** 2.6); };
    const AR = s.rw + 0.055, bottom = z => { let y = s.sill + 0.05 * Math.max(0, 1 - (z - z0) / 0.5) + 0.08 * Math.max(0, 1 - (z1 - z) / 0.5); for (const c of [s.fa, s.ra]) { const d = Math.abs(z - c); if (d < AR) y = Math.max(y, s.rw + Math.sqrt(AR * AR - d * d)); } return y; };
    // stations, closer together at the ends and round the wheel arches
    const zs = new Set(), n = lo ? 14 : 40; for (let i = 0; i <= n; i++) zs.add(+(z0 + (z1 - z0) * i / n).toFixed(3));
    for (const c of [s.fa, s.ra]) for (let i = 0; i <= (lo ? 6 : 16); i++) zs.add(+(c - AR * Math.cos(i / (lo ? 6 : 16) * Math.PI)).toFixed(3)); if (!lo) for (const e of [0.02, 0.05, 0.1, 0.17]) { zs.add(z0 + e); zs.add(z1 - e); } const Z = [...zs].sort((a, b) => a - b);
    // half cross-section from sill to centreline: lower tuck, flat flank with a feature line, rounded shoulder, crowned deck
    const half = z => { const w = W(z), y0 = bottom(z), t = deck(z), f = v => Math.max(y0, v), q = t - 0.055; return [[w * 0.955, y0], [w * 0.985, f(Math.min(q, 0.42))], [w, f(Math.min(q, 0.56))], [w * 0.988, f(Math.min(q, 0.66))], [w * 0.998, f(Math.min(q, 0.74))], [w * 0.985, Math.max(y0, q)], [w * 0.955, Math.max(y0, t - 0.02)], [w * 0.88, Math.max(y0, t)], [w * 0.5, Math.max(y0, t + 0.022)], [0, Math.max(y0, t + 0.03)]]; };
    for (const sd of [-1, 1]) {
      const rows = Z.map(z => half(z).map(([x, y]) => [sd * x, y, z]));
      skin(g, rows, (i, j) => o.open && j >= 6 && Z[i] > rz0 + 0.02 && Z[i + 1] < rz1 + 0.05 ? null : j >= 7 && s.tray && Z[i] > s.tray[0] && Z[i + 1] < s.tray[1] + 0.05 ? dark : paintM, sd > 0);
      for (const [z, f] of [[z0, sd > 0], [z1, sd < 0]]) { const r = half(z); skin(g, [r.map(([x, y]) => [sd * x, y, z]), r.map(([, y]) => [0, y, z])], () => paintM, !f); }
    }
    // greenhouse
    if (!o.open) {
      const zz = new Set(); for (let i = 0; i <= (lo ? 12 : 34); i++) zz.add(+(rz0 + (rz1 - rz0) * i / (lo ? 12 : 34)).toFixed(3)); for (const p of s.pillars) for (const e of p) if (e > rz0 && e < rz1) zz.add(e); for (const e of s.glassZ) zz.add(e); const Y = [...zz].sort((a, b) => a - b);
      const sec = z => { const yb = deck(z) - 0.02, yt = Math.max(yb + 0.002, roof(z)), k = Math.min(1, (yt - yb) / 0.45), wb = W(z) * 0.955, wt = wb - (0.21 * k) * (yt > 1.8 ? 0.6 : 1), e = Math.min(0.07, (yt - yb) * 0.4), gx = a => wb + (wt - wb) * a; return [[wb, yb], [gx(0.12), yb + (yt - e - yb) * 0.08], [gx(0.86), yb + (yt - e - yb) * 0.9], [wt, yt - e], [wt - 0.035, yt - e * 0.35], [wt - 0.1, yt - 0.004], [wt * 0.5, yt + 0.02 * k], [0, yt + 0.028 * k]]; };
      const inP = z => s.pillars.some(p => z >= p[0] - 1e-3 && z <= p[1] + 1e-3);
      for (const sd of [-1, 1]) skin(g, Y.map(z => sec(z).map(([x, y]) => [sd * x, y, z])), (i, j) => { const m = (Y[i] + Y[i + 1]) / 2, screen = m < s.glassZ[0] || m > s.glassZ[1]; if (j >= 5) return screen ? glassM : paintM; if (j === 1) return screen && !(m < s.glassZ[0]) ? paintM : inP(m) || m < rz0 + 0.35 ? paintM : glassM; if (j === 0) return dark; return paintM; }, sd > 0);
    }
    const nose = deck(z0), tail = deck(z1), wn = W(z0), wt = W(z1);
    if (lo) { for (const sd of [-1, 1]) { rbox(g, headL, sd * wn * 0.78, nose + 0.02, z0 + 0.09, 0.34, 0.12, 0.24, 0.03); rbox(g, tailL, sd * wt * 0.8, tail - 0.08, z1 - 0.07, 0.34, 0.14, 0.2, 0.03); } if (!o.noWheels) for (const z of [s.fa, s.ra]) for (const sd of [-1, 1]) lathe(g, dark, [[-0.1, s.rw * 0.4], [-0.1, s.rw], [0.1, s.rw], [0.1, s.rw * 0.4], [0.05, 0]].map(([x, q]) => [x * sd, q]), sd * (s.w - 0.12), s.rw, z, 12, sd < 0); return g; }
    // wheel wells and black arch lips
    for (const c of [s.fa, s.ra]) for (const sd of [-1, 1]) {
      const a = [], N = 18, a0 = Math.asin((s.rw - s.sill) / AR); for (let i = 0; i <= N; i++) { const t = -a0 + (Math.PI + 2 * a0) * i / N, y = s.rw + AR * Math.sin(t), z = c - AR * Math.cos(t), w = W(z) * (y > 0.5 ? 1 : 0.975); a.push([[sd * (w - 0.3), y, z], [sd * (w + 0.004), y, z], [sd * (w + 0.006), s.rw + (AR + 0.035) * Math.sin(t), c - (AR + 0.035) * Math.cos(t)]]); }
      skin(g, a, () => dark, sd > 0); g.poly(dark, sd > 0 ? [[s.w - 0.3, s.sill, c + AR], [s.w - 0.3, s.sill, c - AR], [s.w - 0.3, s.rw + AR, c - AR], [s.w - 0.3, s.rw + AR, c + AR]] : [[-s.w + 0.3, s.sill, c - AR], [-s.w + 0.3, s.sill, c + AR], [-s.w + 0.3, s.rw + AR, c + AR], [-s.w + 0.3, s.rw + AR, c - AR]]);
    }
    g.box(dark, 0, s.sill - 0.06, 0, s.w * 1.8, 0.1, z1 - z0 - 0.5, { skip: '' });                            // underbody
    // panel gaps: thin dark strips laid over the flank
    const mid = s.pillars[1] ? s.pillars[1][0] + 0.04 : 0, gaps = [rz0 + 0.42, mid, Math.min(s.ra - AR + 0.02, rz1 - 0.3)];
    for (const z of gaps) for (const sd of [-1, 1]) { const A = half(z), Bq = half(z + 0.009); skin(g, [A, Bq].map((r, i) => r.slice(0, 7).map(([x, y]) => [sd * (x + 0.002), y, z + i * 0.009])), () => dark, sd > 0); }
    for (const z of name === 'van' ? [mid - 0.2] : [mid - 0.17, gaps[2] - 0.15]) for (const sd of [-1, 1]) rbox(g, paintM, sd * (W(z) + 0.012), Math.min(deck(z) - 0.14, 0.86), z, 0.035, 0.032, 0.19, 0.014);
    // face: grille, intake, lamps, plates
    rbox(g, dark, 0, nose - 0.10, z0 + 0.02, wn * 1.05, 0.15, 0.1, 0.03); rbox(g, chrome, 0, nose - 0.025, z0 + 0.012, wn * 1.06, 0.018, 0.1, 0.008); for (let i = 0; i < 3; i++) rbox(g, chrome, 0, nose - 0.06 - i * 0.04, z0 + 0.008, wn * 1.0, 0.007, 0.09, 0.003); rbox(g, chrome, 0, nose - 0.09, z0 - 0.02, 0.09, 0.09, 0.02, 0.01);
    rbox(g, dark, 0, s.sill + 0.12, z0 + 0.03, wn * 1.45, 0.13, 0.12, 0.03); rbox(g, plateM, 0, s.sill + 0.24, z0 - 0.01, 0.37, 0.1, 0.02, 0.006); rbox(g, plateM, 0, tail - 0.3, z1 + 0.008, 0.37, 0.1, 0.02, 0.006);
    for (const sd of [-1, 1]) {
      rbox(g, headL, sd * wn * 0.80, nose + 0.0, z0 + 0.10, 0.40, 0.115, 0.26, 0.04, { yaw: -sd * 0.42 }); rbox(g, dark, sd * wn * 0.79, nose - 0.005, z0 + 0.115, 0.44, 0.15, 0.26, 0.05, { yaw: -sd * 0.42 }); rbox(g, amberL, sd * wn * 0.88, s.sill + 0.22, z0 + 0.12, 0.13, 0.05, 0.2, 0.02, { yaw: -sd * 0.4 });
      rbox(g, tailL, sd * wt * 0.83, tail - 0.1, z1 - 0.09, 0.36, 0.15, 0.24, 0.04, { yaw: sd * 0.3 }); rbox(g, amberL, sd * wt * 0.66, tail - 0.1, z1 - 0.045, 0.1, 0.09, 0.14, 0.02);
      if (!o.open) { const mz = rz0 + 0.5, my = deck(mz) + 0.09; rbox(g, paintM, sd * (s.w + 0.09), my, mz, 0.2, 0.135, 0.12, 0.045); rbox(g, dark, sd * (s.w - 0.02), my - 0.05, mz, 0.12, 0.035, 0.07, 0.012); }
    }
    rbox(g, dark, 0, s.sill + 0.1, z1 - 0.03, wt * 1.6, 0.16, 0.12, 0.03);
    if (s.tray) { rbox(g, dark, 0, 1.165, (s.tray[0] + s.tray[1]) / 2, s.w * 1.74, 0.035, s.tray[1] - s.tray[0], 0.015); g.tube(chrome, [[-0.72, 1.18, 1.12, 0.028], [-0.62, 1.62, 1.12, 0.028], [0.62, 1.62, 1.12, 0.028], [0.72, 1.18, 1.12, 0.028]], 8); }
    return g;
  }
  function wheelGeo(r, w = 0.21) {
    const g = new Geo(), h = w / 2; lathe(g, tyreM, [[-h * 0.9, r * 0.62], [-h, r * 0.8], [-h * 0.93, r * 0.95], [-h * 0.75, r], [h * 0.75, r], [h * 0.93, r * 0.95], [h, r * 0.8], [h * 0.9, r * 0.62]], 0, 0, 0, 32);
    for (const s of [-1, 1]) { lathe(g, alloy, [[s * h * 0.5, r * 0.55], [s * h * 0.92, r * 0.6], [s * h * 0.95, r * 0.66], [s * h * 0.8, r * 0.67]], 0, 0, 0, 32, s > 0); lathe(g, dark, [[s * h * 0.35, 0.001], [s * h * 0.35, r * 0.6]], 0, 0, 0, 24, s > 0); lathe(g, alloy, [[s * h * 0.9, 0.001], [s * h * 0.86, r * 0.16], [s * h * 0.5, r * 0.2]], 0, 0, 0, 20, s > 0);
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + (i % 2 ? 0.12 : -0.12), c = Math.cos(a), q = Math.sin(a); g.tube(alloy, [[s * h * 0.8, c * r * 0.12, q * r * 0.12, r * 0.055], [s * h * 0.82, c * r * 0.62, q * r * 0.62, r * 0.045]], 6); } }
    return g;
  }
  // truck and bus: a lofted shape is overkill for boxes on wheels
  function truckGeo() {
    const g = new Geo(); rbox(g, paintM, 0, 1.55, -3.1, 2.3, 1.9, 1.9, 0.14); rbox(g, glassM, 0, 1.95, -4.0, 2.05, 0.8, 0.16, 0.05, { tilt: 0 }); for (const s of [-1, 1]) { rbox(g, glassM, s * 1.12, 1.95, -3.35, 0.08, 0.68, 0.95, 0.03); rbox(g, headL, s * 0.88, 0.86, -4.03, 0.36, 0.2, 0.12, 0.04); rbox(g, dark, s * 1.38, 1.95, -3.9, 0.2, 0.45, 0.12, 0.04); rbox(g, tailL, s * 0.95, 0.75, 4.12, 0.36, 0.14, 0.06, 0.02); }
    rbox(g, dark, 0, 1.15, -4.04, 1.4, 0.34, 0.08, 0.03); rbox(g, dark, 0, 0.55, -4.02, 2.3, 0.3, 0.2, 0.05); rbox(g, plateM, 0, 0.56, -4.13, 0.37, 0.1, 0.02, 0.006); g.box(dark, 0, 0.6, 0.6, 0.9, 0.3, 7, { skip: '' }); rbox(g, M('#e9ebec', { rough: 0.45, cull: true }), 0, 2.15, 1.05, 2.45, 2.5, 6.15, 0.05); g.box(dark, 0, 0.55, 4.1, 2.2, 0.12, 0.08, { skip: '' });
    for (const s of [-1, 1]) g.box(PROPS.galv, s * 1.0, 0.55, 0.3, 0.05, 0.35, 2.6, { skip: '' }); return g;
  }
  function busGeo() {
    const g = new Geo(); rbox(g, paintM, 0, 1.75, 0, 2.5, 2.75, 11.8, 0.16); rbox(g, glassM, 0, 1.95, -5.86, 2.25, 1.55, 0.14, 0.06); rbox(g, glassM, 0, 2.2, 5.87, 1.9, 0.8, 0.1, 0.04); rbox(g, dark, 0, 0.45, 0, 2.46, 0.25, 11.6, 0.05);
    for (const s of [-1, 1]) { for (let i = 0; i < 7; i++) rbox(g, glassM, s * 1.235, 2.1, -4.7 + i * 1.55, 0.06, 0.95, 1.42, 0.025); rbox(g, headL, s * 0.95, 0.85, -5.9, 0.36, 0.18, 0.1, 0.04); rbox(g, tailL, s * 1.05, 1.0, 5.9, 0.18, 0.5, 0.06, 0.02); rbox(g, dark, s * 1.42, 2.1, -5.95, 0.16, 0.5, 0.14, 0.04); } rbox(g, dark, 0, 2.85, -5.9, 1.7, 0.3, 0.08, 0.02); rbox(g, plateM, 0, 0.62, -5.95, 0.37, 0.1, 0.02, 0.006); for (const z of [-4.9, 0.4]) rbox(g, glassM, -1.24, 1.55, z, 0.06, 2.0, 1.0, 0.025); return g;
  }
  const BIG = { truck: { geo: truckGeo, r: 0.45, w: 0.28, x: 0.98, z: [-2.95, 1.6, 2.6] }, bus: { geo: busGeo, r: 0.48, w: 0.28, x: 1.08, z: [-3.7, 2.9] } };

  // ---------- copies ----------
  // Each type is built once; every car on the road is a set of GPU instances with its own paint colour.
  const lib = {};
  const source = m => { m.isVisible = false; m.isPickable = false; m.receiveShadows = true; if (m.material === paintM) { m.registerInstancedBuffer('color', 4); m.instancedBuffers.color = new B.Color4(1, 1, 1, 1); } if (m.material !== headL && m.material !== chrome && m.material !== amberL && m.material !== plateM && m.material !== tailL) castShadow(m); return m; };
  function parts(type) { if (!lib[type]) { const b = BIG[type]; lib[type] = { body: (b ? b.geo() : carGeo(type)).build('car-' + type).map(source), wheel: wheelGeo(b ? b.r : TYPES[type].rw, b ? b.w : 0.21).build('wheel-' + type).map(source) }; } return lib[type]; }
  const inst = (m, parent, col) => { const i = m.createInstance(m.name); i.parent = parent; i.isPickable = false; if (m.material === paintM) i.instancedBuffers.color = col; return i; };
  function wheelSet(parent, type = 'sedan') {
    const b = BIG[type], s = TYPES[type], P = parts(type), out = [], r = b ? b.r : s.rw, x = b ? b.x : s.w - 0.115;
    for (const z of b ? b.z : [s.fa, s.ra]) for (const sd of [-1, 1]) { const n = new B.TransformNode('wheel', scene); n.parent = parent; n.position.set(sd * x, r, z); for (const m of P.wheel) inst(m, n); out.push(n); }
    return out;
  }
  // Traffic vehicle. type: sedan, hatch, suv, ute, van, truck or bus
  function model(hex, player = false, type = 'sedan') {
    const root = new B.TransformNode('car', scene), c = C3.FromHexString(hex).toLinearSpace(), col = new B.Color4(c.r, c.g, c.b, 1);
    for (const m of parts(type).body) inst(m, root, col); root.wheels = wheelSet(root, type); return root;
  }
  // parked cars, drawn through the kit
  for (const t of ['sedan', 'hatch', 'suv', 'ute', 'van']) {
    const g = carGeo(t), s = TYPES[t], w = wheelGeo(s.rw); for (const z of [s.fa, s.ra]) for (const sd of [-1, 1]) for (const [mat, b] of w.b) { const q = g.buf(mat), k = q.pos.length / 3; for (let i = 0; i < b.pos.length; i += 3) q.pos.push(b.pos[i] + sd * (s.w - 0.115), b.pos[i + 1] + s.rw, b.pos[i + 2] + z); q.nrm = q.nrm.concat(b.nrm); q.uv = q.uv.concat(b.uv); q.col = q.col.concat(b.col); for (const i of b.idx) q.idx.push(i + k); }
    KIT.define('parked-' + t, [{ max: 45, shadow: true, parts: g.build('p-' + t, [paintM]) }, { max: 260, shadow: true, parts: carGeo(t, { lo: true }).build('pl-' + t, [paintM]) }]);
  }

  // ---------- the player's car ----------
  fine = true;
  const car = new B.TransformNode('player', scene);
  const add = (g, name, shadow) => { for (const m of g.build(name)) { m.parent = car; m.isPickable = false; m.receiveShadows = true; if (shadow) castShadow(m); } };
  const bodyPaint = M('#1d4f91', { rough: 0.42, metal: 0.35, coat: 1, cull: true });
  { const g = carGeo('sedan', { open: true }), b = g.b.get(paintM); g.b.delete(paintM); g.b.set(bodyPaint, b); add(g, 'own', true); }
  const P_PAINT = bodyPaint;
  const plas = T.variant(T.plastic, 'plasticC', { cull: true, uv: [9, 9], bumpLevel: 0.55 }), cloth = T.variant(T.fabric, 'fabricC', { cull: true, uv: [7, 7], bumpLevel: 0.7 }), liner = M('#a9a498', { rough: 0.96, cull: true }), hide = T.variant(T.leather, 'hideC', { cull: true, uv: [9, 9], bumpLevel: 0.6 });
  {
    const g = new Geo(), silver = M('#8f9499', { rough: 0.34, metal: 0.8, cull: true }), gloss = M('#08090a', { rough: 0.08, cull: true });
    // sweep a [z, y] profile across the cabin, bowed towards the doors
    const sweep = (mat, prof, x0, x1, bow = 0, n = 14) => { const rows = []; for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, k = bow * (x * x) / 0.6; rows.push(prof.map(([z, y]) => [x, y, z + k])); } skin(g, rows, () => mat, true); };
    sweep(plas, [[-1.2, 0.93], [-1.05, 0.955], [-0.88, 0.958], [-0.76, 0.945], [-0.70, 0.92], [-0.675, 0.885]], -0.82, 0.82, 0.05);                                            // soft dash top
    sweep(silver, [[-0.675, 0.885], [-0.668, 0.878], [-0.668, 0.868], [-0.675, 0.86]], -0.8, 0.8, 0.05);                                                                             // metal strip
    sweep(plas, [[-0.675, 0.86], [-0.66, 0.80], [-0.665, 0.72], [-0.70, 0.62], [-0.78, 0.5]], -0.8, 0.8, 0.05);                                                                     // lower fascia
    // instrument hood
    { const rows = []; for (let i = 0; i <= 16; i++) { const t = i / 16 * 2 - 1, y = 1.085 - 0.085 * Math.abs(t) ** 3.4, x = 0.38 + t * 0.235; rows.push([[x, 0.94, -0.95], [x, y - 0.012, -0.9], [x, y + 0.004, -0.74], [x, y, -0.665], [x, y - 0.008, -0.664], [x, y - 0.012, -0.70], [x, y - 0.03, -0.82]]); } skin(g, rows, () => plas, true); }
    rbox(g, gloss, 0.38, 0.985, -0.80, 0.43, 0.15, 0.03, 0.01, { tilt: -0.3 });
    // air vents
    for (const x of [-0.7, -0.21, 0.13, 0.72]) { rbox(g, silver, x, 0.815, -0.655 + 0.05 * x * x / 0.6, 0.135, 0.075, 0.03, 0.02); rbox(g, gloss, x, 0.815, -0.645 + 0.05 * x * x / 0.6, 0.117, 0.058, 0.03, 0.012); for (let i = 0; i < 4; i++) rbox(g, plas, x, 0.795 + i * 0.0135, -0.632 + 0.05 * x * x / 0.6, 0.11, 0.004, 0.022, 0.002, { tilt: 0.3 }); }
    // centre stack: screen surround, knobs, console, selector
    rbox(g, gloss, -0.04, 0.935, -0.70, 0.25, 0.155, 0.02, 0.012, { tilt: -0.22 }); rbox(g, plas, 0, 0.68, -0.62, 0.27, 0.2, 0.1, 0.03, { tilt: -0.3 }); for (const x of [-0.08, 0, 0.08]) { rbox(g, silver, x, 0.705, -0.575, 0.04, 0.04, 0.03, 0.018); }
    rbox(g, plas, 0, 0.47, -0.2, 0.25, 0.32, 1.0, 0.05); rbox(g, gloss, 0, 0.632, -0.28, 0.17, 0.012, 0.42, 0.005); rbox(g, hide, 0, 0.63, 0.12, 0.2, 0.1, 0.34, 0.04); g.tube(silver, [[0, 0.62, -0.3, 0.012], [0, 0.72, -0.28, 0.012]], 8); rbox(g, hide, 0, 0.745, -0.275, 0.052, 0.085, 0.062, 0.024);
    rbox(g, plas, -0.42, 0.70, -0.665, 0.5, 0.16, 0.02, 0.008, { tilt: 0.12 });                                                                                                       // glovebox
    g.box(cloth, 0, 0.3, 0.35, 1.62, 0.03, 3.0);
    for (const s of [-1, 1]) {
      // doors: card, padded sill, armrest, handle, speaker
      rbox(g, plas, s * 0.80, 0.63, 0.32, 0.07, 0.62, 2.5, 0.03); rbox(g, plas, s * 0.80, 0.935, 0.25, 0.11, 0.05, 2.45, 0.022); rbox(g, cloth, s * 0.762, 0.79, 0.12, 0.02, 0.16, 1.0, 0.008); rbox(g, hide, s * 0.735, 0.70, 0.16, 0.09, 0.055, 0.5, 0.024); rbox(g, silver, s * 0.752, 0.84, -0.22, 0.014, 0.03, 0.12, 0.006); rbox(g, gloss, s * 0.735, 0.732, -0.02, 0.05, 0.012, 0.16, 0.005);
      // pillars: slim, trimmed in the headliner colour
      g.tube(liner, [[s * 0.80, 0.93, -1.10, 0.034], [s * 0.735, 1.16, -0.75, 0.028], [s * 0.655, 1.385, -0.36, 0.034]], 10); g.tube(gloss, [[s * 0.822, 0.93, -1.12, 0.03], [s * 0.752, 1.17, -0.765, 0.024], [s * 0.675, 1.4, -0.37, 0.03]], 8);
      g.tube(liner, [[s * 0.655, 1.385, -0.36, 0.04], [s * 0.655, 1.415, 0.1, 0.04], [s * 0.655, 1.41, 0.9, 0.04], [s * 0.70, 1.28, 1.35, 0.06], [s * 0.76, 0.98, 1.75, 0.08]], 10);
      rbox(g, liner, s * 0.735, 1.16, 0.41, 0.06, 0.5, 0.15, 0.025, {});                              // B pillar and belt
      rbox(g, liner, s * 0.36, 1.40, -0.28, 0.56, 0.022, 0.19, 0.01, { tilt: 0.14 });                                                                                                  // sun visor
      // seats
      rbox(g, cloth, s * 0.38, 0.47, 0.3, 0.5, 0.16, 0.54, 0.06); for (const q of [-1, 1]) { rbox(g, hide, s * 0.38 + q * 0.225, 0.52, 0.3, 0.09, 0.13, 0.5, 0.04); rbox(g, hide, s * 0.38 + q * 0.215, 0.86, 0.585, 0.09, 0.56, 0.17, 0.045, { tilt: 0.18 }); } rbox(g, cloth, s * 0.38, 0.86, 0.62, 0.42, 0.62, 0.13, 0.05, { tilt: 0.18 }); rbox(g, hide, s * 0.38, 1.275, 0.71, 0.26, 0.17, 0.1, 0.045, { tilt: 0.1 }); for (const q of [-1, 1]) g.tube(silver, [[s * 0.38 + q * 0.06, 1.14, 0.68, 0.007], [s * 0.38 + q * 0.06, 1.24, 0.71, 0.007]], 6);
    }
    rbox(g, liner, 0, 1.425, 0.42, 1.36, 0.03, 1.6, 0.012); rbox(g, gloss, 0, 1.408, -0.405, 1.3, 0.05, 0.02, 0.008, { tilt: 1.0 }); rbox(g, plas, 0, 1.40, -0.30, 0.16, 0.035, 0.13, 0.015);
    rbox(g, plas, 0, 0.965, 1.72, 1.45, 0.03, 0.42, 0.012); rbox(g, cloth, 0, 0.47, 1.2, 1.34, 0.16, 0.52, 0.06); rbox(g, cloth, 0, 0.8, 1.5, 1.34, 0.6, 0.14, 0.05, { tilt: 0.2 });
    // pedals and wipers
    for (const [x, w] of [[0.30, 0.09], [0.47, 0.05]]) rbox(g, dark, x, 0.45, -0.72, w, 0.1, 0.02, 0.008, { tilt: -0.5 }); for (const x of [-0.1, 0.55]) g.tube(dark, [[x, 0.93, -1.2, 0.007], [x - 0.5, 0.945, -1.17, 0.005]], 5);
    add(g, 'cabin', false);
  }

  // steering wheel: tilted frame, then a spin node turning about the column axis (local Y)
  const wheelTilt = new B.TransformNode('wheelTilt', scene); wheelTilt.parent = car; wheelTilt.position.set(0.38, 0.84, -0.48); wheelTilt.rotation.x = 1.15;
  const wheelSpin = new B.TransformNode('wheelSpin', scene); wheelSpin.parent = wheelTilt;
  {
    const g = new Geo(), silver = M('#8f9499', { rough: 0.34, metal: 0.8, cull: true }), rows = [];
    for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2, grip = 1 + 0.16 * Math.max(0, Math.cos(2 * a)) ** 6, row = []; for (let j = 0; j <= 12; j++) { const b = j / 12 * Math.PI * 2, r = 0.18 + Math.cos(b) * 0.0155 * grip; row.push([Math.cos(a) * r, Math.sin(b) * 0.018 * grip, Math.sin(a) * r]); } rows.push(row); }
    skin(g, rows, () => hide, true);
    rbox(g, plas, 0, 0.004, 0.012, 0.135, 0.05, 0.125, 0.024); rbox(g, silver, 0, 0.03, 0.0, 0.034, 0.006, 0.034, 0.003);
    for (const s of [-1, 1]) { rbox(g, plas, s * 0.112, 0, -0.004, 0.13, 0.018, 0.05, 0.008); rbox(g, silver, s * 0.118, 0.008, 0.018, 0.10, 0.01, 0.008, 0.003); for (const z of [-0.013, 0.003]) rbox(g, dark, s * 0.098, 0.011, z, 0.036, 0.006, 0.011, 0.003); }
    rbox(g, plas, 0, -0.002, 0.115, 0.05, 0.016, 0.12, 0.007); rbox(g, silver, 0, 0.0165, -0.18, 0.022, 0.006, 0.026, 0.002);   // top marker so the turn is visible
    for (const m of g.build('wheelW')) { m.parent = wheelSpin; m.isPickable = false; m.receiveShadows = true; }
    const c = new Geo(); c.at(0, 0, 0, 0, () => { c.tube(plas, [[0, -0.36, 0, 0.045], [0, -0.12, 0, 0.05], [0, -0.035, 0, 0.04]], 14); }); for (const m of c.build('column')) { m.parent = wheelTilt; m.isPickable = false; }
  }
  const stalk = new B.TransformNode('stalk', scene); stalk.parent = wheelTilt; stalk.position.set(0.05, -0.1, 0);
  { const b = B.MeshBuilder.CreateBox('b', { width: 0.16, height: 0.016, depth: 0.016 }, scene); b.position.x = 0.08; b.material = T.plastic; b.parent = stalk; }   // indicator stalk (right of column)

  // head and camera
  const head = new B.TransformNode('head', scene); head.parent = car; head.position.set(0.38, 1.17, 0.05);
  const cam = new B.FreeCamera('cam', V3.Zero(), scene); cam.parent = head; cam.minZ = 0.05; cam.maxZ = 1600; cam.fov = 1.15; cam.inputs.clear(); cam.rotation.set(0, 0, 0);
  scene.activeCamera = cam;

  // mirrors: render targets shown on planes; negative x scale makes them read like real mirrors
  const mirrors = [];
  function mirror(w, h, px, py, pz, ry, cpos, cry, fov) {
    const rt = new B.RenderTargetTexture('rt', { width: 512, height: Math.round(512 * h / w) }, scene, false, true, B.Constants.TEXTURETYPE_HALF_FLOAT);
    const mc = new B.FreeCamera('mc', new V3(...cpos), scene); mc.parent = car; mc.rotation.set(0, cry, 0); mc.fov = fov; mc.minZ = 0.3; mc.maxZ = 400; mc.inputs.clear();
    rt.activeCamera = mc; rt.samples = 4; scene.customRenderTargets.push(rt);
    rt.gammaSpace = false; const m = new B.PBRMaterial('mirrorM', scene); m.albedoTexture = rt; m.unlit = true; m.fogEnabled = false; m.backFaceCulling = false;
    const p = B.MeshBuilder.CreatePlane('mirror', { width: w, height: h }, scene); p.parent = car; p.position.set(px, py, pz); p.rotation.y = ry; p.scaling.x = -1; p.material = m;
    // rounded housing just behind the glass
    const side = Math.abs(px) > 0.5, g = new Geo(); rbox(g, side ? P_PAINT : plas, 0, 0, side ? -0.045 : -0.022, w + 0.03, h + 0.03, side ? 0.085 : 0.04, side ? 0.03 : 0.016);
    for (const q of g.build('mirrorCase')) { q.parent = car; q.position.set(px, py, pz); q.rotation.y = ry; q.isPickable = false; q.receiveShadows = true; }
    mirrors.push({ rt, mc, p });
  }
  mirror(0.28, 0.08, 0.02, 1.32, -0.55, 0.35, [0, 1.25, 1.4], Math.PI, 0.32);
  mirror(0.2, 0.13, -1.0, 1.0, -0.78, 1.0, [-1.05, 1.0, -0.6], Math.PI - 0.12, 0.42);
  mirror(0.2, 0.13, 1.0, 1.0, -0.78, -0.6, [1.05, 1.0, -0.6], Math.PI + 0.12, 0.42);
  { const g = new Geo(); g.tube(plas, [[0.02, 1.345, -0.565, 0.012], [0.02, 1.405, -0.545, 0.014]], 8); for (const x of [-1, 1]) g.tube(dark, [[x * 0.83, 0.955, -0.84, 0.022], [x * 0.97, 0.955, -0.82, 0.018]], 8); add(g, 'stems', false); }

  // instrument cluster and centre screen (canvas textures redrawn a few times a second)
  function screen(name, w, h, px, py, pz, rx, ry, cw, ch) {
    const t = new B.DynamicTexture(name, { width: cw, height: ch }, scene, true);
    const m = new B.PBRMaterial(name + 'M', scene); m.albedoTexture = t; m.unlit = true; m.fogEnabled = false; m.backFaceCulling = false;
    const p = B.MeshBuilder.CreatePlane(name, { width: w, height: h }, scene); p.parent = car; p.position.set(px, py, pz); p.rotation.set(rx, ry, 0); p.material = m; p.scaling.x = -1;
    return t;
  }
  const clusterT = screen('cluster', 0.4, 0.125, 0.38, 0.992, -0.782, -0.3, 0, 512, 160);
  const navT = screen('nav', 0.21, 0.126, -0.04, 0.9375, -0.6885, -0.22, 0, 256, 154);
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
  // draw: optional function(ctx) that paints a different map on the 256 x 154 screen
  function drawNav(px, pz, psi, draw) {
    const g = navT.getContext(); g.save(); g.setTransform(-1, 0, 0, 1, 256, 0);
    if (draw) { draw(g); g.restore(); navT.update(); return; }
    g.fillStyle = '#0d1724'; g.fillRect(0, 0, 256, 154);
    const sx = x => 200 + x * 0.85, sz = z => 120 + z * 0.42;
    g.strokeStyle = '#3b4f68'; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(sx(0), sz(220)); g.lineTo(sx(0), sz(-150)); g.moveTo(sx(60), sz(0)); g.lineTo(sx(CX), sz(0)); g.moveTo(sx(CX), sz(-230)); g.lineTo(sx(CX), sz(130)); g.stroke();
    g.strokeStyle = '#4fb3e8'; g.lineWidth = 3; g.beginPath(); g.moveTo(sx(0), sz(200)); g.lineTo(sx(0), sz(0)); g.lineTo(sx(CX), sz(0)); g.lineTo(sx(CX), sz(-100)); g.stroke();
    g.strokeStyle = '#3b4f68'; g.lineWidth = 4; g.beginPath(); g.arc(sx(CX), sz(0), 9, 0, 7); g.stroke();
    g.fillStyle = '#ff7a1a'; g.beginPath(); g.arc(sx(px), sz(pz), 5, 0, 7); g.fill();
    g.restore(); navT.update();
  }
  return { car, cam, head, wheelSpin, stalk, mirrors, model, wheelSet, TYPES, drawCluster, drawNav };
})();
