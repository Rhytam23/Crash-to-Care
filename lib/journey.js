'use strict';
// SYNTHETIC ordinary-journey generator. It produces hours of normal riding with
// potholes, speed breakers, hard braking, phone handling, GPS dropouts and
// sensor gaps, and counts how often a detector raises a false alert.
//
// Every rate below is an ASSUMPTION chosen to be demanding, not a measurement
// of real roads. Results are false alerts per ride-hour UNDER THESE ASSUMPTIONS.
// No crash is ever generated here, so every alert is a false alert.
const { Detector } = require('../public/detector-core.js');

const PROFILES = {
  city: {
    label: 'City, stop and go',
    cruiseKmh: [18, 40], cruiseS: [30, 90], stopS: [15, 60], brakeS: [4, 8],
    movingVib: [0.10, 0.35], stoppedVib: [0.02, 0.08],
    perHour: { pothole: 12, speedBreaker: 20, hardBrake: 6, phoneHandling: 4, gpsDropout: 3, sensorGap: 2, potholeBeforeStop: 2 },
  },
  highway: {
    label: 'Highway',
    cruiseKmh: [60, 90], cruiseS: [240, 600], stopS: [20, 90], brakeS: [6, 12],
    movingVib: [0.06, 0.20], stoppedVib: [0.02, 0.06],
    perHour: { pothole: 6, speedBreaker: 4, hardBrake: 3, phoneHandling: 2, gpsDropout: 3, sensorGap: 2, potholeBeforeStop: 1 },
  },
};

function rng(seed) {
  let s = (seed >>> 0) || 1;
  const next = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  return { f: next, range: (a, b) => a + (b - a) * next() };
}

function poisson(r, rate, horizonS) { // arrival times (s) of a Poisson process, rate per hour
  const out = [];
  let t = 0;
  for (;;) { t += -Math.log(1 - r.f()) / rate * 3600; if (t >= horizonS) break; out.push(t); }
  return out;
}

/** Build the speed timeline: array of segments {t0,t1,from,to}. */
function buildSpeed(r, p, totalS) {
  const segs = [];
  let t = 0;
  while (t < totalS) {
    const v = r.range(...p.cruiseKmh), c = r.range(...p.cruiseS);
    segs.push({ t0: t, t1: t + c, from: v, to: v }); t += c;
    const b = r.range(...p.brakeS);
    segs.push({ t0: t, t1: t + b, from: v, to: 0 }); t += b;
    const s = r.range(...p.stopS);
    segs.push({ t0: t, t1: t + s, from: 0, to: 0 }); t += s;
    const a = r.range(6, 14);
    segs.push({ t0: t, t1: t + a, from: 0, to: v }); t += a;
  }
  return segs;
}

function runJourney({ profile = 'city', hours = 1, seed = 1, detector } = {}) {
  const p = PROFILES[profile];
  if (!p) throw new Error('Unknown profile ' + profile);
  const r = rng(seed * 2654435761);
  const totalS = hours * 3600;
  const segs = buildSpeed(r, p, totalS);
  const speedAt = (t, hint) => {
    let i = hint.i;
    while (i < segs.length - 1 && t >= segs[i].t1) i++;
    hint.i = i;
    const s = segs[i];
    const k = s.t1 > s.t0 ? Math.min(1, Math.max(0, (t - s.t0) / (s.t1 - s.t0))) : 1;
    return s.from + (s.to - s.from) * k;
  };

  // Events: {t, type, peak}. Potholes-before-stop are placed in the last 0-3 s of a braking segment.
  const events = [];
  const add = (type, rate, make) => poisson(r, rate, totalS).forEach((t) => { if (t < totalS - 12) events.push(make(t)); });
  add('pothole', p.perHour.pothole, (t) => ({ t, type: 'pothole', peak: r.range(2.5, 8) }));
  add('speedBreaker', p.perHour.speedBreaker, (t) => ({ t, type: 'speedBreaker', peak: r.range(1.3, 3.4) }));
  add('hardBrake', p.perHour.hardBrake, (t) => ({ t, type: 'hardBrake', peak: r.range(1.0, 2.3) }));
  add('phoneHandling', p.perHour.phoneHandling, (t) => ({ t, type: 'phoneHandling', peak: r.range(1.5, 5) }));
  const brakes = segs.filter((s) => s.to === 0 && s.from > 0);
  const nStop = Math.round(p.perHour.potholeBeforeStop * hours);
  for (let k = 0; k < nStop && brakes.length; k++) {
    const b = brakes[Math.floor(r.f() * brakes.length)];
    events.push({ t: b.t1 - r.range(0, 3), type: 'potholeBeforeStop', peak: r.range(4, 9) });
  }
  events.sort((a, b) => a.t - b.t);
  const dropouts = poisson(r, p.perHour.gpsDropout, totalS).map((t) => ({ t0: t, t1: t + r.range(10, 60) }));
  const gaps = poisson(r, p.perHour.sensorGap, totalS).map((t) => ({ t0: t, t1: t + r.range(1.2, 5) }));

  const det = detector || new Detector();
  const alerts = [];
  const hint = { i: 0 };
  let ev = 0, vib = 0.1, lastVibT = -1e9, ring = null;
  const inside = (list, t) => list.some((x) => t >= x.t0 && t < x.t1);
  const STEP = 0.02;
  const n = Math.floor(totalS / STEP);
  for (let k = 0; k <= n; k++) {
    const t = k * STEP;
    const kmh = speedAt(t, hint);
    if (k % 50 === 0 && !inside(dropouts, t)) det.speed(Math.round(t * 1000), Math.max(0, kmh + (r.f() - 0.5) * 1.5));
    if (t - lastVibT > 5) { vib = kmh > 3 ? r.range(...p.movingVib) : r.range(...p.stoppedVib); lastVibT = t; }
    let g = 1 + (r.f() * 2 - 1) * vib;
    while (ev < events.length && events[ev].t <= t) { ring = { ...events[ev], at: t }; g = Math.max(g, ring.peak); ev++; if (ring.type === 'phoneHandling') ring.moving = kmh; }
    if (ring && t - ring.at > 0.02) {
      const dt = t - ring.at;
      if (dt < 1.5) g += 0.35 * (ring.peak - 1) * Math.exp(-dt / 0.3) * Math.sin(dt * 40) / Math.max(1, ring.peak / 3);
      else ring = null;
    }
    if (inside(gaps, t)) continue; // the OS delivered no motion readings
    const d = det.sample(Math.round(t * 1000), Math.max(0, g));
    if (d && d.alert) {
      const cause = events.filter((e) => e.t > t - 5 && e.t <= t - 3.5).pop();
      alerts.push({ t: Math.round(t), cause: cause ? cause.type : 'unknown', confidence: d.confidence, gpsFresh: d.features.gpsFresh });
    }
  }
  const counts = {};
  for (const e of events) counts[e.type] = (counts[e.type] || 0) + 1;
  return { profile, hours, seed, alerts, eventCounts: counts, dropouts: dropouts.length, sensorGaps: gaps.length };
}

module.exports = { PROFILES, runJourney, rng };
