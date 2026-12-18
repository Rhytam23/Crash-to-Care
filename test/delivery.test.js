'use strict';
// Network outage, retry, duplicate and delayed-delivery behaviour, in process.
// A fault-injecting fetch wraps a real in-process server. SYNTHETIC reports only.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createApp } = require('../server');
const { deliver } = require('../public/delivery.js');

async function start() {
  const { server } = createApp({});
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const events = async () => (await (await fetch(base + '/api/events')).json());
  return { server, base, events, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }) };
}
const packet = (km = 68) => ({ source: 'rider', simulated: true, vehicle: 'two_wheeler', highwayRef: { km }, speedBeforeKmh: 70, peakG: 9, conscious: false, timing: { impactAt: Date.now() - 24000, cancelWindowEndedAt: Date.now() - 4000 } });
const noWait = { sleep: async () => {}, baseDelayMs: 1 };
const list = (x) => (Array.isArray(x) ? x : x.events || []);

test('an outage that ends before the last attempt still delivers, once', async () => {
  const s = await start();
  let calls = 0;
  const flaky = (url, init) => { if (++calls <= 2) return Promise.reject(new TypeError('network down')); return fetch(url, init); };
  const states = [];
  const r = await deliver(packet(), { ...noWait, url: s.base + '/api/alert', fetchFn: flaky, onState: (x) => states.push(x.state) });
  assert.equal(r.state, 'delivered');
  assert.equal(r.attempts, 3);
  assert.deepEqual(states.filter((x) => x === 'retrying').length, 2);
  assert.equal(list(await s.events()).length, 1);
  await s.close();
});

test('a permanent outage ends as failed after the attempt limit, with nothing recorded', async () => {
  const s = await start();
  const down = () => Promise.reject(new TypeError('network down'));
  const r = await deliver(packet(), { ...noWait, attempts: 3, url: s.base + '/api/alert', fetchFn: down });
  assert.equal(r.state, 'failed');
  assert.equal(r.attempts, 3);
  assert.equal(list(await s.events()).length, 0);
  await s.close();
});

test('reply lost after the server accepted: the retry returns the SAME incident (no duplicate)', async () => {
  const s = await start();
  let calls = 0;
  const loseFirstReply = async (url, init) => { const res = await fetch(url, init); if (++calls === 1) throw new TypeError('reply lost'); return res; };
  const r = await deliver(packet(), { ...noWait, url: s.base + '/api/alert', fetchFn: loseFirstReply });
  assert.equal(r.state, 'delivered');
  assert.equal(r.attempts, 2);
  assert.equal(r.body.duplicate, true);
  assert.equal(list(await s.events()).length, 1);
  await s.close();
});

test('a retry far from the first report with the same reportId is still the same report', async () => {
  const s = await start();
  const p = packet(20); p.reportId = 'same-report-0001';
  const a = await (await fetch(s.base + '/api/alert', { method: 'POST', body: JSON.stringify(p) })).json();
  p.highwayRef = { km: 90 };
  const b = await (await fetch(s.base + '/api/alert', { method: 'POST', body: JSON.stringify(p) })).json();
  assert.equal(a.id, b.id);
  assert.equal(b.duplicate, true);
  await s.close();
});

test('ten identical reports sent at once create one incident', async () => {
  const s = await start();
  const p = packet();
  const rs = await Promise.all(Array.from({ length: 10 }, (_, i) => deliver({ ...p, reportId: 'burst-' + i + '-xxxxxxxx' }, { ...noWait, url: s.base + '/api/alert' })));
  assert.ok(rs.every((r) => r.state === 'delivered'));
  assert.equal(list(await s.events()).length, 1);
  await s.close();
});

test('two crashes far apart are two incidents', async () => {
  const s = await start();
  await deliver(packet(10), { ...noWait, url: s.base + '/api/alert' });
  await deliver(packet(60), { ...noWait, url: s.base + '/api/alert' });
  assert.equal(list(await s.events()).length, 2);
  await s.close();
});

test('a server error is retried; a refused report (400) is not', async () => {
  const s = await start();
  let calls = 0;
  const err500 = (url, init) => (++calls <= 1 ? Promise.resolve(new Response('{}', { status: 503 })) : fetch(url, init));
  const ok = await deliver(packet(), { ...noWait, url: s.base + '/api/alert', fetchFn: err500 });
  assert.equal(ok.state, 'delivered');
  assert.equal(ok.attempts, 2);
  const bad = await deliver({ source: 'rider', simulated: true }, { ...noWait, url: s.base + '/api/alert' });
  assert.equal(bad.state, 'refused');
  assert.equal(bad.attempts, 1);
  await s.close();
});

test('retries back off exponentially', async () => {
  const waits = [];
  const down = () => Promise.reject(new TypeError('x'));
  await deliver(packet(), { attempts: 4, baseDelayMs: 1000, fetchFn: down, sleep: async (ms) => waits.push(ms) });
  assert.deepEqual(waits, [1000, 2000, 4000]);
});

test('delayed delivery: the server records how late the report is, measured from the impact', async () => {
  const s = await start();
  const delay = 700;
  const slow = async (url, init) => { await new Promise((r) => setTimeout(r, delay)); return fetch(url, init); };
  const p = packet(); const impactAt = Date.now(); p.timing = { impactAt, cancelWindowEndedAt: impactAt + 20 };
  const r = await deliver(p, { ...noWait, url: s.base + '/api/alert', fetchFn: slow });
  assert.equal(r.state, 'delivered');
  assert.ok(r.body.latency.sentToServerMs >= delay && r.body.latency.sentToServerMs < delay + 400, 'send to server includes the network delay');
  assert.ok(r.body.latency.impactToServerMs >= delay, 'impact to server includes the network delay');
  assert.equal(r.body.latency.cancelWindowMs, 20);
  assert.equal(r.body.latency.clockSkewSuspected, false);
  await s.close();
});

test('a phone clock far ahead of the server is flagged, not trusted', async () => {
  const s = await start();
  const p = packet(); p.timing = { impactAt: Date.now() + 60000, sentAt: Date.now() + 60000 };
  const r = await (await fetch(s.base + '/api/alert', { method: 'POST', body: JSON.stringify(p) })).json();
  assert.equal(r.latency.clockSkewSuspected, true);
  await s.close();
});

test('retrying a report that was merged into an incident does not add another extra report', async () => {
  const s = await start();
  const post = (body) => fetch(s.base + '/api/alert', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const first = await post({ ...packet(), reportId: 'rider-report-0001' });
  assert.equal(first.status, 201);
  const bystander = { ...packet(), source: 'bystander', reportId: 'bystander-report-01' };
  assert.equal((await post(bystander)).status, 200);   // merged into the rider's incident
  const retry = await post(bystander);                  // reply was lost, client retries
  assert.equal(retry.status, 200);
  assert.equal((await retry.json()).duplicate, true);
  const ev = list(await s.events());
  await s.close();
  assert.equal(ev.length, 1);
  assert.equal(ev[0].additionalReports.length, 1, 'the retry must not be counted as a second extra report');
});
