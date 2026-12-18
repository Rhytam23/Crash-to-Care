'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const corridor = require('../lib/corridor');
const { triageHint } = require('../lib/triage');
const { chooseHospital } = require('../lib/routing');
const { validateAlert } = require('../lib/packet');
const { encode, decode } = require('../lib/sms');
const { createApp } = require('../server');
const hospitals = require('../data/hospitals.json').hospitals;

test('corridor: km to point and back is consistent', () => {
  for (const km of [0, 10, 40, 80, corridor.totalKm]) {
    const pt = corridor.pointAtKm(km);
    const back = corridor.locate(pt);
    assert.ok(Math.abs(back.km - km) < 0.3, `km ${km} came back as ${back.km}`);
    assert.ok(back.offKm < 0.2);
  }
  assert.equal(corridor.pointAtKm(-1), null);
  assert.equal(corridor.pointAtKm(corridor.totalKm + 5), null);
});

test('triage: unconscious high-speed two-wheeler is High', () => {
  const t = triageHint({ conscious: false, speedBeforeKmh: 70, peakG: 9, vehicle: 'two_wheeler' });
  assert.equal(t.level, 'High');
  assert.ok(t.reasons.length >= 3);
});

test('triage: gentle fall is Low, no info is Medium', () => {
  assert.equal(triageHint({ speedBeforeKmh: 20, peakG: 3, vehicle: 'car' }).level, 'Low');
  assert.equal(triageHint({ vehicle: 'unknown' }).level, 'Medium');
});

test('routing: High at a stabilisation-only hospital is two-stage with a definitive onward stop', () => {
  const tambaram = hospitals.find((h) => h.id === 'tambaram-gh');
  const r = chooseHospital({ lat: tambaram.lat, lon: tambaram.lon }, 'High', hospitals);
  assert.equal(r.plan, 'two_stage');
  assert.equal(r.chosen.id, 'tambaram-gh');
  assert.equal(r.onward.tier, 'definitive');
  assert.ok(r.timeToFirstCareSavedMin > 0);
  assert.ok(r.onward.transferEtaMin > 0);
});

test('routing: High right beside a definitive hospital goes direct', () => {
  const rp = hospitals.find((h) => h.id === 'royapettah-gh');
  const r = chooseHospital({ lat: rp.lat, lon: rp.lon }, 'High', hospitals);
  assert.equal(r.plan, 'direct');
  assert.equal(r.onward, null);
  assert.equal(r.chosen.tier, 'definitive');
});

test('routing: definitive care only slightly further goes direct, not two-stage', () => {
  const hs = [
    { id: 'a', name: 'A', lat: 12.0, lon: 80.0, tier: 'stabilisation', emergency24x7: true },
    { id: 'b', name: 'B', lat: 12.05, lon: 80.0, tier: 'definitive', emergency24x7: true },
  ];
  const r = chooseHospital({ lat: 12.0, lon: 80.0 }, 'High', hs);
  assert.equal(r.plan, 'direct');
  assert.equal(r.chosen.id, 'b');
});

test('routing: Medium and Low use one stabilising stop, never a long trip to definitive care', () => {
  const r = chooseHospital(corridor.pointAtKm(60), 'Medium', hospitals);
  assert.equal(r.plan, 'single');
  assert.equal(r.onward, null);
  assert.ok(['stabilisation', 'definitive'].includes(r.chosen.tier));
});

test('routing: no definitive hospital known is reported, not hidden', () => {
  const hs = [{ id: 'a', name: 'A', lat: 12, lon: 80, tier: 'stabilisation', emergency24x7: true }];
  const r = chooseHospital({ lat: 12, lon: 80 }, 'High', hs);
  assert.equal(r.plan, 'single');
  assert.equal(r.noDefinitiveFound, true);
});

test('routing: nothing known to be capable falls back to nearest and says so', () => {
  const hs = [{ id: 'a', name: 'A', lat: 12, lon: 80, tier: 'unknown', emergency24x7: true }];
  const r = chooseHospital({ lat: 12, lon: 80 }, 'Medium', hs);
  assert.equal(r.plan, 'none');
  assert.equal(r.noCapableFound, true);
});

test('routing: unknown-tier hospital is never chosen when a capable one exists', () => {
  const pt = corridor.pointAtKm(corridor.totalKm - 1);
  const r = chooseHospital(pt, 'Low', hospitals);
  assert.notEqual(r.chosen.tier, 'unknown');
});

