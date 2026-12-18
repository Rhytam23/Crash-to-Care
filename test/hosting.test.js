'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const handler = require('../api/index');
const config = require('../vercel.json');

test('homepage bypasses the API function and static files have no catch-all rewrite', () => {
  assert.equal(config.rewrites.find(r => r.source === '/').destination, '/index.html');
  assert.ok(config.rewrites.every(r => r.source === '/' || r.source.startsWith('/api/')));
});

test('API handler accepts both original and rewritten URLs, including nested POSTs', async t => {
  const server = http.createServer(handler).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const get = path => fetch('http://127.0.0.1:' + server.address().port + path);
  const post = (name, body) => fetch('http://127.0.0.1:' + server.address().port + '/api?endpoint=' + encodeURIComponent(name), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  assert.equal((await get('/api/hospitals')).status, 200);
  assert.equal((await get('/api?endpoint=comparison')).status, 200);
  assert.equal((await get('/api?endpoint=readiness&km=68&level=High')).status, 200);
  assert.equal((await get('/api?endpoint=missing')).status, 404);
  const response = await post('alert', { simulated: true, highwayRef: { km: 68 }, conscious: false });
  assert.equal(response.status, 201);
  const report = await response.json();
  const ack = await post('events/' + report.id + '/ack', {});
  assert.equal(ack.status, report.card.routing ? 200 : 409);
});
