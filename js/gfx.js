// Rendering: GTAO ambient occlusion, tone mapping, bloom, anti-aliasing, mirrors and quality levels.
'use strict';
const GFX = (() => {
  const cam = CARS.cam;
  // ---------- ground-truth ambient occlusion ----------
  // For each pixel the depth buffer is searched along a few screen directions for the highest horizon on
  // either side, and the arc of sky left between them is integrated with the cosine weighting from
  // Jimenez et al., "Practical Realtime Strategies for Accurate Indirect Occlusion" (2016).
  const LIB = `precision highp float;varying vec2 vUV;uniform sampler2D textureSampler,depthTex;uniform vec4 proj;uniform vec2 res,range;
  float viewZ(vec2 uv){return range.x+texture2D(depthTex,uv).r*(range.y-range.x);}
  vec3 viewPos(vec2 uv){float z=viewZ(uv);return vec3((uv*2.-1.)*proj.xy*z,z);}`;
  B.Effect.ShadersStore.gtaoFragmentShader = LIB + `
  uniform float radius,slices,steps;
  const float PI=3.14159265;
  void main(){
    vec3 P=viewPos(vUV);if(P.z>140.){gl_FragColor=vec4(1.,P.z,0.,1.);return;}
    vec2 px=1./res;
    // normal from depth, taking the nearer neighbour on each axis so edges stay clean
    vec3 l=viewPos(vUV-vec2(px.x,0.)),r=viewPos(vUV+vec2(px.x,0.)),d=viewPos(vUV-vec2(0.,px.y)),u=viewPos(vUV+vec2(0.,px.y));
    vec3 dx=abs(l.z-P.z)<abs(r.z-P.z)?P-l:r-P,dy=abs(d.z-P.z)<abs(u.z-P.z)?P-d:u-P;
    vec3 N=normalize(cross(dy,dx));vec3 V=normalize(-P);if(dot(N,V)<0.)N=-N;
    float R=min(radius,.12+P.z*.28);                       // smaller reach inside the cabin
    float rPix=clamp(R/(P.z*proj.y*2.)*res.y,3.,res.y*.22);
    vec2 g=floor(gl_FragCoord.xy);
    float n1=fract(52.9829189*fract(dot(g,vec2(.06711056,.00583715)))),n2=fract(.25*(mod(g.y-g.x,4.))+n1*.25);
    float vis=0.;
    for(float s=0.;s<8.;s++){if(s>=slices)break;
      float phi=PI*(s+n1)/slices;vec2 w=vec2(cos(phi),sin(phi));
      vec3 dir=vec3(w,0.),o=dir-dot(dir,V)*V,ax=normalize(cross(o,V)),pn=N-ax*dot(N,ax);
      float pl=length(pn)+1e-5,cn=clamp(dot(pn,V)/pl,-1.,1.),n=sign(dot(o,pn))*acos(cn);
      vec2 h=vec2(cos(n+PI*.5),cos(n-PI*.5));              // horizons start at the surface plane
      vec2 h0=h;
      for(float i=0.;i<12.;i++){if(i>=steps)break;
        float t=(i+n2)/steps;t*=t;vec2 off=w*(t*rPix+1.2)*px;
        vec3 a=viewPos(vUV+off)-P,b=viewPos(vUV-off)-P;float la=length(a),lb=length(b);
        float fa=clamp(1.-la*la/(R*R),0.,1.),fb=clamp(1.-lb*lb/(R*R),0.,1.);
        h.x=max(h.x,mix(h0.x,dot(a/la,V),fa));h.y=max(h.y,mix(h0.y,dot(b/lb,V),fb));
      }
      float h1=-acos(clamp(h.y,-1.,1.)),h2=acos(clamp(h.x,-1.,1.));
      h1=n+max(h1-n,-PI*.5);h2=n+min(h2-n,PI*.5);
      float sn=sin(n);
      vis+=pl*.25*((cn+2.*h1*sn-cos(2.*h1-n))+(cn+2.*h2*sn-cos(2.*h2-n)));
    }
    vis=clamp(vis/slices,0.,1.);
    gl_FragColor=vec4(mix(vis,1.,smoothstep(70.,140.,P.z)),P.z,0.,1.);
  }`;
  // depth-aware blur in one direction
  B.Effect.ShadersStore.gtaoBlurFragmentShader = `precision highp float;varying vec2 vUV;uniform sampler2D textureSampler;uniform vec2 dir;
  void main(){vec4 c=texture2D(textureSampler,vUV);float s=c.r,w=1.;
    for(float i=1.;i<4.;i++)for(float k=-1.;k<2.;k+=2.){vec4 t=texture2D(textureSampler,vUV+dir*i*k);float q=exp(-i*i*.10)*max(0.,1.-abs(t.g-c.g)/(.03*c.g+.004));s+=t.r*q;w+=q;}
    gl_FragColor=vec4(s/w,c.g,0.,1.);}`;
  // multiply into the image, with the coloured multi-bounce fit from the same paper, easing off in direct sun
  B.Effect.ShadersStore.gtaoApplyFragmentShader = `precision highp float;varying vec2 vUV;uniform sampler2D textureSampler,sceneTex;uniform float strength,debug;
  void main(){vec4 c=texture2D(sceneTex,vUV);float v=mix(1.,texture2D(textureSampler,vUV).r,strength);
    vec3 a=clamp(c.rgb/(1.2+max(c.r,max(c.g,c.b))),0.,1.);
    vec3 k=max(vec3(v),((v*(2.0404*a-.3324)+(-4.7951*a+.6417))*v+(2.7552*a+.6903))*v);
    float lum=dot(c.rgb,vec3(.2126,.7152,.0722));k=mix(k,vec3(1.),smoothstep(.55,2.2,lum)*.6);
    gl_FragColor=debug>.5?vec4(vec3(v*v),1.):vec4(c.rgb*k,c.a);}`;

  let ao = null, debug = 0, depth = null;
  const HF = B.Constants.TEXTURETYPE_HALF_FLOAT, BI = B.Texture.BILINEAR_SAMPLINGMODE;
  function buildAO(q) {
    depth = scene.enableDepthRenderer(cam, false, true, B.Texture.NEAREST_SAMPLINGMODE);
    const map = depth.getDepthMap(); map.renderListPredicate = m => !NO_DEPTH.has(m.name);
    const o = { size: q.aoScale, camera: cam, samplingMode: BI, engine, textureType: HF };
    // the first pass takes the lit scene as its input and writes occlusion; the last one joins them
    const p1 = new B.PostProcess('gtao', 'gtao', { uniforms: ['proj', 'res', 'range', 'radius', 'slices', 'steps'], samplers: ['depthTex'], ...o, size: 1 });
    const p2 = new B.PostProcess('gtaoBlurX', 'gtaoBlur', { uniforms: ['dir'], ...o }), p3 = new B.PostProcess('gtaoBlurY', 'gtaoBlur', { uniforms: ['dir'], ...o });
    const p4 = new B.PostProcess('gtaoApply', 'gtaoApply', { uniforms: ['strength', 'debug'], samplers: ['sceneTex'], ...o });
    p1.samples = q.msaa;
    p1.onApply = e => {
      const ty = Math.tan(cam.fov / 2), asp = engine.getAspectRatio(cam); e.setTexture('depthTex', map);
      e.setFloat4('proj', ty * asp, ty, 0, 0); e.setFloat2('res', p2.width, p2.height); e.setFloat2('range', cam.minZ, cam.maxZ);
      e.setFloat('radius', 1.6); e.setFloat('slices', q.slices); e.setFloat('steps', q.steps);
    };
    p2.onApply = e => e.setFloat2('dir', 1 / p2.width, 0); p3.onApply = e => e.setFloat2('dir', 0, 1 / p2.height);
    p4.onApply = e => { e.setTextureFromPostProcess('sceneTex', p1); e.setFloat('strength', 1); e.setFloat('debug', debug); };
    return [p1, p2, p3, p4];
  }
  const NO_DEPTH = new Set(['sky', 'decal', 'hills', 'mirror', 'tuft-blade']);

  // ---------- the rest of the chain ----------
  let pipe = null;
  function buildPipe(q) {
    const p = new B.DefaultRenderingPipeline('pipe', true, scene, [cam]);
    p.samples = q.ao ? 1 : q.msaa; p.fxaaEnabled = q.fxaa;
    p.imageProcessingEnabled = true; const ip = p.imageProcessing;
    ip.toneMappingEnabled = true; ip.toneMappingType = B.ImageProcessingConfiguration.TONEMAPPING_ACES; ip.exposure = 1.45; ip.contrast = 1.04;
    ip.vignetteEnabled = true; ip.vignetteWeight = 1.1; ip.vignetteColor = new B.Color4(0, 0, 0, 0);
    p.bloomEnabled = q.bloom; p.bloomThreshold = 1.1; p.bloomWeight = 0.16; p.bloomKernel = 48; p.bloomScale = 0.5;
    p.sharpenEnabled = q.sharpen; if (q.sharpen) { p.sharpen.edgeAmount = 0.18; p.sharpen.colorAmount = 1; }
    return p;
  }

  // ---------- quality ----------
  const LEVELS = {
    low:    { ao: false, msaa: 1, fxaa: true, bloom: false, sharpen: false, cascades: 2, shadow: 1024, far: 90, pcf: 2, pom: false, grass: 0, detail: 0.65, scale: 1.35, mirrorEvery: 4 },
    medium: { ao: true, aoScale: 0.5, slices: 2, steps: 4, msaa: 1, fxaa: true, bloom: true, sharpen: true, cascades: 2, shadow: 1536, far: 110, pcf: 1, pom: false, grass: 16, detail: 0.85, scale: 1, mirrorEvery: 3 },
    high:   { ao: true, aoScale: 0.5, slices: 3, steps: 6, msaa: 4, fxaa: true, bloom: true, sharpen: true, cascades: 3, shadow: 2048, far: 200, pcf: 1, pom: true, grass: 24, detail: 1, scale: 1, mirrorEvery: 2 },
    ultra:  { ao: true, aoScale: 1, slices: 4, steps: 8, msaa: 4, fxaa: true, bloom: true, sharpen: true, cascades: 4, shadow: 4096, far: 300, pcf: 0, pom: true, grass: 32, detail: 1.35, scale: 1, mirrorEvery: 1 },
  };
  // Materials never change once their shaders are built, so freezing them skips most per-draw state
  // checks and roughly halves the CPU time of a frame. Wind-blown and animated ones stay live.
  const LIVE = m => m.name.startsWith('leaf') || m.name === 'blade' || m.name === 'skyM' || m.name === 'lamp';   // lamps change colour while driving
  let thaw = 0;
  const unfreeze = () => { for (const m of scene.materials) if (m.isFrozen) m.unfreeze(); thaw = 0; };
  let level = null, auto = true, Q = null;
  function set(name) {
    if (level === name) return; level = name; Q = LEVELS[name]; unfreeze();
    if (pipe) { pipe.dispose(); pipe = null; }
    if (ao) { ao.forEach(p => p.dispose(cam)); ao = null; }
    if (depth) { scene.disableDepthRenderer(cam); depth = null; }
    if (Q.ao) ao = buildAO(Q);
    pipe = buildPipe(Q);
    shadows.numCascades = Q.cascades; shadows.mapSize = Q.shadow; shadows.shadowMaxZ = Q.far; shadows.filteringQuality = Q.pcf;
    for (const m of TEX.pomMats) m.useParallax = m.useParallaxOcclusion = Q.pom;
    PROPS.setGrass(Q.grass); KIT.setDetail(Q.detail); engine.setHardwareScalingLevel(Q.scale / Math.min(1.5, window.devicePixelRatio || 1));
    if (sel) sel.value = auto ? 'auto' : name;
  }
  // Auto starts on high and steps down once if the machine cannot hold about 40 frames a second.
  const ORDER = ['low', 'medium', 'high', 'ultra']; let slow = 0, frames = 0, sumT = 0;
  scene.onAfterRenderObservable.add(() => {
    if (!auto || document.hidden || window.__manual) return;
    const dt = engine.getDeltaTime(); if (++frames < 60 || dt > 400) return; sumT += dt; slow++;
    if (slow >= 90) { const ms = sumT / slow; slow = 0; sumT = 0; const i = ORDER.indexOf(level); if (ms > 26 && i > 0) { set(ORDER[i - 1]); frames = 0; } }
  });
  // quality picker on the start card
  let sel = null;
  {
    const row = document.createElement('label'); row.className = 'gfxq'; row.style.cssText = 'display:flex;gap:10px;align-items:center;margin:0 0 12px;font-weight:600';
    row.append('Graphics quality'); sel = document.createElement('select'); sel.id = 'gfx'; sel.style.cssText = 'font:inherit;padding:6px 10px;border-radius:8px';
    for (const [v, t] of [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']]) { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.append(o); }
    sel.onchange = () => { auto = sel.value === 'auto'; frames = 0; set(auto ? 'high' : sel.value); try { localStorage.setItem('gfx', sel.value); } catch (e) { } };
    row.append(sel); const btns = document.querySelector('#start .btns'); if (btns) btns.before(row);
  }

  // ---------- mirrors: refreshed in turn, not all every frame ----------
  let f = 0; const slots = scene.customRenderTargets; const skip = new Set(['mirror', 'mirrorCase', 'grass']);
  CARS.mirrors.forEach((m, i) => { m.rt.renderListPredicate = o => !skip.has(o.name) && !o.name.startsWith('tuft'); });
  scene.onBeforeRenderObservable.add(() => {
    if (++thaw % 90 === 0) for (const m of scene.materials) if (!m.isFrozen && !LIVE(m)) m.freeze();
    f++; const n = Math.max(1, Q.mirrorEvery);
    CARS.mirrors.forEach((m, i) => { const on = (f + i) % n === 0, k = slots.indexOf(m.rt); if (on && k < 0) slots.push(m.rt); if (!on && k >= 0) slots.splice(k, 1); });
    const p = cam.globalPosition; sun.position.set(p.x - sun.direction.x * 150, p.y - sun.direction.y * 150, p.z - sun.direction.z * 150);
  });

  let saved = 'auto'; try { saved = localStorage.getItem('gfx') || 'auto'; } catch (e) { }
  auto = !LEVELS[saved]; set(auto ? 'high' : saved);
  return { refresh: unfreeze, set(n) { auto = false; set(n); }, get level() { return level; }, get pipe() { return pipe; }, LEVELS, NO_DEPTH, debugAO(v) { debug = v ? 1 : 0; } };
})();
