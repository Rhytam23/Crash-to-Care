'use strict';
// Compact text code for the no-data fallback. Sent by SMS when the app cannot
// reach the server. Format:  CC1;lat;lon;V;speed;peakG;epochSeconds
// V is T (two-wheeler), C (car), P (pedestrian) or U (unknown).

const V_TO_CODE = { two_wheeler: 'T', car: 'C', pedestrian: 'P', unknown: 'U' };
const CODE_TO_V = { T: 'two_wheeler', C: 'car', P: 'pedestrian', U: 'unknown' };

function encode(p) {
  const f = (n, d) => (Number.isFinite(n) ? Number(n).toFixed(d) : '');
  return [
    'CC1',
    f(p.location.lat, 5),
    f(p.location.lon, 5),
    V_TO_CODE[p.vehicle] || 'U',
    f(p.speedBeforeKmh, 0),
    f(p.peakG, 1),
    String(Math.round((p.timing && p.timing.impactAt ? p.timing.impactAt : Date.now()) / 1000)),
  ].join(';');
}

function decode(text) {
  if (typeof text !== 'string') return null;
  const parts = text.trim().split(';');
  if (parts.length !== 7 || parts[0] !== 'CC1') return null;
  const lat = Number(parts[1]);
  const lon = Number(parts[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const opt = (s) => (s === '' ? null : Number(s));
  const secs = Number(parts[6]);
  return {
    source: 'sms',
    vehicle: CODE_TO_V[parts[3]] || 'unknown',
    location: { lat, lon, mode: 'gps' },
    speedBeforeKmh: opt(parts[4]),
    peakG: opt(parts[5]),
    timing: { impactAt: Number.isFinite(secs) ? secs * 1000 : null },
  };
}

module.exports = { encode, decode };
