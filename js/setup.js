// Engine, scene, lights, sky and shared helpers. Every script in js/ shares this global scope.
'use strict';
const $ = s => document.querySelector(s);
if (!window.BABYLON) {
  $('#load').textContent = 'The 3D engine could not load. Check your connection and reload.';
  throw new Error('Babylon.js missing');
}
const B = BABYLON, V3 = B.Vector3, C3 = B.Color3;
const cv = $('#c');
const engine = new B.Engine(cv, false, { stencil: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
const scene = new B.Scene(engine);
scene.useRightHandedSystem = true;           // x east, y up, -z north
scene.clearColor = new B.Color4(0.5, 0.65, 0.8, 1);
// light haze: distant hills fade, a sign or car 400 m away stays clear
scene.fogMode = B.Scene.FOGMODE_EXP2; scene.fogDensity = 0.00095; scene.fogColor = new C3(0.76, 0.85, 0.93);
scene.ambientColor = new C3(0, 0, 0);
scene.skipPointerMovePicking = true; scene.autoClear = true;

// World layout constants (metres). Roundabout centre is (CX, 0).
const CX = -130, HW = 3.7, F = 9, J = HW + F, RO = 16.5, RI = 7.6, RR = 11.5;
// roundabout approaches flare from HW at FL1 from the centre to HW + FLW where they meet the ring
const FL1 = RO + 9, FL0 = RO - 1.2, FLW = 2.6;
const ARMS = [[1, 0], [0, -1], [-1, 0], [0, 1]];

// Sun: mid-morning, east and a little north, as in Sydney. Cascaded shadow maps keep nearby shadows
// sharp and still reach well down the road.
const sun = new B.DirectionalLight('sun', new V3(-0.7, -0.62, 0.3).normalize(), scene);
sun.intensity = 4.2; sun.diffuse = new C3(1, 0.93, 0.82); sun.specular = new C3(1, 0.95, 0.86);
sun.position = new V3(80, 80, -40);
const shadows = new B.CascadedShadowGenerator(2048, sun);
shadows.numCascades = 4; shadows.lambda = 0.86; shadows.shadowMaxZ = 240; shadows.stabilizeCascades = true;
shadows.cascadeBlendPercentage = 0.08; shadows.depthClamp = true;
shadows.usePercentageCloserFiltering = true; shadows.filteringQuality = B.ShadowGenerator.QUALITY_MEDIUM;
shadows.bias = 0.006; shadows.normalBias = 0.012; shadows.darkness = 0;
const castShadow = m => { shadows.addShadowCaster(m, false); };

// Sky. One colour model drives both the visible dome (GPU, with clouds) and the light and reflections
// that every PBR material receives (a small cube map worked out here on the CPU, then prefiltered).
const SKYC = { zenith: [0.10, 0.24, 0.55], mid: [0.27, 0.48, 0.80], horizon: [0.72, 0.84, 0.95], ground: [0.20, 0.21, 0.15] };
const SUNDIR = sun.direction.scale(-1);
{
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const N = 64, faces = [];
  const dirs = [(u, v) => [1, -v, -u], (u, v) => [-1, -v, u], (u, v) => [u, 1, v], (u, v) => [u, -1, -v], (u, v) => [u, -v, 1], (u, v) => [-u, -v, -1]];
  const sky = (x, y, z) => {
    let c = y > 0 ? mix(mix(SKYC.horizon, SKYC.mid, ss(0, 0.28, y)), SKYC.zenith, ss(0.2, 0.9, y)) : mix(SKYC.horizon, SKYC.ground, ss(0, 0.06, -y));
    if (y > 0) {
      const d = x * SUNDIR.x + y * SUNDIR.y + z * SUNDIR.z, g = Math.pow(Math.max(d, 0), 24) * 1.2 + Math.pow(Math.max(d, 0), 5) * 0.25;
      c = [c[0] + g, c[1] + g * 0.9, c[2] + g * 0.72];
      const a = Math.atan2(z, x), cl = Math.sin(a * 5 + 1) * Math.sin(a * 11 + y * 17) * Math.sin(y * 13 + a * 3);
      c = mix(c, [1.05, 1.05, 1.06], 0.55 * ss(0.05, 0.4, cl) * ss(0.04, 0.2, y));      // broken cloud
      const trees = 0.07 + 0.05 * Math.abs(Math.sin(a * 9) * Math.sin(a * 23 + 1));     // suburb skyline, gives car paint something to reflect
      if (y < trees) c = mix([0.10, 0.13, 0.08], c, ss(trees - 0.02, trees, y));
    }
    return c;
  };
  for (const f of dirs) {
    const a = new Float32Array(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const d = f((i + 0.5) / N * 2 - 1, (j + 0.5) / N * 2 - 1), l = Math.hypot(...d), c = sky(d[0] / l, d[1] / l, d[2] / l), k = (j * N + i) * 4;
      a[k] = c[0]; a[k + 1] = c[1]; a[k + 2] = c[2]; a[k + 3] = 1;
    }
    faces.push(a);
  }
  const env = new B.RawCubeTexture(scene, faces, N, B.Engine.TEXTUREFORMAT_RGBA, B.Engine.TEXTURETYPE_FLOAT, true, false, B.Texture.TRILINEAR_SAMPLINGMODE);
  env.name = 'env'; env.gammaSpace = false; env.coordinatesMode = B.Texture.CUBIC_MODE;
  // irradiance for diffuse light, projected from the same six faces
  env.sphericalPolynomial = B.CubeMapToSphericalPolynomialTools.ConvertCubeMapToSphericalPolynomial({
    size: N, right: faces[0], left: faces[1], up: faces[2], down: faces[3], front: faces[4], back: faces[5],
    format: B.Engine.TEXTUREFORMAT_RGBA, type: B.Engine.TEXTURETYPE_FLOAT, gammaSpace: false });
  env.lodGenerationScale = 0.8;
  scene.environmentTexture = env; scene.environmentIntensity = 1.25;

  B.Effect.ShadersStore.skyVertexShader = 'precision highp float;attribute vec3 position;uniform mat4 worldViewProjection;varying vec3 d;void main(){d=position;vec4 p=worldViewProjection*vec4(position,1.);gl_Position=p.xyww;}';
  B.Effect.ShadersStore.skyFragmentShader = `precision highp float;varying vec3 d;uniform vec3 sunDir,zen,mid,hor;uniform float time;
  float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
  void main(){vec3 v=normalize(d);float y=max(v.y,0.);
    vec3 c=mix(mix(hor,mid,smoothstep(0.,.28,y)),zen,smoothstep(.2,.9,y));
    float s=max(dot(v,sunDir),0.);
    c+=vec3(1.,.9,.72)*(pow(s,24.)*.5+pow(s,5.)*.12+pow(s,350.)*3.);
    c+=vec3(1.,.95,.85)*smoothstep(.99985,.99992,s)*60.;
    if(v.y>0.015){
      vec2 p=v.xz/(v.y+.12)*1.15+time*.004;
      float q=fb(p),m=smoothstep(.5,.78,q+.06*fb(p*4.));
      float lit=clamp(.5+(q-fb(p+sunDir.xz*.18))*2.6,0.,1.);
      vec3 cl=mix(vec3(.60,.67,.76),vec3(1.35,1.32,1.27),lit)+vec3(1.,.9,.7)*pow(s,8.)*.5*(1.-m);
      float w=fb(vec2(p.x*.35,p.y*1.6)+7.);                         // high cirrus streaks
      c=mix(c,vec3(1.05),smoothstep(.5,.9,w)*.28*smoothstep(.05,.35,v.y));
      c=mix(c,cl,m*.92*smoothstep(.02,.16,v.y));
    }
    gl_FragColor=vec4(c,1.);}`;
  const m = new B.ShaderMaterial('skyM', scene, 'sky', { attributes: ['position'], uniforms: ['worldViewProjection', 'sunDir', 'zen', 'mid', 'hor', 'time'] });
  m.setVector3('sunDir', SUNDIR); m.setVector3('zen', V3.FromArray(SKYC.zenith)); m.setVector3('mid', V3.FromArray(SKYC.mid)); m.setVector3('hor', V3.FromArray(SKYC.horizon)); m.setFloat('time', 0);
  m.backFaceCulling = false; m.disableDepthWrite = true;
  const dome = B.MeshBuilder.CreateSphere('sky', { diameter: 1400, segments: 16 }, scene);
  dome.material = m; dome.infiniteDistance = true; dome.isPickable = false; dome.alwaysSelectAsActiveMesh = true;
  let t = 0; scene.onBeforeRenderObservable.add(() => { t += Math.min(0.05, engine.getDeltaTime() / 1000); m.setFloat('time', t); });
}

// Plain PBR material (cached by colour). rough 0..1, metal 0..1, coat adds a clear lacquer layer.
// The older spec/power options still work and are turned into roughness.
const matCache = {};
function M(hex, opts = {}) {
  const k = hex + JSON.stringify(opts);
  if (matCache[k]) return matCache[k];
  const m = new B.PBRMaterial('m' + hex, scene), c = C3.FromHexString(hex).toLinearSpace();
  m.albedoColor = c; m.metallic = opts.metal || 0;
  m.roughness = opts.rough !== undefined ? opts.rough : Math.max(0.06, Math.min(0.85, 0.85 - (opts.spec || 0.04) * 0.8));
  if (opts.unlit) { m.unlit = true; }
  if (opts.glow) { m.emissiveColor = c; m.emissiveIntensity = opts.glow; }
  if (opts.coat) { m.clearCoat.isEnabled = true; m.clearCoat.intensity = opts.coat; m.clearCoat.roughness = 0.05; }
  if (opts.alpha !== undefined) { m.alpha = opts.alpha; }
  m.backFaceCulling = !!opts.cull;
  return matCache[k] = m;
}

// Custom mesh from raw arrays (flat-shaded when vertices are not shared).
function meshFrom(name, pos, idx, uv, normals) {
  const vd = new B.VertexData();
  vd.positions = pos; vd.indices = idx;
  if (uv) vd.uvs = uv;
  if (normals) vd.normals = normals; else { const n = []; B.VertexData.ComputeNormals(pos, idx, n); vd.normals = n; }
  const m = new B.Mesh(name, scene); vd.applyToMesh(m); return m;
}
