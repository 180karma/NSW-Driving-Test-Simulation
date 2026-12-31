// NSW road signs drawn on canvases: used on the Road Trip's roadsides and in the rules guide.
// Each entry: { w, h (canvas size), m: [width, height] in metres, draw(g, w, h) }.
'use strict';
const SIGNS = (() => {
  const Y = '#ffc61e', K = '#111', W = '#fff', RED = '#c8102e', ORG = '#ff8a1f', GRN = '#00693c', BLU = '#0a4ea2', LIME = '#d8e021';
  const S1 = {};
  const text = (g, s, x, y, px, col = K, weight = 800, maxW) => { g.fillStyle = col; g.font = `${weight} ${px}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y, maxW); };
  const poly = (g, p, col) => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); g.fillStyle = col; g.fill(); };
  const line = (g, p, lw, col = K) => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.lineWidth = lw; g.strokeStyle = col; g.lineCap = 'butt'; g.lineJoin = 'round'; g.stroke(); };
  const head = (g, x, y, ang, r, col = K) => poly(g, [[r, 0], [-r * 0.7, -r * 0.8], [-r * 0.7, r * 0.8]].map(([a, b]) => [x + a * Math.cos(ang) - b * Math.sin(ang), y + a * Math.sin(ang) + b * Math.cos(ang)]), col);
  const board = (g, w, h, bg, edge) => { g.fillStyle = edge; g.beginPath(); g.roundRect(0, 0, w, h, 16); g.fill(); g.fillStyle = bg; g.beginPath(); g.roundRect(7, 7, w - 14, h - 14, 11); g.fill(); };
  const add = (id, m, draw, w = 256, h = Math.round(256 * m[1] / m[0])) => { S1[id] = { w, h, m, draw }; };
  const diamond = (id, draw, bg = Y) => add(id, [1, 1], g => { poly(g, [[128, 2], [254, 128], [128, 254], [2, 128]], K); poly(g, [[128, 12], [244, 128], [128, 244], [12, 128]], bg); draw(g); });
  const panel = (id, m, lines, bg, col, edge) => add(id, m, (g, w, h) => { board(g, w, h, bg, edge || col); lines.forEach(([s, y, px]) => text(g, s, w / 2, h * y, px, col, 800, w - 24)); });
  const person = (g, x, y, k, col = K) => { g.fillStyle = col; g.beginPath(); g.arc(x, y - 44 * k, 11 * k, 0, 7); g.fill(); line(g, [[x, y - 32 * k], [x, y + 6 * k]], 15 * k, col); line(g, [[x, y + 2 * k], [x - 17 * k, y + 46 * k]], 9 * k, col); line(g, [[x, y + 2 * k], [x + 17 * k, y + 44 * k]], 9 * k, col); line(g, [[x, y - 24 * k], [x - 19 * k, y - 2 * k]], 7 * k, col); line(g, [[x, y - 24 * k], [x + 19 * k, y - 6 * k]], 7 * k, col); };

  for (const n of [40, 50, 60, 80, 100]) add('speed' + n, [0.75, 0.94], (g, w, h) => { board(g, w, h, W, K); g.lineWidth = 24; g.strokeStyle = RED; g.beginPath(); g.arc(128, h / 2, 96, 0, 7); g.stroke(); text(g, String(n), 128, h / 2 + 5, n > 99 ? 82 : 104); });
  add('ahead40', [0.8, 1.2], (g, w, h) => { board(g, w, h, Y, K); g.fillStyle = W; g.beginPath(); g.arc(128, 128, 92, 0, 7); g.fill(); g.lineWidth = 20; g.strokeStyle = RED; g.stroke(); text(g, '40', 128, 133, 92); text(g, 'AHEAD', 128, h - 72, 58); });
  add('schoolzone', [0.9, 1.75], (g, w, h) => { board(g, w, h, '#ff9d3a', K); text(g, 'SCHOOL', 128, 44, 52); text(g, 'ZONE', 128, 94, 52); g.fillStyle = W; g.beginPath(); g.arc(128, 214, 88, 0, 7); g.fill(); g.lineWidth = 20; g.strokeStyle = RED; g.stroke(); text(g, '40', 128, 219, 90); g.fillStyle = W; g.fillRect(16, 322, 224, h - 338); text(g, '8:00 - 9:30 AM', 128, 358, 29); text(g, '2:30 - 4:00 PM', 128, 398, 29); text(g, 'SCHOOL DAYS', 128, 442, 30); });
  add('schoolend', [0.9, 1.3], (g, w, h) => { board(g, w, h, W, K); text(g, 'END', 128, 40, 44); text(g, 'SCHOOL ZONE', 128, 84, 32); g.lineWidth = 22; g.strokeStyle = RED; g.beginPath(); g.arc(128, 220, 86, 0, 7); g.stroke(); text(g, '50', 128, 225, 90); });
  add('area40', [0.85, 1.3], (g, w, h) => { board(g, w, h, W, K); g.lineWidth = 22; g.strokeStyle = RED; g.beginPath(); g.arc(128, 122, 88, 0, 7); g.stroke(); text(g, '40', 128, 127, 94); text(g, 'HIGH PEDESTRIAN', 128, 262, 26); text(g, 'ACTIVITY', 128, 296, 26); text(g, 'AREA', 128, 342, 42); });
  add('giveway', [0.95, 0.85], (g, w, h) => { poly(g, [[4, 6], [252, 6], [128, h - 2]], RED); poly(g, [[40, 27], [216, 27], [128, h - 42]], W); text(g, 'GIVE', 128, 58, 36); text(g, 'WAY', 128, 94, 36); });
  add('roundabout', [0.95, 0.85], (g, w, h) => { poly(g, [[4, 6], [252, 6], [128, h - 2]], RED); poly(g, [[40, 27], [216, 27], [128, h - 42]], W); arrows(g, 128, 84, 34, 10); });
  function arrows(g, cx, cy, r, lw) { for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.3, b = a + 1.3; g.beginPath(); g.arc(cx, cy, r, a, b); g.lineWidth = lw; g.strokeStyle = K; g.stroke(); head(g, cx + r * Math.cos(b), cy + r * Math.sin(b), b + 1.75, lw * 1.35); } }
  add('stop', [0.85, 0.85], g => { const o = (r, c) => poly(g, Array.from({ length: 8 }, (_, i) => [128 + r * Math.cos(Math.PI / 8 + i * Math.PI / 4), 128 + r * Math.sin(Math.PI / 8 + i * Math.PI / 4)]), c); o(127, W); o(115, RED); text(g, 'STOP', 128, 133, 76, W); });
  diamond('wround', g => arrows(g, 128, 128, 52, 15));
  diamond('wlights', g => { g.fillStyle = K; g.beginPath(); g.roundRect(100, 56, 56, 144, 12); g.fill(); [[RED, 82], [Y, 128], ['#19a45b', 174]].forEach(([c, y]) => { g.fillStyle = c; g.beginPath(); g.arc(128, y, 18, 0, 7); g.fill(); }); });
  diamond('wtee', g => { line(g, [[128, 196], [128, 96]], 26); line(g, [[66, 96], [190, 96]], 26); });
  diamond('wside', g => { line(g, [[128, 200], [128, 56]], 26); line(g, [[128, 124], [70, 124]], 18); });
  diamond('wcross', g => { line(g, [[128, 200], [128, 56]], 24); line(g, [[56, 128], [200, 128]], 24); });
  diamond('wped', g => { person(g, 128, 124, 1.15); for (const x of [72, 104, 136, 168]) poly(g, [[x, 184], [x + 18, 184], [x + 14, 198], [x - 4, 198]], K); });
  diamond('wkids', g => { person(g, 100, 128, 1); person(g, 158, 138, 0.82); });
  diamond('wcurve', g => { g.beginPath(); g.moveTo(104, 200); g.lineTo(104, 140); g.quadraticCurveTo(104, 100, 150, 92); g.lineWidth = 24; g.strokeStyle = K; g.stroke(); head(g, 166, 89, -0.15, 30); });
  add('adv55', [0.7, 0.7], (g, w, h) => { board(g, w, h, Y, K); text(g, '55', 128, 108, 130); text(g, 'km/h', 128, 212, 52); });
  add('chevron', [0.75, 0.9], (g, w, h) => { board(g, w, h, Y, K); poly(g, [[60, 30], [130, 30], [206, h / 2], [130, h - 30], [60, h - 30], [136, h / 2]], K); });
  diamond('wroo', g => { g.fillStyle = K; g.beginPath(); g.ellipse(122, 128, 38, 20, -0.75, 0, 7); g.fill(); g.beginPath(); g.ellipse(160, 80, 15, 9, 0.35, 0, 7); g.fill(); poly(g, [[136, 98], [150, 76], [162, 88], [146, 112]], K); poly(g, [[150, 74], [150, 52], [158, 73]], K); poly(g, [[158, 74], [164, 54], [166, 76]], K); g.beginPath(); g.moveTo(98, 150); g.quadraticCurveTo(74, 180, 52, 146); g.lineWidth = 9; g.strokeStyle = K; g.stroke(); line(g, [[112, 144], [140, 164], [112, 184], [146, 188]], 11); line(g, [[146, 108], [166, 126]], 7); });
  diamond('wbike', g => { for (const x of [90, 166]) { g.beginPath(); g.arc(x, 142, 26, 0, 7); g.lineWidth = 7; g.strokeStyle = K; g.stroke(); } line(g, [[90, 142], [114, 100], [152, 100], [166, 142]], 7); line(g, [[114, 100], [130, 142], [152, 100]], 7); line(g, [[90, 142], [130, 142]], 7); line(g, [[106, 92], [122, 92]], 7); line(g, [[152, 100], [146, 84], [162, 82]], 7); });
  diamond('wrail', g => { g.fillStyle = K; g.fillRect(76, 104, 104, 48); g.fillRect(140, 82, 40, 28); g.fillRect(88, 84, 14, 24); [96, 128, 160].forEach(x => { g.beginPath(); g.arc(x, 160, 13, 0, 7); g.fill(); }); g.fillRect(66, 174, 124, 7); });
  diamond('wmerge', g => { line(g, [[108, 200], [108, 60]], 22); g.beginPath(); g.moveTo(160, 196); g.lineTo(160, 150); g.lineTo(122, 104); g.lineWidth = 18; g.strokeStyle = K; g.stroke(); head(g, 108, 60, -Math.PI / 2, 26); });
  diamond('wbridge', g => { for (const s of [-1, 1]) line(g, [[128 + s * 54, 190], [128 + s * 26, 160], [128 + s * 26, 96], [128 + s * 54, 66]], 15); });
  diamond('wslip', g => { g.fillStyle = K; g.fillRect(98, 72, 60, 40); g.fillRect(90, 96, 76, 26); for (const x of [100, 146]) { g.beginPath(); g.moveTo(x, 132); g.bezierCurveTo(x - 26, 152, x + 32, 168, x + 4, 194); g.lineWidth = 10; g.strokeStyle = K; g.stroke(); } });
  add('pedx', [0.85, 0.85], g => { g.fillStyle = K; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill(); g.fillStyle = Y; g.beginPath(); g.arc(128, 128, 116, 0, 7); g.fill(); person(g, 128, 128, 1.7); });
  add('kidsflag', [0.5, 0.75], (g, w, h) => { g.fillStyle = '#ff5a1f'; g.fillRect(0, 0, w, h); text(g, 'CHILDREN', 128, h / 2 - 34, 46, W); text(g, 'CROSSING', 128, h / 2 + 30, 46, W); });
  panel('otlane', [2.1, 1.1], [['OVERTAKING LANE', 0.33, 50], ['300 m AHEAD', 0.7, 50]], GRN, W, W); S1.otlane.w = 512; S1.otlane.h = 268;
  panel('keepleft', [1.5, 1.2], [['KEEP LEFT', 0.24, 42], ['UNLESS', 0.5, 42], ['OVERTAKING', 0.77, 36]], W, K);
  panel('rest', [1.7, 1.1], [['REST AREA', 0.33, 40], ['Stop. Revive. Survive.', 0.7, 23]], BLU, W, W);
  add('giveright', [1, 1], g => S1.wmerge.draw(g));
  panel('rwahead', [1.5, 0.95], [['ROADWORK', 0.34, 40], ['AHEAD', 0.7, 44]], ORG, K);
  panel('rwstop', [1.5, 0.95], [['PREPARE', 0.34, 44], ['TO STOP', 0.7, 44]], ORG, K);
  panel('rwend', [1.5, 0.95], [['END', 0.32, 44], ['ROADWORK', 0.7, 38]], ORG, K);
  add('crossbuck', [1.3, 1.0], (g, w, h) => { const a = (s) => { g.save(); g.translate(128, h / 2); g.rotate(s * 0.55); g.fillStyle = K; g.fillRect(-128, -26, 256, 52); g.fillStyle = W; g.fillRect(-122, -20, 244, 40); text(g, s > 0 ? 'RAILWAY' : 'CROSSING', 0, 2, 36); g.restore(); }; a(1); a(-1); });
  panel('onelane', [1.3, 0.8], [['ONE LANE', 0.33, 44], ['BRIDGE', 0.7, 44]], Y, K);
  panel('to1', [1.9, 1.1], [['Highway', 0.3, 40], ['Ironbark  6  ▶', 0.7, 34]], GRN, W, W);
  panel('town1', [1.7, 0.7], [['Wattle Creek', 0.5, 36]], GRN, W, W);
  panel('town2', [1.7, 0.8], [['Ironbark', 0.36, 40], ['Pop. 840', 0.74, 24]], GRN, W, W);
  panel('buses', [1, 0.5], [['GIVE WAY', 0.3, 40], ['TO BUSES', 0.72, 40]], RED, W, W);
  panel('learner', [0.5, 0.5], [['L', 0.53, 200]], Y, K);
  panel('stophand', [0.6, 0.6], [['STOP', 0.52, 82]], RED, W, W);
  add('stopbat', [0.6, 0.6], g => S1.stop.draw(g));
  add('slowbat', [0.6, 0.6], g => { g.fillStyle = K; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill(); g.fillStyle = Y; g.beginPath(); g.arc(128, 128, 116, 0, 7); g.fill(); text(g, 'SLOW', 128, 133, 72); });
  delete S1.giveright; delete S1.stophand; delete S1.buses.edge;
  // a plain canvas of a sign, for the guide
  function canvas(id, px = 72) { const s = S1[id], c = document.createElement('canvas'); c.width = s.w; c.height = s.h; s.draw(c.getContext('2d'), s.w, s.h); const k = px / Math.max(s.w, s.h); c.style.width = s.w * k + 'px'; c.style.height = s.h * k + 'px'; return c; }
  return { all: S1, canvas };
})();
