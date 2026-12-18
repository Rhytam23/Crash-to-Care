'use strict';
// Chooses where to take the patient. TWO-STAGE rule (all numbers are
// PLACEHOLDERS that need clinical review; we have no clinician available):
//
//   * Every case goes first to the nearest hospital known to be able to
//     stabilise (tier stabilisation or definitive).
//   * High priority also needs definitive care. If a definitive hospital is
//     within DIRECT_IF_WITHIN_MIN minutes of that first stop, go straight
//     there ("direct"). Otherwise stabilise first and then transfer
//     ("two_stage"), showing the onward hospital.
//   * Hospitals of unknown capability are never chosen when a known-capable
//     one exists.
//
// Distances are straight-line x a road factor at an assumed average speed.
// They are ESTIMATES. Handover time at the first stop is an ASSUMED figure (CONFIG.handoverMin).

const { haversineKm, round } = require('./geo');

// handoverMin is an ASSUMED time to hand the patient over and prepare the transfer at the first stop. Not measured.
const CONFIG = { roadFactor: 1.3, avgSpeedKmh: 45, directIfWithinMin: 10, handoverMin: 20 };
const TIER_RANK = { definitive: 3, stabilisation: 2, unknown: 0, none: 0 };

function requiredTier(level) {
  return level === 'High' ? 'definitive' : 'stabilisation';
}

function estimate(straightKm) {
  const distanceKm = straightKm * CONFIG.roadFactor;
  return {
    distanceKm: round(distanceKm, 1),
    etaMin: Math.max(1, Math.round((distanceKm / CONFIG.avgSpeedKmh) * 60)),
  };
}

function summarise(x) {
  return {
    id: x.h.id,
    name: x.h.name,
    tier: x.h.tier,
    verified: !!x.h.verified,
    emergency24x7: x.h.emergency24x7,
    distanceKm: x.distanceKm,
    etaMin: x.etaMin,
  };
}

function selectPlan(nearest, stage1, directDef, needsDefinitive) {
  if (!stage1) return { plan: 'none', first: nearest };
  if (!needsDefinitive || !directDef) return { plan: 'single', first: stage1 };
  if (stage1.h.id === directDef.h.id || directDef.etaMin <= stage1.etaMin + CONFIG.directIfWithinMin) {
    return { plan: 'direct', first: directDef };
  }
  return { plan: 'two_stage', first: stage1 };
}

function chooseHospital(point, triageLevel, hospitals) {
  const ranked = hospitals
    .filter((h) => h.emergency24x7 !== false)
    .map((h) => ({ h, ...estimate(haversineKm(point, h)) }))
    .sort((a, b) => a.distanceKm - b.distanceKm);

  if (ranked.length === 0) return null;

  const rank = (x) => TIER_RANK[x.h.tier] || 0;
  const canStabilise = ranked.filter((x) => rank(x) >= TIER_RANK.stabilisation);
  const directDef = ranked.find((x) => rank(x) >= TIER_RANK.definitive);
  const nearest = ranked[0];
  const stage1 = canStabilise[0] || null;
  const needsDefinitive = triageLevel === 'High';

  const { plan, first } = selectPlan(nearest, stage1, directDef, needsDefinitive);
  const noDefinitiveFound = !!stage1 && needsDefinitive && !directDef;
  let onward = null;
  let viaTotalMin = null;
  if (plan === 'two_stage') {
    const t = estimate(haversineKm(first.h, directDef.h));
    onward = { ...summarise(directDef), transferDistanceKm: t.distanceKm, transferEtaMin: t.etaMin };
    viaTotalMin = first.etaMin + CONFIG.handoverMin + t.etaMin;
  }

  return {
    requiredTier: requiredTier(triageLevel),
    plan,
    nearest: summarise(nearest),
    chosen: summarise(first), // where to go first
    onward, // second stop, only for two_stage
    directDefinitive: directDef ? summarise(directDef) : null,
    directMin: directDef ? directDef.etaMin : null,
    viaTotalMin,
    handoverMin: onward ? CONFIG.handoverMin : null,
    timeToFirstCareSavedMin: needsDefinitive && directDef ? directDef.etaMin - first.etaMin : null,
    differs: first.h.id !== nearest.h.id,
    extraMinVsNearest: first.etaMin - nearest.etaMin,
    noCapableFound: !stage1,
    noDefinitiveFound,
    alternatives: canStabilise.filter((x) => x.h.id !== first.h.id).slice(0, 2).map(summarise),
    estimateNote:
      `Estimate only: straight-line distance x ${CONFIG.roadFactor}, assumed ${CONFIG.avgSpeedKmh} km/h average, ` +
      `${CONFIG.handoverMin} min assumed for handover at the first stop (not measured). Rule thresholds are placeholders, not clinically reviewed.`,
  };
}

module.exports = { chooseHospital, requiredTier, CONFIG };
