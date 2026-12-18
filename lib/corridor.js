'use strict';
// Maps between GPS points and "km along the corridor" (approximate chainage).
// Chainage is measured along straight lines between the waypoints in
// data/corridor.json, so it is NOT the real highway km marker.

const data = require('../data/corridor.json');
const { haversineKm } = require('./geo');

const wps = data.waypoints;
const chain = [];
let cum = 0;
wps.forEach((p, i) => {
  if (i > 0) cum += haversineKm(wps[i - 1], p);
  chain.push({ ...p, km: cum });
});
const totalKm = cum;

function lerp(a, b, t) {
  return { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t };
}

/** Point at a given chainage (km). Returns null if outside the corridor. */
function pointAtKm(km) {
  if (!Number.isFinite(km) || km < 0 || km > totalKm) return null;
  for (let i = 1; i < chain.length; i++) {
    if (km <= chain[i].km) {
      const seg = chain[i].km - chain[i - 1].km;
      const t = seg === 0 ? 0 : (km - chain[i - 1].km) / seg;
      return lerp(chain[i - 1], chain[i], t);
    }
  }
  return lerp(chain[chain.length - 1], chain[chain.length - 1], 0);
}

/** Nearest chainage to a GPS point, and how far off the line it is. */
function locate(point) {
  let best = { km: 0, offKm: Infinity };
  for (let i = 1; i < chain.length; i++) {
    const a = chain[i - 1];
    const b = chain[i];
    const segKm = b.km - a.km;
    const steps = Math.max(1, Math.ceil(segKm / 0.1));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const p = lerp(a, b, t);
      const d = haversineKm(point, p);
      if (d < best.offKm) best = { km: a.km + segKm * t, offKm: d };
    }
  }
  return best;
}

/** Name of the nearest waypoint town, for display. */
function nearestTown(point) {
  let best = null;
  for (const w of chain) {
    const d = haversineKm(point, w);
    if (!best || d < best.km) best = { name: w.name, km: d };
  }
  return best;
}

module.exports = {
  name: data.name,
  highway: data.highway,
  totalKm,
  waypoints: chain,
  pointAtKm,
  locate,
  nearestTown,
};
