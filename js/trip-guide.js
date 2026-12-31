// Road Trip: hint cards, tips and the "Road rules and tips" guide, with the official source for each rule.
// Rules were checked on 31 December 2026 against the pages listed in SRC.
'use strict';
const GUIDE = (() => {
  const M = ROUTE.M, N = 'https://www.nsw.gov.au/driving-boating-and-transport/driving-nsw/roads-safety-and-rules/';
  const SRC = {
    speed: ['Speed limits, NSW Government', N + 'safe-driving/speed-limits-and-cameras/speed-limits'],
    gap: ['Safe stopping distance, NSW Government', N + 'safe-driving/safe-stopping-distance'],
    ped: ['Pedestrian crossings, NSW Government', N + 'stopping-giving-way-turning/pedestrian-crossings'],
    lights: ['Traffic lights, NSW Government', N + 'stopping-giving-way-turning/traffic-lights'],
    round: ['Roundabouts, NSW Government', N + 'stopping-giving-way-turning/roundabouts'],
    inter: ['Intersections, NSW Government', N + 'stopping-giving-way-turning/intersections'],
    merge: ['Merging and changing lanes, NSW Government', 'https://www.nsw.gov.au/driving-boating-and-transport/roads-safety-and-rules/overtaking-and-merging/merging-and-changing-lanes'],
    over: ['Overtaking safely, NSW Government', N + 'sharing-road-overtaking-and-merging/overtaking-safely'],
    bike: ['Sharing the road with bicycle riders, NSW Government', N + 'sharing-road-overtaking-and-merging/sharing-roads-bicycles'],
    emerg: ['Passing emergency vehicles, NSW Government', N + 'warnings-and-hazards/passing-emergency-vehicles'],
    hazard: ['Road hazards, NSW Government', N + 'warnings-and-hazards/road-hazards'],
    works: ['Roadworks, NSW Government', N + 'warnings-and-hazards/roadworks'],
    rail: ['Railway level crossings, NSW Government', N + 'stopping-giving-way-turning/railway-level-crossings'],
    bridge: ['Narrow bridges and roads, NSW Government', N + 'stopping-giving-way-turning/narrow-bridges-roads'],
    school: ['School zones, Transport for NSW', 'https://www.transport.nsw.gov.au/roadsafety/community/schools/school-zones'],
    country: ['Country driving factsheet, Towards Zero', 'https://towardszero.nsw.gov.au/sites/default/files/2022-12/06.%20RSIYW%20Factsheet%20-%20Country%20driving.pdf'],
    top10: ['Top 10 misunderstood road rules, Transport for NSW', 'https://www.wentworth.nsw.gov.au/wp-content/uploads/2023/03/top-10-misunderstood-road-rules.pdf'],
    book: ['Road User Handbook, Transport for NSW', 'https://nsw.gov.au/sites/default/files/2022-11/Road-User-Handbook-English.pdf'],
  };
  const ev = k => (TRIP.T && TRIP.T.ev[k]) || {}, sf = () => TRIP.T.sf, kmh = () => P.vx * 3.6, ind = d => () => S.ind === d;
  const slow = (v, label) => ({ key: 'S', label: label || `Slow to ${v} km/h`, done: () => kmh() <= v + 1 });
  const see = (k, label, sec = 9) => ({ key: k, label, done: () => looked([k], sec) });

  // zone index -> card. at: where it appears; tip: worth-learning line, also shown on the results card when marks are lost here
  const C = [
    { at: 0, title: 'Moving off from the kerb', text: 'Signal right for at least 5 seconds, check behind and beside you, then pull out gently.', src: 'book',
      tip: 'The 5-second signal is a rule, not a courtesy. Mirrors leave a blind spot, so the shoulder check is what finds a rider beside you.',
      steps: [{ key: 'E', label: 'Right indicator on for 5 s', done: () => indFor(1, 5) || (S.phase !== 'start' && S.ind === 1) }, see('4', 'Check the right mirror', 8), see('5', 'Right shoulder check', 8), { key: 'W', label: 'Move off, then indicator off', done: () => S.phase !== 'start' && S.ind === 0 }] },
    { at: 118, signs: ['wped', 'pedx'], title: 'Pedestrian crossing ahead', text: 'Give way to anyone on the crossing, and don\'t overtake a car that has stopped for them.', src: 'ped',
      tip: 'Look at the footpath, not just the stripes. Lift off as soon as someone walks towards the kerb, so stopping is easy.',
      steps: [see('3', 'Check the rear mirror'), { key: 'S', label: 'Stop before the line', done: () => ev('zebra').stopped }, { key: 'W', label: 'Go when they are across', done: () => ev('zebra').done || ev('zebra').crossed }] },
    { at: M.bus - 95, signs: ['buses'], title: 'A bus wants to pull out', text: 'In a built-up area, give way to a bus that is signalling right to leave the kerb in front of you and shows a "Give way to buses" sign.', src: 'merge',
      tip: 'A stopped bus also hides people. Expect someone to step out in front of it.',
      steps: [see('3', 'Check the rear mirror'), { key: 'S', label: 'Slow or stop behind the bus', done: () => !!ev('bus').out }, { key: 'W', label: 'Follow with a 3 s gap', done: () => !!ev('bus').out && kmh() > 15 }] },
    { at: M.lights1 - 135, signs: ['wlights'], title: 'Traffic lights: straight ahead', text: 'Yellow means stop, unless you can\'t stop safely before the line. Never speed up to beat it.', src: 'lights',
      tip: 'A light that has been green for a while is about to change. Cover the brake, and look both ways even on green, because others run reds.',
      steps: [{ key: 'S', label: 'Stop at the line on yellow or red', done: () => ev('lights1').stopped }, see('5', 'Look right', 12), see('1', 'Look left', 12), { key: 'W', label: 'Go on green', done: () => ev('lights1').crossed }] },
    { at: M.school0 - 60, signs: ['schoolzone'], title: 'School zone: 40 km/h', text: 'Most school zones run 8 to 9:30 am and 2:30 to 4 pm on school days. You must be at 40 when you reach the sign, not after it.', src: 'school',
      tip: 'Children are small and impulsive. Watch the gaps between parked cars and be ready for one to run.',
      steps: [slow(40, 'Down to 40 before the sign')] },
    { at: M.kids - 78, signs: ['kidsflag', 'stopbat'], title: 'Children\'s crossing', text: 'With the flags out, stop before the line and stay stopped until everyone is off the crossing and the supervisor\'s Stop sign is down.', src: 'ped',
      tip: 'At a zebra crossing you may go once people are clear of your path. At a children\'s crossing you wait until it is empty.',
      steps: [{ key: 'S', label: 'Stop before the line', done: () => ev('kids').stopped }, { key: 'W', label: 'Go when it is empty', done: () => !!ev('kids').home }] },
    { at: M.round - 88, signs: ['wround', 'roundabout'], title: 'Roundabout: straight ahead', text: 'Slow down and give way to every vehicle already on the roundabout. Going straight needs no signal on the way in. Signal left as you leave if you can.', src: 'round',
      tip: 'Arrive slowly enough to roll in when there is a gap. Stopping when it is clear holds everyone up.',
      steps: [slow(25), see('5', 'Look right for traffic'), { key: 'W', label: 'Enter with a 3 s gap', done: () => ev('round').crossed }, { key: 'Q', label: 'Signal left as you leave', done: () => S.ind === -1 && TRIP.T.s > M.round + 15 }] },
    { at: M.pullout - 95, signs: ['wside'], title: 'Side road on the left', text: 'You have right of way, but don\'t rely on it. Watch the waiting car\'s front wheels.', src: 'hazard',
      tip: 'Drive as if others will make mistakes. If you can\'t see 5 seconds ahead, slow down.',
      steps: [see('3', 'Check the rear mirror'), { key: 'S', label: 'Be ready to brake', done: () => !!ev('pullout').go && P.brk > 0.1 }] },
    { at: M.tee - 105, signs: ['giveway', 'wtee'], title: 'Give Way sign: turn right', text: 'The road ends here. Give way to everyone on the highway, from both directions. You are joining an 80 km/h road, so wait for a gap of 5 seconds or more.', src: 'inter',
      tip: 'Look right, left, then right again. Judge the gap by time, not distance: at 80 km/h a car covers 22 metres every second.',
      steps: [{ key: 'E', label: 'Right indicator for 3 s', done: () => indFor(1, 3) }, slow(20), see('5', 'Look right', 8), see('1', 'Look left', 8), { key: 'W', label: 'Turn right when clear', done: () => ev('tee').crossed }] },
    { at: M.eighty + 40, modal: false, title: 'Up to speed', src: 'speed', tip: 'Match the speed of the road soon after joining it. Crawling on a clear 80 road loses the speed mark and surprises the drivers behind.',
      steps: [{ key: 'E', label: 'Indicator off', done: ind(0) }, { key: 'W', label: 'Build up to 80 km/h', done: () => kmh() > 70 }] },
    { at: M.bike - 50, signs: ['wbike'], title: 'Cyclist ahead', text: 'Leave at least 1.5 metres when the limit is over 60 km/h, or 1 metre at 60 or less. You may cross the centre line to do it, even an unbroken one, when you can see it is clear.', src: 'bike',
      tip: 'If there isn\'t room, wait behind. A few seconds of patience costs nothing, and the gap must be there for the whole pass.',
      steps: [see('4', 'Right mirror'), see('5', 'Right shoulder'), { key: 'E', label: 'Indicate right', done: () => S.ind === 1 || !!ev('bike').out }, { key: 'D', label: 'Move out, past the centre line', done: () => ev('bike').judged || TRIP.T.l > 1.75 }] },
    { at: M.bend0 - 112, signs: ['wcurve', 'adv55', 'chevron'], title: 'Sharp bend: 55 km/h advised', text: 'The yellow plate is advice for good conditions, not a limit, but a car that ignores it may not hold the road. Finish braking before you turn.', src: 'speed',
      tip: 'Slow in, smooth out: brake in a straight line, look through the bend to where you want to go, then ease the power back on.',
      steps: [see('3', 'Rear mirror'), slow(55, 'Down to 55 before the bend')] },
    { at: M.police - 165, title: 'Stopped police car', text: 'Where the limit is 80 or less, pass a stopped emergency vehicle with flashing lights at no more than 40 km/h. Above 80, slow down as much as is safe and move over if you can.', src: 'emerg',
      tip: 'Don\'t speed up until you are past everyone at the scene. For a siren coming up behind you, move left and let it by.',
      steps: [see('3', 'Rear mirror'), slow(40, 'Down to 40 before you reach it')] },
    { at: M.hundred - 35, signs: ['speed100', 'learner'], title: 'A 100 sign, but not for you', text: 'Learners and red P-platers may not go over 90 km/h, whatever the sign says. Green Ps may do 100.', src: 'speed',
      tip: 'Keep a 3-second gap at the least, and 5 seconds at highway speed.',
      steps: [{ key: 'W', label: 'Build up to 90, no more', done: () => kmh() > 80 }] },
    { at: M.roo - 180, signs: ['wroo'], title: 'Kangaroos about', text: 'If an animal comes onto the road, brake firmly in a straight line. Never swerve: it can put you into a tree or oncoming traffic.', src: 'hazard',
      tip: 'Wildlife moves most at dawn and dusk, and near water. Where there is one kangaroo, expect another.',
      steps: [see('3', 'Rear mirror'), { key: 'S', label: 'Brake, and hold your line', done: () => !!ev('roo').go && P.vx < 12 }] },
    { at: M.ot0 - 80, signs: ['otlane', 'keepleft'], title: 'Overtaking lane', text: 'Keep left unless overtaking. If you pass the caravan, hold Shift + W for full power, stay under 90 and be back in the left lane before the right lane ends.', src: 'over',
      tip: 'Move back in only when you can see the whole front of the other vehicle in your rear-view mirror.',
      steps: [see('3', 'Rear mirror'), see('5', 'Right shoulder', 6), { key: 'E', label: 'Indicate right, move out', done: () => !!ev('ot').moved }, { key: '1', label: 'Left shoulder, then back in', done: () => !!ev('ot').moved && ev('ot').lane === -1 }] },
    { at: M.truck - 20, signs: ['rest'], title: 'Following a truck', text: 'Keep at least 3 seconds behind, and 5 at higher speeds. Pick a post: when the truck passes it, count "one thousand and one, one thousand and two, one thousand and three".', src: 'gap',
      tip: 'If you can\'t see the truck\'s mirrors, its driver can\'t see you. On long trips, stop at the first sign of tiredness: in a 4-second microsleep at 100 km/h a car goes 111 metres.',
      steps: [{ key: 'S', label: 'Hold a gap of 3 s or more', done: () => TRIP.T.gap / Math.max(1, P.vx) > 3 && TRIP.T.gap < 200 }] },
    { at: M.rw80 + 60, signs: ['rwahead', 'speed40'], title: 'Roadworks', text: 'Roadwork speed signs are real limits. Stop for a traffic controller\'s Stop sign and wait until it turns to Slow.', src: 'works',
      tip: 'Stop a few metres back from the controller, and keep to 40 until the end sign, even if nobody is working.',
      steps: [see('3', 'Rear mirror'), slow(40, 'Down to 40 before the sign'), { key: 'S', label: 'Stop for the Stop sign', done: () => ev('works').stopped }, { key: 'W', label: 'Go on Slow, between the cones', done: () => ev('works').crossed }] },
    { at: M.rail - 160, signs: ['wrail', 'crossbuck'], title: 'Level crossing', text: 'Stop when the lights flash. Stay stopped until they go out and the booms are fully up, and only cross if there is room on the other side.', src: 'rail',
      tip: 'A loaded train can take over a kilometre to stop, so it can\'t stop for you. A second train may be coming, so look both ways again.',
      steps: [see('3', 'Rear mirror'), { key: 'S', label: 'Stop at the line', done: () => ev('rail').stopped }, see('5', 'Look right', 12), see('1', 'Look left', 12), { key: 'W', label: 'Cross when the lights stop', done: () => ev('rail').crossed }] },
    { at: M.bridge0 - 125, signs: ['onelane', 'giveway'], title: 'One-lane bridge', text: 'There is a Give Way sign on your side, so anyone coming the other way goes first. Wait at the line until they are off the bridge.', src: 'bridge',
      tip: 'Even with no sign, give way if someone is already coming. A long vehicle may need the whole road.',
      steps: [see('3', 'Rear mirror'), slow(35), { key: 'S', label: 'Wait if a car is coming', done: () => ev('bridge').go && !(ev('bridge').hold) }, { key: 'W', label: 'Cross when it is clear', done: () => ev('bridge').crossed }] },
    { at: M.town2 + 20, signs: ['speed50'], title: 'Back in town', text: 'After highway driving, 50 feels slower than it is, so check the speedometer. Parked cars hide people.', src: 'hazard',
      tip: 'A ball on the road means a child is close behind it. Look under and between parked cars for feet.',
      steps: [{ key: 'S', label: 'Be ready to stop', done: () => !!ev('ball').go && P.vx < 3 }] },
    { at: M.lights2 - 105, signs: ['wlights'], title: 'Turn right at the lights', text: 'With a green light and no arrow, you may turn right, but oncoming traffic goes first. Move into the intersection, keep your wheels straight and wait for a safe gap.', src: 'inter',
      tip: 'Wheels straight while you wait: if someone hits you from behind, you won\'t be pushed into oncoming cars.',
      steps: [{ key: 'E', label: 'Right indicator for 3 s', done: () => indFor(1, 3) }, see('4', 'Right mirror', 10), { key: 'S', label: 'Wait for a 4 s gap', done: () => !!ev('lights2').turned }, { key: 'W', label: 'Turn right', done: () => TRIP.T.s > M.lights2 + 15 }] },
    { at: M.forty2 - 10, signs: ['area40'], title: 'Main street: 40 km/h', text: 'High pedestrian activity areas are 40 km/h, and some are 30, at all times.', src: 'speed',
      tip: 'White reversing lights or exhaust from a parked car mean it is about to move. The driver probably can\'t see you.',
      steps: [slow(40, 'Hold 40 or less'), { key: 'S', label: 'Stop for the reversing car', done: () => !!ev('reverse').in }] },
    { at: M.leftturn - 80, signs: ['wcross'], title: 'Next left, watch for people', text: 'When you turn at an intersection, give way to pedestrians crossing the road you are turning into, with or without lights.', src: 'inter',
      tip: 'This is one of the most misunderstood rules in NSW. It doesn\'t apply at roundabouts, but you still must not hit anyone.',
      steps: [{ key: 'Q', label: 'Left indicator for 3 s', done: () => indFor(-1, 3) }, see('2', 'Left mirror', 10), see('1', 'Left shoulder', 10), { key: 'S', label: 'Let people finish crossing', done: () => !!ev('leftturn').done || !!ev('leftturn').through }] },
    { at: M.pull0 - 40, title: 'Pull over and stop', text: 'Pick a clear spot on the left, signal for 3 seconds, and stop beside the kerb without touching it: 500 mm or less away.', src: 'book',
      tip: 'Check the mirror and shoulder before you move left. Bikes often ride there.',
      steps: [{ key: 'Q', label: 'Left indicator for 3 s', done: () => indFor(-1, 3) }, see('2', 'Left mirror', 10), see('1', 'Left shoulder', 10), { key: 'S', label: 'Stop close to the kerb', done: () => TRIP.T.l < -0.45 && P.vx < 0.1 }] },
  ];
  const hints = C.map((c, i) => ({ id: 'trip' + i, title: c.title, text: c.text, tip: c.modal === false ? '' : `Worth knowing: ${c.tip}`, signs: c.signs, modal: c.modal, steps: c.steps, when: () => TRIP.T.s >= c.at && zone().i >= i - 1 && zone().i <= i && TRIP.T.s < (TRIP.Z[i + 1] ? TRIP.Z[i + 1].from : ROUTE.len) }));

  // tips for the results card: zones where something was lost
  const tips = S => [...new Map(S.zones.filter(z => Object.values(z.why).length).map(z => [z.i, { name: z.name, text: C[z.i].tip }])).values()].slice(0, 8);

  // the guide: [heading, [[signs, title, text, source], ...]]
  const BOOK = [
    ['Speed', [
      [['speed50', 'speed100'], 'Default limits', '50 km/h in built-up areas and 100 km/h on other roads, unless a sign says otherwise.', 'speed'],
      [['learner'], 'Licence limits', 'Learner and P1 (red P): 90 km/h. P2 (green P): 100 km/h. These apply even where the sign is higher.', 'speed'],
      [['schoolzone'], 'School zones', '40 km/h, usually 8 to 9:30 am and 2:30 to 4 pm on school days, including pupil-free days. Some schools have other times, so read the sign.', 'school'],
      [['area40'], 'High pedestrian activity areas', '30 or 40 km/h. Shared zones are 10 km/h and pedestrians have right of way.', 'speed'],
      [['adv55'], 'Yellow advisory speeds', 'Advice for a hazard such as a bend, in good conditions. Go slower in rain or at night.', 'speed'],
      [[], 'Buses with flashing lights', 'Don\'t pass a bus showing "40 when lights flash" at more than 40 km/h while its lights are flashing.', 'speed'],
    ]],
    ['Giving way', [
      [['giveway'], 'Give Way signs', 'Slow down, look both ways and stop if you need to.', 'inter'],
      [['wtee'], 'T-intersections', 'If your road ends, give way to all vehicles on the road that continues, unless signs say otherwise.', 'inter'],
      [['roundabout'], 'Roundabouts', 'Give way to all vehicles already on it. Signal left or right on approach if turning, nothing if going straight, and left as you leave where practical.', 'round'],
      [['pedx'], 'Pedestrian crossings', 'Give way to people on the crossing, and never overtake a vehicle that is stopping for them.', 'ped'],
      [['kidsflag'], 'Children\'s crossings', 'When the flags are out, stop and stay stopped until everyone has left the crossing.', 'ped'],
      [[], 'Turning', 'Give way to pedestrians crossing the road you turn into. When turning right, give way to oncoming vehicles going straight or turning left.', 'inter'],
      [['buses'], 'Buses pulling out', 'Give way to a bus with a "Give way to buses" sign that is signalling right and about to move in front of you.', 'merge'],
      [['onelane'], 'Narrow bridges', 'With a Give Way sign, give way to vehicles coming the other way. Without one, still give way to approaching vehicles.', 'bridge'],
    ]],
    ['Signals, crossings and people directing traffic', [
      [['wlights'], 'Yellow light', 'Stop, unless you can\'t stop safely before the line. Turning left on red is only allowed where a sign permits it.', 'lights'],
      [['crossbuck'], 'Level crossings', 'Stop for flashing lights, a moving or lowered boom, or a Stop sign. Never queue on the tracks, or stop within 20 m of them.', 'rail'],
      [['rwahead', 'stopbat'], 'Roadworks', 'Temporary limits are legal limits. Obey traffic controllers\' Stop and Slow signs.', 'works'],
      [[], 'Emergency vehicles', 'Limit 80 or less: pass a stopped one with flashing lights at 40 km/h. Limit over 80: slow down safely and move over. Let an approaching one through.', 'emerg'],
    ]],
    ['Sharing and passing', [
      [['wbike'], 'Cyclists', 'Leave 1 m at 60 km/h or less, and 1.5 m above 60. You may cross centre lines, even unbroken ones, if it is clear and safe.', 'bike'],
      [['keepleft'], 'Keep left', 'On roads over 80 km/h, or where the sign is up, keep out of the right lane unless you are overtaking, turning right or avoiding something.', 'over'],
      [[], 'Overtaking', 'Never across an unbroken centre line, near a crest or bend, or at a crossing or intersection. Stay under the limit the whole time.', 'over'],
      [['wmerge'], 'Merging', 'If your marked lane ends and you cross a broken line, give way to the lane you enter. Where the lines simply stop, the car in front goes first, like a zip.', 'merge'],
    ]],
    ['Driving tips worth learning', [
      [[], 'The 3-second gap', 'Count 3 seconds behind the car ahead, 4 or more in the wet, on gravel or at night, and 5 at higher speeds.', 'gap'],
      [[], 'Look 5 seconds ahead', 'If you can\'t see at least 5 seconds up the road, slow down.', 'hazard'],
      [['wroo'], 'Animals', 'Brake in a controlled way and never swerve. Take more care at dawn and dusk, and near water. For injured wildlife call WIRES on 1300 094 737.', 'country'],
      [['rest'], 'Tiredness', 'Plan regular breaks and pull over at the first signs. A 20-minute nap helps. At 100 km/h, a 4-second microsleep covers 111 metres.', 'country'],
      [['wslip'], 'Rain and floods', 'Slow down, brake gently and use low beam. Never drive through floodwater.', 'country'],
      [[], 'Headlights', 'Dip high beam within 200 m of another vehicle, whether it is coming towards you or you are behind it. Fog lights are only for fog, mist or poor visibility.', 'top10'],
      [[], 'Phones', 'Learners and P-platers can\'t use a phone at all while driving, not even hands-free or for maps.', 'top10'],
      [[], 'Before a long drive', 'Check tyres, lights, wipers, oil, coolant and fuel. Tell someone your route, and carry water where there is no phone coverage.', 'country'],
    ]],
  ];
  function render() {
    const box = document.querySelector('#gBody'); if (box.childElementCount) return;
    const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s) e.textContent = s; return e; };
    for (const [h, rows] of BOOK) {
      box.append(el('h2', '', h));
      for (const [signs, title, text, src] of rows) { const r = el('div', 'rule'), p = el('div', 'pics'), d = el('div'); signs.forEach(id => p.append(SIGNS.canvas(id, signs.length > 1 ? 52 : 66))); const a = el('a', '', SRC[src][0]); a.href = SRC[src][1]; a.target = '_blank'; a.rel = 'noopener'; d.append(el('b', '', title), document.createTextNode(text + ' '), a); r.append(p, d); box.append(r); }
    }
    box.append(el('p', 'note', 'Checked on 31 December 2026. This is a learning aid, not legal advice: rules change, so check the linked page before relying on one.'));
  }
  document.querySelector('#bGuide').onclick = () => { render(); document.querySelector('#guide').hidden = false; };
  document.querySelector('#bGuideX').onclick = () => { document.querySelector('#guide').hidden = true; };

  // the car's nav screen: a heading-up map of the next stretch. g is a 256 x 154 canvas context.
  TRIP.nav = g => {
    const p = TRIP.T, w = 256, h = 154, c = Math.cos(P.psi), s = Math.sin(P.psi), k = 0.42, to = q => { const dx = q.x - P.x, dz = q.z - P.z; return [w / 2 + (dx * c - dz * s) * k, h * 0.74 + (dx * s + dz * c) * k]; };
    g.fillStyle = '#0d1724'; g.fillRect(0, 0, w, h);
    const path = (a, b, col, lw) => { g.beginPath(); for (let q = a; q <= b; q += 8) { const v = to(ROUTE.at(q, 0)); q === a ? g.moveTo(...v) : g.lineTo(...v); } g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); };
    g.strokeStyle = '#3b4f68'; g.lineWidth = 6; for (const j of ROUTE.J) if (Math.abs(j.s - p.s) < 400) for (const a of j.arms) { const f = ROUTE.fwd(a.a), A = to({ x: j.cx, z: j.cz }), Bq = to({ x: j.cx + f[0] * a.len, z: j.cz + f[1] * a.len }); g.beginPath(); g.moveTo(...A); g.lineTo(...Bq); g.stroke(); }
    path(Math.max(0, p.s - 160), Math.min(ROUTE.len, p.s + 380), '#3b4f68', 8); path(p.s, Math.min(ROUTE.len, p.s + 380), '#4fb3e8', 4);
    g.fillStyle = '#ff7a1a'; g.beginPath(); g.moveTo(w / 2, h * 0.74 - 9); g.lineTo(w / 2 + 7, h * 0.74 + 7); g.lineTo(w / 2 - 7, h * 0.74 + 7); g.fill();
    g.fillStyle = '#cbedfd'; g.font = '700 15px Arial'; g.textAlign = 'left'; g.fillText(((ROUTE.len - p.s) / 1000).toFixed(1) + ' km to go', 8, 18);
  };
  COURSES.trip = { zones: TRIP.Z, hints, title: 'Road Trip', limit: () => TRIP.limit(), hello: 'This is the road trip. When you are ready, move off and follow the road ahead.', tips };
  return { C, BOOK, SRC };
})();
