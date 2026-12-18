'use strict';
(function () {
  const { $, el } = window.CTC.shared;
  const TIER = (window.CTC && window.CTC.shared && window.CTC.shared.TIER) || {};
  const CORRIDOR_KM = 108;

  let waypoints = [];
  let token = 0;       // changes on restart/skip so old scenes stop
  let paused = false;
  let t0 = 0, pausedAt = 0, pausedTotal = 0, clockTimer = null;
  let sceneIdx = -1;
  let skipTo = null;

  const kmOf = (name) => {
    const w = waypoints.find((x) => x.name.startsWith(name));
    return w ? Number(w.km.toFixed(1)) : 0;
  };

  function setPin(km, crash) {
    $('#pin').style.left = Math.max(0, Math.min(100, (km / CORRIDOR_KM) * 100)) + '%';
    $('#pin').classList.toggle('crash', !!crash);
  }

  function tile(title, text, cls, big) {
    const t = el('div', 'tile' + (cls ? ' ' + cls : ''));
    t.append(el('h3', null, title), el('p', big ? 'big' : null, text));
    return t;
  }

  // Waits ms, honouring pause. Throws if the scene was cancelled.
  function wait(ms, my) {
    return new Promise((resolve, reject) => {
      let left = ms;
      const tick = () => {
        if (my !== token) return reject(new Error('cancelled'));
        if (!paused) left -= 100;
        if (left <= 0) return resolve();
        setTimeout(tick, 100);
      };
      tick();
    });
  }

  function show(title, caption) {
    $('#scene-title').textContent = title;
    $('#caption').textContent = caption;
    $('#detail').replaceChildren();
  }

  const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).then(async (r) => ({ ok: r.ok, data: await r.json() }));

  let last = null; // result of the alert, shared between scenes

  const SCENES = [
    {
      name: 'The problem', run: async (my) => {
        setPin(kmOf('Maduranthakam'), false);
        show('A rider falls on an empty highway', 'A rider on GST Road cannot call for help. Who can report the crash, and which hospital can receive the patient?');
        await wait(4500, my);
        const d = $('#detail');
        d.append(tile('Deaths per 100 accidents, India, 2005 to 2024', '21.6 to 36.3', 'red', true), tile('Source', 'Figures quoted on the IIT Madras Road Safety Hackathon 2027 page. Check them against MoRTH before relying on them.', ''));
        await wait(6000, my);
      },
    },
    {
      name: 'Impact detected', run: async (my) => {
        show('The phone senses the crash', 'A hard impact, a fast ride just before it, and then stillness. This crash is simulated.');
        setPin(kmOf('Maduranthakam'), true);
        const d = $('#detail');
        d.append(tile('Speed before impact', '70 km/h', '', true), tile('Impact', '9 g', 'red', true), tile('After the impact', 'Not moving', ''));
        await wait(3500, my);
        $('#caption').textContent = 'The rider gets a short window to press "I\'m OK". Nobody presses it. Window shortened to 5 seconds for the film.';
        const c = tile('Cancel window', '5', 'green', true);
        d.append(c);
        for (let s = 5; s >= 1; s--) {
          c.querySelector('p').textContent = String(s);
          await wait(1000, my);
        }
        c.querySelector('p').textContent = '0';
      },
    },
    {
      name: 'Alert sent', run: async (my) => {
        show('The alert goes out', 'The app sends the position as a highway marker, the speed, the impact and a first priority rating. This is a mock alert.');
        const sentAt = Date.now();
        const { ok, data } = await post('/api/alert', {
          source: 'rider', vehicle: 'two_wheeler', highwayRef: { km: kmOf('Maduranthakam') },
          speedBeforeKmh: 70, peakG: 9, conscious: false, simulated: true,
          timing: { impactAt: sentAt - 5000, cancelWindowEndedAt: sentAt, sentAt },
        });
        if (my !== token) throw new Error('cancelled');
        if (!ok) { $('#detail').append(tile('Server refused the alert', String(data.error), 'red')); return wait(4000, my); }
        last = data;
        const c = data.card;
        const d = $('#detail');
        d.append(
          tile('Place', `About km ${c.where.highwayRef ? c.where.highwayRef.km : '?'} of the corridor, near ${c.where.nearTown || 'unknown'}`, ''),
          tile('Priority hint', `${c.triage.level} (a hint for people, not a diagnosis)`, c.triage.level === 'High' ? 'red' : ''),
          tile('Server work', `${data.notifiedAt - data.receivedAt} ms`, 'green', true)
        );
        await wait(6500, my);
      },
    },
    {
      name: 'Where to take them', run: async (my) => {
        const rt = last && last.card && last.card.routing;
        if (!rt) { show('Routing unavailable', 'No hospital data to route with. The app says to call 112.'); return wait(4000, my); }
        const showMins = $('#mins').checked;
        show('Not always the nearest hospital', 'The nearest hospital may not be able to treat a serious injury. The app picks by what each hospital can do, and plans a second stop if needed.');
        await wait(3500, my);
        const d = $('#detail');
        const label = (h, m) => `${h.name} (${TIER[h.tier] || h.tier}${showMins && m != null ? ', about ' + m + ' min' : ''})`;
        d.append(tile('Nearest hospital', label(rt.nearest, rt.nearest.etaMin), ''));
        d.append(tile('First stop chosen', label(rt.chosen, rt.chosen.etaMin), 'green'));
        if (rt.onward) d.append(tile('Then transfer to', label(rt.onward, rt.onward.transferEtaMin), 'green'));
        d.append(tile('Plan', (window.CTC.shared.PLAN && window.CTC.shared.PLAN[rt.plan]) || rt.plan, ''));
        d.append(tile('Data status', 'Placeholder hospital data, not verified. Real times need a measured handover and verified hospitals.', 'red'));
        await wait(10000, my);
      },
    },
    {
      name: 'Hospital sees it', run: async (my) => {
        if (!last?.card?.routing) {
          show('No hospital pre-alert', 'No destination was available for this scenario.');
          return wait(3500, my);
        }
        show('The hospital is told before the patient arrives', 'The pre-alert appears on the hospital screen. A staff member marks it received. The alert is also available as a standard CAP file for other systems.');
        await wait(3500, my);
        if (last && last.id) {
          const r = await post(`/api/events/${last.id}/ack`);
          if (my !== token) throw new Error('cancelled');
          const d = $('#detail');
          d.append(tile('Hospital screen', 'Pre-alert received (mock)', 'green'));
          if (r.ok) d.append(tile('Acknowledged', `${r.data.ack.secondsAfterNotified} s after the pre-alert`, ''));
          const a = el('a', null, 'Download the alert as a CAP file');
          a.href = `/api/events/${last.id}/cap`;
          a.setAttribute('download', '');
          const t = tile('CAP export', '', '');
          t.querySelector('p').append(a, el('span', 'small', ' (status: Exercise, no personal data)'));
          d.append(t);
        }
        await wait(8000, my);
      },
    },
    {
      name: 'False alarm', run: async (my) => {
        setPin(kmOf('Tambaram'), false);
        show('A fall is not always a crash', 'If the rider presses "I\'m OK" in the window, nothing is sent. Dropping the phone or braking hard should not call anyone.');
        await wait(3500, my);
        await post('/api/falsealarm', { reason: 'film_cancelled' });
        if (my !== token) throw new Error('cancelled');
        $('#detail').append(tile('Rider pressed "I\'m OK"', 'No alert sent', 'green'));
        await wait(5000, my);
      },
    },
    {
      name: 'What is real', run: async (my) => {
        show('What the pilot must measure', 'Compare time to first and final destinations. Measure missed alerts and false alarms on real devices before considering deployment.');
        const d = $('#detail');
        d.append(
          tile('Real in this repository', 'The crash detector, the routing rules, the server, the hospital screen, the CAP export and the automated tests.', 'green'),
          tile('Not yet done', 'Results from a real phone, verified hospital data, a measured handover time, a real link to 112.', 'red'),
          tile('Simulated here', 'The crash, the 112 call and the hospital notification.', '')
        );
        await wait(12000, my);
      },
    },
  ];

  function renderSteps(active) {
    const ol = $('#steps');
    ol.replaceChildren();
    SCENES.forEach((s, i) => ol.append(el('li', i < active ? 'done' : i === active ? 'now' : '', s.name)));
  }

  function fmt(ms) {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  function startClock() {
    clearInterval(clockTimer);
    t0 = Date.now(); pausedTotal = 0; pausedAt = 0;
    clockTimer = setInterval(() => {
      if (paused) return;
      $('#clock').textContent = fmt(Date.now() - t0 - pausedTotal);
    }, 250);
  }

  async function play(from) {
    const my = ++token;
    paused = false;
    $('#pause').textContent = 'Pause';
    $('#play').disabled = true;
    $('#pause').disabled = false;
    $('#skip').disabled = false;
    $('#restart').disabled = false;
    if (from === 0) {
      await post('/api/demo/reset');
      last = null;
      startClock();
    }
    for (let i = from; i < SCENES.length; i++) {
      sceneIdx = i;
      renderSteps(i);
      try {
        await SCENES[i].run(my);
      } catch (e) {
        if (my !== token) return; // replaced by a newer run
        show('Something went wrong', 'The film stopped because of an error: ' + e.message);
        break;
      }
    }
    if (my !== token) return;
    renderSteps(SCENES.length);
    clearInterval(clockTimer);
    $('#play').disabled = false;
    $('#play').textContent = 'Play again';
    $('#pause').disabled = true;
    $('#skip').disabled = true;
  }

  $('#play').addEventListener('click', () => { $('#play').textContent = 'Play film'; play(0); });
  $('#restart').addEventListener('click', () => play(0));
  $('#skip').addEventListener('click', () => { if (sceneIdx + 1 < SCENES.length) play(sceneIdx + 1); });
  $('#pause').addEventListener('click', () => {
    paused = !paused;
    $('#pause').textContent = paused ? 'Resume' : 'Pause';
    if (paused) pausedAt = Date.now(); else pausedTotal += Date.now() - pausedAt;
  });

  fetch('/api/hospitals').then((r) => r.json()).then((h) => {
    waypoints = h.corridor.waypoints;
    renderSteps(-1);
    if (location.hash === '#record') {
      document.body.classList.add('recording');
      document.addEventListener('keydown', e => { if (e.key === 'Enter' && !$('#play').disabled) play(0); });
    }
    setPin(0, false);
  }).catch(() => { $('#caption').textContent = 'Could not load data from the server.'; });
})();
