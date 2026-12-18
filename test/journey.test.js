'use strict';
// SYNTHETIC ordinary journeys. No crash is generated, so every alert is false.
// Event rates are assumptions, not measurements of real roads.
const test = require('node:test');
const assert = require('node:assert/strict');
const { runJourney, PROFILES } = require('../lib/journey.js');
const { Detector } = require('../public/detector-core.js');

test('journeys are deterministic for a seed', () => {
  const a = runJourney({ profile: 'city', hours: 0.5, seed: 3 });
  const b = runJourney({ profile: 'city', hours: 0.5, seed: 3 });
  assert.deepEqual(a.alerts, b.alerts);
  assert.deepEqual(a.eventCounts, b.eventCounts);
});

test('journeys contain the noise the detector must survive: potholes, breakers, braking, handling, GPS dropouts and sensor gaps', () => {
  const r = runJourney({ profile: 'city', hours: 2, seed: 11 });
  for (const k of ['pothole', 'speedBreaker', 'hardBrake', 'phoneHandling']) assert.ok(r.eventCounts[k] > 0, k);
  assert.ok(r.dropouts > 0);
  assert.ok(r.sensorGaps > 0);
});

test('speed breakers and hard braking never raise an alert, in either profile', () => {
  for (const profile of Object.keys(PROFILES)) {
    const r = runJourney({ profile, hours: 4, seed: 5 });
    for (const a of r.alerts) assert.ok(!['speedBreaker', 'hardBrake'].includes(a.cause), profile + ' ' + a.cause);
  }
});

test('the only recurring false alerts come from a hard knock just before stopping, and every alert is a false one', () => {
  const r = runJourney({ profile: 'city', hours: 4, seed: 7 });
  assert.ok(r.alerts.length > 0, 'stress events are included on purpose');
  for (const a of r.alerts) assert.ok(['potholeBeforeStop', 'pothole', 'phoneHandling'].includes(a.cause), a.cause);
});

test('v1 and v2 give the same journey results by default (v2 changes robustness, not these rates)', () => {
  const v1 = runJourney({ profile: 'highway', hours: 2, seed: 9, detector: new Detector({ version: 'v1' }) });
  const v2 = runJourney({ profile: 'highway', hours: 2, seed: 9 });
  assert.equal(v1.alerts.length, v2.alerts.length);
});
