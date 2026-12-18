'use strict';
// Regression tests for each detector v2 rule. SYNTHETIC inputs only.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Detector, evidence, V2 } = require('../public/detector-core.js');

// Deterministic "restlessness": alternate around 1 g so population std equals amp.
function drive(det, { preSpeed = 50, impactG = 8, gpsAfter = 'stopped', amp = 0.03, hz = 50, afterS = 6 } = {}) {
  const dt = 1000 / hz;
  let t = 0, out = null;
  const decisions = [];
  const push = (d) => { if (d) decisions.push(d); };
  for (; t < 3000; t += dt) { if (t % 1000 === 0) det.speed(t, preSpeed); push(det.sample(t, 1)); }
  push(det.sample(t, impactG)); t += dt;
  for (let i = 0; t < 3000 + afterS * 1000; t += dt, i++) {
    if (t % 1000 === 0 && gpsAfter !== 'lost') det.speed(t, gpsAfter === 'moving' ? preSpeed : 0);
    push(det.sample(t, 1 + (i % 2 ? amp : -amp)));
  }
  return decisions;
}

test('by default a restless phone with no GPS still alerts; the optional strict mode refuses it', () => {
  const dflt = drive(new Detector(), { gpsAfter: 'lost', amp: 0.2 });
  const v2 = drive(new Detector({ stillStdGpsLostG: 0.15 }), { gpsAfter: 'lost', amp: 0.2 });
  assert.equal(dflt.filter((d) => d.alert).length, 1);
  assert.equal(v2.filter((d) => d.alert).length, 0);
  assert.match(v2[0].reasons.join(' '), /limit 0.15 g/);
});

test('without GPS, a very still phone alerts even in strict mode, and the reason says GPS was missing', () => {
  const d = drive(new Detector({ stillStdGpsLostG: 0.15 }), { gpsAfter: 'lost', amp: 0.03 });
  assert.equal(d.length, 1);
  assert.equal(d[0].alert, true);
  assert.equal(d[0].features.gpsFresh, false);
  assert.match(d[0].reasons.join(' '), /No fresh GPS fix/);
});

test('with GPS confirming the stop, the original 0.25 g stillness limit applies', () => {
  const d = drive(new Detector(), { gpsAfter: 'stopped', amp: 0.2 });
  assert.equal(d.filter((x) => x.alert).length, 1);
});

test('a sparsely sampled window cannot pass as still (v2) but could in v1', () => {
  const run = (version) => {
    const det = new Detector({ version });
    det.speed(0, 50); det.speed(1000, 50); det.speed(2000, 50);
    det.sample(3000, 8);
    let out = [];
    // Only 9 readings across the 3 s watch period, within the 1 s gap limit.
    for (let t = 4000; t <= 7400; t += 400) { const d = det.sample(t, 1); if (d) out.push(d); det.speed(t, 0); }
    return out;
  };
  assert.equal(run('v1').filter((d) => d.alert).length, 1);
  const v2 = run('v2');
  assert.equal(v2.filter((d) => d.alert).length, 0);
  assert.match(v2[0].reasons.join(' '), /Too few motion readings/);
});

test('an impossible pre-impact speed is ignored as a sensor glitch', () => {
  const d = drive(new Detector(), { preSpeed: 400 });
  assert.equal(d.length, 0);
});

test('riding on after the spike is rejected and explained', () => {
  const d = drive(new Detector(), { gpsAfter: 'moving', amp: 0.03 });
  assert.equal(d.length, 1);
  assert.equal(d[0].alert, false);
  assert.equal(d[0].confidence, 0);
  assert.match(d[0].reasons.join(' '), /Still travelling at 50 km\/h/);
});

test('a second spike within the cooldown does not raise a second alert; one 13 s later does', () => {
  const det = new Detector();
  const first = drive(det, {});
  assert.equal(first.filter((d) => d.alert).length, 1);
  assert.equal(det.state, 'cooldown');
  const alertT = det.lastT;
  det.speed(alertT + 100, 50);
  det.sample(alertT + 200, 9);
  let later = [];
  for (let t = alertT + 220; t < alertT + 7000; t += 20) { const d = det.sample(t, 1); if (d) later.push(d); }
  assert.equal(later.length, 0, 'inside cooldown');
  const det2 = new Detector();
  drive(det2, {});
  const t0 = det2.lastT + 13000;
  for (let t = det2.lastT + 20; t < t0; t += 20) { if (t % 1000 === 0) det2.speed(t, 50); det2.sample(t, 1); }
  for (let k = 0; k < 3; k++) det2.speed(t0 - 2000 + k * 1000, 50);
  det2.sample(t0, 9);
  let again = [];
  for (let t = t0 + 20; t < t0 + 6000; t += 20) { if (t % 1000 === 0) det2.speed(t, 0); const d = det2.sample(t, 1); if (d) again.push(d); }
  assert.equal(again.filter((d) => d.alert).length, 1, 'a separate crash after the cooldown must still alert');
});

test('a motion gap longer than 1 s abandons the check and records why', () => {
  const det = new Detector();
  det.speed(0, 50); det.speed(1000, 50);
  det.sample(2000, 8);
  assert.equal(det.state, 'confirming');
  det.sample(4500, 1);
  assert.equal(det.state, 'monitoring');
  assert.match(det.lastDecision.reasons[0], /stopped for more than 1000 ms/);
});

test('state moves monitoring, confirming, cooldown, monitoring', () => {
  const det = new Detector();
  assert.equal(det.state, 'monitoring');
  det.speed(0, 50); det.speed(1000, 50); det.speed(2000, 50);
  det.sample(3000, 8);
  assert.equal(det.state, 'confirming');
  for (let t = 3020; t <= 7000; t += 20) { if (t % 1000 === 0) det.speed(t, 0); det.sample(t, 1); }
  assert.equal(det.state, 'cooldown');
  det.sample(7000 + V2.cooldownMs + 20, 1);
  assert.equal(det.state, 'monitoring');
});

test('evidence score rises with each agreeing signal and is capped at 100', () => {
  const base = { peakG: 5, preSpeedKmh: 20, stillStdG: 0.2, gpsFresh: false, postSpeedKmh: null };
  const o = V2;
  const weak = evidence(base, o);
  const withGps = evidence({ ...base, gpsFresh: true, postSpeedKmh: 0 }, o);
  const harder = evidence({ ...base, gpsFresh: true, postSpeedKmh: 0, peakG: 10, preSpeedKmh: 60, stillStdG: 0.01 }, o);
  assert.ok(weak < withGps && withGps < harder);
  assert.ok(harder <= 100);
});

test('out-of-order and invalid readings are ignored', () => {
  const det = new Detector();
  det.speed(0, 50);
  assert.equal(det.sample(1000, NaN), null);
  assert.equal(det.sample(1000, 1), null);
  assert.equal(det.sample(900, 8), null);
  assert.equal(det.state, 'monitoring');
});
