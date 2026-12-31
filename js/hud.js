// On-screen HUD, examiner voice, hint card and hint bar, and the results card.
'use strict';
const HUD = (() => {
  let voice = true;
  const LOOKS = [['1', 'Left shoulder', 1.95, 0, 1.15], ['2', 'Left mirror', 1.02, -0.09, 0.5], ['3', 'Rear mirror', 0.53, 0.28, 0.5], ['4', 'Right mirror', -0.63, -0.13, 0.5], ['5', 'Right shoulder', -1.95, 0, 1.15]];
  $('#looks').innerHTML = LOOKS.map(l => `<span id="lk${l[0]}"><b>${l[0]}</b>${l[1]}</span>`).join('');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function say(t) {
    $('#say small').textContent = t;
    if (!voice) return;
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'en-AU'; u.rate = 1.02; speechSynthesis.speak(u); } catch (e) { }
  }
  function toggleVoice() { voice = !voice; if (!voice) try { speechSynthesis.cancel(); } catch (e) { } }
  function log(cls, txt) {
    if (mode !== 'practice' && cls !== 'fail') return;
    const d = document.createElement('div'); d.className = cls; d.textContent = txt;
    const l = $('#log'); l.prepend(d); while (l.children.length > 5) l.lastChild.remove(); setTimeout(() => d.remove(), 9000);
  }

  // ---- hints ----
  const chip = s => `<span class="chip" data-k="${esc(s.key.toLowerCase())}"><kbd>${esc(s.key)}</kbd>${esc(s.label)}</span>`;
  function openHint(h) {
    S.paused = true;
    $('#hTitle').textContent = h.title; $('#hText').textContent = h.text || ''; $('#hTip').textContent = h.tip || ''; $('#hTip').hidden = !h.tip;
    const pic = $('#hSigns'); pic.replaceChildren(...(h.signs || []).map(id => SIGNS.canvas(id, 84)));
    $('#hSteps').innerHTML = h.steps.map(s => `<li><kbd>${esc(s.key)}</kbd>${esc(s.label)}</li>`).join('');
    $('#hint').hidden = false; $('#bHint').focus();
    try { speechSynthesis.pause(); } catch (e) { }
  }
  function closeHint() {
    if ($('#hint').hidden) return;
    $('#hint').hidden = true; S.paused = false; cv.focus();
    try { speechSynthesis.resume(); } catch (e) { }
  }
  let barFor = null;
  function drawHintBar() {
    const bar = $('#hintbar'), h = S && mode === 'practice' ? S.hint : null;
    if (!h) { bar.hidden = true; barFor = null; return; }
    if (barFor !== h) { bar.innerHTML = `<span class="t">${esc(h.title)}</span>` + h.steps.map(chip).join(''); barFor = h; }
    bar.hidden = false;
    const chips = bar.querySelectorAll('.chip');
    h.steps.forEach((s, i) => {
      const k = s.key.toLowerCase(), live = KEYS[k] || (S.pressed[k] !== undefined && S.t - S.pressed[k] < 0.7);
      const done = !!s.done();   // toggle(name, undefined) would flip the class every frame
      chips[i].classList.toggle('done', done); chips[i].classList.toggle('live', !!live && !done);
    });
  }

  // ---- per-frame HUD ----
  let blinkOn = false, frame = 0, shownLim = 0, shownFor = '';
  function update() {
    const kmh = Math.round(Math.abs(P.vx) * 3.6), sp = $('#spd');
    sp.textContent = kmh; const lim = COURSES[course].limit(); sp.classList.toggle('over', kmh >= lim + 3);
    if (lim !== shownLim || course !== shownFor) { shownLim = lim; shownFor = course; const sg = course === 'trip' ? TRIP.sign()[1] : lim; $('#limit b').textContent = sg; $('#limit').classList.toggle('l3', sg > 99); $('#lcap').hidden = sg <= lim; }
    if (course === 'trip' && frame % 10 === 0) { const z = S.zones[S.zones.length - 1]; $('#prog').innerHTML = `<b>Zone ${z.i + 1} of ${COURSES.trip.zones.length}</b> ${esc(z.name)}<i style="width:${(TRIP.T.s / ROUTE.len * 100).toFixed(1)}%"></i>`; }
    const gearTxt = P.dir < 0 ? 'R' : 'D' + P.gear;
    $('#gear').textContent = gearTxt;
    const b = S.ind !== 0 && Math.floor((S.t - S.indSince) / 0.4) % 2 === 0;
    if (b !== blinkOn && S.ind !== 0) AUDIO.tick(b); blinkOn = b;
    $('#il').classList.toggle('on', S.ind === -1 && b); $('#ir').classList.toggle('on', S.ind === 1 && b);
    for (const l of LOOKS) { const el = $('#lk' + l[0]); el.classList.toggle('held', l[0] in S.held); el.classList.toggle('recent', S.look[l[0]] !== undefined && S.t - S.look[l[0]] < 6); }
    drawHintBar();
    if (frame++ % 3 === 0) CARS.drawCluster(Math.abs(P.vx) * 3.6, P.rpm, gearTxt, S.ind, b);
    if (frame % 15 === 0) CARS.drawNav(P.x, P.z, P.psi, course === 'trip' ? TRIP.nav : undefined);
  }

  function finish(title) {
    if (S.done) return; S.done = true; GAME.stop();
    const sc = score(), passed = !S.offRoute && !S.fails.length && sc.pct >= 90 && title === 'Drive complete';
    S.result = { title, passed, ...sc };
    const rt = $('#rTitle'); rt.textContent = title; const tag = document.createElement('span'); const part = title === 'Practice ended'; tag.className = 'tag ' + (passed ? 'pass' : part ? 'partt' : 'failt'); tag.textContent = passed ? 'Pass' : part ? 'Zones skipped' : 'Fail'; rt.append(tag);
    $('#rSub').textContent = (S.offRoute || (S.fails.length ? `${S.fails.length} fail item${S.fails.length > 1 ? 's' : ''}.` : 'No fail items.')) + (mode === 'test' ? ' Test mode.' : ' Practice mode.');
    $('#score').textContent = `${sc.pct}% (${sc.actual} of ${sc.possible} marks)`;
    let h = '';
    if (S.failItems.length) h += '<h2>Fail items</h2><ul>' + S.failItems.map(f => `<li class="fail">${esc(f.label)}<em>fail item ${f.item}, ${esc(f.zone.toLowerCase())}</em></li>`).join('') + '</ul>';
    const cell = (z, a) => a === 'H' || a === 'R' ? (z.box.H ? (a === 'H' || z.box.R ? '✓' : '○') : '–') : (z.box[a] ? '✓' : '○');
    h += '<h2>Zones</h2><div class="scroll"><table class="zt"><thead><tr><th>Zone</th>' + AREAS.map(a => `<th title="${AREA_NAMES[a]}">${a}</th>`).join('') + '</tr></thead><tbody>'
      + S.zones.map(z => `<tr><td>${z.i + 1}. ${esc(z.name)}</td>` + AREAS.map(a => { const c = cell(z, a); return `<td class="${c === '○' ? 'miss' : ''}">${c}</td>`; }).join('') + '</tr>').join('') + '</tbody></table></div>';
    const whys = S.zones.flatMap(z => Object.entries(z.why).map(([a, w]) => `<li class="bad">${esc(z.name)}, ${esc(AREA_NAMES[a].toLowerCase())}<em>${esc(w)}</em></li>`));
    if (whys.length) h += '<ul>' + whys.join('') + '</ul>';
    h += '<p class="legend">S speed management, P road position, D decision making, H hazard present, R responding to hazards, C vehicle control. ✓ shown, ○ not shown, – no hazard in that zone.</p>';
    if (S.checks.length) h += `<h2>Signals and observation</h2><p class="legend">Signal errors: ${S.counts.signal}. Observation errors: ${S.counts.obs}. Three of either kind is a fail item.</p><ul>` + S.checks.map(c => `<li class="${c.ok ? 'ok' : 'bad'}">${esc(c.label)}${c.ok ? '' : `<em>${esc(c.why)}</em>`}</li>`).join('') + '</ul>';
    const tips = COURSES[course].tips ? COURSES[course].tips(S) : [];
    if (tips.length) h += '<h2>Worth learning from this drive</h2><ul>' + tips.map(t => `<li class="tip">${esc(t.text)}<em>${esc(t.name)}</em></li>`).join('') + '</ul>';
    $('#rNote').textContent = `Scored like the real test: each zone is marked for speed, position, decisions, hazards and control, and a pass needs 90% of the marks with no fail items. Three missed signals or three missed observation checks is a fail item. ` + (course === 'trip' ? 'This route has 25 zones, as on the real test sheet.' : 'This route has 7 zones; the real test has 25.');
    $('#rBody').innerHTML = h; $('#hint').hidden = true; $('#res').hidden = false; $('#hud').hidden = true;
    say(passed ? 'That is the end of the drive. Well done.' : 'That is the end of the drive.');
  }
  return { LOOKS, say, log, openHint, closeHint, update, finish, toggleVoice };
})();
