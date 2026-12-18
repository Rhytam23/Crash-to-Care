'use strict';
// Replays a sensor log (CSV exported from the app) through the crash detector.
// Use it to tune thresholds on real data without going back out on the road.
//
//   node tools/replay.js log.csv
//   node tools/replay.js log.csv --impact 5 --stillStd 0.3
//   node tools/replay.js log.csv --sweep
//
// Labels: the app can tag rows. A run of rows labelled "staged_impact" counts
// as a crash that SHOULD be detected. Any detection outside those runs counts
// as a false alarm. Results are counts on YOUR data only.

const fs = require('node:fs');
const { CrashDetector } = require('../public/sensor.js');

const EXPECT = new Set(['staged_impact']);
const SLACK_MS = 1000;

function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const [t, g, kmh, label] = lines[i].split(',');
    const tt = Number(t);
    const gg = Number(g);
    if (!Number.isFinite(tt) || !Number.isFinite(gg)) continue;
    rows.push({ t: tt, g: gg, kmh: kmh === '' || kmh === undefined ? null : Number(kmh), label: (label || '').trim() });
  }
  return rows;
}

function detect(rows, opts) {
  const found = [];
  const d = new CrashDetector({ ...opts, onCrash: (i) => found.push(i) });
  for (const r of rows) {
    if (r.kmh !== null && Number.isFinite(r.kmh)) d.feedSpeed(r.kmh, r.t);
    d.ingest(r.t, r.g);
  }
  return found;
}

function spans(rows, wanted) {
  const out = [];
  let cur = null;
  for (const r of rows) {
    if (r.label && wanted.has(r.label)) {
      if (cur && cur.label === r.label) cur.end = r.t;
      else {
        if (cur) out.push(cur);
        cur = { label: r.label, start: r.t, end: r.t };
      }
    } else if (cur) {
      out.push(cur);
      cur = null;
    }
  }
  if (cur) out.push(cur);
  return out;
}

function analyse(rows, opts) {
  const detections = detect(rows, opts);
  const staged = spans(rows, EXPECT);
  const inStaged = (t) => staged.some((s) => t >= s.start - SLACK_MS && t <= s.end + SLACK_MS);
  const stagedDetected = staged.filter((s) => detections.some((d) => d.impactAt >= s.start - SLACK_MS && d.impactAt <= s.end + SLACK_MS)).length;
  const falseAlarms = detections.filter((d) => !inStaged(d.impactAt)).length;
  const maxGap = opts?.maxSampleGapMs ?? CrashDetector.DEFAULTS.maxSampleGapMs;
  let observedMs = 0, gaps = 0, missingMs = 0;
  for (let i = 1; i < rows.length; i++) {
    const dt = rows[i].t - rows[i - 1].t;
    if (dt < 0) throw new Error('Sensor timestamps must be chronological');
    if (dt > maxGap) {
      gaps++;
      missingMs += dt;
    } else observedMs += dt;
  }
  const hours = observedMs / 3600000;
  return {
    stagedTotal: staged.length,
    stagedDetected,
    falseAlarms,
    hours, gaps, missingMs,
    falseAlarmsPerHour: hours > 0 ? falseAlarms / hours : null,
    detections,
  };
}

function formatResult(r) {
  return (
    `staged impacts detected: ${r.stagedDetected} of ${r.stagedTotal}\n` +
    `excluded gaps: ${r.gaps} (${r.missingMs} ms)\n` +
    `false alarms: ${r.falseAlarms} in ${r.hours.toFixed(2)} h of data` +
    (r.falseAlarmsPerHour !== null ? ` (${r.falseAlarmsPerHour.toFixed(2)} per hour)` : '')
  );
}

function main(argv) {
  const file = argv.find((a) => !a.startsWith('--'));
  if (!file) {
    console.error('Usage: node tools/replay.js <log.csv> [--impact N] [--minSpeed N] [--stillStd N] [--stopped N] [--sweep]');
    process.exit(1);
  }
  const arg = (name) => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 ? Number(argv[i + 1]) : undefined;
  };
  const opts = {};
  for (const [flag, key] of [['impact', 'impactG'], ['minSpeed', 'minSpeedKmh'], ['stillStd', 'stillStdG'], ['stopped', 'stoppedKmh']]) {
    const v = arg(flag);
    if (v !== undefined && Number.isFinite(v)) opts[key] = v;
  }
  const rows = parseCsv(fs.readFileSync(file, 'utf8'));
  console.log(`${rows.length} samples read.`);

  if (argv.includes('--sweep')) {
    console.log('impactG  stillStd  staged detected  false alarms');
    for (const impactG of [3, 4, 5, 6, 8]) {
      for (const stillStdG of [0.15, 0.25, 0.4]) {
        const r = analyse(rows, { ...opts, impactG, stillStdG });
        console.log(`${String(impactG).padEnd(8)} ${String(stillStdG).padEnd(9)} ${`${r.stagedDetected}/${r.stagedTotal}`.padEnd(16)} ${r.falseAlarms}`);
      }
    }
    return;
  }
  const r = analyse(rows, opts);
  console.log(formatResult(r));
  for (const d of r.detections) console.log(`  detection at ${new Date(d.impactAt).toISOString()}: ${d.peakG} g, ${d.speedBeforeKmh} km/h before`);
}

if (require.main === module) main(process.argv.slice(2));

module.exports = { parseCsv, detect, analyse, formatResult };
