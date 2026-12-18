'use strict';
// Before/after on SYNTHETIC clips for several seeds and detector settings.
// Seed 20271209 is the published benchmark. Other seeds are independent draws.
// Usage: node tools/compare-detectors.js [--json file]
const fs = require('node:fs');
const { batch } = require('../public/lab-engine');

const SEEDS = { 'published benchmark': 20271209, 'independent draw A': 31000000, 'independent draw B': 47000000 };
const CONFIGS = {
  'v1 (original rules)': { version: 'v1' },
  'v2 (default)': {},
  'v2 + strict GPS-lost stillness (0.15 g)': { stillStdGpsLostG: 0.15 },
  'v2 + looser stillness with GPS-confirmed stop (0.35 g)': { stillStdG: 0.35 },
};
const pc = (x) => Number((100 * x).toFixed(2));

function run() {
  const rows = [];
  for (const [sname, seed] of Object.entries(SEEDS)) {
    for (const [cname, opts] of Object.entries(CONFIGS)) {
      const { counts: c } = batch(seed, 10000, opts);
      rows.push({
        seed: sname, seedValue: seed, detector: cname, ...c,
        sensitivityPct: pc(c.tp / (c.tp + c.fn)), precisionPct: pc(c.tp / (c.tp + c.fp)),
        accuracyPct: pc((c.tp + c.tn) / 10000), falsePositiveRatePct: pc(c.fp / (c.fp + c.tn)),
      });
    }
  }
  return rows;
}

if (require.main === module) {
  const rows = run();
  console.log('SYNTHETIC clips. Not real-world performance.');
  for (const r of rows) console.log(r.seed.padEnd(22), r.detector.padEnd(56), `TP ${r.tp} FN ${r.fn} FP ${r.fp} TN ${r.tn}  sens ${r.sensitivityPct}%  prec ${r.precisionPct}%  acc ${r.accuracyPct}%  FPR ${r.falsePositiveRatePct}%`);
  const i = process.argv.indexOf('--json');
  if (i > 0) fs.writeFileSync(process.argv[i + 1], JSON.stringify(rows, null, 2));
}
module.exports = { run };
