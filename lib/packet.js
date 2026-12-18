'use strict';
// Validates and normalises an incoming crash report. Never trust the client.

const corridor = require('./corridor');

const VEHICLES = new Set(['two_wheeler', 'car', 'pedestrian', 'unknown']);
const SOURCES = new Set(['rider', 'bystander', 'sms']);
const MODES = new Set(['gps', 'km', 'demo']);

const num = (v, min, max) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};
const bool = (v) => (v === true || v === false ? v : null);
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function validateAlert(input) {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Body must be a JSON object' };

  const source = SOURCES.has(input.source) ? input.source : 'rider';
  const vehicle = VEHICLES.has(input.vehicle) ? input.vehicle : 'unknown';

  let lat = num(input.location && input.location.lat, -90, 90);
  let lon = num(input.location && input.location.lon, -180, 180);
  let mode = MODES.has(input.location && input.location.mode) ? input.location.mode : 'gps';
  let highwayRef = null;

  const km = num(input.highwayRef && input.highwayRef.km, 0, 100000);
  if (km !== null) {
    const pt = corridor.pointAtKm(km);
    if (!pt) {
      return { ok: false, error: `km must be between 0 and ${corridor.totalKm.toFixed(1)} on this corridor` };
    }
    highwayRef = { highway: corridor.highway, km: Number(km.toFixed(1)) };
    if (lat === null || lon === null) {
      lat = pt.lat;
      lon = pt.lon;
      mode = 'km';
    }
  }
  if (lat === null || lon === null) {
    return { ok: false, error: 'A location (lat and lon) or a highway km is required' };
  }

  const loc = corridor.locate({ lat, lon });
  if (!highwayRef && loc.offKm <= 2) {
    highwayRef = { highway: corridor.highway, km: Number(loc.km.toFixed(1)), derived: true };
  }

  const consent = input.consent === true;
  let rider = null;
  if (consent && input.rider && typeof input.rider === 'object') {
    const blood = str(input.rider.bloodGroup, 3).toUpperCase();
    const contact = str(input.rider.contact, 16);
    rider = {
      bloodGroup: /^(A|B|AB|O)[+-]$/.test(blood) ? blood : null,
      contact: /^[+0-9 ]{6,16}$/.test(contact) ? contact : null,
      allergies: str(input.rider.allergies, 80) || null,
    };
  }

  // Optional client-made id so a retry of the same report is recognised, not re-created.
  const reportId = typeof input.reportId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(input.reportId) ? input.reportId : null;
  const t = input.timing || {};
  const ms = (v) => num(v, 0, 4102444800000);

  return {
    ok: true,
    packet: {
      source,
      vehicle,
      occupants: num(input.occupants, 1, 10),
      location: { lat, lon, accuracyM: num(input.location && input.location.accuracyM, 0, 100000), mode },
      highwayRef,
      offCorridorKm: Number(loc.offKm.toFixed(1)),
      speedBeforeKmh: num(input.speedBeforeKmh, 0, 400),
      peakG: num(input.peakG, 0, 100),
      conscious: bool(input.conscious),
      bleeding: bool(input.bleeding),
      people: num(input.people, 1, 50),
      consent,
      rider,
      timing: { impactAt: ms(t.impactAt), cancelWindowEndedAt: ms(t.cancelWindowEndedAt), sentAt: ms(t.sentAt) },
      simulated: input.simulated === true,
      reportId,
    },
  };
}

module.exports = { validateAlert };
