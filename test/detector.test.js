'use strict';
// These tests use SYNTHETIC traces. They prove the detector's logic does what
// the comments say. They do NOT prove it works on real rides: that needs
// real recordings (plan item V1).
const test = require('node:test');
const assert = require('node:assert/strict');

const { CrashDetector } = require('../public/sensor.js');
const { parseCsv, analyse } = require('../tools/replay.js');

function lcg(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

function runner(opts) {
  const found = [];
  const det = new CrashDetector({ ...opts, onCrash: (i) => found.push(i) });
  const rnd = lcg(7);
  let t = 1700000000000;
  let lastFix = -1e12;
  return {
    det,
    found,
    seg({ durS, hz = 50, speed = 0, noise = 0.05, spikes = [], label = '' }) {
      det.setLabel(label);
      const n = Math.round(durS * hz);
      const dt = 1000 / hz;
      for (let i = 0; i < n; i++) {
        const rel = (i * dt) / 1000;
        const sp = typeof speed === 'function' ? speed(rel) : speed;
        if (t - lastFix >= 1000) {
          det.feedSpeed(sp, t);
          lastFix = t;
        }
        let g = 1 + (rnd() - 0.5) * 2 * noise;
        for (const s of spikes) if (i === Math.round(s.atS * hz)) g = s.g;
        det.ingest(t, g);
        t += dt;
      }
    },
  };
}

test('normal riding does not alarm', () => {
  const r = runner();
  r.seg({ durS: 60, speed: 40, noise: 0.2 });
  assert.equal(r.found.length, 0);
});

test('pothole spike, then riding on, does not alarm', () => {
  const r = runner();
  r.seg({ durS: 10, speed: 30, noise: 0.1 });
  r.seg({ durS: 8, speed: 30, noise: 0.1, spikes: [{ atS: 0, g: 5.5 }] });
  assert.equal(r.found.length, 0);
});

test('hard braking without an impact spike does not alarm', () => {
  const r = runner();
  r.seg({ durS: 10, speed: 40, noise: 0.1 });
  r.seg({ durS: 6, speed: (x) => Math.max(0, 40 - 10 * x), noise: 0.3 });
  r.seg({ durS: 6, speed: 0, noise: 0.02 });
  assert.equal(r.found.length, 0);
});

test('phone dropped while standing still does not alarm', () => {
  const r = runner();
  r.seg({ durS: 10, speed: 0, noise: 0.02 });
  r.seg({ durS: 8, speed: 0, noise: 0.02, spikes: [{ atS: 0, g: 6 }] });
  assert.equal(r.found.length, 0);
});

test('crash: impact while moving, then stillness and stopped, alarms once', () => {
  const r = runner();
  r.seg({ durS: 10, speed: 50, noise: 0.15 });
  r.seg({ durS: 7, speed: (x) => (x < 0.9 ? 30 : 0), noise: 0.02, spikes: [{ atS: 0, g: 9 }] });
  assert.equal(r.found.length, 1);
  assert.equal(r.found[0].peakG, 9);
  assert.equal(r.found[0].speedBeforeKmh, 50);
});

test('impact, then the person keeps moving about, does not alarm', () => {
  const r = runner();
  r.seg({ durS: 10, speed: 50, noise: 0.15 });
  r.seg({ durS: 7, speed: 0, noise: 0.9, spikes: [{ atS: 0, g: 9 }] });
  assert.equal(r.found.length, 0);
});

test('bench mode (minSpeed 0): a staged drop at rest alarms', () => {
  const r = runner({ minSpeedKmh: 0 });
  r.seg({ durS: 10, speed: 0, noise: 0.02 });
  r.seg({ durS: 7, speed: 0, noise: 0.02, spikes: [{ atS: 0, g: 6 }] });
  assert.equal(r.found.length, 1);
});

test('known limit: pothole then stopping at a light can alarm (cancel window covers it)', () => {
  const r = runner();
  r.seg({ durS: 10, speed: 30, noise: 0.1 });
  r.seg({ durS: 7, speed: (x) => (x < 0.9 ? 30 : 0), noise: 0.02, spikes: [{ atS: 0, g: 5.5 }] });
  assert.equal(r.found.length, 1);
});

test('known limit: no GPS fixes at all means no alarm', () => {
  const det = new CrashDetector();
  const found = [];
  det.onCrash = (i) => found.push(i);
  let t = 1700000000000;
  for (let i = 0; i < 1000; i++) {
    det.ingest(t, i === 500 ? 9 : 1.02);
    t += 20;
  }
  assert.equal(found.length, 0);
});

test('too few samples after impact (slow sensor) does not alarm', () => {
  const r = runner();
  r.seg({ durS: 10, speed: 50, noise: 0.15 });
  r.seg({ durS: 7, hz: 1, speed: 0, noise: 0.02, spikes: [{ atS: 0, g: 9 }] });
  assert.equal(r.found.length, 0);
});

test('CSV export round trip and replay analysis count staged and false alarms', () => {
  const r = runner();
  r.seg({ durS: 10, speed: 30, noise: 0.1, label: 'normal_ride' });
  r.seg({ durS: 7, speed: (x) => (x < 0.9 ? 30 : 0), noise: 0.02, spikes: [{ atS: 0, g: 5.5 }], label: 'pothole' });
  r.seg({ durS: 10, speed: 50, noise: 0.15, label: 'normal_ride' });
  r.seg({ durS: 7, speed: (x) => (x < 0.9 ? 30 : 0), noise: 0.02, spikes: [{ atS: 0, g: 9 }], label: 'staged_impact' });

  const rows = parseCsv(r.det.toCsv());
  assert.ok(rows.length > 1000);
  assert.ok(rows.some((x) => x.label === 'staged_impact'));

  const loose = analyse(rows, {});
  assert.equal(loose.stagedTotal, 1);
  assert.equal(loose.stagedDetected, 1);
  assert.equal(loose.falseAlarms, 1); // the pothole-then-stop case

  const strict = analyse(rows, { impactG: 7 });
  assert.equal(strict.stagedDetected, 1);
  assert.equal(strict.falseAlarms, 0);
});

test('an impact cannot trigger from a lone reading after a suspended tab', () => {
  const det = new CrashDetector();
  det.feedSpeed(40, 0);
  det.ingest(0, 6);
  for (let t=20; t<=2000; t+=20) det.ingest(t,1);
  assert.equal(det.ingest(60000,1),null);
  assert.equal(det.armed,null);
  const summary=analyse(parseCsv(det.toCsv()),{});
  assert.equal(summary.missingMs,58000);
  assert.equal(summary.gaps,1);
  assert.equal(summary.hours,2000/3600000);
  assert.equal(summary.falseAlarms,0);
});

test('a new impact after a gap starts a fresh observation window', () => {
  const det = new CrashDetector();
  det.feedSpeed(40,0);
  det.ingest(0,8);
  det.feedSpeed(35,7000);
  det.ingest(7000,5);
  for (let t=7020; t<11000; t+=20) {
    if (t === 8000) det.feedSpeed(0,t);
    det.ingest(t,1);
  }
  assert.equal(det.ingest(11000,1).impactAt,7000);
});

test('replay rejects reversed sample time', () => {
  assert.throws(() => analyse([{t:2,g:1},{t:1,g:1}],{}),/chronological/);
});
