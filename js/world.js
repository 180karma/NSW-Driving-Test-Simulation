// Roads, kerbs, footpaths, the roundabout, signs and the suburb around them.
'use strict';
// Drivable surface: straight road rectangles, the filleted junction and the roundabout ring.
const rects = [[-HW, HW, -150, 230], [CX + 16, 170, -HW, HW], [CX - HW, CX + HW, -230, -15], [CX - HW, CX + HW, 15, 130], [CX - 130, CX - 15, -HW, HW]];
function onRoad(x, z) {
  for (const r of rects) if (x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3]) return true;
  const ax = Math.abs(x), az = Math.abs(z);
  if (ax <= J && az <= J && !(ax > HW && az > HW && Math.hypot(ax - J, az - J) < F)) return true;
  const d = Math.hypot(x - CX, z); if (d <= RO && d >= RI) return true;
  for (const [ux, uz] of ARMS) {
    const sa = (x - CX) * ux + z * uz, l = Math.abs((x - CX) * uz - z * ux);
    if (sa >= RO - 3 && sa <= FL1 && l <= HW + FLW * Math.min(1, Math.max(0, (FL1 - sa) / (FL1 - FL0)))) return true;
  }
  return false;
}

const WORLD = (() => {
  const T = TEX, g = KIT.group('standard');

  // roads
  rects.forEach(r => g.quad(r[0], r[1], r[2], r[3], 0.02, T.road, 5));
  {
    const pts = [], arc = (cx, cz, a0, a1) => { for (let i = 0; i <= 10; i++) { const a = a0 + (a1 - a0) * i / 10; pts.push([cx + F * Math.cos(a), cz + F * Math.sin(a)]); } };
    arc(J, J, Math.PI * 1.5, Math.PI); arc(-J, J, 0, -Math.PI / 2); arc(-J, -J, Math.PI / 2, 0); arc(J, -J, Math.PI, Math.PI / 2);
    g.fan(0, 0, pts, 0.03, T.road, 5);
  }
  g.ring(CX, 0, RI - 0.2, RO, 0.03, T.road, 5);
  // flared approaches: paved trapezoids and angled kerbs where each arm meets the ring
  const flareKerbs = [];
  for (const [ux, uz] of ARMS) {
    const pt = (sa, l) => [CX + ux * sa + uz * l, uz * sa - ux * l];
    const poly = [pt(FL1, HW), pt(FL0, HW + FLW), pt(RO - 3, HW + FLW), pt(RO - 3, -HW - FLW), pt(FL0, -HW - FLW), pt(FL1, -HW)];
    const c = poly.reduce((a, p) => [a[0] + p[0] / 6, a[1] + p[1] / 6], [0, 0]);
    g.fan(c[0], c[1], poly, 0.025, T.road, 5);
    flareKerbs.push([pt(FL1, HW + 0.15), pt(FL0, HW + FLW + 0.15)], [pt(FL1, -HW - 0.15), pt(FL0, -HW - FLW - 0.15)]);
  }
  // planted central island: paved apron, kerb, mounded garden
  const circle = (r, n = 48) => Array.from({ length: n + 1 }, (_, i) => [CX + r * Math.cos(-i / n * Math.PI * 2), r * Math.sin(-i / n * Math.PI * 2)]);
  g.kerbLine(circle(RI - 0.15));
  g.ring(CX, 0, RI - 1.5, RI - 0.2, 0.14, T.concrete, 1.5, 64);
  g.fan(CX, 0, circle(RI - 1.4).slice(0, -1), 0.13, T.grass, 5);
  for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.9 + Math.sqrt(i / 26) * 4.6; g.bush(CX + Math.cos(a) * r, Math.sin(a) * r, 0.65 + (i % 4) * 0.12, i % 5 === 0 ? '#a0506a' : undefined); }

  // line markings
  const dashes = (x0, z0, x1, z1, on = 3, off = 5, w = 0.12) => g.line([[x0, z0], [x1, z1]], w, on, off);
  dashes(0, 12, 0, 230); dashes(0, -150, 0, -12); dashes(12, 0, 170, 0); dashes(CX + 18, 0, -12, 0);
  dashes(CX, -230, CX, -18); dashes(CX, 18, CX, 130); dashes(CX - 130, 0, CX - 18, 0);
  g.stripe(HW, 0.45, -HW / 2, 5.2);                                  // stop line
  dashes(CX + 16.7, 0.2, CX + 16.7, 3.6, 0.6, 0.35, 0.35);           // give way line
  g.decal(KIT.signTex(c => { c.fillStyle = '#f1f1ec'; c.font = '800 150px Arial'; c.textAlign = 'center'; c.translate(128, 256); c.scale(0.55, 2.6); c.fillText('STOP', 0, 40); }, 256, 512), -HW / 2, 9.5, 3, 4.5);

  // kerbs (raised concrete edge) and footpaths beyond a grass nature strip
  const edges = [];
  for (const s of [-1, 1]) {
    edges.push([s * HW, J, s * HW, 230, s, 0], [s * HW, -150, s * HW, -J, s, 0]);                       // main road
    edges.push([J, s * HW, 170, s * HW, 0, s], [CX + FL1, s * HW, -J, s * HW, 0, s]);                 // cross road
    edges.push([CX + s * HW, -230, CX + s * HW, -FL1, s, 0], [CX + s * HW, FL1, CX + s * HW, 130, s, 0]); // north and south arms
    edges.push([CX - 130, s * HW, CX - FL1, s * HW, 0, s]);                                         // west arm
  }
  for (const [x0, z0, x1, z1, nx, nz] of edges) {
    const o = 0.15; g.kerb(x0 + nx * o, z0 + nz * o, x1 + nx * o, z1 + nz * o);
    const strip = (a, b) => [Math.min(x0 + nx * a, x1 + nx * b), Math.max(x0 + nx * a, x1 + nx * b), Math.min(z0 + nz * a, z1 + nz * b), Math.max(z0 + nz * a, z1 + nz * b)];
    g.quad(...strip(2.3, 3.8), 0.06, T.concrete, 1.5);               // footpath from 2.3 m to 3.8 m beyond the kerb
    g.grassPatch(...strip(0.35, 2.25));
  }
  // kerbs round the junction fillets and the roundabout's outer edge
  for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    const a0 = Math.atan2(-sz, -sx) - Math.PI / 4, r = F - 0.15;
    g.kerbLine(Array.from({ length: 13 }, (_, i) => { const a = a0 + i / 12 * Math.PI / 2; return [sx * J + r * Math.cos(a), sz * J + r * Math.sin(a)]; }));
  }
  {
    const gap = Math.atan2(HW + FLW, FL0) + 0.02, r = RO + 0.15;
    for (let q = 0; q < 4; q++) { const a0 = q * Math.PI / 2 + gap, a1 = (q + 1) * Math.PI / 2 - gap; g.kerbLine(Array.from({ length: 13 }, (_, i) => { const a = a0 + (a1 - a0) * i / 12; return [CX + r * Math.cos(a), r * Math.sin(a)]; })); }
  }
  for (const [a, b] of flareKerbs) g.kerb(a[0], a[1], b[0], b[1]);

  // ---- signs ----
  const tex = KIT.signTex, sign = g.sign;
  const txt = (g, s, size, col, y) => { g.fillStyle = col; g.font = `800 ${size}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 128, y); };
  const stopT = tex(g => { const oct = r => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; g.lineTo(128 + r * Math.cos(a), 128 + r * Math.sin(a)); } g.closePath(); }; oct(124); g.fillStyle = '#fff'; g.fill(); oct(112); g.fillStyle = '#c8102e'; g.fill(); txt(g, 'STOP', 74, '#fff', 132); });
  const giveT = tex(g => { const tri = (a, b, c) => { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.closePath(); }; tri([6, 20], [250, 20], [128, 240]); g.fillStyle = '#c8102e'; g.fill(); tri([40, 40], [216, 40], [128, 192]); g.fillStyle = '#fff'; g.fill(); txt(g, 'GIVE', 34, '#000', 72); txt(g, 'WAY', 34, '#000', 108); });
  function circArrows(g, cx, cy, r, col) { g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 16; for (let i = 0; i < 3; i++) { const a0 = i * 2 * Math.PI / 3 + 0.25, a1 = a0 + 1.5; g.beginPath(); g.arc(cx, cy, r, a0, a1); g.stroke(); const ex = cx + r * Math.cos(a1), ey = cy + r * Math.sin(a1), tx = -Math.sin(a1), ty = Math.cos(a1), nx = Math.cos(a1), ny = Math.sin(a1); g.beginPath(); g.moveTo(ex + tx * 24, ey + ty * 24); g.lineTo(ex + nx * 20, ey + ny * 20); g.lineTo(ex - nx * 20, ey - ny * 20); g.closePath(); g.fill(); } }
  const roundT = tex(g => { g.fillStyle = '#fff'; g.fillRect(8, 8, 240, 240); g.lineWidth = 8; g.strokeStyle = '#000'; g.strokeRect(12, 12, 232, 232); circArrows(g, 128, 128, 70, '#000'); });
  const aheadT = tex(g => { g.translate(128, 128); g.rotate(Math.PI / 4); g.fillStyle = '#111'; g.fillRect(-88, -88, 176, 176); g.fillStyle = '#ffc61e'; g.fillRect(-80, -80, 160, 160); g.rotate(-Math.PI / 4); g.translate(-128, -128); circArrows(g, 128, 128, 52, '#111'); });
  const speedT = tex(g => { g.fillStyle = '#fff'; g.fillRect(28, 0, 200, 256); g.lineWidth = 18; g.strokeStyle = '#c8102e'; g.beginPath(); g.arc(128, 128, 80, 0, 7); g.stroke(); txt(g, '50', 80, '#000', 132); });
  sign(stopT, -5.8, 8.2, 0);
  sign(speedT, -5.6, 185, 0, 0.75, 0.95);
  sign(speedT, -24, 6.2, Math.PI / 2, 0.75, 0.95);
  sign(aheadT, CX + 75, 6.2, Math.PI / 2);
  sign(giveT, CX + 19.5, 6.4, Math.PI / 2, 0.9, 0.9, 2.5);
  sign(roundT, CX + 19.5, 6.4, Math.PI / 2, 0.62, 0.62, 1.75);

  // ---- scenery ----
  const rnd = KIT.rnd;
  function clearOf(x, z, m) {
    for (let dx = -m; dx <= m; dx += m) for (let dz = -m; dz <= m; dz += m) if (onRoad(x + dx, z + dz)) return false;
    return Math.hypot(x - CX, z) > RO + m;
  }
  const lots = [], free = (x, z, r) => lots.every(l => Math.hypot(l[0] - x, l[1] - z) > l[2] + r);
  // a row of houses along each side of a road; fronts face the road
  function houseRow(x0, z0, x1, z1, side) {
    const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, nx = -uz * side, nz = ux * side, yaw = Math.atan2(nx, nz);
    for (let s = 12; s < L - 6; s += 18.2) {
      const off = 18.5 + rnd() * 2.5, x = x0 + ux * s + nx * off, z = z0 + uz * s + nz * off;
      if (!clearOf(x, z, 9) || !free(x, z, 8.6)) continue;
      // near a corner the plain house goes in without a driveway, which could cross the other street
      const open = clearOf(x - nx * 8 + ux * 8, z - nz * 8 + uz * 8, 4) && clearOf(x - nx * 8 - ux * 8, z - nz * 8 - uz * 8, 4);
      g.house(x, z, yaw, open ? { toKerb: off - HW, lot: 18.2 } : {}); lots.push([x, z, 8.6]);
      if (rnd() > 0.35) { const a = s + (rnd() - 0.5) * 6; const tx = x0 + ux * a + nx * (HW + 9.5), tz = z0 + uz * a + nz * (HW + 9.5); if (clearOf(tx, tz, 5)) g.tree(tx, tz, 0.55 + rnd() * 0.3, ['lillypilly', 'jacaranda', 'bottlebrush', 'gum'][Math.floor(rnd() * 4)]); }
    }
  }
  const legs = [[0, 230, 0, 12], [0, -12, 0, -150], [170, 0, 12, 0], [-12, 0, CX + 18, 0], [CX, -18, CX, -230], [CX, 130, CX, 18], [CX - 18, 0, CX - 130, 0]];
  legs.forEach(r => { houseRow(...r, 1); houseRow(...r, -1); });
  // street trees on the nature strip, street lights on one side, power lines on the other
  for (const [x0, z0, x1, z1] of legs) {
    const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, line = [];
    for (let s = 14; s < L - 10; s += 36) { const x = x0 + ux * s - uz * (HW + 0.9), z = z0 + uz * s + ux * (HW + 0.9); if (clearOf(x, z, 0.8)) g.streetLight(x, z, Math.atan2(-uz, ux)); }
    for (let s = 16; s < L - 8; s += 38) line.push([x0 + ux * s + uz * (HW + 1.3), z0 + uz * s - ux * (HW + 1.3)]);
    if (line.length > 1) g.powerLine(line);
    for (let s = 30; s < L - 26; s += 24) for (const side of [-1, 1]) if (rnd() > 0.5) g.tree(x0 + ux * (s + 5) + uz * side * (HW + 1.5), z0 + uz * (s + 5) - ux * side * (HW + 1.5), 0.42 + rnd() * 0.16, rnd() > 0.5 ? 'bottlebrush' : 'jacaranda');
  }
  // bushland behind the back fences
  for (let i = 0; i < 1500; i++) { const x = rnd() * 760 - 440, z = rnd() * 760 - 380; if (clearOf(x, z, 14) && free(x, z, 3.5)) g.tree(x, z, 0.8 + rnd() * 0.7, ['gum', 'gumTall', 'ironbark', 'gum', 'lillypilly'][Math.floor(rnd() * 5)]); }
  for (let i = 0; i < 700; i++) { const x = rnd() * 560 - 340, z = rnd() * 560 - 280; if (clearOf(x, z, 14) && free(x, z, 2)) g.bush(x, z, 0.8 + rnd() * 1.4); }
  g.finish();
  return { onRoad, group: g, show(v) { g.setEnabled(v); } };
})();
