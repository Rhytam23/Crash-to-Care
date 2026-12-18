'use strict';
const { randomBytes } = require('node:crypto');
const { chooseHospital } = require('./routing');
const { pointAtKm } = require('./corridor');

// A short-lived exercise. No reports are written into the facility directory.
function readiness(directory, now = Date.now) {
  const keys = new Map(directory.map(h => [h.id, randomBytes(12).toString('hex')]));
  const reports = new Map();
  const ttl = 15 * 60 * 1000;

  function update(body, key) {
    const { id, version, accepting, beds, specialist, equipment } = body || {};
    if (!keys.has(id) || !key || key !== keys.get(id)) return 403;
    if (version !== (reports.get(id)?.version || 0)) return 409;
    if (![accepting, specialist, equipment].every(x => typeof x === 'boolean') ||
        !Number.isInteger(beds) || beds < 0 || beds > 999) return 400;
    const at = now();
    reports.set(id, { accepting, beds, specialist, equipment, at, expires: at + ttl, version: version + 1 });
    return 200;
  }

  function snapshot() {
    const time = now();
    return directory.map(h => {
      const report = reports.get(h.id);
      const status = !report ? 'Baseline' : report.expires <= time ? 'Expired' :
        report.accepting ? 'Accepting' : 'Diverting';
      const eligible = h.emergency24x7 !== false && (status === 'Baseline' || status === 'Accepting');
      return { ...h, report, status, eligible };
    });
  }
  function destinations(facilities) {
    const open = facilities.filter(h => h.eligible);
    // A directory of unknown tiers cannot support a simulated pre-alert.
    return open.some(h => ['definitive','stabilisation'].includes(h.tier)) ? open : [];
  }
  function preview(km, level) {
    const point = pointAtKm(km);
    if (!point || !['High','Medium'].includes(level)) return null;
    const facilities = snapshot();
    return { facilities, baseline: chooseHospital(point, level, directory),
      current: chooseHospital(point, level, destinations(facilities)) };
  }
  return { keys, update, preview, available: () => destinations(snapshot()) };
}
module.exports = { readiness };
