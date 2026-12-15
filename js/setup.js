// Engine, scene, lights, sky and shared helpers. Every script in js/ shares this global scope.
'use strict';
const $ = s => document.querySelector(s);
if (!window.BABYLON) {
  $('#load').textContent = 'The 3D engine could not load. Check your connection and reload.';
  throw new Error('Babylon.js missing');
}
const B = BABYLON, V3 = B.Vector3, C3 = B.Color3;
const cv = $('#c');
const engine = new B.Engine(cv, true, { stencil: false, preserveDrawingBuffer: false });
const scene = new B.Scene(engine);
scene.useRightHandedSystem = true;           // x east, y up, -z north
const SKY = new C3(0.66, 0.82, 0.94);
scene.clearColor = new B.Color4(SKY.r, SKY.g, SKY.b, 1);
scene.fogMode = B.Scene.FOGMODE_EXP2; scene.fogDensity = 0.0042; scene.fogColor = new C3(0.74, 0.84, 0.92);
scene.ambientColor = new C3(0.3, 0.3, 0.3);

// World layout constants (metres). Roundabout centre is (CX, 0).
const CX = -130, HW = 3.7, F = 9, J = HW + F, RO = 16.5, RI = 7.6, RR = 11.5;
// roundabout approaches flare from HW at FL1 from the centre to HW + FLW where they meet the ring
const FL1 = RO + 9, FL0 = RO - 1.2, FLW = 2.6;
const ARMS = [[1, 0], [0, -1], [-1, 0], [0, 1]];

// Lights: soft sky light plus a low-ish sun that casts shadows around the player.
const hemi = new B.HemisphericLight('sky', new V3(0.2, 1, 0.1), scene);
hemi.intensity = 0.62; hemi.groundColor = new C3(0.33, 0.36, 0.3); hemi.specular = new C3(0.1, 0.1, 0.1);
const sun = new B.DirectionalLight('sun', new V3(0.45, -0.8, -0.4).normalize(), scene);
sun.intensity = 1.05; sun.diffuse = new C3(1, 0.96, 0.88); sun.specular = new C3(0.9, 0.88, 0.8);
sun.position = new V3(-40, 80, 40);
sun.autoUpdateExtends = false; sun.autoCalcShadowZBounds = false;
sun.orthoLeft = -45; sun.orthoRight = 45; sun.orthoTop = 45; sun.orthoBottom = -45; sun.shadowMinZ = 1; sun.shadowMaxZ = 220;
const shadows = new B.ShadowGenerator(2048, sun);
shadows.usePercentageCloserFiltering = true; shadows.filteringQuality = B.ShadowGenerator.QUALITY_MEDIUM;
shadows.bias = 0.0008; shadows.normalBias = 0.02; shadows.darkness = 0.35;
const castShadow = m => { shadows.addShadowCaster(m, true); };

// Sky dome: vertical gradient painted on a canvas.
{
  const t = new B.DynamicTexture('skyT', { width: 8, height: 256 }, scene, false);
  const g = t.getContext(), gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#3d7fc4'); gr.addColorStop(0.42, '#8cc0ea'); gr.addColorStop(0.5, '#cfe4f2'); gr.addColorStop(1, '#cfe4f2');
  g.fillStyle = gr; g.fillRect(0, 0, 8, 256); t.update();
  const m = new B.StandardMaterial('skyM', scene);
  m.emissiveTexture = t; m.disableLighting = true; m.backFaceCulling = false; m.fogEnabled = false;
  const dome = B.MeshBuilder.CreateSphere('sky', { diameter: 1400, segments: 16, sideOrientation: B.Mesh.BACKSIDE }, scene);
  dome.material = m; dome.infiniteDistance = true; dome.isPickable = false;
}

// Plain material helper (cached by colour).
const matCache = {};
function M(hex, opts = {}) {
  const k = hex + JSON.stringify(opts);
  if (matCache[k]) return matCache[k];
  const m = new B.StandardMaterial('m' + hex, scene), c = C3.FromHexString(hex);
  m.diffuseColor = c; m.specularColor = new C3(opts.spec || 0.04, opts.spec || 0.04, opts.spec || 0.04);
  m.specularPower = opts.power || 32;
  if (opts.unlit) { m.disableLighting = true; m.emissiveColor = c; }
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
