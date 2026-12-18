'use strict';
(function () {
  const { $, el } = window.CTC.shared;

  const TIER = { definitive: 'definitive care', stabilisation: 'stabilisation only', unknown: 'unknown' };
  let waypoints = [];
  let run = null; // { id, t0, timer }

  const kmOf = (name) => {
    const w = waypoints.find((x) => x.name.startsWith(name));
    return w ? Number(w.km.toFixed(1)) : null;
  };

  const SCENARIOS = [
    {
      id: 'unresponsive',
      title: 'Rider unresponsive, high speed',
      desc: 'Two-wheeler at about 70 km/h near Maduranthakam. The phone senses a hard impact. The rider cannot respond.',
      build: () => ({ source: 'rider', vehicle: 'two_wheeler', highwayRef: { km: kmOf('Maduranthakam') }, speedBeforeKmh: 70, peakG: 9, conscious: false }),
    },
    {
      id: 'bystander',
      title: 'Bystander, three people hurt',
      desc: 'A passer-by near Guduvanchery reports heavy bleeding and three people hurt. No phone sensor data.',
      build: () => ({ source: 'bystander', vehicle: 'unknown', highwayRef: { km: kmOf('Guduvanchery') }, bleeding: true, people: 3, conscious: null }),
    },
    {
      id: 'minor',
      title: 'Minor fall at low speed',
      desc: 'Two-wheeler at about 25 km/h near Tambaram. A lower-risk case to show the app does not over-react.',
      build: () => ({ source: 'rider', vehicle: 'two_wheeler', highwayRef: { km: kmOf('Tambaram') }, speedBeforeKmh: 25, peakG: 4.5, conscious: null }),
    },
  ];

  function addStep(text) {
    const s = ((Date.now() - run.t0) / 1000).toFixed(1);
    $('#timeline').append(el('li', null, `${s} s: ${text}`));
  }

  function finish() {
    clearInterval(run.timer);
    $('#countdown-line').classList.add('hidden');
  }

  function start(sc) {
    if (run && run.timer) clearInterval(run.timer);
    const waitS = Number($('#window').value);
    run = { id: null, t0: Date.now(), timer: null };
    $('#run').classList.remove('hidden');
    $('#run-title').textContent = sc.title;
    $('#run-desc').textContent = `${sc.desc} (SIMULATED)`;
    $('#timeline').replaceChildren();
    $('#total').classList.add('hidden');
    $('#countdown-line').classList.remove('hidden');
    addStep('Impact detected (simulated). Cancel window opens.');

    let left = waitS;
    $('#countdown').textContent = String(left);
    run.timer = setInterval(async () => {
      left -= 1;
      $('#countdown').textContent = String(Math.max(left, 0));
      if (left > 0) return;
      finish();
      const current = run;
      const sentAt = Date.now();
      addStep('No cancel. Alert sent.');
      try {
        const body = {
          ...sc.build(),
          simulated: true,
          timing: { impactAt: run.t0, cancelWindowEndedAt: sentAt, sentAt },
        };
        const r = await fetch('/api/alert', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const out = await r.json();
        if (current !== run) return;
        if (!r.ok) return addStep(`Server refused the alert: ${out.error}`);
        run.id = out.id;
        window.dispatchEvent(new Event('practice-refresh'));
        const c = out.card;
        const doneAt = Date.now();
        const rt = c.routing;
        if (out.merged) return addStep('Duplicate scenario merged with an earlier alert. Clear demo alerts to time a fresh run.');
        if (!rt) return addStep('No eligible hospital in this dataset. No hospital pre-alert was created.');
        addStep(`Server worked out the place (about km ${c.where.highwayRef ? c.where.highwayRef.km : '?'}) and rated it ${c.triage.level}.`);
        addStep(`First stop: ${rt.chosen.name} (${rt.chosen.distanceKm} km, about ${rt.chosen.etaMin} min).`);
        if (rt.onward) addStep(`Then transfer to ${rt.onward.name}, about ${rt.onward.transferEtaMin} min more.`);
        window.CTC.shared.routeNotes(rt).slice(0, -1).forEach((n) => addStep(n));
        addStep('Pre-alert shown on the hospital screen below (mock notification).');
        const total = ((doneAt - run.t0) / 1000).toFixed(1);
        const t = $('#total');
        t.textContent = `Impact to simulated pre-alert: ${total} s, of which ${waitS} s is the cancel window. Server work took ${out.notifiedAt - out.receivedAt} ms. Includes connection time. No real dispatch.`;
        t.classList.remove('hidden');
        $('#list').scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch {
        if (current === run) addStep('Could not complete this scenario. Check the connection and try again.');
      }
    }, 1000);
  }

  $('#cancel-btn').addEventListener('click', () => {
    if (!run) return;
    finish();
    addStep("Rider pressed \"I'm OK\". No alert sent. This is how false alarms are stopped.");
    fetch('/api/falsealarm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason: 'demo_cancelled' }) }).catch(() => {});
  });

  $('#reset-btn').addEventListener('click', () => {
    if (run) finish();
    run = null;
    fetch('/api/demo/reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    $('#run').classList.add('hidden');
  });

  // Close the loop in the timeline when the hospital presses "Mark received".
  window.addEventListener('practice-event', ({ detail }) => {
    if (run && detail.id === run.id && detail.ack && !run.acked) {
      run.acked = true;
      addStep(`Hospital marked it received, ${detail.ack.secondsAfterNotified} s after the pre-alert.`);
    }
  });

  function renderComparison(d) {
    $('#cmp-warning').textContent = d.warning;
    const sum = $('#cmp-summary');
    sum.replaceChildren();
    for (const level of ['High', 'Medium']) {
      const s = d.summary[level];
      let text = `${level} priority, ${s.points} points along the corridor: the nearest hospital is skipped at ${s.nearestSkipped}. ` +
        `Plans: ${s.twoStage} two-stage, ${s.direct} direct, ${s.single} single stop, ${s.none} with no capable hospital known.`;
      if (s.twoStage) {
        text += ` In the two-stage cases first care starts about ${s.meanFirstCareEarlierMin} min earlier on average than driving straight to definitive care, ` +
          `but definitive care is reached about ${s.meanDefinitiveLaterMin} min later (including an assumed handover time).`;
      }
      const box = el('div', 'stat ' + level);
      box.append(el('h3', null, level + ' priority'), el('p', null, text));
      sum.append(box);
    }
    const body = $('#cmp-body');
    body.replaceChildren();
    const label = (h, mins) => `${h.name} (${TIER[h.tier] || h.tier}, ${mins} min)`;
    for (const r of d.rows) {
      let plan;
      if (r.plan === 'two_stage') plan = `Stabilise at ${label(r.first, r.first.etaMin)}, then ${r.onward.name} (+${r.onward.transferEtaMin} min, ${r.viaTotalMin} min total)`;
      else if (r.plan === 'direct') plan = `Straight to ${label(r.first, r.first.etaMin)}`;
      else if (r.plan === 'single') plan = label(r.first, r.first.etaMin);
      else plan = 'No capable hospital known';
      const tr = el('tr');
      tr.append(
        el('td', null, String(r.km)),
        el('td', null, r.nearTown || ''),
        el('td', null, r.level),
        el('td', null, label(r.nearest, r.nearest.etaMin)),
        el('td', null, plan),
        el('td', null, r.directMin === null ? 'No definitive hospital known' : `${r.directMin} min`)
      );
      body.append(tr);
    }
  }

  Promise.all([fetch('/api/hospitals').then((r) => r.json()), fetch('/api/comparison').then((r) => r.json())]).then(([h, c]) => {
    waypoints = h.corridor.waypoints;
    const box = $('#scenarios');
    for (const sc of SCENARIOS) {
      const b = el('button', 'option');
      b.append(el('strong', null, sc.title), el('span', null, sc.desc));
      b.type = 'button';
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => {
        box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        start(sc);
      });
      box.append(b);
    }
    renderComparison(c);
    window.CTC.explore(h, c);
  }).catch(() => {
    $('#scenarios').textContent = 'Scenarios are temporarily unavailable. ';
    const retry = el('button', '', 'Try again');
    retry.addEventListener('click', () => location.reload());
    $('#scenarios').append(retry);
  });
})();
