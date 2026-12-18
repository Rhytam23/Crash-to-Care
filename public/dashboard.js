'use strict';
(function () {
  const { $, el } = window.CTC.shared;
  const events = new Map();

  const fmtTime = (ms) => new Date(ms).toLocaleTimeString();
  const secs = (a, b) => (Number.isFinite(a) && Number.isFinite(b) ? Math.round((b - a) / 1000) : null);

  function render() {
    const list = $('#list');
    list.replaceChildren();
    const sorted = [...events.values()].sort((a, b) => b.receivedAt - a.receivedAt);
    $('#empty').classList.toggle('hidden', sorted.length > 0);
    for (const ev of sorted) list.append(card(ev));
  }

  function card(ev) {
    const c = el('div', 'card');
    const t = ev.card.triage;
    const level = t.level;
    c.classList.add('lvl-' + level);
    const mins = Math.max(0, Math.round((Date.now() - ev.receivedAt) / 60000));
    const top = el('div', 'card-top');
    top.append(el('span', `pill ${level}`, level), el('span', 'age', `${mins < 1 ? 'just now' : mins + ' min ago'}${ev.ack ? ', received' : ', not yet received'}`));
    c.append(top);
    const km = ev.card.where.highwayRef ? `, km ${Math.round(ev.card.where.highwayRef.km)}` : '';
    const town = ev.card.where.nearTown ? ev.card.where.nearTown.replace(/\s*\(.*\)/, '') : null;
    c.append(el('h3', 'headline', town ? `Crash near ${town}${km}` : `Crash reported${km}`));

    const rt = ev.card.routing;
    if (rt) {
      const route = el('div', 'route');
      const stepEl = (label, name, meta, cls) => {
        const r = el('div', 'step ' + cls);
        r.append(el('span', 'rail'));
        const body = el('div', 'stepbody');
        body.append(el('span', 'small', label), el('strong', null, name), el('span', 'small', meta));
        r.append(body);
        route.append(r);
      };
      stepEl('Go first to', rt.chosen.name, `${window.CTC.shared.TIER[rt.chosen.tier] || rt.chosen.tier}${rt.chosen.verified ? '' : ', unverified'}, about ${rt.chosen.distanceKm} km, ${rt.chosen.etaMin} min`, 'first');
      if (rt.onward) stepEl('Then transfer to', rt.onward.name, `${window.CTC.shared.TIER[rt.onward.tier] || rt.onward.tier}${rt.onward.verified ? '' : ', unverified'}, about ${rt.onward.transferEtaMin} min more`, 'then');
      c.append(route);
    } else {
      c.append(el('p', 'warn', 'No hospital recommendation. Call 112.'));
    }

    const facts = el('div', 'facts');
    const fact = (k, v) => { const f = el('div'); f.append(el('span', 'small', k), el('strong', null, v)); facts.append(f); };
    fact('Vehicle', ev.card.what.vehicle);
    fact('Impact', `${ev.card.what.speedBeforeKmh ?? '?'} km/h, ${ev.card.what.peakG ?? '?'} g`);
    fact('Awake', ev.card.what.conscious === null ? 'Not known' : ev.card.what.conscious ? 'Yes' : 'No (reported)');
    fact('Source', `${ev.packet.source}${ev.packet.simulated ? ', simulated' : ''}`);
    c.append(facts);
    c.append(el('p', 'small', 'Why ' + level + ': ' + t.reasons.join('; ') + '.'));

    const w = ev.card.where;
    const rows = [
      ['Received', fmtTime(ev.receivedAt)],
      ['Where', `${w.lat.toFixed(4)}, ${w.lon.toFixed(4)}${w.highwayRef ? `, about km ${w.highwayRef.km}` : ''}${w.nearTown ? `, near ${w.nearTown}` : ''}`],
      ['Source', `${ev.packet.source}${ev.packet.simulated ? ' (simulated)' : ''}${ev.additionalReports.length ? `, plus ${ev.additionalReports.length} more report(s)` : ''}`],
      ['Vehicle', ev.card.what.vehicle],
      ['Impact', `${ev.card.what.speedBeforeKmh ?? '?'} km/h before, ${ev.card.what.peakG ?? '?'} g`],
      ['Awake / bleeding', `${ev.card.what.conscious === null ? '?' : ev.card.what.conscious ? 'awake' : 'not awake'} / ${ev.card.what.bleeding === null ? '?' : ev.card.what.bleeding ? 'heavy bleeding' : 'no heavy bleeding'}`],
      ['Why this level', t.reasons.join('; ')],
    ];
    if (ev.card.routing) {
      const r = ev.card.routing;
      rows.push(['Go first to', `${r.chosen.name}, ${r.chosen.tier}${r.chosen.verified ? '' : ' (unverified)'}, about ${r.chosen.distanceKm} km / ${r.chosen.etaMin} min`]);
      if (r.onward) rows.push(['Then transfer to', `${r.onward.name}, ${r.onward.tier}${r.onward.verified ? '' : ' (unverified)'}, about ${r.onward.transferEtaMin} min more`]);
      rows.push(['Plan', window.CTC.shared.PLAN[r.plan] || r.plan]);
      if (r.differs) rows.push(['Nearest instead', `${r.nearest.name} (${r.nearest.tier}), ${r.nearest.distanceKm} km`]);
    }
    const tm = ev.packet.timing || {};
    const toServer = secs(tm.sentAt, ev.receivedAt);
    rows.push(['Timing', [
      tm.impactAt && tm.cancelWindowEndedAt ? `cancel window ${secs(tm.impactAt, tm.cancelWindowEndedAt)} s` : null,
      `server processing ${ev.serverProcessingMs} ms`,
      toServer !== null ? `phone to server ${toServer} s (phone and server clocks may differ)` : null,
      ev.latency && ev.latency.impactToServerMs !== null && !ev.latency.clockSkewSuspected ? `impact to server ${(ev.latency.impactToServerMs / 1000).toFixed(1)} s` : null,
      ev.latency && ev.latency.clockSkewSuspected ? 'phone clock differs from the server by more than 2 s, so timings are not reliable' : null,
    ].filter(Boolean).join(', ')]);

    const d = el('dl');
    for (const [k, v] of rows) d.append(el('dt', null, k), el('dd', null, v));
    const more = el('details', 'more');
    more.append(el('summary', null, 'All details'), d);
    c.append(more);

    if (ev.card.dataWarning) c.append(el('p', 'warn', ev.card.dataWarning));

    if (!ev.notifications?.hospital) {
      c.append(el('p', 'warn', 'No hospital pre-alert was created.'));
    } else if (ev.ack) {
      c.append(el('p', 'ok', `Received by hospital at ${fmtTime(ev.ack.at)}, ${ev.ack.secondsAfterNotified} s after the pre-alert.`));
    } else {
      const b = el('button', 'primary', 'Mark received (hospital)');
      b.type = 'button';
      b.addEventListener('click', async () => {
        b.disabled = true;
        try {
          const response = await fetch(`/api/events/${ev.id}/ack`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
          if (!response.ok) throw new Error();
          const { ack } = await response.json();
          ev.ack = ack;
          render();
          window.dispatchEvent(new CustomEvent('practice-event', { detail: ev }));
        } catch {
          b.disabled = false;
          b.textContent = 'Receipt unconfirmed. Retry';
        }
      });
      c.append(b);
    }
    const cap = el('a', 'small', 'Download alert in standard CAP format (exercise only)');
    cap.href = `/api/events/${ev.id}/cap`;
    cap.download = `crash-alert-${ev.id.slice(0, 8)}.cap.xml`;
    c.append(el('p', 'muted', ''), cap);
    return c;
  }

  let previous = '';
  async function refresh() {
    try {
      const response = await fetch('/api/events', { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const data = await response.json();
      const revision = JSON.stringify(data.events);
      if (revision !== previous) {
        previous = revision;
        events.clear();
        for (const event of data.events) {
          events.set(event.id, event);
          if (event.ack) window.dispatchEvent(new CustomEvent('practice-event', { detail: event }));
        }
        render();
      }
      if (hosted) $('#conn').textContent = 'Preview · temporary alerts';
    } catch {
      $('#conn').textContent = 'Alerts unavailable. Retrying…';
      if (!hosted) setTimeout(refresh, 5000);
    }
  }

  const hosted = document.documentElement.dataset.hosted;
  refresh();
  if (hosted) {
    setInterval(() => { if (!document.hidden) refresh(); }, 5000);
    window.addEventListener('practice-refresh', refresh);
    return;
  }

  const es = new EventSource('/api/stream');
  es.onopen = () => { $('#conn').textContent = 'Live'; };
  es.onerror = () => { $('#conn').textContent = 'Reconnecting...'; };
  es.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.type === 'event') {
      previous = '';
      events.set(msg.payload.id, msg.payload);
      render();
      window.dispatchEvent(new CustomEvent('practice-event', { detail: msg.payload }));
    } else if (msg.type === 'reset') {
      previous = '';
      refresh();
    }
  };
})();
