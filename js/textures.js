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
  function vnoise(x, y, per, s, perY = per) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const x0 = ((xi % per) + per) % per, x1 = (x0 + 1) % per, y0 = ((yi % perY) + perY) % perY, y1 = (y0 + 1) % perY;
    const a = hash(x0, y0, s), b = hash(x1, y0, s), c = hash(x0, y1, s), d = hash(x1, y1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, per, oct, s, perY = per) {
    let t = 0, amp = 0.5, f = 1;
    for (let i = 0; i < oct; i++) { t += amp * vnoise(x * f, y * f, per * f, s + i, perY * f); amp *= 0.5; f *= 2; }
    return t;
  }
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

  // ridged cell pattern: distance to the nearest cell border, tileable (cracks, stones, leaf litter)
  function cells(x, y, per, s) {
    const xi = Math.floor(x), yi = Math.floor(y), w = a => ((a % per) + per) % per; let d1 = 9, d2 = 9, id = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const cx = w(xi + i), cy = w(yi + j), dx = xi + i + hash(cx, cy, s) - x, dy = yi + j + hash(cx, cy, s + 1) - y, d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; id = hash(cx, cy, s + 2); } else if (d < d2) d2 = d;
    }
    return [Math.sqrt(d1), Math.sqrt(d2) - Math.sqrt(d1), id];
  }

  const mk = (data, N, n) => {
    const t = new B.RawTexture(data, N, N, B.Engine.TEXTUREFORMAT_RGBA, scene, true, false, B.Texture.TRILINEAR_SAMPLINGMODE);
    t.name = n; t.wrapU = t.wrapV = B.Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = 8; return t;
  };
  // fn(u, v, px, py) -> [r, g, b, height, roughness, metal] in 0..1. Bakes the PBR map set:
  // base colour, normal (height in alpha for parallax), and occlusion/roughness/metal packed in one map.
  function bake(name, N, fn, strength, opts = {}) {
    strength *= N / 512 > 1 ? N / 512 : 1;
    const col = new Uint8Array(N * N * 4), hgt = new Float32Array(N * N), orm = new Uint8Array(N * N * 4), nrm = new Uint8Array(N * N * 4), w = N - 1;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const o = fn(x / N, y / N, x, y), i = y * N + x, k = i * 4;
      col[k] = clamp(o[0]) * 255; col[k + 1] = clamp(o[1]) * 255; col[k + 2] = clamp(o[2]) * 255; col[k + 3] = 255;
      hgt[i] = clamp(o[3]); orm[k + 1] = clamp(o[4] === undefined ? opts.rough || 0.85 : o[4]) * 255; orm[k + 2] = clamp(o[5] || 0) * 255; orm[k + 3] = 255;
    }
    const R = opts.aoR || 3;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const h = (xx, yy) => hgt[(yy & w) * N + (xx & w)], c = hgt[y * N + x], k = (y * N + x) * 4;
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength, dy = (h(x, y + 1) - h(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1);
      nrm[k] = (-dx / l * 0.5 + 0.5) * 255; nrm[k + 1] = (dy / l * 0.5 + 0.5) * 255; nrm[k + 2] = (1 / l * 0.5 + 0.5) * 255; nrm[k + 3] = c * 255;
      // cavity occlusion: how far this texel sits below its surroundings
      const m = (h(x + R, y) + h(x - R, y) + h(x, y + R) + h(x, y - R)) / 4;
      orm[k] = clamp(1 - Math.max(0, m - c) * (opts.ao || 1.6)) * 255;
    }
    const o = mk(orm, N, name + 'ORM'); o.gammaSpace = false; const n = mk(nrm, N, name + 'N'); n.gammaSpace = false;
    return { diffuse: mk(col, N, name + 'D'), bump: n, orm: o };
  }

  // ---- shader add-ons ----
  // Macro: breaks up tiling with world-space noise, and draws tar-sealed cracks and patches on roads.
  const NOISE = `float mh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float mn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mh(i),mh(i+vec2(1.,0.)),f.x),mix(mh(i+vec2(0.,1.)),mh(i+vec2(1.,1.)),f.x),f.y);}`;
  const MACRO = {
    road: `{vec2 q=vPositionW.xz;float a=mn(q*.13)*.6+mn(q*.9)*.4;surfaceAlbedo*=.80+.42*a;
      float fade=clamp(1.-length(vPositionW-vEyePosition.xyz)/120.,0.,1.);
      vec2 w=q+vec2(mn(q*1.7),mn(q*1.7+9.))*1.1;float r=abs(mn(w*.33+3.)-.5);
      float crack=(1.-smoothstep(.004,.013,r))*smoothstep(.58,.68,mn(q*.045+5.));
      surfaceAlbedo=mix(surfaceAlbedo,vec3(.012),crack*.8*fade);
      vec2 c=floor(q/vec2(3.7,5.2)),f=fract(q/vec2(3.7,5.2));float on=step(.955,mh(c+2.));
      vec2 e=smoothstep(vec2(.08),vec2(.09),f)*smoothstep(vec2(.08),vec2(.09),1.-f);surfaceAlbedo*=1.-.34*on*e.x*e.y;}`,
    grass: `{vec2 q=vPositionW.xz;float a=mn(q*.035),b=mn(q*.21+4.),d=mn(q*1.3+8.);
      surfaceAlbedo*=.72+.5*(a*.5+b*.3+d*.2);
      surfaceAlbedo=mix(surfaceAlbedo,vec3(dot(surfaceAlbedo,vec3(.4,.5,.1)))*vec3(1.75,1.35,.62),smoothstep(.42,.8,a*.55+b*.45)*.6);}`,
    leaf: `{float f=clamp((length(vPositionW-vEyePosition.xyz)-14.)/70.,0.,1.);float q=mn(vPositionW.xy*5.5+vPositionW.zx*3.7)*.7+mn(vPositionW.zy*13.)*.3;
      if(q<.44*f)discard;surfaceAlbedo*=1.+.35*f*(q-.3);}`,
    soft: `{vec2 q=vPositionW.xz+vPositionW.y*.7;surfaceAlbedo*=.80+.36*(mn(q*.4)*.6+mn(q*2.3)*.4);}`,
    paint: `{vec2 q=vPositionW.xz;float w=mn(q*22.)*.55+mn(q*61.)*.45;float big=mn(q*.8);
      surfaceAlbedo=mix(surfaceAlbedo,vec3(.055),smoothstep(.60,.86,w+.22*big-.06)*.85);}`,
  };
  class SurfacePlugin extends B.MaterialPluginBase {
    constructor(m, macro, sway) { super(m, 'Surface', 200, { SURFACEPLUGIN: false }); this.macro = macro; this.sway = sway; this._enable(true); }
    prepareDefines(d) { d.SURFACEPLUGIN = true; }
    getClassName() { return 'SurfacePlugin' + (this.macro || '') + (this.sway || ''); }
    getUniforms() { return { ubo: [{ name: 'swayTime', size: 1, type: 'float' }], vertex: '#ifdef SURFACEPLUGIN\nuniform float swayTime;\n#endif' }; }
    bindForSubMesh(ubo) { ubo.updateFloat('swayTime', performance.now() / 1000 % 10000); }
    getCustomCode(type) {
      if (type === 'fragment' && this.macro) return { CUSTOM_FRAGMENT_DEFINITIONS: NOISE, CUSTOM_FRAGMENT_UPDATE_ALBEDO: MACRO[this.macro] };
      // wind: leaves and grass move more the higher they sit above their base
      if (type === 'vertex' && this.sway) return { CUSTOM_VERTEX_UPDATE_WORLDPOS: `{float k=${this.sway.toFixed(3)}*max(positionUpdated.y,0.);float ph=worldPos.x*.35+worldPos.z*.27;
        worldPos.x+=k*(sin(swayTime*1.3+ph)+.4*sin(swayTime*3.1+ph*3.+positionUpdated.x*2.));worldPos.z+=k*.6*cos(swayTime*1.1+ph*1.3);}` };
      return null;
    }
  }

  // Build a PBR material from baked maps. pom: parallax occlusion scale (0 = normal map only).
  const pomMats = [];
  const recipes = new Map();
  // a copy of a baked material with some options changed (textures are shared)
  const variant = (base, name, o) => { const [maps, was] = recipes.get(base); return material(name, maps, { ...was, ...o }); };
  function material(name, maps, o = {}) {
    const m = new B.PBRMaterial(name, scene); recipes.set(m, [maps, o]);
    m.albedoTexture = maps.diffuse; m.bumpTexture = maps.bump; m.metallicTexture = maps.orm; m.metallic = 1; m.roughness = 1;
    m.useRoughnessFromMetallicTextureGreen = true; m.useRoughnessFromMetallicTextureAlpha = false; m.useMetallnessFromMetallicTextureBlue = true; m.useAmbientOcclusionFromMetallicTextureRed = true;
    m.bumpTexture.level = o.bumpLevel || 1;
    if (o.pom) { m.useParallax = true; m.useParallaxOcclusion = true; m.parallaxScaleBias = o.pom; pomMats.push(m); }
    if (o.tint) m.albedoColor = C3.FromHexString(o.tint).toLinearSpace();
    if (o.uv) { for (const t of [m.albedoTexture, m.bumpTexture, m.metallicTexture]) { t.uScale = o.uv[0]; t.vScale = o.uv[1]; } }
    if (o.coat) { m.clearCoat.isEnabled = true; m.clearCoat.intensity = o.coat; m.clearCoat.roughness = 0.25; }
    m.backFaceCulling = !!o.cull; m.enableSpecularAntiAliasing = true;
    if (o.macro) new SurfacePlugin(m, o.macro);
    if (o.z) m.zOffset = o.z;
    if (o.cast) m.metadata = { cast: true };
    return m;
  }
  // cut-out artwork: sign faces, leaves
  function cutout(name, tex, rough, cut = 0.4) {
    const m = new B.PBRMaterial(name, scene); m.albedoTexture = tex; m.metallic = 0; m.roughness = rough;
    tex.hasAlpha = true; m.useAlphaFromAlbedoTexture = true; m.transparencyMode = B.PBRMaterial.PBRMATERIAL_ALPHATEST; m.alphaCutOff = cut; return m;
  }
  // retroreflective sign face: slightly self-lit so it reads in shade
  function sheet(name, tex) { const m = cutout(name, tex, 0.42, 0.5); m.emissiveTexture = tex; m.emissiveColor = new C3(0.16, 0.16, 0.16); m.backFaceCulling = false; return m; }
  const backs = new Map();
  function signBack(tex) {
    if (!backs.has(tex)) { const m = cutout('signBackM', tex, 0.45, 0.5); m.albedoColor = new C3(0, 0, 0); m.emissiveColor = new C3(0.16, 0.17, 0.18); m.backFaceCulling = true; backs.set(tex, m); }
    return backs.get(tex);
  }
  function decal(name, tex) {
    const m = new B.PBRMaterial(name, scene); m.albedoTexture = tex; tex.hasAlpha = true; m.useAlphaFromAlbedoTexture = true; m.metallic = 0; m.roughness = 0.7;
    m.transparencyMode = B.PBRMaterial.PBRMATERIAL_ALPHABLEND; m.zOffset = -3; m.backFaceCulling = false; new SurfacePlugin(m, 'paint'); return m;
  }

  // ---- surfaces ----
  const asphalt = bake('asphalt', 1024, (u, v, px, py) => {
    const c = cells(u * 110, v * 110, 110, 7), stone = clamp(1 - c[0] * 1.5), n = fbm(u * 12, v * 12, 12, 3, 1);
    const pale = c[2] > 0.8 ? 0.16 * stone : 0, b = 0.25 + 0.07 * n + 0.10 * stone * c[2] + pale;
    return [b * 1.01, b, b * 0.985, 0.2 + 0.6 * stone + 0.2 * n, 0.93 - 0.16 * stone - 0.06 * n];
  }, 1.6);
  const concrete = bake('concrete', 512, (u, v, px, py) => {
    const n = fbm(u * 8, v * 8, 8, 5, 3), s = hash(px, py, 4), pit = cells(u * 40, v * 40, 40, 15);
    const joint = (u < 0.008 || u > 0.992) || (v < 0.008 || v > 0.992) ? 1 : 0, hole = pit[2] > 0.86 && pit[0] < 0.16 ? 1 : 0;
    const b = 0.60 + 0.16 * n - joint * 0.28 - hole * 0.14 + (s - 0.5) * 0.05;
    return [b, b * 0.985, b * 0.94, joint ? 0.05 : 0.6 + 0.25 * n + (s - 0.5) * 0.1 - hole * 0.35, 0.88];
  }, 2.6);
  const grass = bake('grass', 1024, (u, v) => {
    const n = fbm(u * 10, v * 10, 10, 4, 11), wx = u + 0.004 * Math.sin(v * 62.83 * 3 + n * 9), wy = v + 0.004 * Math.sin(u * 62.83 * 4 + n * 7), c1 = cells(wx * 130, wy * 130, 130, 5), blade = clamp(0.55 * vnoise(wx * 260, wy * 210, 260, 6, 210) + 0.5 * c1[1] + 0.25 * c1[2]), tuft = cells(u * 34, v * 34, 34, 23);
    const k = 0.55 + 0.45 * blade, dry = clamp(fbm(u * 5, v * 5, 5, 3, 21) * 2 - 0.85);
    return [(0.36 + 0.20 * dry + 0.10 * n) * k, (0.44 + 0.07 * dry + 0.10 * n) * k, (0.19 + 0.07 * dry) * k, clamp(0.2 + 0.5 * blade + 0.35 * (1 - tuft[0])), 0.95];
  }, 2.6, { ao: 2 });
  // face brick, 4 bricks across and 8 courses per tile (tile = 1.6 m). Pale enough to take a tint.
  const brick = bake('brick', 1024, (u, v, px, py) => {
    const rows = 16, cols = 7, ry = v * rows, row = Math.floor(ry), fy = ry - row;
    const bx = u * cols + (row % 2 ? 0.5 : 0), col = Math.floor(bx), fx = bx - col, wob = (vnoise(u * 90, v * 90, 90, 6) - 0.5) * 0.05;
    const ex = Math.min(fx, 1 - fx) * 230, ey = Math.min(fy, 1 - fy) * 100, e = Math.min(ex, ey) + wob * 60;   // mm from the brick edge
    const id = hash(((col % cols) + cols) % cols, row, 31), id2 = hash(((col % cols) + cols) % cols, row, 32), n = fbm(u * 60, v * 60, 60, 3, 5), g = hash(px, py, 8);
    if (e < 5) { const b = 0.58 + 0.10 * n + 0.06 * g; return [b, b * 0.96, b * 0.88, 0.12 + 0.1 * n, 0.95]; }
    const k = 0.72 + 0.34 * id + 0.18 * (n - 0.5) + 0.07 * (g - 0.5), burnt = id2 > 0.86 ? 0.68 : 1;
    return [0.60 * k * burnt, 0.31 * k * burnt + 0.03 * id2, 0.22 * k * burnt + 0.02 * id2, clamp(0.55 + 0.25 * clamp((e - 5) / 6) + 0.15 * n + 0.05 * g), 0.84];
  }, 3, { aoR: 6 });
  // the same bond in blond brick
  const blond = bake('blond', 512, (u, v, px, py) => {
    const rows = 16, cols = 7, ry = v * rows, row = Math.floor(ry), fy = ry - row, bx = u * cols + (row % 2 ? 0.5 : 0), col = Math.floor(bx), fx = bx - col;
    const e = Math.min(Math.min(fx, 1 - fx) * 230, Math.min(fy, 1 - fy) * 100), id = hash(((col % cols) + cols) % cols, row, 61), n = fbm(u * 60, v * 60, 60, 3, 5), g = hash(px, py, 8);
    if (e < 5) { const b = 0.66 + 0.08 * n; return [b, b * 0.97, b * 0.9, 0.12, 0.95]; }
    const k = 0.84 + 0.2 * id + 0.14 * (n - 0.5) + 0.06 * (g - 0.5); return [0.72 * k, 0.58 * k, 0.41 * k, clamp(0.55 + 0.25 * clamp((e - 5) / 6) + 0.15 * n), 0.85];
  }, 2.4, { aoR: 4 });
  // painted weatherboard cladding, 8 boards per tile (sawtooth height gives the overlap)
  const weather = bake('weather', 512, (u, v) => {
    const f = v * 8 - Math.floor(v * 8), row = Math.floor(v * 8), n = fbm(u * 6, v * 90, 6, 3, 13, 90), but = Math.abs(((u + hash(row, 1, 2)) % 1) - 0.5) < 0.0022;
    const b = 0.90 - 0.30 * clamp(1 - f * 9) + 0.035 * n - (but ? 0.25 : 0);
    return [b, b * 0.985, b * 0.95, clamp((1 - f) * 0.75 + 0.15 + 0.04 * n) * (f < 0.06 ? 0.2 : 1), 0.5 + 0.1 * n];
  }, 4, { aoR: 5 });
  // cement render: a fine sponge finish that takes a tint
  const render = bake('render', 512, (u, v, px, py) => {
    const n = fbm(u * 50, v * 50, 50, 3, 33), m = fbm(u * 3, v * 3, 3, 3, 34), b = 0.86 + 0.06 * n + 0.05 * m; return [b, b * 0.99, b * 0.965, 0.3 + 0.6 * n, 0.88];
  }, 1.5);
  // roof tiles: rows of curved tiles with a hard shadow line at each lap
  function tiles(name, base, rough) {
    return bake(name, 512, (u, v) => {
      const rows = 8, cols = 8, ry = v * rows, row = Math.floor(ry), fy = ry - row;
      const tx = u * cols, fx = tx - Math.floor(tx), id = hash(Math.floor(tx) % cols, row, 77);
      const curve = 0.5 - 0.5 * Math.cos(Math.PI * 2 * fx), n = fbm(u * 32, v * 32, 32, 4, 17), lich = clamp(fbm(u * 14, v * 14, 14, 3, 19) * 4 - 2.5);
      const lap = fy < 0.07 ? 0.45 : 1, k = (0.78 + 0.3 * id + 0.25 * (n - 0.5)) * (0.8 + 0.2 * curve) * lap;
      return [base[0] * k + 0.10 * lich, base[1] * k + 0.11 * lich, base[2] * k + 0.07 * lich, clamp((0.2 + 0.5 * curve) * (1 - 0.35 * fy) + 0.2 * (1 - fy)) * (fy < 0.05 ? 0.3 : 1), rough + 0.1 * n];
    }, 4, { aoR: 5 });
  }
  const terracotta = tiles('terra', [0.68, 0.32, 0.21], 0.68), slate = tiles('slate', [0.36, 0.38, 0.42], 0.6);
  // Colorbond: corrugated steel sheet, for roofs and fences. Tinted per building.
  const steel = bake('steel', 256, (u, v) => {
    const w = 0.5 + 0.5 * Math.cos(u * Math.PI * 2 * 8), n = fbm(u * 6, v * 6, 6, 4, 27), screw = Math.abs(v - 0.5) < 0.008 && w > 0.9; const b = 0.84 + 0.07 * n - (screw ? 0.3 : 0);
    return [b, b, b, 0.15 + 0.7 * w, 0.42 + 0.14 * n];
  }, 3.4);
  // gum bark: smooth pale trunk with peeling strips
  const bark = bake('bark', 512, (u, v) => {
    const n = fbm(u * 8, v * 3, 8, 4, 41, 3), s = fbm(u * 26, v * 5, 26, 3, 43, 5), peel = clamp(fbm(u * 7, v * 2, 7, 3, 45, 2) * 6 - 2.8);
    const b = 0.62 + 0.22 * n - 0.10 * s;
    return [b * (1 - 0.35 * peel), b * (0.93 - 0.42 * peel), b * (0.82 - 0.46 * peel), clamp(0.35 + 0.35 * s + 0.35 * peel), 0.86];
  }, 3.5);
  const leaves = bake('leaves', 512, (u, v) => {
    const c = cells(u * 42, v * 42, 42, 51), n = fbm(u * 10, v * 10, 10, 4, 53), k = (0.45 + 0.6 * clamp(c[1] * 1.6)) * (0.75 + 0.5 * c[2]);
    return [(0.17 + 0.12 * n) * k, (0.33 + 0.14 * n) * k, 0.10 * k, clamp(c[1] * 0.9 + 0.2 * c[2]), 0.7];
  }, 4, { ao: 2.4 });
  // interior trims
  const plastic = bake('plastic', 256, (u, v) => { const c = cells(u * 60, v * 60, 60, 61); return [0.19, 0.192, 0.2, 0.3 + 0.6 * clamp(c[1] * 2), 0.62]; }, 0.9);
  const fabric = bake('fabric', 256, (u, v) => {
    const w = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 32) * Math.sin(v * Math.PI * 2 * 32), n = fbm(u * 8, v * 8, 8, 3, 71);
    const b = 0.22 + 0.07 * w + 0.05 * n; return [b, b, b * 1.06, w, 0.97];
  }, 2);
  const headliner = bake('headliner', 128, (u, v) => { const n = fbm(u * 32, v * 32, 32, 3, 81), b = 0.72 + 0.07 * n; return [b, b * 0.98, b * 0.94, n, 0.98]; }, 1.5);
  const leather = bake('leather', 256, (u, v) => { const c = cells(u * 48, v * 48, 48, 91), b = 0.13 + 0.03 * c[2]; return [b, b, b * 1.04, clamp(0.2 + c[1] * 1.8), 0.5 + 0.12 * c[2]]; }, 1.4);
  const rubber = bake('rubber', 128, (u, v) => { const tread = Math.sin(u * Math.PI * 2 * 24) > 0.3 ? 1 : 0; return [0.09, 0.09, 0.095, 0.3 + 0.5 * tread, 0.9]; }, 2);

  const flat = (name, hex, rough, macro, z) => { const m = new B.PBRMaterial(name, scene); m.albedoColor = C3.FromHexString(hex).toLinearSpace(); m.metallic = 0; m.roughness = rough; m.backFaceCulling = false; if (z) m.zOffset = z; if (macro) new SurfacePlugin(m, macro); return m; };
  return {
    road: material('road', asphalt, { pom: 0.006, uv: [3, 3], macro: 'road', z: -1 }),
    concrete: material('concrete', concrete, { macro: 'soft', z: -1 }),
    grass: material('grass', grass, { bumpLevel: 1.2, uv: [2, 2], macro: 'grass' }),
    brick: material('brick', brick, { pom: 0.012, cast: true }),
    blond: material('blond', blond, { pom: 0.012, cast: true }),
    weather: material('weather', weather, { pom: 0.02, cast: true }),
    render: material('render', render, { macro: 'soft', cast: true }),
    terracotta: material('terra', terracotta, { pom: 0.03, macro: 'soft', cast: true }),
    slate: material('slate', slate, { pom: 0.03, macro: 'soft', cast: true }),
    steel: material('steel', steel, { tint: '#d3d6d6', macro: 'soft', cast: true }),
    bark: material('bark', bark, {}),
    leaves: material('leaves', leaves, { bumpLevel: 1.4, uv: [2, 2] }),
    plastic: material('plastic', plastic, { uv: [3, 3] }),
    fabric: material('fabric', fabric, { uv: [3, 3] }),
    headliner: material('headliner', headliner, { uv: [2, 2] }),
    leather: material('leather', leather, { uv: [4, 1] }),
    rubber: material('rubber', rubber, { uv: [1, 1] }),
    paint: flat('paint', '#efefe8', 0.62, 'paint', -2), paintYellow: flat('paintY', '#f0b81a', 0.62, 'paint', -2),
    cutout, variant, sheet, signBack, decal, SurfacePlugin, pomMats, hash, fbm, vnoise, clamp,
  };
})();