test('packet: rejects missing location and out-of-range km', () => {
  assert.equal(validateAlert({}).ok, false);
  assert.equal(validateAlert({ highwayRef: { km: 99999 } }).ok, false);
  assert.equal(validateAlert('x').ok, false);
});

test('packet: km alone resolves to a location, rider data needs consent', () => {
  const v = validateAlert({
    highwayRef: { km: 30 },
    rider: { bloodGroup: 'O+', contact: '+91 99999 99999' },
  });
  assert.equal(v.ok, true);
  assert.equal(v.packet.location.mode, 'km');
  assert.equal(v.packet.rider, null);
  const v2 = validateAlert({ highwayRef: { km: 30 }, consent: true, rider: { bloodGroup: 'O+' } });
  assert.equal(v2.packet.rider.bloodGroup, 'O+');
});

test('packet: junk numbers become null, not NaN or crashes', () => {
  const v = validateAlert({
    location: { lat: 13, lon: 80 },
    speedBeforeKmh: 'fast',
    peakG: -5,
    occupants: 9999,
  });
  assert.equal(v.ok, true);
  assert.equal(v.packet.speedBeforeKmh, null);
  assert.equal(v.packet.peakG, null);
  assert.equal(v.packet.occupants, null);
});

test('sms code: round trip keeps the essentials', () => {
  const p = {
    location: { lat: 12.92491, lon: 80.1 },
    vehicle: 'two_wheeler',
    speedBeforeKmh: 62,
    peakG: 9.1,
    timing: { impactAt: 1734090000000 },
  };
  const code = encode(p);
  assert.ok(code.length < 60, 'fits in one SMS');
  const d = decode(code);
  assert.equal(d.vehicle, 'two_wheeler');
  assert.equal(d.speedBeforeKmh, 62);
  assert.ok(Math.abs(d.location.lat - 12.92491) < 1e-5);
  assert.equal(decode('hello'), null);
});

test('comparison: covers the corridor and flags where nearest is not capable', () => {
  const { compare } = require('../lib/comparison');
  const c = compare(hospitals);
  assert.ok(c.rows.length >= 20);
  assert.ok(c.summary.High.points > 5);
  assert.ok(c.rows.every((r) => ['two_stage', 'direct', 'single', 'none'].includes(r.plan)));
  assert.ok(c.summary.High.twoStage + c.summary.High.direct + c.summary.High.single + c.summary.High.none === c.summary.High.points);
  assert.match(c.warning, /PLACEHOLDER/);
});

