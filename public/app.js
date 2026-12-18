'use strict';
(function () {
  const { $, el } = window.CTC.shared;

  const CANCEL_SECONDS = 20;
  const DEMO_POS = { lat: 12.9249, lon: 80.1 }; // Tambaram, used when GPS is unavailable
  const SEVERITY = {
    low: { speedBeforeKmh: 25, peakG: 4.5, conscious: null },
    medium: { speedBeforeKmh: 50, peakG: 7, conscious: null },
    high: { speedBeforeKmh: 80, peakG: 11, conscious: false },
  };

  const state = {
    pos: null,
    speedKmh: null,
    watchId: null,
    rideOn: false,
    detector: null,
    timer: null,
    pending: null,
    corridorKm: null,
    by: { conscious: null, bleeding: null, people: null, pos: null },
  };

  /* ---------- tabs ---------- */
  const tabs = document.querySelectorAll('button[data-tab]');
  function showRole() {
    const bystander = location.hash === '#bystander';
    tabs.forEach(btn => {
      const selected = (btn.dataset.tab === 'bystander') === bystander;
      btn.classList.toggle('active', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });
    $('#tab-rider').classList.toggle('hidden', bystander);
    $('#tab-bystander').classList.toggle('hidden', !bystander);
    $('#result').classList.add('hidden');
  }
  tabs.forEach(btn => btn.addEventListener('click', () => { location.hash = btn.dataset.tab; }));
  window.addEventListener('hashchange', showRole);
  showRole();

  /* ---------- corridor info ---------- */
  async function checkLink() {
    try {
      const r = await fetch('/api/hospitals', { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error('Unavailable');
      const d = await r.json();
      state.corridorKm = d.corridor.totalKm;
      $('#km-hint').textContent = `Approximate chainage, 0 to ${d.corridor.totalKm.toFixed(0)} km (not real highway markers).`;
      $('#dot-link').classList.add('on');
      $('#link-state').textContent = 'Practice server connected. No emergency dispatch.';
    } catch { showOffline(); }
  }
  function showOffline() {
    $('#dot-link').classList.remove('on');
    $('#link-state').textContent = 'Practice server unavailable. Delivery is unconfirmed.';
  }
  window.addEventListener('online', checkLink);
  window.addEventListener('offline', showOffline);
  checkLink();

  $('#loc-source').addEventListener('change', (e) => {
    $('#km-wrap').classList.toggle('hidden', e.target.value !== 'km');
  });

  /* ---------- location ---------- */
  function startGps(detector) {
    const active = () => state.rideOn && state.detector === detector;
    if (!navigator.geolocation) {
      $('#gps-status').textContent = 'Location: not available on this device or page. Only simulations use a fallback location.';
      return;
    }
    state.watchId = navigator.geolocation.watchPosition(
      (p) => {
        if (!active()) return;
        state.pos = { at: p.timestamp ?? Date.now(), lat: p.coords.latitude, lon: p.coords.longitude, accuracyM: Math.round(p.coords.accuracy) };
        state.speedKmh = p.coords.speed !== null && p.coords.speed !== undefined ? p.coords.speed * 3.6 : null;
        if (state.detector) state.detector.feedSpeed(state.speedKmh);
        $('#gps-status').textContent =
          `Location: ${state.pos.lat.toFixed(4)}, ${state.pos.lon.toFixed(4)} (accuracy ${state.pos.accuracyM} m)` +
          (state.speedKmh !== null ? `, speed ${state.speedKmh.toFixed(0)} km/h` : '');
      },
      (err) => {
        if (!active()) return;
        state.pos = state.speedKmh = null;
        $('#gps-status').textContent = `Location problem: ${err.message}. Only simulations use a fallback location.`;
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 }
    );
  }

  function stopGps() {
    if (state.watchId !== null) navigator.geolocation.clearWatch(state.watchId);
    state.watchId = null;
    state.pos = state.speedKmh = null;
    $('#gps-status').textContent = 'Location: off.';
  }

  /* ---------- ride mode ---------- */
  $('#ride-btn').addEventListener('click', async () => {
    if (state.rideOn) {
      state.rideOn = false;
      stopGps();
      clearInterval(state.statTimer);
      if (state.detector) state.detector.stop();
      $('#ride-btn').textContent = 'Start ride mode';
      $('#ride-status').textContent = 'Ride mode is off.';
      $('#sensor-status').textContent = 'Crash sensor: off.';
      return;
    }
    window.CTC.sos?.enableSound();
    state.rideOn = true;
    $('#ride-btn').textContent = 'Stop ride mode';
    $('#ride-status').textContent = 'Ride mode is on. Keep this page open and the screen awake.';

    const detOpts = {
      onCrash: info => {
        const practice = $('#bench').checked || state.detector?.opts.minSpeedKmh === 0;
        beginCancelWindow(buildRiderPacket({ ...info, simulated: practice }), info);
      },
    };
    if ($('#bench').checked) detOpts.minSpeedKmh = 0;
    const detector = new window.CTC.CrashDetector(detOpts);
    state.detector = detector;
    startGps(detector);
    if (state.labelOn) state.detector.setLabel($('#label').value);
    try {
      await detector.start();
      if (!state.rideOn || state.detector !== detector) return detector.stop();
      clearInterval(state.statTimer);
      state.statTimer = setInterval(() => {
        const s = state.detector.stats();
        $('#sensor-status').textContent =
          `Crash sensor: on, ${s.count} readings/s, strongest ${s.maxG.toFixed(1)} g in the last second` +
          `${$('#bench').checked ? ' (BENCH MODE: speed ignored)' : ''}. Untuned settings.`;
      }, 1000);
    } catch (e) {
      if (!state.rideOn || state.detector !== detector) return;
      $('#sensor-status').textContent = `Crash sensor: off (${e.message}). You can still simulate a crash below.`;
    }
  });

  $('#bench').addEventListener('change', (e) => {
    if (state.detector) state.detector.armed = null;
    if (state.detector) state.detector.opts.minSpeedKmh = e.target.checked ? 0 : window.CTC.CrashDetector.DEFAULTS.minSpeedKmh;
  });

  $('#label-btn').addEventListener('click', () => {
    state.labelOn = !state.labelOn;
    if (state.detector) state.detector.setLabel(state.labelOn ? $('#label').value : '');
    $('#label-btn').textContent = state.labelOn ? 'Stop tagging' : 'Start tagging';
    $('#label-status').textContent = state.labelOn ? `Tagging: ${$('#label').value}` : 'Not tagging.';
  });

  $('#label').addEventListener('change', () => {
    if (state.labelOn) {
      if (state.detector) state.detector.setLabel($('#label').value);
      $('#label-status').textContent = `Tagging: ${$('#label').value}`;
    }
  });

  $('#export-btn').addEventListener('click', () => {
    const csv = state.detector ? state.detector.toCsv() : 'time_ms,g,speed_kmh,label';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `sensor-log-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  /* ---------- packets ---------- */
  function locationFor(source) {
    if (source === 'km') return null;
    if (state.pos) return { lat: state.pos.lat, lon: state.pos.lon, accuracyM: state.pos.accuracyM, mode: 'gps' };
    return { lat: DEMO_POS.lat, lon: DEMO_POS.lon, mode: 'demo' };
  }

  function buildRiderPacket(extra) {
    const now = Date.now();
    const useKm = $('#loc-source').value === 'km' && extra.simulated;
    const pkt = {
      source: 'rider',
      vehicle: $('#vehicle').value,
      occupants: null,
      speedBeforeKmh: extra.speedBeforeKmh,
      peakG: extra.peakG,
      conscious: extra.conscious === undefined ? null : extra.conscious,
      simulated: !!extra.simulated,
      timing: { impactAt: extra.impactAt || now },
    };
    if (useKm) pkt.highwayRef = { km: Number($('#km').value) };
    else pkt.location = locationFor('gps');
    return pkt;
  }

  /* ---------- cancel window ---------- */
  const sos = window.CTC.sos;
  $('#manual-sos').addEventListener('click', () => {
    const bystander = !$('#tab-bystander').classList.contains('hidden');
    sos.open({ manual: true, fix: bystander ? state.by.pos : state.pos });
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(p => {
      if ($('#overlay').open && $('#ov-title').textContent === 'Emergency help') {
        sos.showLocation({ at: p.timestamp, lat:p.coords.latitude, lon:p.coords.longitude, accuracyM:Math.round(p.coords.accuracy) });
      }
    }, () => {}, {maximumAge:0,timeout:8000,enableHighAccuracy:true});
  });

  /* ---------- alert status (shown in the emergency screen) ---------- */
  const setStatus = (id, text, tone) => { const e = $('#' + id); e.textContent = text; e.dataset.tone = tone || ''; };
  function refreshStatus() {
    const age = state.pos && Number.isFinite(state.pos.at) ? Math.round((Date.now() - state.pos.at) / 1000) : null;
    if (age === null) setStatus('st-gps', 'No GPS fix. Tell the operator where you are.', 'bad');
    else if (age > 30) setStatus('st-gps', 'Last fix ' + age + ' s ago, too old to trust.', 'warn');
    else setStatus('st-gps', 'Fix ' + age + ' s ago' + (state.pos.accuracyM ? ', within about ' + state.pos.accuracyM + ' m.' : '.'), 'good');
    if (navigator.onLine === false) setStatus('st-net', 'Offline. The report is kept and retried when the connection returns.', 'bad');
    else if (state.serverUnreachable) setStatus('st-net', 'Phone says online, but the practice server did not answer.', 'bad');
    else setStatus('st-net', 'Online.', 'good');
  }
  window.addEventListener('online', refreshStatus);
  window.addEventListener('offline', refreshStatus);
  function describeDetection(packet, detection) {
    if (detection && Number.isFinite(detection.confidence)) {
      return 'Sensors saw: ' + (detection.reasons || []).join(' ') + ' Evidence ' + detection.confidence + ' of 100 (a count of agreeing signals, not a probability).';
    }
    return packet.simulated ? 'Simulated crash from typed-in values. No sensor evidence.' : 'Opened manually.';
  }

  function beginCancelWindow(packet, detection) {
    if (state.pending) {
      if (!state.pending.simulated || packet.simulated) return;
      clearInterval(state.timer);
    }
    state.pending = packet;
    state.serverUnreachable = false;
    setStatus('st-detect', describeDetection(packet, detection), 'warn');
    setStatus('st-delivery', 'Not sent yet. Sends when the timer ends.', '');
    setStatus('st-dest', 'Chosen by the server once the report arrives.', '');
    refreshStatus();
    const deadline = Date.now() + CANCEL_SECONDS * 1000;
    const practice = packet.simulated;
    $('#countdown').textContent = String(CANCEL_SECONDS);
    sos.open({practice, counting:true, fix:state.pos});
    state.timer = setInterval(() => {
      if (state.pending !== packet) return;
      const left = Math.max(0,Math.ceil((deadline - Date.now()) / 1000));
      $('#countdown').textContent = String(left);
      refreshStatus();
      if (left > 0) return;
      clearInterval(state.timer);
      state.pending = null;
      sos.open({practice, fix:state.pos});
      if (!practice) {
        const age = Date.now() - state.pos?.at;
        if (!(age >= 0 && age <= 30000)) {
          showMessage('No recent GPS position. No demo report was created.', true);
          return;
        }
        packet.location = locationFor('gps');
      }
      sendPacket(packet);
    }, 250);
  }

  $('#ok-btn').addEventListener('click', () => {
    if (!state.pending) return;
    clearInterval(state.timer);
    state.pending = null;
    sos.close();
    fetch('/api/falsealarm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'rider_cancelled' }),
    }).catch(() => {});
    showMessage('Cancelled. No alert was sent.');
  });

  $('#sim-btn').addEventListener('click', () => {
    const s = SEVERITY[$('#severity').value];
    beginCancelWindow(buildRiderPacket({ ...s, simulated: true }));
  });

  /* ---------- sending ---------- */
  function smsCode(p) {
    const f = (n, d) => (Number.isFinite(n) ? Number(n).toFixed(d) : '');
    const loc = p.location || {};
    const v = { two_wheeler: 'T', car: 'C', pedestrian: 'P', unknown: 'U' }[p.vehicle] || 'U';
    return ['CC1', f(loc.lat, 5), f(loc.lon, 5), v, f(p.speedBeforeKmh, 0), f(p.peakG, 1),
      String(Math.round(((p.timing && p.timing.impactAt) || Date.now()) / 1000))].join(';');
  }

  const pendingReports = new Map();
  function keepForRetry(packet) {
    if (pendingReports.has(packet)) return;
    const row = el('div', 'row');
    const retry = el('button', 'primary', 'Retry');
    const discard = el('button', null, 'Discard');
    row.append(el('span', null, packet.source + ' · ' + new Date(packet.timing.sentAt).toLocaleTimeString()), retry, discard);
    $('#retry-list').append(row);
    $('#pending-reports').classList.remove('hidden');
    const expiry = setTimeout(remove, 300000);
    function remove() {
      clearTimeout(expiry);
      pendingReports.delete(packet);
      row.remove();
      $('#pending-reports').classList.toggle('hidden', !pendingReports.size);
    }
    pendingReports.set(packet, remove);
    retry.onclick = async () => {
      retry.disabled = discard.disabled = true;
      try { await sendPacket(packet); }
      finally { retry.disabled = discard.disabled = false; }
    };
    discard.onclick = remove;
  }

  async function sendPacket(packet) {
    packet.timing ??= {};
    packet.timing.cancelWindowEndedAt ??= Date.now();
    const labels = {
      sending: (x) => 'Sending' + (x.attempt > 1 ? ', attempt ' + x.attempt : '') + '.',
      retrying: (x) => 'No answer. Trying again in ' + Math.round(x.waitMs / 1000) + ' s.',
      delivered: () => 'Reached the practice server.',
      refused: () => 'The server refused this report.',
      failed: () => 'Not delivered after several tries. Use Retry below, or call 112.',
    };
    const tones = { sending: 'warn', retrying: 'warn', delivered: 'good', refused: 'bad', failed: 'bad' };
    const out = await window.CTC.deliver(packet, {
      onState: (x) => { state.serverUnreachable = x.state === 'retrying' || x.state === 'failed'; setStatus('st-delivery', labels[x.state](x), tones[x.state]); refreshStatus(); },
    });
    if (out.state === 'failed') {
      keepForRetry(packet);
      return renderOffline(packet);
    }
    if (out.state === 'refused') {
      pendingReports.get(packet)?.();
      return showMessage('Could not send: ' + ((out.body && out.body.error) || out.status), true);
    }
    pendingReports.get(packet)?.();
    const route = out.body.card && out.body.card.routing;
    if (route) {
      setStatus('st-dest', route.chosen.name + ' (' + (TIER_LABEL[route.chosen.tier] || route.chosen.tier) + ')' +
        (route.onward ? ', then ' + route.onward.name : '') + '. Hospital data is not verified.', 'warn');
    } else setStatus('st-dest', 'No usable hospital data. Call 112.', 'bad');
    renderResult(out.body, packet);
  }

  /* ---------- rendering ---------- */
  function showMessage(text, isError) {
    const box = $('#result');
    box.replaceChildren(el('p', isError ? 'error' : 'ok', text));
    box.classList.remove('hidden');
    box.scrollIntoView({ behavior: 'smooth' });
  }

  function dl(rows) {
    const d = el('dl');
    for (const [k, v] of rows) {
      if (v === null || v === undefined || v === '') continue;
      d.append(el('dt', null, k), el('dd', null, String(v)));
    }
    return d;
  }

  const TIER_LABEL = { definitive: 'Definitive trauma care', stabilisation: 'Stabilisation only', unknown: 'Capability unknown' };
  const yn = (v) => (v === true ? 'Yes' : v === false ? 'No' : null);

  function renderResult(resp, packet) {
    const card = resp.card;
    const box = $('#result');
    box.replaceChildren();

    box.append(el('p', 'ok', resp.merged
      ? 'This crash was already reported nearby. Your report was added to it.'
      : 'Alert recorded. The 112 and hospital notifications are mocks in this prototype. Call 112 yourself if this is real.'));

    const c = el('div', 'card');
    c.append(el('h3', null, 'Handover card'));
    const pill = el('span', `pill ${card.triage.level}`, `${card.triage.level} priority (hint)`);
    c.append(pill);
    c.append(el('p', 'small', card.triage.reasons.join('; ') || 'No reasons recorded.'));

    const w = card.where;
    c.append(dl([
      ['Where', `${w.lat.toFixed(4)}, ${w.lon.toFixed(4)} (${w.mode})`],
      ['Highway', w.highwayRef ? `${w.highwayRef.highway}, about km ${w.highwayRef.km}${w.highwayRef.derived ? ' (derived)' : ''}` : null],
      ['Near', w.nearTown],
      ['Vehicle', card.what.vehicle],
      ['Speed before', card.what.speedBeforeKmh !== null ? `${card.what.speedBeforeKmh} km/h` : null],
      ['Peak impact', card.what.peakG !== null ? `${card.what.peakG} g` : null],
      ['Awake', yn(card.what.conscious)],
      ['Heavy bleeding', yn(card.what.bleeding)],
      ['People hurt', card.what.people],
    ]));

    if (card.routing) {
      const r = card.routing;
      c.append(el('h3', null, 'Where to take them'));
      c.append(dl(window.CTC.shared.routeRows(r)));
      window.CTC.shared.routeNotes(r).forEach((n, i, all) => c.append(el('p', i === all.length - 1 ? 'small' : 'warn', n)));
    }
    if (card.dataWarning) c.append(el('p', 'warn', card.dataWarning));
    c.append(el('p', 'small', card.disclaimer));
    box.append(c);



    box.classList.remove('hidden');
    box.scrollIntoView({ behavior: 'smooth' });
  }

  function renderOffline(packet) {
    const box = $('#result');
    box.replaceChildren();
    box.append(el('p', 'warn', 'Delivery unconfirmed. SMS is a preview only. No message was sent by SMS.'));
    const code = packet.highwayRef ? 'Demo corridor km ' + packet.highwayRef.km : smsCode(packet);
    const c = el('div', 'card');
    c.append(el('p', null, packet.highwayRef ? 'Location reference (no GPS code available)' : 'SMS code preview'));
    c.append(el('p', 'code', code));
    c.append(el('p', 'small', 'The SMS alert number is not set up in this prototype, so the code is shown for copying only.'));
    const copy = el('button', null, 'Copy code');
    copy.type = 'button';
    copy.addEventListener('click', () => navigator.clipboard && navigator.clipboard.writeText(code));
    c.append(copy);
    box.append(c);

    box.classList.remove('hidden');
  }

  /* ---------- bystander ---------- */
  document.querySelectorAll('.choices').forEach((group) => {
    group.querySelectorAll('button').forEach((btn) => {
      btn.setAttribute('aria-pressed', 'false');
      btn.addEventListener('click', () => {
        const raw = btn.dataset.v;
        const val = raw === 'null' ? null : raw === 'true' ? true : raw === 'false' ? false : Number(raw);
        state.by[group.dataset.q] = val;
        group.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      });
    });
  });

  let locationRequest = 0;
  $('#by-km').addEventListener('input', () => {
    locationRequest++;
    state.by.pos = null;
    $('#by-loc').textContent = 'GPS cleared.';
  });
  $('#by-gps').addEventListener('click', () => {
    const request = ++locationRequest;
    state.by.pos = null;
    if (!navigator.geolocation) {
      $('#by-loc').textContent = 'Location is not available here. Enter the km below.';
      return;
    }
    $('#by-loc').textContent = 'Finding you...';
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (request !== locationRequest) return;
        $('#by-km').value = '';
        state.by.pos = { at:p.timestamp, lat: p.coords.latitude, lon: p.coords.longitude, accuracyM: Math.round(p.coords.accuracy), mode: 'gps' };
        $('#by-loc').textContent = `Got it (accuracy ${state.by.pos.accuracyM} m).`;
      },
      (err) => { if (request !== locationRequest) return; $('#by-loc').textContent = `Could not get location: ${err.message}. Enter the km below.`; },
      { enableHighAccuracy: true, timeout: 20000 }
    );
  });

  $('#by-send').addEventListener('click', async () => {
    const kmRaw = $('#by-km').value;
    const pkt = {
      source: 'bystander',
      vehicle: 'unknown',
      conscious: state.by.conscious,
      bleeding: state.by.bleeding,
      people: state.by.people,
      timing: { impactAt: Date.now() },
    };
    if (state.by.pos) pkt.location = state.by.pos;
    else if (kmRaw !== '') pkt.highwayRef = { km: Number(kmRaw) };
    else {
      $('#by-error').textContent = 'Please share your location or enter the km first. If it is urgent, call 112.';
      return;
    }
    $('#by-error').textContent = '';
    await sendPacket(pkt);
    appendFirstAid();
  });

  function appendFirstAid() {
    const box = $('#result');
    const c = el('div', 'card');
    c.append(el('h3', null, 'While you wait'));
    const ul = el('ul');
    [
      'Keep yourself safe from traffic first. Switch on hazard lights if you have a vehicle.',
      'Call 112 now if you have not. Stay on the line.',
      'Do not move the person unless they are in danger (for example fire or traffic).',
      'If there is heavy bleeding, press firmly on the wound with a clean cloth.',
      'Do not give food or drink. Keep them warm and talk to them.',
    ].forEach((t) => ul.append(el('li', null, t)));
    c.append(ul);
    c.append(el('p', 'small', 'General first-aid reminders, not yet reviewed by a clinician.'));
    const rights = el('p', 'small',
      'Helping is protected: public guidance from the Ministry of Road Transport and Highways says helpers should not be harassed or forced to give details. This is not legal advice. ');
    const a = el('a', null, 'Read the guidance');
    a.href = 'https://morth.gov.in/en/node/3764';
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    rights.append(a);
    c.append(rights);
    box.append(c);
  }
})();
