// Procedural surface textures. Each surface gets a colour map and a normal map whose alpha channel
// holds height, which Babylon uses for parallax and parallax occlusion mapping. No image files needed.
'use strict';
const TEX = (() => {
  function hash(x, y, s) {
    let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }
  // tileable value noise with period `per` cells
  function vnoise(x, y, per, s) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const w = a => ((a % per) + per) % per;
    const a = hash(w(xi), w(yi), s), b = hash(w(xi + 1), w(yi), s), c = hash(w(xi), w(yi + 1), s), d = hash(w(xi + 1), w(yi + 1), s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, per, oct, s) {
    let t = 0, amp = 0.5, f = 1;
    for (let i = 0; i < oct; i++) { t += amp * vnoise(x * f, y * f, per * f, s + i); amp *= 0.5; f *= 2; }
    return t;
  }
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

  // fn(u, v, px, py) -> [r, g, b, height] with r,g,b in 0..1
  function bake(name, N, fn, strength, opts = {}) {
    const col = new Uint8Array(N * N * 4), hgt = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const o = fn(x / N, y / N, x, y), i = y * N + x;
      col[i * 4] = clamp(o[0]) * 255; col[i * 4 + 1] = clamp(o[1]) * 255; col[i * 4 + 2] = clamp(o[2]) * 255; col[i * 4 + 3] = 255;
      hgt[i] = clamp(o[3]);
    }
    const nrm = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const h = (xx, yy) => hgt[((yy + N) % N) * N + ((xx + N) % N)];
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength, dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
      nrm[i] = (-dx / l * 0.5 + 0.5) * 255; nrm[i + 1] = (dy / l * 0.5 + 0.5) * 255; nrm[i + 2] = (1 / l * 0.5 + 0.5) * 255;
      nrm[i + 3] = hgt[y * N + x] * 255;
    }
    const mk = (data, n) => {
      const t = new B.RawTexture(data, N, N, B.Engine.TEXTUREFORMAT_RGBA, scene, true, false, B.Texture.TRILINEAR_SAMPLINGMODE);
      t.name = n; t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = 8; return t;
    };
    return { diffuse: mk(col, name + 'D'), bump: mk(nrm, name + 'N') };
  }

  // Build a material from baked maps. pom: parallax occlusion scale (0 = normal map only).
  function material(name, maps, o = {}) {
    const m = new B.StandardMaterial(name, scene);
    m.diffuseTexture = maps.diffuse; m.bumpTexture = maps.bump;
    m.bumpTexture.level = o.bumpLevel || 1;
    m.specularColor = new C3(o.spec || 0.05, o.spec || 0.05, o.spec || 0.05); m.specularPower = o.power || 24;
    if (o.pom) { m.useParallax = true; m.useParallaxOcclusion = true; m.parallaxScaleBias = o.pom; }
    if (o.tint) m.diffuseColor = C3.FromHexString(o.tint);
    if (o.uv) { for (const t of [m.diffuseTexture, m.bumpTexture]) { t.uScale = o.uv[0]; t.vScale = o.uv[1]; } }
    m.backFaceCulling = !!o.cull;
    return m;
  }

  // ---- surfaces ----
  const asphalt = bake('asphalt', 512, (u, v, px, py) => {
    const n = fbm(u * 24, v * 24, 24, 4, 1), s = hash(px, py, 7), big = fbm(u * 3, v * 3, 3, 2, 9);
    let b = 0.25 + 0.07 * n + 0.04 * big;
    if (s > 0.965) b += 0.13; else if (s < 0.03) b -= 0.07;
    return [b, b, b * 1.04, 0.35 + 0.45 * n + (s > 0.95 ? 0.2 : 0) - (s < 0.04 ? 0.2 : 0)];
  }, 2.2);
  const concrete = bake('concrete', 256, (u, v, px, py) => {
    const n = fbm(u * 16, v * 16, 16, 4, 3), s = hash(px, py, 4);
    const joint = (u < 0.012 || u > 0.988) ? 1 : 0;
    const b = 0.68 + 0.08 * n - joint * 0.25 + (s > 0.98 ? -0.08 : 0);
    return [b, b * 0.99, b * 0.95, joint ? 0.1 : 0.55 + 0.3 * n];
  }, 3);
  const grass = bake('grass', 512, (u, v, px, py) => {
    const n = fbm(u * 16, v * 16, 16, 5, 11), blade = vnoise(u * 256, v * 96, 256, 5), patch = fbm(u * 4, v * 4, 4, 3, 21);
    const g = 0.42 + 0.22 * n + 0.12 * blade - 0.1 * patch;
    const dry = clamp(patch * 1.6 - 0.6);
    return [0.24 + 0.2 * dry + 0.05 * blade, g, 0.16 + 0.04 * blade, 0.3 + 0.5 * blade * n];
  }, 4);
  // red-brown face brick, 4 bricks across and 8 courses per tile (tile = 1.6 m)
  const brick = bake('brick', 512, (u, v) => {
    const rows = 8, cols = 4, ry = v * rows, row = Math.floor(ry), fy = ry - row;
    const bx = u * cols + (row % 2 ? 0.5 : 0), col = Math.floor(bx), fx = bx - col;
    const m = 0.045 * cols, my = 0.09;
    const mortar = fx < m / 2 || fx > 1 - m / 2 || fy < my / 2 || fy > 1 - my / 2;
    const id = hash(((col % cols) + cols) % cols, row, 31), n = fbm(u * 32, v * 32, 32, 3, 5);
    if (mortar) { const b = 0.62 + 0.08 * n; return [b, b * 0.97, b * 0.9, 0.08]; }
    const edge = Math.min(fx, 1 - fx, fy * 2, (1 - fy) * 2) * 6;
    const r = 0.52 + 0.18 * id + 0.06 * n, g = 0.25 + 0.08 * id + 0.04 * n, b = 0.18 + 0.05 * id;
    return [r, g, b, clamp(0.55 + 0.35 * clamp(edge) + 0.12 * n)];
  }, 6);
  // painted weatherboard cladding, 8 boards per tile (sawtooth height gives the overlap)
  const weather = bake('weather', 256, (u, v) => {
    const boards = 8, f = v * boards - Math.floor(v * boards), n = fbm(u * 8, v * 64, 8, 3, 13);
    const b = 0.88 - 0.18 * (1 - f) * 0.4 + 0.04 * n;
    return [b, b * 0.97, b * 0.88, clamp(f * 0.9 + 0.05 * n)];
  }, 5);
  // terracotta roof tiles: rows of curved tiles
  function tiles(name, base) {
    return bake(name, 512, (u, v) => {
      const rows = 10, cols = 8, ry = v * rows, row = Math.floor(ry), fy = ry - row;
      const tx = u * cols + (row % 2 ? 0.5 : 0), fx = tx - Math.floor(tx), id = hash(Math.floor(tx) % cols, row, 77);
      const curve = Math.sin(Math.PI * fx), n = fbm(u * 32, v * 32, 32, 3, 17);
      const shade = 0.75 + 0.25 * curve - 0.25 * (1 - fy) * 0.5;
      const k = (0.85 + 0.2 * id + 0.06 * n) * shade;
      return [base[0] * k, base[1] * k, base[2] * k, clamp(0.25 + 0.55 * curve * (0.4 + 0.6 * fy))];
    }, 6);
  }
  const terracotta = tiles('terra', [0.66, 0.30, 0.20]), slate = tiles('slate', [0.36, 0.38, 0.42]);
  const bark = bake('bark', 256, (u, v) => {
    const n = fbm(u * 8, v * 2, 8, 4, 41), s = fbm(u * 24, v * 6, 24, 3, 43);
    const b = 0.55 + 0.2 * n;
    return [b, b * 0.92, b * 0.82, clamp(0.3 + 0.6 * s)];
  }, 5);
  const leaves = bake('leaves', 256, (u, v, px, py) => {
    const n = fbm(u * 12, v * 12, 12, 4, 51), s = hash(px, py, 52), cell = vnoise(u * 48, v * 48, 48, 53);
    const g = 0.32 + 0.22 * n + 0.08 * cell;
    return [0.16 + 0.1 * n, g, 0.12 + 0.05 * s, clamp(cell * 0.8 + 0.2 * n)];
  }, 5);
  // interior trims
  const plastic = bake('plastic', 256, (u, v) => { const n = vnoise(u * 128, v * 128, 128, 61); return [0.24, 0.245, 0.26, 0.5 + 0.5 * n]; }, 1.2);
  const fabric = bake('fabric', 256, (u, v) => {
    const w = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 64) * Math.sin(v * Math.PI * 2 * 64), n = fbm(u * 8, v * 8, 8, 3, 71);
    const b = 0.34 + 0.06 * w + 0.04 * n; return [b, b, b * 1.06, w];
  }, 2);
  const headliner = bake('headliner', 128, (u, v) => { const n = fbm(u * 16, v * 16, 16, 3, 81); const b = 0.72 + 0.05 * n; return [b, b * 0.98, b * 0.94, n]; }, 1.5);
  const leather = bake('leather', 256, (u, v) => { const n = fbm(u * 40, v * 40, 40, 3, 91), c = vnoise(u * 90, v * 90, 90, 92); return [0.12 + 0.04 * n, 0.12 + 0.04 * n, 0.13 + 0.04 * n, clamp(0.4 + 0.4 * c)]; }, 2);
  const rubber = bake('rubber', 128, (u, v) => { const tread = Math.sin(u * Math.PI * 2 * 24) > 0.3 ? 1 : 0; return [0.08, 0.08, 0.09, 0.3 + 0.5 * tread]; }, 3);

  return {
    road: material('road', asphalt, { pom: 0.018, spec: 0.08, power: 16 }),
    concrete: material('concrete', concrete, { pom: 0.02 }),
    grass: material('grass', grass, { spec: 0.02, bumpLevel: 1.3 }),
    brick: material('brick', brick, { pom: 0.05 }),
    weather: material('weather', weather, { pom: 0.035, spec: 0.12 }),
    terracotta: material('terra', terracotta, { pom: 0.06, spec: 0.12, uv: [3, 3] }),
    slate: material('slate', slate, { pom: 0.06, spec: 0.15, uv: [3, 3] }),
    bark: material('bark', bark, { pom: 0.04, uv: [1, 3] }),
    leaves: material('leaves', leaves, { spec: 0.03, bumpLevel: 1.4, uv: [2, 2] }),
    plastic: material('plastic', plastic, { spec: 0.12, power: 20, uv: [3, 3] }),
    fabric: material('fabric', fabric, { uv: [3, 3] }),
    headliner: material('headliner', headliner, { uv: [2, 2] }),
    leather: material('leather', leather, { spec: 0.2, power: 30, uv: [4, 1] }),
    rubber: material('rubber', rubber, { spec: 0.05, uv: [1, 1] }),
  };
})();
