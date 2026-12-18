'use strict';
// Browser crash detector: motion and GPS plumbing, the data log and the CSV
// export. The decision rules live in detector-core.js (shared with the Simulation
// Lab and mirrored by the Android Detector.java). Thresholds are guesses tuned
// only on synthetic data until real rides are recorded and replayed with
// tools/replay.js.
//
// A crash is reported when ALL of these hold:
//   1. a hard impact (total acceleration >= impactG) happened,
//   2. the phone was moving (GPS speed >= minSpeedKmh in the last few seconds),
//   3. afterwards the phone stayed still for a few seconds, with enough readings, and
//   4. GPS speed is now about zero. With no fresh GPS fix the phone must be
//      stiller still, because a missing fix is not proof of a stop.
// A pothole followed by stopping at a light can still alarm; the cancel window
// covers that.
//
// Known limits: no GPS fix before the impact means no detection (rule 2); a fall
// below minSpeedKmh is ignored; a phone that stops sending data cannot alarm.
(function (root) {
  const Core = (root.CTC && root.CTC.Detector) || require('./detector-core.js').Detector;
  const DEFAULTS = Core.V2;

  function CrashDetector(opts) {
    this.opts = Object.assign({}, DEFAULTS, opts || {});
    this.core = new Core();
    this.core.opts = this.opts; // shared, so live changes (bench mode) take effect
    this.lastDecision = null;
    this.onCrash = (opts && opts.onCrash) || function () {};
    this.log = [];
    this.speeds = [];
    this.running = false;
    this.label = '';
    this._pendingFix = null;
    this._count = 0;
    this._maxG = 0;
    this._h = this.handle.bind(this);
  }

  CrashDetector.DEFAULTS = DEFAULTS;

  CrashDetector.prototype.start = async function () {
    if (typeof DeviceMotionEvent === 'undefined') throw new Error('Motion sensors are not available here');
    if (typeof DeviceMotionEvent.requestPermission === 'function') {
      const r = await DeviceMotionEvent.requestPermission();
      if (r !== 'granted') throw new Error('Motion permission was denied');
    }
    window.addEventListener('devicemotion', this._h);
    this.running = true;
  };

  CrashDetector.prototype.stop = function () {
    if (typeof window !== 'undefined') window.removeEventListener('devicemotion', this._h);
    this.running = false;
    this.core.reset();
  };

  // Compatibility: app.js clears an open confirmation window with `armed = null`.
  Object.defineProperty(CrashDetector.prototype, 'armed', {
    get() { return this.core.win; },
    set(v) { if (!v) { this.core.win = null; if (this.core.state === 'confirming') this.core.state = 'monitoring'; } },
  });

  CrashDetector.prototype.setLabel = function (label) {
    this.label = label || '';
  };

  /** Record a GPS speed fix (km/h). */
  CrashDetector.prototype.feedSpeed = function (kmh, t) {
    if (kmh === null || kmh === undefined || !Number.isFinite(kmh)) return;
    const now = t === undefined ? Date.now() : t;
    this.speeds.push({ t: now, v: kmh });
    this._pendingFix = kmh;
    this.core.speed(now, kmh);
    const cutoff = now - this.opts.speedWindowMs * 3;
    while (this.speeds.length && this.speeds[0].t < cutoff) this.speeds.shift();
  };

  CrashDetector.prototype.recentMaxSpeed = function (now) {
    const from = now - this.opts.speedWindowMs;
    let m = 0;
    for (const s of this.speeds) if (s.t >= from && s.v > m) m = s.v;
    return m;
  };

  /** Latest GPS speed if the fix is fresh, otherwise null. */
  CrashDetector.prototype.freshSpeed = function (now) {
    const s = this.speeds[this.speeds.length - 1];
    return s && now - s.t <= this.opts.speedFreshMs ? s.v : null;
  };

  /** Live numbers for the screen: samples since the last call, and max g seen. Resets both. */
  CrashDetector.prototype.stats = function () {
    const out = { count: this._count, maxG: this._maxG };
    this._count = 0;
    this._maxG = 0;
    return out;
  };

  CrashDetector.prototype.handle = function (e) {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x === null || a.y === null || a.z === null) return;
    this.ingest(Date.now(), Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z) / G);
  };

  /** Feed one motion sample: time in ms, total acceleration in g. Returns crash info or null. */
  CrashDetector.prototype.ingest = function (t, mag) {
    if (!Number.isFinite(t) || !Number.isFinite(mag) || mag < 0) return null;
    if (this.lastSampleAt !== undefined) {
      if (t < this.lastSampleAt) return null;
    }
    this.lastSampleAt = t;
    this._count += 1;
    if (mag > this._maxG) this._maxG = mag;

    // Log a speed value only on rows where a new GPS fix arrived.
    this.log.push({ t, g: Number(mag.toFixed(3)), kmh: this._pendingFix, label: this.label });
    this._pendingFix = null;
    if (this.log.length > 12000) this.log.shift();

    const d = this.core.sample(t, mag);
    if (!d) return null;
    this.lastDecision = d;
    if (!d.alert) return null;
    const info = {
      peakG: d.features.peakG,
      speedBeforeKmh: d.features.preSpeedKmh,
      impactAt: d.impactAt,
      confidence: d.confidence,
      reasons: d.reasons,
    };
    this.onCrash(info);
    return info;
  };

  /** CSV of the recent log: time_ms,g,speed_kmh,label. Speed is blank except on GPS-fix rows. */
  CrashDetector.prototype.toCsv = function () {
    const rows = ['time_ms,g,speed_kmh,label'];
    for (const r of this.log) {
      rows.push(`${r.t},${r.g},${r.kmh === null ? '' : r.kmh.toFixed(1)},${r.label || ''}`);
    }
    return rows.join('\n');
  };

  root.CTC = root.CTC || {};
  root.CTC.CrashDetector = CrashDetector;
  if (typeof module === 'object' && module.exports) module.exports = { CrashDetector };
})(typeof window !== 'undefined' ? window : globalThis);
