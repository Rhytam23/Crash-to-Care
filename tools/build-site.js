'use strict';
// Build the static site independently of the lifetime of a serverless instance.
const fs = require('node:fs');
const corridor = require('../lib/corridor');
const { compare } = require('../lib/comparison');
const { hospitals } = require('../data/hospitals.json');
const verifiedOnly = process.env.VERIFIED_ONLY === '1';
const rows = compare(verifiedOnly ? hospitals.filter(h => h.verified === true) : hospitals);
fs.cpSync('public', 'dist', { recursive: true });
// A serverless function cannot maintain the local server's long-lived event feed.
for (const page of ['dashboard', 'demo', 'readiness']) {
  const file = 'dist/' + page + '.html';
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('<html ', '<html data-hosted="true" '));
}
fs.writeFileSync('dist/preview.json', JSON.stringify([{ hospitals, verifiedOnly, corridor: {
  totalKm: corridor.totalKm, waypoints: corridor.waypoints,
}}, rows]));
