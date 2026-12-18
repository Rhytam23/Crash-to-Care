'use strict';
const fs = require('node:fs');
const paths = process.argv.slice(2);
if (!paths.length) throw Error('Provide one UTF-8 text file per completed ordinary ride.');
const seen = new Set();
let duration = 0, alerts = 0;
const rows = paths.map((path, index) => {
  const text = fs.readFileSync(path, 'utf8').replace(/\r/g,'').trim();
  if (!text.includes('Stopped ride') || text.includes('Checkpoint only') ||
      text.split('Stopped ride').length !== 2 || seen.has(text)) {
    throw Error('Incomplete, combined or duplicate report in ' + path);
  }
  seen.add(text);
  function value(pattern) {
    const m = text.match(pattern);
    if (!m) throw Error('Missing field ' + pattern + ' in ' + path);
    return Number(m[1]);
  }
  const seconds = value(/^Duration: (\d+\.\d+) s$/m);
  const count = value(/^Possible crash alerts: (\d+)$/m);
  if (!seconds) throw Error('Zero duration in ' + path);
  duration += seconds;
  alerts += count;
  return [index+1, seconds, value(/^Motion samples: (\d+)/m),
    value(/^Screen non-interactive: ([\d.]+) s/m),
    value(/^Screen non-interactive: .*Timely samples: (\d+)$/m),
    value(/^Longest interval: ([\d.]+) s/m), value(/^GPS fixes: (\d+)/m),
    value(/With speed: (\d+)$/m), count].join(' | ');
});
console.log('# Ordinary rides recorded on Android\n');
console.log('| Ride | Seconds | Samples | Screen off (s) | Timely screen-off samples | Longest interval (s) | GPS fixes | With speed | Alerts |');
console.log('|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
for (const row of rows) console.log('| ' + row + ' |');
console.log('\n' + alerts + ' possible alerts over ' + duration.toFixed(1) + ' recorded seconds (' +
  (alerts*3600/duration).toFixed(2) + ' alerts per recorded hour).');
console.log('Review gaps and missing samples before interpreting this rate. No crash labels or sensitivity estimates.');
