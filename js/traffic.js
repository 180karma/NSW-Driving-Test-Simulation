// Traffic: a car circulating the roundabout, a westbound car that uses the roundabout and leaves by the
// south arm, and an eastbound car on the cross road. Cars slow for anything ahead in their path.
'use strict';
const TRAFFIC = (() => {
  const ang = (x, z) => Math.atan2(-z, x - CX);
  const wrap = a => { a %= 2 * Math.PI; return a < 0 ? a + 2 * Math.PI : a; };
  const ai = [];
  const pool = { ring: CARS.model('#d9a21b'), west: CARS.model('#b5332e', false, 'suv'), east: CARS.model('#e8e8e8', false, 'ute') };
  function reset() {
    ai.length = 0;
    ai.push({ kind: 'ring', th: 2.4, r: RR, v: 7, vmax: 7.5, dir: [0, 1], x: CX, z: 0, g: pool.ring, vis: true });
    ai.push({ kind: 'west', x: 120, z: 1.85, dir: [-1, 0], v: 12.5, vmax: 12.5, g: pool.west, vis: true });
    ai.push({ kind: 'east', x: -30, z: -1.85, dir: [1, 0], v: 12.5, vmax: 12.5, g: pool.east, vis: true });
    step(0, { x: 0, z: 300 });
  }
  const onRing = a => a.kind === 'ring' || a.kind === 'wring';
  function step(dt, P) {
    const obs = [{ x: P.x, z: P.z }].concat(ai.filter(a => a.vis).map(a => ({ x: a.x, z: a.z, self: a })));
    for (const a of ai) {
      if (a.kind === 'east' && !a.vis) { if (Math.hypot(P.x - (CX + 15), P.z + 1.85) > 45) { a.vis = true; a.x = CX + 15; a.z = -1.85; a.v = 8; } else { a.g.setEnabled(false); continue; } }
      let tgt = a.vmax;
      if (onRing(a)) {
        for (const o of obs) { if (o.self === a) continue; const d = Math.hypot(o.x - CX, o.z); if (d < 8 || d > RO + 1) continue; const arc = wrap(a.th - ang(o.x, o.z)) * RR; if (arc > 0.5 && arc < 13) tgt = Math.min(tgt, a.vmax * Math.max(0, (arc - 6) / 7)); }
      } else {
        const [dx, dz] = a.dir;
        for (const o of obs) { if (o.self === a) continue; const fx = (o.x - a.x) * dx + (o.z - a.z) * dz, lat = Math.abs((o.x - a.x) * dz - (o.z - a.z) * dx); if (fx > 0 && fx < 18 && lat < 2.6) tgt = Math.min(tgt, a.vmax * Math.max(0, (fx - 6.5) / 11)); }
        if (a.kind === 'west' && a.x < CX + 32) { const ring = ai.find(b => b.kind === 'ring'); if (ring && wrap(ring.th + 0.3) < 2.3) tgt = Math.min(tgt, a.vmax * Math.max(0, (a.x - (CX + 18)) / 12)); }
      }
      a.v += Math.max(-7 * dt, Math.min(2.2 * dt, tgt - a.v)); if (a.v < 0) a.v = 0;
      if (onRing(a)) {
        a.r += (RR - a.r) * Math.min(1, dt * 1.5); a.th -= a.v / a.r * dt; a.x = CX + a.r * Math.cos(a.th); a.z = -a.r * Math.sin(a.th); a.dir = [Math.sin(a.th), Math.cos(a.th)];
        if (a.kind === 'wring' && wrap(a.th) < wrap(-Math.PI / 2 + 0.4) && wrap(a.th) > Math.PI) { a.kind = 'south'; a.dir = [0, 1]; }
      } else if (a.kind === 'west') { a.dir = [-1, 0]; a.z += (1.85 - a.z) * Math.min(1, dt * 2); a.x -= a.v * dt; if (a.x <= CX + 14) { a.kind = 'wring'; a.r = Math.hypot(a.x - CX, a.z); a.th = ang(a.x, a.z); } }
      else if (a.kind === 'south') { a.dir = [0, 1]; a.x += (CX + 1.85 - a.x) * Math.min(1, dt * 2); a.z += a.v * dt; if (a.z > 125) { a.kind = 'west'; a.x = 168; a.z = 1.85; } }
      else if (a.kind === 'east') { a.dir = [1, 0]; a.z += (-1.85 - a.z) * Math.min(1, dt * 2); a.x += a.v * dt; if (a.x > 168) a.vis = false; }
      a.g.setEnabled(a.vis); a.g.position.set(a.x, 0, a.z); a.g.rotation.y = Math.atan2(-a.dir[0], -a.dir[1]);
      if (a.g.wheels) for (const w of a.g.wheels) w.rotation.x -= a.v / 0.32 * dt;
    }
  }
  return { ai, reset, step, ang, wrap, onRing };
})();
