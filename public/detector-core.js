'use strict';
// Crash detector core, shared by the browser rider, the Simulation Lab and the
// Node tools. mobile/src/Detector.java mirrors this logic; mobile/test.ps1
// checks that both reach the same decision on 10,000 synthetic clips.
//
// Two rule sets are kept so the change can be measured:
//   v1: the original rules.
//   v2: the current default. Differences from v1:
//     - At least minSamples motion readings must cover the confirmation
//       window, so a sparsely sampled window cannot pass as "still".
//     - Impossible pre-impact speeds (above maxSpeedKmh) are ignored.
//     - A 10 s cooldown after an alert stops one event raising repeated alerts.
//       It is short on purpose: a long cooldown could hide a real second crash
//       after a false alarm (a regression test covers this).
//     - Every decision, including a rejection, carries plain-language reasons,
//       an evidence score and a state (monitoring, confirming, cooldown).
//   Optional, OFF by default: stillStdGpsLostG below stillStdG makes the phone
//   prove it is stiller when there is no fresh GPS fix. On the synthetic
//   benchmark it removes some false alarms and misses more crashes (see
//   VALIDATION.md). It is off because lowering sensitivity of a safety feature
//   needs real-world evidence, which does not exist yet.
// Thresholds are guesses tuned only on synthetic data. They are NOT validated
// on real crashes or real rides.
(function (root) {
  const V1 = {
    version: 'v1',
    impactG: 4,
    minSpeedKmh: 15,
    maxSpeedKmh: Infinity,
    speedWindowMs: 5000,
    maxSampleGapMs: 1000,
    settleMs: 1000,
    watchMs: 4000,
    stillStdG: 0.25,
    stillStdGpsLostG: 0.25,
    stoppedKmh: 5,
    speedFreshMs: 3000,
    minSamples: 5,
    cooldownMs: 0,
  };
  const V2 = Object.assign({}, V1, {
    version: 'v2',
    maxSpeedKmh: 250,
    minSamples: 25,
    cooldownMs: 10000,
  });

  /**
   * Evidence score, 0 to 100. It orders how many independent signals agree.
   * It is NOT a probability of a crash and has not been calibrated.
   */
  function evidence(f, o) {
    let score = 0;
    score += f.peakG >= 9 ? 25 : f.peakG >= 6 ? 18 : 10;            // how hard the impact was
    score += f.preSpeedKmh >= 40 ? 20 : f.preSpeedKmh >= 25 ? 14 : 8; // how fast before it
    score += f.gpsFresh && f.postSpeedKmh <= o.stoppedKmh ? 25 : 0;  // GPS confirms the stop
    const limit = f.gpsFresh ? o.stillStdG : o.stillStdGpsLostG;
    score += Math.round(30 * Math.max(0, Math.min(1, (limit - f.stillStdG) / limit))); // how still
    return Math.min(100, score);
  }

  function Detector(opts) {
    const base = opts && opts.version === 'v1' ? V1 : V2;
    this.opts = Object.assign({}, base, opts || {});
    this.reset();
  }
  Detector.V1 = V1;
  Detector.V2 = V2;

  Detector.prototype.reset = function () {
    this.speeds = [];
    this.win = null;            // the open confirmation window, or null
    this.lastT = -1;
    this.cooldownUntil = -1;
    this.state = 'monitoring';  // monitoring | confirming | cooldown
    this.lastDecision = null;
  };

  /** Record a GPS speed fix (km/h) at time t (ms). Bad or out-of-order fixes are ignored. */
  Detector.prototype.speed = function (t, kmh) {
    if (!Number.isFinite(t) || !Number.isFinite(kmh) || kmh < 0) return;
    const last = this.speeds[this.speeds.length - 1];
    if (last && last.t > t) return;
    this.speeds.push({ t, v: kmh });
    this._prune(t);
  };

  Detector.prototype._prune = function (t) {
    const keep = t - this.opts.speedWindowMs * 3;
    while (this.speeds.length && this.speeds[0].t < keep) this.speeds.shift();
  };

  Detector.prototype._recentMax = function (t) {
    let m = 0;
    for (const f of this.speeds) if (f.t <= t && f.t >= t - this.opts.speedWindowMs && f.v > m) m = f.v;
    return m;
  };

  Detector.prototype._latest = function (t) {
    let latest = null;
    for (const f of this.speeds) if (f.t <= t) latest = f;
    return latest;
  };

  /**
   * Feed one motion reading: time in ms (monotonic), total acceleration in g.
   * Returns null while nothing is decided. When a confirmation window closes it
   * returns { alert, confidence, reasons, features, impactAt, decidedAt }.
   */
  Detector.prototype.sample = function (t, g) {
    const o = this.opts;
    if (!Number.isFinite(t) || !Number.isFinite(g) || g < 0) return null;
    if (this.lastT >= 0 && t <= this.lastT) return null;
    if (this.lastT >= 0 && t - this.lastT > o.maxSampleGapMs && this.win) {
      // The sensor went quiet: stillness cannot be judged across the gap.
      this.win = null;
      this.state = 'monitoring';
      this.lastDecision = { alert: false, confidence: 0, reasons: ['Motion readings stopped for more than ' + o.maxSampleGapMs + ' ms, so the check was abandoned.'], features: {}, impactAt: null, decidedAt: t };
    }
    this.lastT = t;
    this._prune(t);

    if (this.state === 'cooldown') {
      if (t < this.cooldownUntil) return null;
      this.state = 'monitoring';
    }

    if (!this.win) {
      if (g >= o.impactG) {
        const pre = this._recentMax(t);
        if (pre >= o.minSpeedKmh && pre <= o.maxSpeedKmh) {
          this.win = { t, peak: g, pre, mean: 0, m2: 0, count: 0 };
          this.state = 'confirming';
        }
      }
      return null;
    }

    const w = this.win;
    if (g > w.peak) w.peak = g;
    if (t - w.t >= o.settleMs) {
      const d = g - w.mean;
      w.mean += d / ++w.count;
      w.m2 += d * (g - w.mean);
    }
    if (t - w.t < o.watchMs) return null;
    return this._decide(t);
  };

  Detector.prototype._decide = function (t) {
    const o = this.opts, w = this.win;
    this.win = null;
    const latest = this._latest(t);
    const gpsFresh = !!latest && t - latest.t <= o.speedFreshMs;
    const sd = w.count >= 1 ? Math.sqrt(w.m2 / w.count) : Infinity;
    const features = {
      peakG: Number(w.peak.toFixed(1)),
      preSpeedKmh: Math.round(w.pre),
      stillStdG: Number.isFinite(sd) ? Number(sd.toFixed(3)) : null,
      postSpeedKmh: gpsFresh ? Number(latest.v.toFixed(1)) : null,
      gpsFresh,
      samples: w.count,
    };
    const reasons = [];
    let ok = true;
    if (w.count < o.minSamples) { ok = false; reasons.push('Too few motion readings (' + w.count + ') to judge stillness.'); }
    const limit = gpsFresh ? o.stillStdG : o.stillStdGpsLostG;
    if (!(sd < limit)) {
      ok = false;
      reasons.push('Phone kept moving after the impact (movement ' + (Number.isFinite(sd) ? sd.toFixed(2) : 'unknown') + ' g, limit ' + limit + ' g).');
    }
    if (gpsFresh && latest.v > o.stoppedKmh) { ok = false; reasons.push('Still travelling at ' + latest.v.toFixed(0) + ' km/h after the impact.'); }
    if (ok) {
      reasons.unshift('Impact of ' + features.peakG + ' g at ' + features.preSpeedKmh + ' km/h.');
      reasons.push(gpsFresh ? 'GPS confirms the vehicle stopped (' + features.postSpeedKmh + ' km/h).' : 'No fresh GPS fix, so a stricter stillness limit was applied.');
      reasons.push('Phone stayed still (movement ' + features.stillStdG + ' g).');
    }
    const decision = { alert: ok, confidence: ok ? evidence(features, o) : 0, reasons, features, impactAt: w.t, decidedAt: t };
    this.lastDecision = decision;
    if (ok && o.cooldownMs > 0) { this.cooldownUntil = t + o.cooldownMs; this.state = 'cooldown'; } else this.state = 'monitoring';
    return decision;
  };

  root.CTC = root.CTC || {};
  root.CTC.Detector = Detector;
  if (typeof module === 'object' && module.exports) module.exports = { Detector, V1, V2, evidence };
})(typeof window !== 'undefined' ? window : globalThis);
