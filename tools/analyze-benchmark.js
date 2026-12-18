'use strict';
// Attribute every synthetic false negative and false positive to a cause.
// Usage: node tools/analyze-benchmark.js [--seed N] [--n N] [--json file]
// All data here is SYNTHETIC. It says nothing about real roads.
const fs = require('node:fs');
const { names, batch } = require('../public/lab-engine');

function analyse(seedBase = 20271209, n = 10000) {
  const { counts, rows } = batch(seedBase, n);
  const fn = { peakBelow4g: 0, speedBelow15: 0, tooMuchMovement: 0, other: 0 };
  const fp = {};
  const perKind = names.map(() => ({ alert: 0, total: 0 }));
  for (const r of rows) {
    perKind[r.kind].total++;
    if (r.alert >= 0) perKind[r.kind].alert++;
    if (r.outcome === 'fn') {
      if (r.peak < 4) fn.peakBelow4g++;
      else if (r.speed < 15) fn.speedBelow15++;
      else if (r.vibration / Math.sqrt(3) >= 0.25) fn.tooMuchMovement++;
      else fn.other++;
    }
    if (r.outcome === 'fp') {
      const key = names[r.kind] + (r.lostGps ? ' (GPS lost)' : '');
      fp[key] = (fp[key] || 0) + 1;
    }
  }
  const { tp, fn: nfn, fp: nfp, tn } = counts;
  const m = {
    sensitivity: tp / (tp + nfn), precision: tp / (tp + nfp),
    accuracy: (tp + tn) / (tp + nfn + nfp + tn), falsePositiveRate: nfp / (nfp + tn),
  };
  return { seedBase, n, counts, metrics: m, falseNegativeCauses: fn, falsePositiveSources: fp, alertRatePerScenario: names.map((nm, i) => ({ scenario: nm, ...perKind[i] })) };
}

if (require.main === module) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const out = analyse(Number(arg('--seed', 20271209)), Number(arg('--n', 10000)));
  const pc = (x) => (100 * x).toFixed(2) + '%';
  console.log('SYNTHETIC benchmark, seed', out.seedBase, 'clips', out.n);
  console.log('counts', out.counts);
  console.log('sensitivity', pc(out.metrics.sensitivity), 'precision', pc(out.metrics.precision), 'accuracy', pc(out.metrics.accuracy), 'FPR', pc(out.metrics.falsePositiveRate));
  console.log('false negatives by first failed gate', out.falseNegativeCauses);
  console.log('false positives by source', out.falsePositiveSources);
  for (const r of out.alertRatePerScenario) console.log(r.scenario.padEnd(28), r.alert + '/' + r.total);
  const f = arg('--json', null);
  if (f) fs.writeFileSync(f, JSON.stringify(out, null, 2));
}
module.exports = { analyse };
