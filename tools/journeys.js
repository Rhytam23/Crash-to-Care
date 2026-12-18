'use strict';
// False alerts per ride-hour on SYNTHETIC ordinary journeys (no crash is ever generated).
// Usage: node tools/journeys.js [--hours 20] [--seeds 5] [--json file]
const fs = require('node:fs');
const { Detector } = require('../public/detector-core.js');
const { PROFILES, runJourney } = require('../lib/journey.js');

const CONFIGS = {
  'v1 (original rules)': () => new Detector({ version: 'v1' }),
  'v2 (default)': () => new Detector(),
  'v2 + strict GPS-lost stillness': () => new Detector({ stillStdGpsLostG: 0.15 }),
};

function evaluate(hours, seeds) {
  const out = [];
  for (const [name, make] of Object.entries(CONFIGS)) {
    for (const profile of Object.keys(PROFILES)) {
      let h = 0, alerts = 0;
      const causes = {};
      for (let s = 1; s <= seeds; s++) {
        const r = runJourney({ profile, hours, seed: s, detector: make() });
        h += r.hours; alerts += r.alerts.length;
        for (const a of r.alerts) causes[a.cause] = (causes[a.cause] || 0) + 1;
      }
      out.push({ detector: name, profile, rideHours: h, falseAlerts: alerts, perHour: Number((alerts / h).toFixed(3)), causes });
    }
  }
  return out;
}

if (require.main === module) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? Number(process.argv[i + 1]) : d; };
  const hours = arg('--hours', 20), seeds = arg('--seeds', 5);
  const rows = evaluate(hours, seeds);
  console.log('SYNTHETIC journeys, ' + hours + ' h x ' + seeds + ' seeds per profile. No crash is generated, so every alert is false.');
  console.log('Event rates are assumptions, not measurements of real roads.');
  for (const r of rows) console.log(r.detector.padEnd(34), r.profile.padEnd(8), r.falseAlerts + ' false alerts in ' + r.rideHours + ' h = ' + r.perHour + '/h', JSON.stringify(r.causes));
  const i = process.argv.indexOf('--json');
  if (i > 0) fs.writeFileSync(process.argv[i + 1], JSON.stringify({ hours, seeds, rows }, null, 2));
}
module.exports = { evaluate };