test('api: demo reset removes only simulated events', async () => {
  const { server, events } = createApp();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (p, body) =>
    fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    await post('/api/alert', { highwayRef: { km: 10 }, simulated: true });
    await post('/api/alert', { highwayRef: { km: 10 }, simulated: false });
    assert.equal(events.length, 2);
    const r = await post('/api/demo/reset', {});
    assert.equal((await r.json()).remaining, 1);
    assert.equal(events[0].packet.simulated, false);

    const cmp = await (await fetch(base + '/api/comparison')).json();
    assert.ok(cmp.rows.length > 0);
    const h = await (await fetch(base + '/api/hospitals')).json();
    assert.ok(h.corridor.waypoints.length >= 5);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test('api: alert, merge duplicate, ack, and bad input', async () => {
  const { server, events } = createApp();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (p, body) =>
    fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    const a = await post('/api/alert', {
      source: 'rider', vehicle: 'two_wheeler', highwayRef: { km: 70 },
      speedBeforeKmh: 70, peakG: 9, conscious: false, simulated: true,
    });
    assert.equal(a.status, 201);
    const ja = await a.json();
    assert.equal(ja.card.triage.level, 'High');
    assert.ok(ja.card.routing.chosen.name);

    const b = await post('/api/alert', { simulated: true, source: 'bystander', highwayRef: { km: 70 } });
    assert.equal((await b.json()).merged, true);
    assert.equal(events.length, 1);

    const ack = await post(`/api/events/${ja.id}/ack`, {});
    assert.equal(ack.status, 200);

    assert.equal((await post('/api/alert', { nope: 1 })).status, 400);
    assert.equal((await post('/api/sms', { text: 'garbage' })).status, 400);

    const big = await post('/api/alert', { pad: 'x'.repeat(30000) });
    assert.equal(big.status, 413);

    const trav = await fetch(base + '/..%2fserver.js');
    assert.notEqual(trav.status, 200);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test('routing: handover time is included in the two-stage total', () => {
  const { chooseHospital, CONFIG } = require('../lib/routing');
  const pt = corridor.pointAtKm(64);
  const r = chooseHospital(pt, 'High', hospitals);
  assert.equal(r.plan, 'two_stage');
  assert.equal(r.handoverMin, CONFIG.handoverMin);
  assert.equal(r.viaTotalMin, r.chosen.etaMin + CONFIG.handoverMin + r.onward.transferEtaMin);
});

test('api: verified-only mode ignores unverified hospitals', async () => {
  const hs = require('../data/hospitals.json').hospitals.map((h) => ({ ...h, verified: false }));
  hs.find((h) => h.id === 'chengalpattu-gh').verified = true;
  const { server } = createApp({ hospitals: hs, verifiedOnly: true });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const cfg = await (await fetch(base + '/api/config')).json();
    assert.equal(cfg.verifiedOnly, true);
    assert.equal(cfg.hospitalsUsedForRouting, 1);
    const a = await fetch(base + '/api/alert', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ highwayRef: { km: 100 }, speedBeforeKmh: 70, peakG: 9, conscious: false, simulated: true }),
    });
    const j = await a.json();
    assert.equal(j.card.routing.chosen.id, 'chengalpattu-gh');
  } finally {
    server.closeAllConnections();
    server.close();
  }
  const none = createApp({ hospitals: hs.map((h) => ({ ...h, verified: false })), verifiedOnly: true });
  await new Promise((r) => none.server.listen(0, '127.0.0.1', r));
  try {
    const b = `http://127.0.0.1:${none.server.address().port}`;
    const a = await fetch(b + '/api/alert', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ highwayRef: { km: 30 }, simulated: true }),
    });
    const j = await a.json();
    assert.equal(j.card.routing, null);
    const ack = await fetch(b + '/api/events/' + j.id + '/ack', { method: 'POST', body: '{}' });
    assert.equal(ack.status, 409);
    assert.deepEqual((await (await fetch(b + '/api/comparison')).json()).rows, []);
    assert.match(j.card.dataWarning, /Call 112/);
  } finally {
    none.server.closeAllConnections();
    none.server.close();
  }
});

test('api: CAP export is exercise-only, escaped, and has no rider data', async () => {
  const { server } = createApp();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const a = await fetch(base + '/api/alert', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ highwayRef: { km: 70 }, speedBeforeKmh: 70, peakG: 9, conscious: false, simulated: true }),
    });
    const { id } = await a.json();
    const r = await fetch(`${base}/api/events/${id}/cap`);
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /cap\+xml/);
    const xml = await r.text();
    assert.match(xml, /<status>Exercise<\/status>/);
    assert.match(xml, /xmlns="urn:oasis:names:tc:emergency:cap:1.2"/);
    assert.match(xml, /<sent>\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\+05:30<\/sent>/);
    assert.match(xml, /<circle>[\d.-]+,[\d.-]+ 0.1<\/circle>/);
    assert.ok(!/phone|contact|name>|blood|allerg/i.test(xml.replace(/<valueName>[^<]*<\/valueName>/g, '')));
    const miss = await fetch(`${base}/api/events/00000000-0000-0000-0000-000000000000/cap`);
    assert.equal(miss.status, 404);
  } finally {
    server.closeAllConnections();
    server.close();
  }
  const { esc } = require('../lib/cap');
  assert.equal(esc('a<b&"c"'), 'a&lt;b&amp;&quot;c&quot;');
});

test('comparison map references valid destinations and accounts for both legs', () => {
  const { rows } = require('../lib/comparison').compare(hospitals);
  const ids = new Set(hospitals.map(h => h.id));
  for (const r of rows) {
    assert.deepEqual(r.point, corridor.pointAtKm(r.km));
    assert.ok(ids.has(r.first.id) && ids.has(r.nearest.id));
    if (r.onward) {
      assert.equal(r.onward.id, r.directId);
      assert.ok(ids.has(r.directId));
      assert.equal(r.viaTotalMin, r.first.etaMin + r.handoverMin + r.onward.transferEtaMin);
    }
  }
});

test('an unverified-only dataset cannot generate a verified comparison', () => {
  const { compare } = require('../lib/comparison');
  assert.deepEqual(compare([]).rows, []);
});
