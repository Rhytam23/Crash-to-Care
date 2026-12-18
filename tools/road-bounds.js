'use strict';
// External feature table only. Do not treat these clips as complete sensor traces.
const fs = require('node:fs');
const crypto = require('node:crypto');
const { CrashDetector } = require('../public/sensor');
const expected = '2eb39171e97b60a076a88a292d4c5758a5b4df0aa3f5713ac6a912385a756161';

function bounds(axes) {
  const maxAbs = axes.map(([min,max]) => {
    if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) throw Error('Invalid axis extrema');
    return Math.max(Math.abs(min),Math.abs(max)) / 9.80665;
  });
  return { lower: Math.max(...maxAbs), upper: Math.hypot(...maxAbs) };
}

function analyse(bytes) {
  if (crypto.createHash('sha256').update(bytes).digest('hex') !== expected) throw Error('Unexpected CSV version. See docs/road-bounds.md');
  const [header,...lines] = bytes.toString('utf8').trim().split(/\r?\n/);
  const fields = header.split(',');
  const clips = lines.map(line => {
    const cells = line.split(',');
    return bounds(['X','Y','Z'].map(axis => ['min','max'].map(prefix => {
      const raw = cells[fields.indexOf(prefix+'RA'+axis)];
      if (!raw?.trim()) throw Error('Missing axis');
      return Number(raw);
    })));
  });
  const thresholds = [...new Set([2,3,CrashDetector.DEFAULTS.impactG,5])];
  return { clips: clips.length, peakUpperG: Math.max(...clips.map(c=>c.upper)),
    counts: thresholds.map(g => ({
      g, below: clips.filter(c=>c.upper<g).length,
      ambiguous: clips.filter(c=>c.lower<g && c.upper>=g).length,
      reaches: clips.filter(c=>c.lower>=g).length
    })) };
}
if (require.main === module) console.log(JSON.stringify(analyse(fs.readFileSync(process.argv[2])),null,2));
module.exports = { bounds, analyse };
