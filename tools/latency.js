'use strict';
// Measures alert latency from impact to server receipt through the real client
// retry code and the real server, with INJECTED network conditions.
// The server and client code are real; the network is simulated, so these are not
// cellular measurements. Usage: node tools/latency.js [--runs 100] [--json file]
const fs = require('node:fs');
const { createApp } = require('../server');
const { deliver } = require('../public/delivery.js');
const { simulate } = require('../public/lab-engine');

const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

// Assumed network, per request: usually 40-300 ms, sometimes slow, sometimes down.
function condition(rnd) {
  const r = rnd();
  if (r < 0.05) return { fail: true };                       // 5% of requests: no connection
  if (r < 0.12) return { delay: 1500 + rnd() * 2500 };       // 7%: slow, 1.5-4 s
  return { delay: 40 + rnd() * 260 };                        // 88%: 40-300 ms
}

async function run(runs = 100, seed = 12345) {
  let s = seed >>> 0;
  const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const { server } = createApp({ rateLimitPerMin: 1e9 }) // the tool sends far more than a real phone would;
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const sendToServer = [], attempts = [], failed = [];
  const detectionS = (() => { const c = simulate(0, -1); return (c.alert - 3000) / 1000; })(); // impact to alert decision in the 9 s example
  const cancelWindowS = 20;
  for (let i = 0; i < runs; i++) {
    const body = { source: 'rider', simulated: true, vehicle: 'two_wheeler', highwayRef: { km: 5 + (i % 100) }, speedBeforeKmh: 70, peakG: 9, conscious: false, timing: { impactAt: Date.now() } };
    let sentFirst = null;
    const net = async (url, init) => {
      const c = condition(rnd);
      sentFirst ??= Date.now();
      if (c.fail) throw new TypeError('network down');
      await new Promise((r) => setTimeout(r, c.delay));
      return fetch(url, init);
    };
    const t0 = Date.now();
    const r = await deliver(body, { url: base + '/api/alert', fetchFn: net, baseDelayMs: 1000, attempts: 4 });
    const wallMs = Date.now() - t0;
    attempts.push(r.attempts);
    if (r.state === 'delivered') sendToServer.push(wallMs); else failed.push(i);
  }
  await new Promise((r) => { server.closeAllConnections?.(); server.close(r); });
  const total = sendToServer.map((ms) => detectionS * 1000 + cancelWindowS * 1000 + ms);
  return {
    note: 'SYNTHETIC. Real client retry code and real server; injected network conditions (5% no connection, 7% slow 1.5-4 s).  Real wall-clock time, including real retry waits (1 s, 2 s, 4 s).',
    runs, delivered: sendToServer.length, failedAfterRetries: failed.length,
    attemptsMean: Number((attempts.reduce((a, b) => a + b, 0) / attempts.length).toFixed(2)),
    sendToServerMs: { p50: Math.round(pct(sendToServer, 0.5)), p95: Math.round(pct(sendToServer, 0.95)), max: Math.round(Math.max(...sendToServer)) },
    impactToServerMs: { detectionS, cancelWindowS, p50: Math.round(pct(total, 0.5)), p95: Math.round(pct(total, 0.95)), max: Math.round(Math.max(...total)) },
  };
}

if (require.main === module) {
  const i = process.argv.indexOf('--runs');
  const runs = i > 0 ? Number(process.argv[i + 1]) : 100;
  run(runs).then((out) => {
    console.log(JSON.stringify(out, null, 2));
    const j = process.argv.indexOf('--json');
    if (j > 0) fs.writeFileSync(process.argv[j + 1], JSON.stringify(out, null, 2));
  });
}
module.exports = { run };
