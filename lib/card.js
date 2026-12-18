'use strict';
// Builds the handover card shown to the hospital, the dispatcher and the person.

const corridor = require('./corridor');
const { triageHint } = require('./triage');
const { chooseHospital } = require('./routing');

const DISCLAIMER =
  'Prototype. Not a medical device, not legal advice. Does not replace calling 112. Triage hint and hospital data are unverified.';

function buildCard(packet, hospitals) {
  const triage = triageHint(packet);
  const routing = chooseHospital(packet.location, triage.level, hospitals);
  const town = corridor.nearestTown(packet.location);

  let dataWarning = null;
  if (!routing) dataWarning = 'No eligible hospital is available in this exercise. Call 112.';
  else if (routing.noCapableFound) {
    dataWarning = 'No hospital known to be able to stabilise a patient; the nearest hospital is shown instead.';
  } else if (routing.noDefinitiveFound) {
    dataWarning = 'No hospital known to give definitive care; only the first stop is shown.';
  } else if (!routing.chosen.verified || (routing.onward && !routing.onward.verified)) {
    dataWarning = 'Hospital data is pilot data and has not been verified.';
  }

  return {
    where: {
      lat: packet.location.lat,
      lon: packet.location.lon,
      mode: packet.location.mode,
      highwayRef: packet.highwayRef,
      nearTown: town ? `${town.name} (${town.km.toFixed(1)} km away)` : null,
    },
    what: {
      vehicle: packet.vehicle,
      occupants: packet.occupants,
      speedBeforeKmh: packet.speedBeforeKmh,
      peakG: packet.peakG,
      conscious: packet.conscious,
      bleeding: packet.bleeding,
      people: packet.people,
      simulated: packet.simulated,
    },
    rider: packet.rider,
    triage,
    routing,
    dataWarning,
    disclaimer: DISCLAIMER,
  };
}

module.exports = { buildCard, DISCLAIMER };
