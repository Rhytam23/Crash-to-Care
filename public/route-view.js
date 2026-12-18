'use strict';
window.CTC.explore = (data, {rows}) => {
  const { $, el, TIER } = window.CTC.shared;
  if (!rows.length) {
    $('#cmp-summary').textContent = 'No eligible hospitals. Comparison unavailable.';
    return;
  }
  const map = $('#route-map');
  const place = $('#place');
  const priority = $('#priority');
  const towns = data.corridor.waypoints;
  const hospitals = new Map(data.hospitals.map(h => [h.id, h]));
  const locations = rows.filter(r => r.level === 'High');
  for (const r of locations) place.add(new Option('Km ' + r.km + ' · ' + r.nearTown, r.km));
  place.value = (locations.find(r => r.nearestSkipped && r.onward) || locations[0]).km;

  function draw(tag, attrs, text) {
    const node = document.createElementNS(map.namespaceURI, tag);
    for (const [k,v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text) node.textContent = text;
    map.append(node);
  }
  const points = [...towns, ...hospitals.values()];
  const north = Math.max(...points.map(p => p.lat));
  const west = Math.min(...points.map(p => p.lon));
  const scale = Math.min(284 / (north - Math.min(...points.map(p => p.lat))),
    270 / (Math.max(...points.map(p => p.lon)) - west));
  const xy = p => [82 + (p.lon - west) * scale, 38 + (north - p.lat) * scale];
  function line(path, stroke, width, dash = 'none') {
    draw('polyline', {points:path.map(xy).join(' '), fill:'none', stroke,
      'stroke-width':width, 'stroke-dasharray':dash, 'stroke-linecap':'round'});
  }
  function marker(p, label, color, dx) {
    const [x,y] = xy(p);
    draw('line', {x1:x,y1:y,x2:x+dx,y2:y,stroke:color,'stroke-width':2});
    draw('circle', {cx:x+dx,cy:y,r:13,fill:color});
    draw('text', {x:x+dx,y:y+5,fill:'white','text-anchor':'middle'},label);
  }
  function render() {
    const r = rows.find(v => v.level === priority.value && v.km === Number(place.value));
    const detail = $('#route-detail');
    detail.replaceChildren();
    map.replaceChildren();
    map.setAttribute('aria-label', 'Simulated crash near ' + r.nearTown + ', ' + r.level + ' priority');
    line(towns, '#b8cfc6', 10);
    for (const p of towns) {
      const [x,y] = xy(p);
      draw('circle', {cx:x,cy:y,r:3,fill:'#69877b'});
    }
    for (const p of [towns[0], towns.at(-1)]) {
      const [x,y] = xy(p);
      draw('text', {x,y:y < 180 ? 17 : 350,'text-anchor':'middle'}, p.name);
    }
    const first = hospitals.get(r.first.id);
    if (r.nearestSkipped) line([r.point, hospitals.get(r.nearest.id)], '#65707b', 3, '4 5');
    if (r.plan !== 'none') line([r.point, first], '#08704a', 5);
    if (r.onward) line([first, hospitals.get(r.onward.id)], '#4446b1', 4, '8 5');
    const [x,y] = xy(r.point);
    draw('circle', {cx:x,cy:y,r:8,fill:'#c3281a',stroke:'white','stroke-width':2});
    draw('text', {x:12,y:24,fill:'#a72919'}, '● Km ' + r.km);
    detail.append(el('p','small','Nearest · ' + r.nearest.name + ' · ' + r.nearest.etaMin + ' min · ' + (TIER[r.nearest.tier] || 'Unknown')));
    if (r.plan === 'none') return detail.append(el('p','warn','No known capable hospital.'));
    function stop(h, number, text) {
      marker(hospitals.get(h.id), number, number === '1' ? '#08704a' : '#4446b1', number === '1' ? 32 : -32);
      const box = el('div','route-stop');
      box.append(el('strong',null,number + ' · ' + h.name),el('div',null,text));
      detail.append(box);
    }
    stop(r.first,'1',r.first.etaMin + ' min to first stop · ' + TIER[r.first.tier]);
    if (r.onward) {
      stop(r.onward,'2',r.handoverMin + ' min handover + ' + r.onward.transferEtaMin + ' min transfer');
      detail.append(el('h3',null,r.viaTotalMin + ' min via stop · ' + r.directMin + ' min direct'),
        el('p',null,'The first stop is reached ' + (r.directMin - r.first.etaMin) +
          ' min sooner. The final destination is reached ' + (r.viaTotalMin - r.directMin) + ' min later.'));
    } else detail.append(el('p',null,r.plan === 'direct' ? 'Direct trip to definitive care.' :
      r.level === 'High' ? 'No definitive destination in this dataset.' : 'Single stop in this scenario.'));
  }
  place.onchange = priority.onchange = render;
  $('#export').onclick = () => {
    const table = [['simulation_only','approx_km','town','priority','plan','nearest','nearest_min','first','first_min','handover_min','transfer_min','via_total_min','direct_min'],
      ...rows.map(r => ['unvalidated estimates',r.km,r.nearTown,r.level,r.plan,r.nearest.name,r.nearest.etaMin,
        r.first.name,r.first.etaMin,r.handoverMin,r.onward?.transferEtaMin,r.viaTotalMin,r.directMin])];
    const csv = table.map(row => row.map(v => '"' + String(v ?? '').replaceAll('"','""') + '"').join(',')).join('\r\n');
    const link = el('a');
    link.href = URL.createObjectURL(new Blob([csv], {type:'text/csv'}));
    link.download = 'simulated-corridor.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  render();
  $('#explorer').classList.remove('hidden');
};