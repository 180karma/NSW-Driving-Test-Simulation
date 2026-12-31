// Road Trip scenery: roads, markings, signs, buildings and trees along ROUTE, and the models of its road users.
// Built the first time a road trip starts. Uses KIT for kerbs, signs, houses and trees; road surfaces are strips laid along ROUTE.
'use strict';
const TRIPW = (() => {
  const R = ROUTE, M_ = R.M, T = TEX, L = R.LANE, HW = R.HW, JR = R.JR;
  let built = false, g = null, seed = 23;
  const root = new B.TransformNode('roadtrip', scene); root.setEnabled(false);
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const flat = (hex, z = 0) => { const k = 'flat' + hex + z; if (flat[k]) return flat[k]; const m = M(hex, { spec: 0.08 }).clone(k); m.zOffset = z; return flat[k] = m; };
  const lamp = hex => { const m = new B.StandardMaterial('lamp', scene); m.disableLighting = true; m.diffuseColor = C3.Black(); m.specularColor = C3.Black(); m.emissiveColor = C3.FromHexString(hex); return m; };

  // ---- strips along the route ----
  const frames = (s0, s1, step = 4) => { const n = Math.max(1, Math.ceil((s1 - s0) / step)); return Array.from({ length: n + 1 }, (_, i) => { const s = s0 + (s1 - s0) * i / n; return Object.assign(R.at(s), { s }); }); };
  const armFrames = (j, a, u0, u1, step = 20) => { const f = R.fwd(a), n = Math.max(1, Math.ceil((u1 - u0) / step)); return Array.from({ length: n + 1 }, (_, i) => { const u = u0 + (u1 - u0) * i / n; return { x: j.cx + f[0] * u, z: j.cz + f[1] * u, psi: a, s: u }; }); };
  const statics = {};                                        // key -> { mat, lists } merged into chunks at the end
  function addMesh(m, mat, key, cx, cz) { const k = key + '|' + Math.floor(cx / 260) + '|' + Math.floor(cz / 260); (statics[k] = statics[k] || { mat, key, list: [] }).list.push(m); }
  function strip(fr, lA, lB, y, mat, key, tile = 5, uvAlong = false) {
    const pos = [], uv = [], nrm = [], idx = [], fa = typeof lA === 'function' ? lA : () => lA, fb = typeof lB === 'function' ? lB : () => lB, fy = typeof y === 'function' ? y : null;
    fr.forEach((p, i) => {
      const r = R.rgt(p.psi), a = fa(p.s), b = fb(p.s), h = fy ? fy(p.s) : y;
      for (const l of [a, b]) { const x = p.x + r[0] * l, z = p.z + r[1] * l; pos.push(x, h, z); nrm.push(0, 1, 0); uv.push(uvAlong ? (l - a) / tile : x / tile, uvAlong ? p.s / tile : -z / tile); }
      if (i) { const k = i * 2; idx.push(k, k + 1, k - 1, k, k - 1, k - 2); }
    });
    const mid = fr[fr.length >> 1]; addMesh(meshFrom(key, pos, idx, uv, nrm), mat, key, mid.x, mid.z);
  }
  // the parts of [s0, s1] outside junctions, in pieces of up to 120 m
  function pieces(s0, s1, max = 120) {
    let cuts = [[s0, s1]];
    for (const j of R.J) cuts = cuts.flatMap(([a, b]) => j.sb <= a || j.sa >= b ? [[a, b]] : [[a, j.sa], [j.sb, b]].filter(c => c[1] - c[0] > 0.2));
    return cuts.flatMap(([a, b]) => { const n = Math.ceil((b - a) / max); return Array.from({ length: n }, (_, i) => [a + (b - a) * i / n, a + (b - a) * (i + 1) / n]); });
  }
  const PAINT = () => T.paint;
  function mark(s0, s1, l, w = 0.12, on = 0, off = 0) {
    const f = typeof l === 'function' ? l : () => l;
    for (const [a, b] of pieces(s0, s1)) {
      if (!on) { strip(frames(a, b), s => f(s) - w / 2, s => f(s) + w / 2, 0.045, PAINT(), 'paint'); continue; }
      for (let s = Math.ceil(a / (on + off)) * (on + off); s + on <= b; s += on + off) strip(frames(s, s + on, 3), q => f(q) - w / 2, q => f(q) + w / 2, 0.045, PAINT(), 'paint');
    }
  }
  const bar = (s, l0, l1, w, on = 0, off = 0) => { if (!on) return strip(frames(s - w / 2, s + w / 2), l0, l1, 0.046, PAINT(), 'paint'); for (let l = l0; l + on <= l1 + 0.01; l += on + off) strip(frames(s - w / 2, s + w / 2), l, l + on, 0.046, PAINT(), 'paint'); };
  function jbar(j, a, u, v0, v1, w, on = 0, off = 0) { const go = (p, q) => strip(armFrames(j, a, u - w / 2, u + w / 2), p, q, 0.047, PAINT(), 'paint'); if (!on) return go(v0, v1); for (let v = v0; v + on <= v1 + 0.01; v += on + off) go(v, v + on); }

  // ---- signs: placed at the left edge unless l is given ----
  const signTex = {};
  function signMat(id) {
    if (signTex[id]) return signTex[id];
    const s = SIGNS.all[id]; return signTex[id] = KIT.signTex((c, w, h) => s.draw(c, w, h), s.w, s.h);
  }
  function sign(id, s, o = {}) {
    const d = SIGNS.all[id], l = o.l !== undefined ? o.l : R.edgeL(s) - (R.rural(s) ? 2.4 : 0.85) - d.m[0] / 2 * (d.m[0] > 1.2 ? 1 : 0.3), p = R.at(s, l), k = R.rural(s) && !o.small ? 1.2 : 1;
    g.sign(signMat(id), p.x, p.z, p.psi + (o.turn || 0), d.m[0] * k, d.m[1] * k, o.y || 1.5 + d.m[1] * k / 2 + 0.2);
  }

  // ---- small builders for props ----
  const part = (shape, o, mat, parent, x, y, z) => { const m = B.MeshBuilder['Create' + shape]('p', o, scene); m.material = mat; m.parent = parent; m.position.set(x, y, z); m.isPickable = false; return m; };
  const boxP = (w, h, d, x, y, z, mat, parent) => part('Box', { width: w, height: h, depth: d }, mat, parent, x, y, z);
  const cyl = (d, h, x, y, z, mat, parent, top) => part('Cylinder', { diameterBottom: d, diameterTop: top === undefined ? d : top, height: h, tessellation: 12 }, mat, parent, x, y, z);
  const nodeAt = (s, l, back) => { const p = R.at(s, l), n = new B.TransformNode('prop', scene); n.parent = root; n.position.set(p.x, 0, p.z); n.rotation.y = p.psi + (back ? Math.PI : 0); return n; };

  // distance from every road, for placing scenery
  let sparse = null;
  function clear(x, z, m) {
    sparse = sparse || R.pts.filter((_, i) => i % 6 === 0);
    for (const p of sparse) if (Math.abs(p.x - x) < m + 12 && Math.abs(p.z - z) < m + 12 && Math.hypot(p.x - x, p.z - z) < m + 6) return false;
    for (const j of R.J) { if (Math.hypot(x - j.cx, z - j.cz) < 20 + m) return false; for (const a of j.arms) { const [u, v] = R.local(j, x, z, a.a); if (u > 0 && u < a.len + 5 && Math.abs(v) < HW + m) return false; } }
    const r = R.at(M_.rail), [u, v] = R.local({ cx: r.x, cz: r.z }, x, z, r.psi); if (Math.abs(u) < 7 + m && Math.abs(v) < 420) return false;
    const b = R.at((M_.bridge0 + M_.bridge1) / 2), q = R.local({ cx: b.x, cz: b.z }, x, z, b.psi); return !(Math.abs(q[0]) < 14 + m && Math.abs(q[1]) < 300);
  }

  // ---- roads ----
  function roads() {
    const road = T.road, conc = T.concrete;
    const eL = s => R.edgeL(s) - R.shoulder(s), eR = s => R.edgeR(s) + R.shoulder(s), dirt = flat('#9a8a6c', -0.7);
    for (const [a, b] of pieces(0, R.len)) {
      const fr = frames(a, b, 3); strip(fr, eL, eR, 0.02, road, 'road');
      if (R.rural((a + b) / 2)) { strip(fr, s => eL(s) - 1.3, s => eL(s) + 0.02, 0.012, dirt, 'dirt'); strip(fr, s => eR(s) - 0.02, s => eR(s) + 1.3, 0.012, dirt, 'dirt'); }
    }
    // kerbs and footpaths in the towns
    for (const [t0, t1] of [[0, M_.tee], [M_.town2 - 40, R.len]]) for (const [a, b] of pieces(t0, t1, 90)) {
      const fr = frames(a, b, 3), side = f => fr.map(p => { const r = R.rgt(p.psi), l = f(p.s); return [p.x + r[0] * l, p.z + r[1] * l]; });
      g.kerbLine(side(s => R.edgeL(s) - 0.15)); g.kerbLine(side(s => R.edgeR(s) + 0.15));
      strip(fr, s => R.edgeL(s) - 3.8, s => R.edgeL(s) - 2.3, 0.06, conc, 'path', 1.5, true); strip(fr, s => R.edgeR(s) + 2.3, s => R.edgeR(s) + 3.8, 0.06, conc, 'path', 1.5, true);
    }
    for (const j of R.J) {
      const f = R.fwd(j.psi), r = R.rgt(j.psi), w = (u, v) => [j.cx + f[0] * u + r[0] * v, j.cz + f[1] * u + r[1] * v], has = a => j.arms.some(q => q.rel === a);
      const fan = (pts, y) => { const pos = [j.cx, y, j.cz], uv = [j.cx / 5, -j.cz / 5], nrm = [0, 1, 0], idx = []; pts.forEach(p => { pos.push(p[0], y, p[1]); uv.push(p[0] / 5, -p[1] / 5); nrm.push(0, 1, 0); }); for (let i = 1; i <= pts.length; i++) idx.push(0, i, i % pts.length + 1); addMesh(meshFrom('jn', pos, idx, uv, nrm), road, 'road', j.cx, j.cz); };
      for (const a of j.arms) {
        const main = a.rel === 180 || a.rel === j.exit, u0 = j.type === 'round' ? R.FL1 : JR, u1 = main ? u0 + 6 : a.len, sh = j.rural || (j.type === 'tee' && a.rel !== 180) ? 1 : 0;
        strip(armFrames(j, a.a, u0 - 0.6, u1), -HW - sh, HW + sh, 0.02, road, 'road');
        if (j.type === 'round') {
          const q = (u, v) => { const F = R.fwd(a.a), G = R.rgt(a.a); return [j.cx + F[0] * u + G[0] * v, j.cz + F[1] * u + G[1] * v]; }, fl = HW + R.FLW;
          strip([{ x: q(R.RB.RO - 3, 0)[0], z: q(R.RB.RO - 3, 0)[1], psi: a.a, s: 0 }, { x: q(R.FL0, 0)[0], z: q(R.FL0, 0)[1], psi: a.a, s: 1 }, { x: q(R.FL1, 0)[0], z: q(R.FL1, 0)[1], psi: a.a, s: 2 }], s => s < 2 ? -fl : -HW, s => s < 2 ? fl : HW, 0.025, road, 'road');
          for (const s of [-1, 1]) g.kerbLine([q(R.FL1, s * (HW + 0.15)), q(R.FL0, s * (fl + 0.15))]);
        }
        if (!main) {
          for (let u = u0 + 3; u + 3 < a.len; u += 12) jbar(j, a.a, u + 1.5, -0.06, 0.06, 3);
          if (!sh) for (const s of [-1, 1]) { const F = R.fwd(a.a), G = R.rgt(a.a), k = u => [j.cx + F[0] * u + G[0] * s * (HW + 0.15), j.cz + F[1] * u + G[1] * s * (HW + 0.15)]; g.kerbLine([k(u0), k(a.len)]); strip(armFrames(j, a.a, u0, a.len), s > 0 ? HW + 2.3 : -HW - 3.8, s > 0 ? HW + 3.8 : -HW - 2.3, 0.06, conc, 'path', 1.5, true); }
        }
      }
      if (j.type === 'round') {
        const seg = 72, ring = Array.from({ length: seg + 1 }, (_, i) => { const a = -i / seg * Math.PI * 2; return { x: j.cx + Math.cos(a) * R.RB.RO, z: j.cz - Math.sin(a) * R.RB.RO, psi: 0, s: i, a }; });
        const pos = [], uv = [], nrm = [], idx = []; ring.forEach((p, i) => { for (const q of [R.RB.RI - 0.2, R.RB.RO]) { const x = j.cx + Math.cos(i / seg * 6.28319) * q, z = j.cz + Math.sin(i / seg * 6.28319) * q; pos.push(x, 0.03, z); uv.push(x / 5, -z / 5); nrm.push(0, 1, 0); } if (i) { const k = i * 2; idx.push(k - 2, k - 1, k + 1, k - 2, k + 1, k); } });
        addMesh(meshFrom('ring', pos, idx, uv, nrm), road, 'road', j.cx, j.cz);
        const k = part('Cylinder', { diameter: R.RB.RI * 2, height: 0.2, tessellation: 64 }, T.concrete, root, j.cx, 0.1, j.cz), is = part('Cylinder', { diameter: R.RB.RI * 2 - 0.6, height: 0.24, tessellation: 64 }, T.grass, root, j.cx, 0.13, j.cz); k.receiveShadows = is.receiveShadows = true;
        for (let i = 0; i < 5; i++) g.bush(j.cx + Math.cos(i * 1.26) * 3.2, j.cz + Math.sin(i * 1.26) * 3.2, 0.8);
        const gap = Math.atan2(HW + R.FLW, R.FL0) + 0.02;
        for (let q = 0; q < 4; q++) { const a0 = j.psi + q * Math.PI / 2 + gap, a1 = a0 + Math.PI / 2 - 2 * gap; g.kerbLine(Array.from({ length: 9 }, (_, i) => { const v = R.fwd(a0 + (a1 - a0) * i / 8); return [j.cx + v[0] * (R.RB.RO + 0.15), j.cz + v[1] * (R.RB.RO + 0.15)]; })); }
        for (const a of j.arms) jbar(j, a.a, R.RB.RO + 0.3, a.rel === 180 ? -HW - 0.9 : 0.2, a.rel === 180 ? -0.2 : HW + 0.9, 0.35, 0.6, 0.35);
        continue;
      }
      // kerbed corners
      const poly = [], corner = (su, sv, flip) => {
        const U = has(su > 0 ? 0 : 180), V = has(sv > 0 ? -90 : 90); let c;
        if (U && V) { c = Array.from({ length: 9 }, (_, i) => { const t = i / 8 * Math.PI / 2; return [su * (JR - R.FIL * Math.sin(t)), sv * (JR - R.FIL * Math.cos(t))]; }); g.kerbLine(c.map(([u, v]) => { const d = Math.hypot(Math.abs(u) - JR, Math.abs(v) - JR), q = (R.FIL - 0.15) / d; return w(su * (JR + (Math.abs(u) - JR) * q), sv * (JR + (Math.abs(v) - JR) * q)); })); }
        else if (U) c = [[su * JR, sv * HW], [su * HW, sv * HW]]; else if (V) c = [[su * HW, sv * HW], [su * HW, sv * JR]]; else c = [[su * HW, sv * HW]];
        if (flip) c.reverse(); c.forEach(q => poly.push(w(q[0], q[1])));
      };
      corner(1, 1, false); corner(-1, 1, true); corner(-1, -1, false); corner(1, -1, true); fan(poly, 0.03);
      if (!j.rural) { for (const s of [1, -1]) if (!has(s > 0 ? -90 : 90)) g.kerbLine([w(-JR, s * (HW + 0.15)), w(JR, s * (HW + 0.15))]); if (!has(0)) g.kerbLine([w(HW + 0.15, -JR), w(HW + 0.15, JR)]); }
    }
    // ---- markings ----
    const inSolid = s => R.solid(s); let s = 0;
    const cl = q => L + (q > M_.rwstop - 40 && q < M_.rwend + 40 ? 0 : 0);
    while (s < R.len) {                                      // walk the centre line, switching between solid and broken
      const so = inSolid(s); let e = s; while (e < R.len && inSolid(e) === so) e += 5; e = Math.min(e, R.len);
      const cut = [[M_.bridge0 - 34, M_.bridge1 + 34], [M_.rail - 5, M_.rail + 5], [M_.zebra - 3, M_.zebra + 2], [M_.kids - 3, M_.kids + 3]];
      let seg = [[s, e]]; for (const c of cut) seg = seg.flatMap(([a, b]) => c[1] <= a || c[0] >= b ? [[a, b]] : [[a, c[0]], [c[1], b]].filter(q => q[1] - q[0] > 1));
      for (const [a, b] of seg) { if (so) { mark(a, b, q => cl(q) - 0.11, 0.1); mark(a, b, q => cl(q) + 0.11, 0.1); } else mark(a, b, cl, 0.12, 3, R.rural(a + 1) ? 9 : 5); }
      s = e;
    }
    mark(M_.tee + 20, M_.town2 - 40, q => R.edgeL(q) + 0.12, 0.12); mark(M_.tee + 20, M_.town2 - 40, q => R.edgeR(q) - 0.12, 0.12);
    mark(M_.ot0, M_.ot1 - 90, -1.78, 0.12, 3, 9);
    for (let i = 0; i < 8; i++) strip(frames(M_.zebra - 1.6, M_.zebra + 1.6), -1.7 + i * 0.92, -1.2 + i * 0.92, 0.046, PAINT(), 'paint');
    bar(M_.zebra - 3, -L, L - 0.1, 0.3); bar(M_.kids - 3.2, -L, L - 0.1, 0.4); bar(M_.kids + 3.2, L + 0.1, 3 * L, 0.4);
    for (const n of ['lights1', 'lights2']) { const j = R.junction(n); for (const a of j.arms) jbar(j, a.a, JR + 1.1, a.rel === 180 ? 0.1 : 0.1, HW, 0.45); for (const a of j.arms) for (const d of [-1.5, 1.5]) jbar(j, a.a, JR - 1.6 + d, -HW, HW, 0.12); }
    { const j = R.junction('tee'); jbar(j, j.arms[2].a, 5.4, 0.15, HW + 2, 0.35, 0.6, 0.35); }
    for (const n of ['pullout', 'truckoff']) { const j = R.junction(n); jbar(j, j.psi + Math.PI / 2, 4.2, 0.1, HW + 1, 0.3, 0.6, 0.35); }
    bar(M_.rail - 7.2, -L, L - 0.1, 0.45); bar(M_.bridge0 - 33.6, -L, L - 0.1, 0.35, 0.6, 0.35); bar(M_.rwstop, -L, L - 0.1, 0.4);
    // angled parking bays in the main street
    for (let i = -4; i <= 4; i++) { const p = R.at(M_.reverse + i * 7.4 - 2.6, -4.2); strip([-3.2, 3.2].map(q => { const f = R.fwd(p.psi + Math.PI / 4); return { x: p.x + f[0] * q, z: p.z + f[1] * q, psi: p.psi + Math.PI / 4, s: q }; }), -0.05, 0.05, 0.046, PAINT(), 'paint'); }
  }

  // ---- signs and fixed props ----
  const sig = {}, cones = [], dyn = {};
  function props() {
    sign('speed50', 40); sign('wped', M_.zebra - 70); sign('pedx', M_.zebra - 2); sign('pedx', M_.zebra + 2.5, { l: R.edgeR(0) + 0.9, turn: Math.PI });
    sign('wlights', M_.lights1 - 110); sign('wkids', M_.school0 - 45); sign('schoolzone', M_.school0); sign('schoolzone', M_.school0, { l: R.edgeR(0) + 1 }); sign('schoolend', M_.school1);
    sign('kidsflag', M_.kids - 2.2, { l: R.edgeL(0) - 0.45, y: 1.5 }); sign('kidsflag', M_.kids - 2.2, { l: R.edgeR(0) + 0.45, y: 1.5 });
    sign('wround', M_.round - 85); sign('roundabout', M_.round - 1, { l: R.edgeL(0) - 1.9 });
    sign('speed60', M_.sixty); sign('wside', M_.pullout - 75); sign('to1', M_.tee - 120); sign('wtee', M_.tee - 85); sign('giveway', M_.tee - 3, { l: -L - 1.4 });
    sign('speed80', M_.eighty + 25); sign('wbike', M_.bike - 60);
    sign('wcurve', M_.bend0 - 120, { y: 2.6 }); sign('adv55', M_.bend0 - 120, { y: 1.55 });
    for (let s = M_.bend0 + 12; s < M_.bend1 + 6; s += 20) sign('chevron', s, { l: R.edgeL(s) - 3.2, y: 1.3 });
    sign('speed100', M_.hundred); sign('wroo', M_.roo - 200); sign('otlane', M_.ot0 - 300); sign('keepleft', M_.ot0 + 20); sign('keepleft', M_.ot0 + 420); sign('wmerge', M_.ot1 - 260); sign('wmerge', M_.ot1 - 260, { l: R.edgeR(0) + 2.6 });
    sign('rest', M_.rest - 180); sign('wside', M_.truckoff - 160); sign('speed80', M_.rw80); sign('rwahead', M_.rw80 + 45); sign('rwstop', M_.rw80 + 115); sign('speed40', M_.rw40); sign('speed40', M_.rw40, { l: R.edgeR(0) + 2.4 }); sign('rwend', M_.rwend - 6); sign('speed80', M_.rwend);
    sign('wrail', M_.rail - 170); sign('speed60', M_.sixty2); sign('wbridge', M_.bridge0 - 115); sign('onelane', M_.bridge0 - 72); sign('giveway', M_.bridge0 - 34.5);
    sign('town2', M_.town2 - 50); sign('speed50', M_.town2); sign('wlights', M_.lights2 - 100); sign('area40', M_.forty2); sign('area40', M_.forty2, { l: R.edgeR(M_.forty2) + 1 }); sign('speed50', M_.forty3); sign('wcross', M_.leftturn - 75);

    // traffic lights
    for (const n of ['lights1', 'lights2']) {
      const j = R.junction(n); sig[n] = {};
      for (const grp of ['main', 'cross']) { const m = sig[n][grp] = { red: lamp('#330808'), yellow: lamp('#332808'), green: lamp('#08331a') }; m.on = null; }
      for (const a of j.arms) {
        const grp = a.rel === 0 || a.rel === 180 ? 'main' : 'cross', f = R.fwd(a.a), r = R.rgt(a.a);
        // one post beside the stop line and one across the junction, both facing the traffic coming in on this arm (keeping left means its lane is at +v here)
        for (const [u, v] of [[JR + 0.6, HW + 0.8], [-JR - 0.4, -HW - 0.8]]) {
          const q = new B.TransformNode('sig', scene); q.parent = root; q.position.set(j.cx + f[0] * u + r[0] * v, 0, j.cz + f[1] * u + r[1] * v); q.rotation.y = a.a + Math.PI;
          cyl(0.12, 3.6, 0, 1.8, 0, M('#d9b21f', { spec: 0.2 }), q); boxP(0.5, 1.15, 0.12, 0, 3.4, 0.1, M('#101214'), q); boxP(0.34, 0.98, 0.18, 0, 3.4, 0.17, M('#1a1c1f'), q);
          ['red', 'yellow', 'green'].forEach((c, i) => { const d = part('Disc', { radius: 0.12, tessellation: 20, sideOrientation: B.Mesh.DOUBLESIDE }, sig[n][grp][c], q, 0, 3.72 - i * 0.32, 0.275); });
        }
      }
    }
    // level crossing: track, booms, flashing lights
    { const p = R.at(M_.rail, L), n = new B.TransformNode('rail', scene); n.parent = root; n.position.set(p.x, 0, p.z); n.rotation.y = p.psi;
      const ballast = boxP(840, 0.1, 4.4, 0, 0.0, 0, flat('#6e675e'), n); ballast.receiveShadows = true;
      const steel = M('#8d8a86', { spec: 0.7, power: 60 }); for (const z of [-0.72, 0.72]) boxP(840, 0.12, 0.07, 0, 0.06, z, steel, n);
      const sl = B.MeshBuilder.CreateBox('sleeper', { width: 0.24, height: 0.07, depth: 2.5 }, scene); sl.material = M('#5c4a38'); sl.parent = n;
      for (let x = -200; x < 200; x += 0.75) if (Math.abs(x) > 6) sl.thinInstanceAdd(B.Matrix.Translation(x, 0.045, 0)); sl.isPickable = false;
      boxP(9.8, 0.05, 1.3, 0, 0.055, 0, T.road, n);
      dyn.rl = [lamp('#3a0808'), lamp('#3a0808')]; dyn.boom = [];
      for (const s of [-1, 1]) { const q = new B.TransformNode('xing', scene); q.parent = n; q.position.set(-s * (HW + 1.5), 0, s * 6); q.rotation.y = s > 0 ? 0 : Math.PI;   // s = 1 faces the learner
        cyl(0.14, 3.9, 0, 1.95, 0, M('#e8e8e8'), q); boxP(0.95, 0.4, 0.06, 0, 2.7, 0.08, M('#101214'), q);
        [-0.28, 0.28].forEach((x, i) => part('Disc', { radius: 0.15, tessellation: 20, sideOrientation: B.Mesh.DOUBLESIDE }, dyn.rl[i], q, x, 2.7, 0.13));
        const b = new B.TransformNode('boom', scene); b.parent = q; b.position.set(0.25, 1.05, 0.15); for (let i = 0; i < 6; i++) boxP(0.8, 0.12, 0.06, 0.5 + i * 0.8, 0, 0, M(i % 2 ? '#c8102e' : '#f4f4f0'), b); dyn.boom.push(b); }
      sign('crossbuck', M_.rail - 6.1, { l: -L - 1.5, y: 3.6, small: true });
    }
    // one-lane bridge over a creek
    { const c = (M_.bridge0 + M_.bridge1) / 2, p = R.at(c, L), n = new B.TransformNode('bridge', scene); n.parent = root; n.position.set(p.x, 0, p.z); n.rotation.y = p.psi; const len = M_.bridge1 - M_.bridge0;
      const w = M('#3f6f78', { spec: 0.9, power: 120 }).clone('creek'); w.zOffset = -0.9; const water = B.MeshBuilder.CreateGround('creek', { width: 560, height: 16 }, scene); water.parent = n; water.position.y = 0.005; water.material = w;
      for (const s of [-1, 1]) { for (let z = -len / 2; z <= len / 2 + 0.1; z += len / 8) boxP(0.22, 1.1, 0.22, s * 2.35, 0.55, z, M('#e9e6dc'), n); boxP(0.12, 0.25, len + 1, s * 2.35, 0.95, 0, M('#e9e6dc'), n); boxP(0.12, 0.2, len + 1, s * 2.35, 0.5, 0, M('#e9e6dc'), n); }
      for (const s of [-1, 1]) for (const e of [-1, 1]) g.bush(p.x + R.rgt(p.psi)[0] * s * 9 + R.fwd(p.psi)[0] * e * 11, p.z + R.rgt(p.psi)[1] * s * 9 + R.fwd(p.psi)[1] * e * 11, 1.4); }
    // roadworks: cones, a digger and barriers in the closed lane
    { const cone = B.MeshBuilder.CreateCylinder('cone', { diameterBottom: 0.34, diameterTop: 0.05, height: 0.72, tessellation: 14 }, scene); cone.material = M('#ff5a1f'); cone.isVisible = false; const band = B.MeshBuilder.CreateCylinder('band', { diameterBottom: 0.24, diameterTop: 0.17, height: 0.16, tessellation: 14 }, scene); band.material = M('#f7f7f2'); band.isVisible = false;
      const at = (s, l) => { const p = R.at(s, l), n = new B.TransformNode('cone', scene); n.parent = root; n.position.set(p.x, 0, p.z); for (const [src, y] of [[cone, 0.36], [band, 0.42]]) { const i = src.createInstance('ci'); i.parent = n; i.position.y = y; } cones.push({ i: cones.length, n, x: p.x, z: p.z }); };
      const w0 = R.RW[0] - 30, w1 = R.RW[1] + 30; for (let s = w0 + 2; s <= w1 - 2; s += 5) at(s, -L + 0.05 + R.lane(s < R.RW[0] ? s - 3 : s > R.RW[1] ? s + 3 : s));
      const n = nodeAt((w0 + w1) / 2 + 6, -0.4), y = M('#f2b01e', { spec: 0.3 }), k = M('#22252a'); boxP(2, 0.7, 3, 0, 0.45, 0, k, n); boxP(1.9, 1.1, 2.4, 0, 1.4, 0.3, y, n); boxP(0.9, 1.2, 1.1, -0.4, 2.3, -0.3, k, n); const arm = boxP(0.3, 0.35, 3.4, 0.4, 2.5, -2, y, n); arm.rotation.x = 0.5; const arm2 = boxP(0.25, 0.28, 2.2, 0.4, 2.3, -4.1, y, n); arm2.rotation.x = -0.9; boxP(0.8, 0.6, 0.6, 0.4, 1.2, -4.6, k, n);
      for (const ds of [-34, 22]) { const m = nodeAt((w0 + w1) / 2 + ds, -1); part('Cylinder', { diameterBottom: 5, diameterTop: 0.4, height: 1.5, tessellation: 10 }, M('#8d7a5a'), m, 0, 0.75, 0); }
      for (const ds of [-10, 14]) { const m = person('#ff7a1f', '#2b3a55', true); m.parent = root; const p = R.at((w0 + w1) / 2 + ds, -0.6); m.position.set(p.x, 0, p.z); m.rotation.y = p.psi + ds; } }
    // rest area shelter
    { const n = nodeAt(M_.rest, -13), post = M('#6b4d33'); for (const x of [-2, 2]) for (const z of [-1.6, 1.6]) cyl(0.14, 2.4, x, 1.2, z, post, n); boxP(5, 0.12, 4.2, 0, 2.5, 0, M('#3d6b4a'), n); boxP(1.8, 0.08, 0.8, 0, 0.75, 0, post, n); }
    // guide posts on the open road
    { const post = B.MeshBuilder.CreateBox('gp', { width: 0.1, height: 1, depth: 0.04 }, scene), ref = B.MeshBuilder.CreateBox('gr', { width: 0.07, height: 0.12, depth: 0.06 }, scene); post.material = M('#f4f4f0'); ref.material = M('#c3121b'); post.parent = ref.parent = root;
      for (let s = M_.tee + 60; s < M_.town2 - 40; s += 45) { if (R.inJunction(s) || Math.abs(s - M_.rail) < 14 || (s > M_.bridge0 - 20 && s < M_.bridge1 + 20)) continue; for (const l of [R.edgeL(s) - 2.1, R.edgeR(s) + 2.1]) { const p = R.at(s, l), q = B.Quaternion.RotationYawPitchRoll(p.psi, 0, 0); post.thinInstanceAdd(B.Matrix.Compose(V3.One(), q, new V3(p.x, 0.5, p.z))); ref.thinInstanceAdd(B.Matrix.Compose(V3.One(), q, new V3(p.x, 0.85, p.z))); } }
      for (const m of [post, ref]) { m.alwaysSelectAsActiveMesh = true; m.isPickable = false; } }
  }

  // ---- buildings and trees ----
  const TOWN = ['lillypilly', 'jacaranda', 'bottlebrush', 'gum'], BUSH = ['gum', 'gumTall', 'ironbark', 'gum', 'ironbark'], any = a => a[Math.floor(rnd() * a.length)];
  function scenery() {
    const face = (p, side) => p.psi + side * Math.PI / 2;    // fronts look back at the road from either side
    const lots = [], free = (x, z, r) => lots.every(l => Math.abs(l[0] - x) > l[2] + r || Math.abs(l[1] - z) > l[2] + r || Math.hypot(l[0] - x, l[1] - z) > l[2] + r);
    const spot = (s, side, off) => R.at(s, side < 0 ? R.edgeL(s) - off : R.edgeR(s) + off);
    for (const side of [-1, 1]) {
      for (const [a, b] of [[16, 560], [745, M_.tee - 90], [M_.town2 + 5, M_.lights2 - 40], [M_.leftturn + 60, R.len - 4]]) for (let s = a; s < b; s += 18.4) {
        const off = 18.5 + rnd() * 2, p = spot(s, side, off); if (R.inJunction(s) || !clear(p.x, p.z, 5.5) || !free(p.x, p.z, 8.4)) continue;
        const open = Math.abs(R.edgeL(s) + L) < 0.1 && [-10, 10].every(d => { const q = spot(s + d, side, 9); return !R.inJunction(s + d) && clear(q.x, q.z, 0); });
        g.house(p.x, p.z, face(p, side), open ? { toKerb: off, lot: 18.2 } : {}); lots.push([p.x, p.z, 8.4]);
      }
      for (const [a, b] of [[572, 676], [M_.forty2 - 10, M_.forty3 + 40]]) for (let s = a; s < b; s += 8.1) { const p = spot(s, side, 11.6); if (R.inJunction(s) || !clear(p.x, p.z, 2) || !free(p.x, p.z, 4)) continue; g.shop(p.x, p.z, face(p, side), { type: Math.floor(s / 8.1) }); lots.push([p.x, p.z, 4]); }
      for (const [a, b] of [[18, M_.tee - 30], [M_.town2, R.len]]) for (let s = a; s < b; s += side > 0 ? 38 : 26) {
        if (R.inJunction(s)) continue; const p = spot(s, side, 1.0); if (side > 0) g.streetLight(p.x, p.z, face(p, side)); else if (rnd() > 0.35 && Math.abs(R.edgeL(s) + L) < 0.1 && ![M_.zebra, M_.kids].some(m => s > m - 45 && s < m + 6)) g.tree(p.x, p.z, 0.42 + rnd() * 0.16, any(['bottlebrush', 'jacaranda']));
      }
    }
    // power line on the right of the highway, in runs between junctions
    let run = []; const flush = () => { if (run.length > 1) g.powerLine(run); run = []; };
    for (let s = M_.tee + 60; s < M_.town2 - 50; s += 52) { const p = spot(s, 1, 9); if (clear(p.x, p.z, 2)) run.push([p.x, p.z]); else flush(); } flush();
    // trees thicken away from the road; paddocks stay fairly open
    for (let s = 0; s < R.len; s += 7) for (const side of [-1, 1]) {
      const town = !R.rural(s), n = town ? 1 : rnd() < 0.6 ? 1 : 2;
      for (let i = 0; i < n; i++) { const p = spot(s + rnd() * 7, side, (town ? 32 : 9) + Math.pow(rnd(), 1.6) * 100); if (clear(p.x, p.z, town ? 10 : 4) && free(p.x, p.z, 3.5)) g.tree(p.x, p.z, 0.8 + rnd() * 0.75, any(town ? TOWN.concat(BUSH) : BUSH)); }
      if (!town && rnd() < 0.35) { const p = spot(s, side, 5 + rnd() * 16); if (clear(p.x, p.z, 1)) g.bush(p.x, p.z, 0.6 + rnd() * 0.8); }
    }
    for (const s of [2300, 3300, 4500, 5600, 6900]) { const p = R.at(s, 60 + rnd() * 30); if (clear(p.x, p.z, 14) && free(p.x, p.z, 9)) g.house(p.x, p.z, p.psi + Math.PI / 2); }
    { const p = spot(M_.bus - 12, -1, 3.6); g.busStop(p.x, p.z, face(p, -1)); }
    // grass blades beside the road
    for (const [a, b] of pieces(0, R.len, 60)) { const fr = frames(a, b, 12), sideL = fr.map(p => { const q = spot(p.s, -1, R.rural(p.s) ? 2.4 : 0.35); return [q.x, q.z]; }), sideR = fr.map(p => { const q = spot(p.s, 1, R.rural(p.s) ? 2.4 : 0.35); return [q.x, q.z]; }), w = R.rural((a + b) / 2) ? 12 : 1.9; g.grassStrip(sideL, w, 0); g.grassStrip(sideR, 0, w); }
  }

  // ---- road users ----
  const COL = ['#b5332e', '#e8e8e8', '#2f5d8a', '#3a3f45', '#d9a21b', '#8a9199', '#4c7a4f', '#f1efe8', '#7b2d3a', '#c9ccd0', '#1f3b57', '#a8432f', '#e8e8e8', '#5b6670', '#dfe3e6', '#25425f', '#9b2f2a', '#777d84'];
  const pool = {};
  const skin = ['#c98f6b', '#8a5a3c', '#e2b08c', '#6b4530'];
  let pn = 0;
  function person(shirt, pants, vest, k = 1) {
    const n = new B.TransformNode('person', scene), sk = M(skin[pn++ % 4]), up = new B.TransformNode('up', scene); up.parent = n; up.scaling.setAll(k);
    const body = part('Capsule', { radius: 0.19, height: 0.72, tessellation: 12 }, M(shirt), up, 0, 1.14, 0); body.scaling.z = 0.7; part('Sphere', { diameter: 0.25, segments: 10 }, sk, up, 0, 1.64, 0); const hair = part('Sphere', { diameter: 0.27, segments: 10, slice: 0.5 }, M(vest ? '#f4f4f0' : ['#2a1c12', '#111', '#6b4a22', '#3a2616'][pn % 4]), up, 0, 1.67, 0.01);
    if (vest) for (const y of [1.0, 1.25]) cyl(0.41, 0.05, 0, y, 0, M('#e8f27a'), up).scaling.z = 0.72;
    n.legs = [-1, 1].map(s => { const h = new B.TransformNode('hip', scene); h.parent = up; h.position.set(s * 0.1, 0.84, 0); cyl(0.13, 0.84, 0, -0.42, 0, M(pants), h, 0.17); boxP(0.1, 0.08, 0.24, 0, -0.8, -0.05, M('#22252a'), h); return h; });
    n.arms = [-1, 1].map(s => { const h = new B.TransformNode('sh', scene); h.parent = up; h.position.set(s * 0.24, 1.38, 0); cyl(0.09, 0.58, 0, -0.28, 0, M(shirt), h); return h; });
    n.walk = 0; return n;
  }
  function paddle(n, x) { const h = new B.TransformNode('paddle', scene); h.parent = n; h.position.set(x, 0, -0.2); cyl(0.035, 1.5, 0, 1.3, 0, M('#e8e8e8'), h); const face = id => { const p = B.MeshBuilder.CreatePlane('bat', { width: 0.6, height: 0.6 }, scene); const m = T.sheet('batM', signMat(id)); m.backFaceCulling = false; p.material = m; p.parent = h; p.position.set(0, 2.15, -0.03); return p; }; n.bat = { stop: face('stopbat'), slow: face('slowbat') }; }
  function lights(n, hw, zf, zb, y = 0.75) {
    const amber = lamp('#ff9a1a'), red = lamp('#ff2a2a'), mkL = (x, z, mat, w = 0.16) => { const b = boxP(w, 0.12, 0.05, x, y, z, mat, n); b.setEnabled(false); return b; };
    n.ind = [[mkL(-hw + 0.12, zf - 0.03, amber), mkL(-hw + 0.12, zb + 0.03, amber)], [mkL(hw - 0.12, zf - 0.03, amber), mkL(hw - 0.12, zb + 0.03, amber)]]; n.brk = [mkL(-hw + 0.32, zb + 0.04, red, 0.24), mkL(hw - 0.32, zb + 0.04, red, 0.24)];
  }
  const wheels = (n, xs, zs, r = 0.48) => { n.wheels = []; for (const x of xs) for (const z of zs) { const w = new B.TransformNode('wh', scene); w.parent = n; w.position.set(x, r, z); const t = cyl(r * 2, 0.28, 0, 0, 0, T.rubber, w); t.rotation.z = Math.PI / 2; const h = cyl(r, 0.3, 0, 0, 0, M('#b9bec4', { spec: 0.6 }), w); h.rotation.z = Math.PI / 2; n.wheels.push(w); } n.wr = r; };
  const glass = () => M('#1b2732', { spec: 0.9, power: 120 });
  const MAKE = {
    car(i) { const n = CARS.model(COL[i % COL.length]); lights(n, 0.86, -2.2, 2.2); const rv = boxP(0.12, 0.1, 0.05, 0.38, 0.6, 2.24, lamp('#ffffff'), n), r2 = boxP(0.12, 0.1, 0.05, -0.38, 0.6, 2.24, rv.material, n); n.rev = [rv, r2]; n.rev.forEach(b => b.setEnabled(false)); return n; },
    bus() { const n = new B.TransformNode('bus', scene), c = M('#2f7fc1', { spec: 0.4 }), w = M('#f2f4f5', { spec: 0.4 }); boxP(2.5, 0.75, 12, 0, 0.8, 0, c, n); boxP(2.5, 1.75, 12, 0, 2.05, 0, w, n); for (const s of [-1, 1]) boxP(0.04, 0.95, 10.6, s * 1.25, 1.9, 0.3, glass(), n); boxP(2.3, 1.3, 0.05, 0, 1.85, -6.01, glass(), n); boxP(2.1, 0.8, 0.05, 0, 2.2, 6.01, glass(), n); const p = B.MeshBuilder.CreatePlane('gwb', { width: 1.1, height: 0.55, sideOrientation: B.Mesh.DOUBLESIDE }, scene); p.material = T.sheet('gwbM', signMat('buses')); p.parent = n; p.position.set(0.55, 1.4, 6.04); p.rotation.y = Math.PI; wheels(n, [-1.1, 1.1], [-3.8, 3.4]); lights(n, 1.25, -6, 6, 1); return n; },
    truck(i) { const n = new B.TransformNode('truck', scene), c = M(i ? '#e8e3d6' : '#7a2f2a', { spec: 0.4 }); boxP(2.4, 2.2, 2.3, 0, 1.75, -6.6, c, n); boxP(2.2, 0.85, 0.05, 0, 2.3, -7.77, glass(), n); boxP(2.5, 2.7, 12.4, 0, 2.35, 1.7, M(i ? '#9aa3a8' : '#dfe3e6', { spec: 0.3 }), n); boxP(2.2, 0.35, 15, 0, 0.85, 0.3, M('#22252a'), n); wheels(n, [-1.05, 1.05], [-6.4, -4.2, 4.6, 5.8, 7]); lights(n, 1.25, -7.8, 7.95, 1.05); return n; },
    caravan() { const n = new B.TransformNode('van', scene), car = CARS.model('#c9ccd0'); car.parent = n; car.position.z = -3.2; const w = M('#f1efe8', { spec: 0.3 }); boxP(2.2, 1.95, 4.6, 0, 1.55, 2.9, w, n); boxP(2.24, 0.3, 4.62, 0, 1.2, 2.9, M('#3f7f86'), n); boxP(1.3, 0.6, 0.05, 0, 1.95, 5.22, glass(), n); boxP(0.1, 0.1, 1.6, 0, 0.5, -0.2, M('#22252a'), n); wheels(n, [-0.95, 0.95], [2.6, 3.4], 0.33); lights(n, 1.1, -5.4, 5.24, 0.75); return n; },
    bike() { const n = new B.TransformNode('bike', scene), k = M('#1a1c1f'); n.wheels = []; for (const z of [-0.52, 0.52]) { const w = new B.TransformNode('bw', scene); w.parent = n; w.position.set(0, 0.34, z); const t = part('Torus', { diameter: 0.64, thickness: 0.045, tessellation: 24 }, k, w, 0, 0, 0); t.rotation.z = Math.PI / 2; for (let i = 0; i < 4; i++) { const s = boxP(0.008, 0.62, 0.012, 0, 0, 0, M('#b9bec4'), w); s.rotation.x = i * Math.PI / 4; } n.wheels.push(w); } n.wr = 0.34;
      const bar = (y0, z0, y1, z1, m = M('#d7153a', { spec: 0.5 })) => { const l = Math.hypot(y1 - y0, z1 - z0), b = boxP(0.035, l, 0.035, 0, (y0 + y1) / 2, (z0 + z1) / 2, m, n); b.rotation.x = Math.atan2(z1 - z0, y1 - y0); }; bar(0.34, 0.52, 0.88, 0.2); bar(0.34, 0.05, 0.88, 0.2); bar(0.86, 0.2, 0.84, -0.38); bar(0.34, 0.05, 0.84, -0.38); bar(0.34, -0.52, 0.95, -0.42); bar(0.34, 0.52, 0.34, 0.05); boxP(0.42, 0.03, 0.03, 0, 1.0, -0.46, k, n);
      const p = person('#e8f23a', '#1f2a3a', false); p.parent = n; p.position.set(0, 0.12, 0.2); p.legs.forEach(l => { l.rotation.x = 0.7; }); p.arms.forEach(a => { a.rotation.x = 1.0; }); p.getChildren()[0].rotation.x = 0; n.rider = p; const h = part('Sphere', { diameter: 0.3, segments: 10, slice: 0.55 }, M('#d7153a'), p.getChildren()[0], 0, 1.67, 0); return n; },
    ped(i) { return person(['#3d7ea6', '#b5532e', '#5c7a4a'][i % 3], ['#2b3342', '#3a2f28', '#2b3342'][i % 3], false); },
    kid(i) { const n = person(['#2f6fb0', '#2f6fb0', '#2f6fb0', '#e0a21b'][i % 4], '#2b3342', false, 0.72); if (i < 3) boxP(0.26, 0.34, 0.14, 0, 1.2, 0.2, M('#b5332e'), n.getChildren()[0]); return n; },
    super() { const n = person('#f4f4f0', '#1f2a3a', true); paddle(n, 0.42); return n; },
    control() { const n = person('#ff7a1f', '#1f2a3a', true); paddle(n, 0.42); return n; },
    officer() { return person('#1f3b6b', '#141c2c', true); },
    roo() { const n = new B.TransformNode('roo', scene), f = M('#8b6a4a'), hop = new B.TransformNode('hop', scene); hop.parent = n; const bd = part('Sphere', { diameter: 0.62, segments: 12 }, f, hop, 0, 0.78, 0.1); bd.scaling.set(0.7, 1.35, 0.95); bd.rotation.x = -0.5; part('Sphere', { diameter: 0.24, segments: 10 }, f, hop, 0, 1.42, -0.3).scaling.z = 1.5; for (const s of [-1, 1]) { const e = cyl(0.08, 0.24, s * 0.07, 1.6, -0.2, f, hop, 0.02); e.rotation.z = -s * 0.25; const l = boxP(0.12, 0.14, 0.62, s * 0.16, 0.1, -0.02, f, hop); const th = part('Sphere', { diameter: 0.4, segments: 8 }, f, hop, s * 0.17, 0.48, 0.18); th.scaling.set(0.5, 1.3, 1); const ar = cyl(0.07, 0.4, s * 0.15, 0.98, -0.25, f, hop); ar.rotation.x = 0.5; } const tl = cyl(0.18, 1.1, 0, 0.36, 0.75, f, hop, 0.05); tl.rotation.x = 1.25; tl.rotation.x += Math.PI / 12; n.hop = hop; n.walk = 0; return n; },
    ball() { const n = new B.TransformNode('ball', scene); part('Sphere', { diameter: 0.28, segments: 12 }, M('#e8412c', { spec: 0.4 }), n, 0, 0.16, 0); return n; },
    police() { const n = CARS.model('#f4f6f8'); boxP(1.82, 0.16, 3.6, 0, 0.72, 0, M('#1f4fa8', { spec: 0.4 }), n); n.bar = [lamp('#1040ff'), lamp('#ff1520')]; boxP(0.5, 0.14, 0.25, -0.35, 1.56, 0.4, n.bar[0], n); boxP(0.5, 0.14, 0.25, 0.35, 1.56, 0.4, n.bar[1], n); lights(n, 0.86, -2.2, 2.2); return n; },
    train() { const n = new B.TransformNode('train', scene); for (let i = 0; i < 5; i++) { const z = -38.5 + i * 19.2, loco = i === 0; boxP(2.9, loco ? 3 : 2.5, 18, 0, loco ? 2.4 : 2.2, z, M(loco ? '#d98a1f' : ['#7a3b2e', '#4d5a62', '#5d4a3a', '#7a3b2e'][i - 1], { spec: 0.3 }), n); boxP(2.4, 0.6, 17, 0, 0.7, z, M('#22252a'), n); if (loco) boxP(2.5, 0.9, 0.06, 0, 3, z - 9.02, glass(), n); } return n; },
  };
  function node(kind, i) {
    const k = kind + i; if (pool[k]) return pool[k];
    const n = pool[k] = MAKE[kind](i); n.parent = root; n.setEnabled(false);
    for (const m of n.getChildMeshes()) { if (!['train', 'ball'].includes(kind) && m.getClassName() === 'Mesh') castShadow(m); m.isPickable = false; }
    return n;
  }
  function pose(a, dt) {
    const n = a.g; n.position.set(a.x, 0, a.z); n.rotation.y = a.psi;
    if (n.wheels && a.v) for (const w of n.wheels) w.rotation.x -= a.v / (n.wr || 0.32) * dt;
    if (n.brk && dt > 0) { const on = a.v < 0.1 ? a.kind !== 'police' && !!a.lead : a.v < (a.pv || 0) - 0.02; n.brk.forEach(b => b.setEnabled(on)); a.pv = a.v; }
    if (n.legs) { n.walk += a.v * dt * 4.2; const s = a.v > 0.05 ? Math.sin(n.walk) * 0.55 : 0; n.legs[0].rotation.x = s; n.legs[1].rotation.x = -s; if (!n.bat) { n.arms[0].rotation.x = -s * 0.8; n.arms[1].rotation.x = s * 0.8; } }
    if (n.rider && a.v) { n.walk2 = (n.walk2 || 0) + dt * 7; n.rider.legs[0].rotation.x = 0.7 + Math.sin(n.walk2) * 0.45; n.rider.legs[1].rotation.x = 0.7 - Math.sin(n.walk2) * 0.45; }
    if (n.hop) { n.walk += a.v * dt * 1.35; n.hop.position.y = a.v ? Math.abs(Math.sin(n.walk)) * 0.75 : 0; n.hop.rotation.x = a.v ? Math.cos(n.walk * 2) * 0.16 : 0; }
  }

  // ---- things events switch ----
  function signal(n, grp, col) { const s = sig[n] && sig[n][grp]; if (!s || s.on === col) return; s.on = col; const on = { red: '#ff2418', yellow: '#ffb400', green: '#1dff7a' }, off = { red: '#330808', yellow: '#332808', green: '#08331a' }; for (const c in on) s[c].emissiveColor = C3.FromHexString(c === col ? on[c] : off[c]); }
  const blink = (n, dir, t) => { if (!n.ind) return; const on = Math.floor(t / 0.38) % 2 === 0; n.ind[0].forEach(b => b.setEnabled(dir === -1 && on)); n.ind[1].forEach(b => b.setEnabled(dir === 1 && on)); };
  const paddleTo = (n, stop) => { if (n.bat) { n.bat.stop.setEnabled(stop); n.bat.slow.setEnabled(!stop); } };
  const beacon = (n, t) => { const k = Math.floor(t * 5) % 2; n.bar[0].emissiveColor = C3.FromHexString(k ? '#2a6bff' : '#0a1540'); n.bar[1].emissiveColor = C3.FromHexString(k ? '#400a0e' : '#ff2430'); };
  const crossing = (on, boom, t) => { if (!dyn.rl) return; const k = Math.floor(t * 1.8) % 2; dyn.rl.forEach((m, i) => { m.emissiveColor = C3.FromHexString(on && k === i ? '#ff2418' : '#3a0808'); }); dyn.boom.forEach(b => { b.rotation.z = boom * 1.45; }); };
  const revLight = (n, on) => { if (n.rev) n.rev.forEach(b => b.setEnabled(on)); };
  const knock = i => { const c = cones[i].n; c.rotation.z = 1.4; c.position.y = 0.12; };
  function reset() { for (const c of cones) { c.n.rotation.z = 0; c.n.position.y = 0; } for (const n of ['lights1', 'lights2']) { signal(n, 'main', 'green'); signal(n, 'cross', 'red'); } crossing(false, 1, 0); for (const k in pool) { blink(pool[k], 0, 0); revLight(pool[k], false); } }

  function build() {
    if (built) return; const t0 = performance.now();
    g = KIT.group('roadtrip'); roads(); props(); scenery(); g.finish();
    for (const k in statics) { const s = statics[k], m = B.Mesh.MergeMeshes(s.list, true, true); m.name = 'trip_' + s.key; m.material = s.mat; m.parent = root; m.receiveShadows = true; m.isPickable = false; m.freezeWorldMatrix(); }
    built = true; console.log(`Road trip world built in ${Math.round(performance.now() - t0)} ms, ${scene.meshes.length} meshes`);
  }
  function show(on) { if (on) build(); root.setEnabled(on); if (g) g.setEnabled(on); }
  return { show, node, pose, signal, blink, paddle: paddleTo, beacon, crossing, revLight, cones() { }, conesAt: () => cones, knock, reset, get built() { return built; } };
})();
