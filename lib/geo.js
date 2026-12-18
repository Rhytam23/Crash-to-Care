'use strict';

const R_KM = 6371;
const toRad = (d) => (d * Math.PI) / 180;

/** Great-circle distance in km between {lat, lon} points. */
function haversineKm(a, b) {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(s)));
}

const round = (n, d = 1) => {
  const f = 10 ** d;
  return Math.round(n * f) / f;
};

module.exports = { haversineKm, round };
