'use strict';
(() => {
  const { $, el } = window.CTC.shared;
  const select = $('#facility');
  let facilities = [], version = 0, sequence = 0;
  function loadFields() {
    const h = facilities.find(f => f.id === select.value);
    const r = h?.report;
    version = r?.version || 0;
    $('#accept').value = r ? (r.accepting ? 'yes' : 'no') : '';
    $('#beds').value = r?.beds ?? '';
    for (const field of ['specialist','equipment']) {
      $('#' + field).value = r ? (r[field] ? 'Yes' : 'No') : '';
    }
    $('#code').value = '';
    $('#message').textContent = '';
    $('#publish').disabled = !h;
  }
  function plan(title, route) {
    const box = el('section','panel');
    box.append(el('h2',null,title));
    if (!route || route.noCapableFound) {
      box.append(el('p','warn','No known capable destination in the exercise.'));
      return box;
    }
    box.append(el('strong',null,route.chosen.name),
      el('p',null,route.chosen.etaMin + ' min to first stop (estimate)'));
    if (route.onward) box.append(el('p','small','Then ' + route.onward.name + ' · ' + route.viaTotalMin + ' min total including assumed handover'));
    if (route.noDefinitiveFound) box.append(el('p','warn','No definitive care destination available.'));
    return box;
  }
  function facility(h) {
    const box = el('div','route-stop');
    const r = h.report;
    box.append(el('strong',null,h.name),el('div',h.eligible ? 'small' : 'warn',h.id + ' · ' + h.status));
    if (r) {
      box.append(el('div','small','ICU beds ' + r.beds + ' · Specialist ' + (r.specialist ? 'yes' : 'no') +
        ' · Equipment ' + (r.equipment ? 'ready' : 'unavailable')),
        el('div','small','Updated ' + new Date(r.at).toLocaleTimeString() + ' · Expires ' + new Date(r.expires).toLocaleTimeString()));
    }
    return box;
  }
  async function refresh() {
    const request = ++sequence;
    try {
      const km = $('#km').valueAsNumber;
      const response = await fetch('/api/readiness?km=' + km + '&level=' + $('#level').value);
      const data = await response.json();
      if (request !== sequence) return;
      if (!response.ok) throw Error(data.error);
      facilities = data.facilities;
      if (!select.options.length) {
        for (const h of facilities) select.add(new Option(h.name,h.id));
        if (data.baseline) select.value = data.baseline.chosen.id;
        loadFields();
      }
      $('#plans').replaceChildren(plan('Baseline',data.baseline),plan('With updates',data.current));
      $('#directory').replaceChildren(...facilities.map(facility));
      $('#sync').textContent = facilities.length ? 'Checked ' + new Date().toLocaleTimeString() : 'No eligible hospitals';
    } catch (err) {
      if (request !== sequence) return;
      $('#sync').textContent = 'Preview unavailable. Check location and connection.';
      $('#plans').replaceChildren();
      $('#directory').replaceChildren();
    }
  }
  $('#report').onsubmit = async e => {
    e.preventDefault();
    const message = $('#message');
    $('#publish').disabled = true;
    try {
      const res = await fetch('/api/readiness', {
        method:'POST', headers:{'Content-Type':'application/json','X-Facility-Key':$('#code').value.trim()},
        body:JSON.stringify({ id:select.value, version, accepting:$('#accept').value === 'yes',
          beds:$('#beds').valueAsNumber, specialist:$('#specialist').value === 'Yes', equipment:$('#equipment').value === 'Yes' })
      });
      const result = await res.json();
      if (!res.ok) throw Error(result.error);
      await refresh();
      loadFields();
      message.textContent = 'Saved for this exercise. New simulations use the update.';
    } catch (err) { message.textContent = err.message; }
    finally { $('#code').value = ''; $('#publish').disabled = !select.value; }
  };
  select.onchange = $('#reload').onclick = loadFields;
  $('#km').onchange = $('#level').onchange = refresh;
  if (!document.documentElement.dataset.hosted) {
    const stream = new EventSource('/api/stream');
    stream.onmessage = e => { if (JSON.parse(e.data).type === 'readiness') refresh(); };
  }
  setInterval(refresh,15000);
  refresh();
})();
