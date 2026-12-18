// Landing page: an interactive strip map of the pilot corridor.
// Uses the same /api/comparison rows as the Demo page (High-priority patient), so it shows the real routing rule on placeholder data.
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const TIER = { definitive: 'Definitive trauma care', stabilisation: 'Stabilises only', unknown: 'Capability not known' };
  const RANK = { definitive: 3, stabilisation: 2, unknown: 1 };
  const SHORT = (n) => n.replace(/\s*\(.*\)/, '');

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  async function json(path) {
    const response = await fetch(path, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('Unavailable');
    return response.json();
  }

  Promise.all([
    json('/api/hospitals'), json('/api/comparison'),
  ]).catch(() => {
    $('#map-status').textContent = 'Showing the bundled practice map while the server is unavailable.';
    return json('/preview.json');
  }).then(([hosp, cmp]) => {
    init(hosp, cmp);
    $('#km-slider').disabled = false;
  }).catch(() => {
    $('#map-status').textContent = 'Map unavailable. Reload to try again.';
    $('#map-retry').hidden = false;
  });
  $('#map-retry').addEventListener('click', () => location.reload());

  function init(hosp, cmp) {
    const total = hosp.corridor.totalKm;
    const wps = hosp.corridor.waypoints;
    const rows = cmp.rows.filter((r) => r.level === 'High');
    const pct = (km) => Math.max(0, Math.min(100, (km / total) * 100));

    // Which waypoint each hospital sits at, by the first word of its id/name.
    function kmOf(h) {
      const key = h.id.split('-')[0];
      if (key === 'royapettah' || key === 'rggh') return 0;
      const wp = wps.find((w) => w.name.toLowerCase().startsWith(key));
      return wp ? wp.km : 0;
    }
    const kmByName = {};
    const stops = new Map(); // km -> { km, town, tier }
    hosp.hospitals.forEach((h) => {
      const km = kmOf(h);
      kmByName[h.name] = km;
      const cur = stops.get(km);
      const town = km === 0 ? 'Chennai' : (wps.find((w) => w.km === km) || {}).name || h.name;
      if (!cur || RANK[h.tier] > RANK[cur.tier]) stops.set(km, { km, town: SHORT(town), tier: h.tier });
    });
    const ordered = [...stops.values()].sort((a, b) => a.km - b.km);

    const strip = $('#strip');
    strip.appendChild(el('div', 'road'));
    const legFirst = el('div', 'leg first');
    const legOnward = el('div', 'leg onward');
    strip.append(legOnward, legFirst);
    const stopEls = [];
    ordered.forEach((s, i) => {
      const dot = el('div', 'stop ' + s.tier, s.tier === 'definitive' ? '+' : '');
      dot.style.left = pct(s.km) + '%';
      const lab = el('div', 'stop-label ' + (i % 2 ? 'down' : 'up'), s.town);
      lab.style.left = pct(s.km) + '%';
      if (i === 0) lab.classList.add('edge-l');
      if (i === ordered.length - 1) lab.classList.add('edge-r');
      strip.append(dot, lab);
      stopEls.push({ km: s.km, dot });
    });
    const pin = el('div', 'pin');
    strip.appendChild(pin);

    const slider = $('#km-slider');

    function card(host, title, tier, name, eta, extra) {
      host.replaceChildren();
      host.appendChild(el('h3', null, title));
      const n = el('div', 'big-num', String(eta));
      n.appendChild(el('small', null, 'min'));
      host.appendChild(n);
      host.appendChild(el('div', 'hosp', name));
      host.appendChild(el('div', 'muted', TIER[tier] + ', not yet verified'));
      host.appendChild(el('div', 'muted illus', 'Illustration from placeholder data'));
      if (extra) host.appendChild(extra);
    }

    function render() {
      const km = Number(slider.value);
      const row = rows.reduce((a, b) => (Math.abs(b.km - km) < Math.abs(a.km - km) ? b : a));
      $('#km-out').textContent = 'km ' + row.km;
      pin.style.left = pct(row.km) + '%';

      if (!row.first) {
        $('#verdict').textContent = 'No eligible hospital in this dataset.';
        return;
      }
      const firstKm = kmByName[row.first.name];
      const a = Math.min(row.km, firstKm), b = Math.max(row.km, firstKm);
      legFirst.style.left = pct(a) + '%';
      legFirst.style.width = Math.max(0.8, pct(b) - pct(a)) + '%';
      if (row.onward) {
        const ok = kmByName[row.onward.name] || 0;
        const lo = Math.min(firstKm, ok), hi = Math.max(firstKm, ok);
        legOnward.style.left = pct(lo) + '%';
        legOnward.style.width = Math.max(0.8, pct(hi) - pct(lo)) + '%';
        legOnward.classList.remove('hidden');
      } else {
        legOnward.classList.add('hidden');
      }
      stopEls.forEach((s) => s.dot.classList.toggle('chosen', s.km === firstKm));

      card($('#col-nearest'), 'Nearest hospital', row.nearest.tier, row.nearest.name, row.nearest.etaMin);

      let extra = null;
      if (row.onward) {
        extra = el('div', 'then');
        extra.appendChild(el('div', 'muted', 'Then transfer to'));
        extra.appendChild(el('div', 'hosp', row.onward.name));
        extra.appendChild(el('div', 'muted', 'about ' + row.onward.transferEtaMin + ' min more, ' + TIER[row.onward.tier].toLowerCase()));
      }
      const label = row.plan === 'two_stage' ? 'Crash-to-Care: stabilise first' : row.plan === 'direct' ? 'Crash-to-Care: straight to definitive care' : 'Crash-to-Care';
      card($('#col-ours'), label, row.first.tier, row.first.name, row.first.etaMin, extra);

      let v;
      if (row.plan === 'two_stage') {
        const later = row.viaTotalMin - row.directMin;
        v = 'First care in about ' + row.first.etaMin + ' min, instead of ' + row.directMin + ' min driving straight to definitive care. Definitive care comes about ' + later + ' min later than the direct drive, counting an assumed ' + row.handoverMin + ' min handover at the first stop.';
      } else if (row.plan === 'direct') {
        v = 'The definitive hospital is close enough that going straight there costs little extra time: about ' + row.directMin + ' min.';
      } else {
        v = 'No hospital known to give definitive care is available for this case, so the nearest able hospital is shown.';
      }
      $('#verdict').textContent = v;
      $('#cmp-warning').textContent = 'Estimates from placeholder hospital data and straight-line distances. The rule and its 10-minute threshold are not clinically validated.';
    }

    slider.addEventListener('input', render);
    render();
  }
})();
