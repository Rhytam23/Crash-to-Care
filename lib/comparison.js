'use strict';
// For points along the corridor, compares the plan the app would make with
// two simple alternatives: the nearest hospital, and driving straight to
// definitive care. This is the V3 table in the plan. It is only as good as the
// hospital data, which is PLACEHOLDER until verified.

const corridor = require('./corridor');
const { chooseHospital } = require('./routing');

const mean = (a) => (a.length ? Math.round(a.reduce((s, x) => s + x, 0) / a.length) : 0);

function compare(hospitals, stepKm = 8) {
  const rows = [];
  for (let km = 0; km < corridor.totalKm + 1e-9; km += stepKm) {
    const at = Math.min(km, corridor.totalKm);
    const pt = corridor.pointAtKm(at);
    const town = corridor.nearestTown(pt);
    for (const level of ['Medium', 'High']) {
      const r = chooseHospital(pt, level, hospitals);
      if (!r) continue;
      rows.push({
        km: Math.round(at),
        point: { lat: pt.lat, lon: pt.lon },
        nearTown: town ? town.name : null,
        level,
        plan: r.plan,
        nearest: { id: r.nearest.id, name: r.nearest.name, tier: r.nearest.tier, etaMin: r.nearest.etaMin },
        first: { id: r.chosen.id, name: r.chosen.name, tier: r.chosen.tier, etaMin: r.chosen.etaMin },
        onward: r.onward
          ? { id: r.onward.id, name: r.onward.name, tier: r.onward.tier, transferEtaMin: r.onward.transferEtaMin }
          : null,
        directId: r.directDefinitive?.id ?? null,
        directMin: r.directMin,
        viaTotalMin: r.viaTotalMin,
        handoverMin: r.handoverMin,
        nearestSkipped: r.differs,
      });
    }
  }

  const summary = {};
  for (const level of ['Medium', 'High']) {
    const lv = rows.filter((x) => x.level === level);
    const two = lv.filter((x) => x.plan === 'two_stage');
    summary[level] = {
      points: lv.length,
      nearestSkipped: lv.filter((x) => x.nearestSkipped).length,
      twoStage: two.length,
      direct: lv.filter((x) => x.plan === 'direct').length,
      single: lv.filter((x) => x.plan === 'single').length,
      none: lv.filter((x) => x.plan === 'none').length,
      // Minutes earlier that first care starts, compared with driving straight to definitive care.
      meanFirstCareEarlierMin: mean(two.map((x) => x.directMin - x.first.etaMin)),
      // Minutes LATER that definitive care is reached via the stop (includes the assumed handover time).
      meanDefinitiveLaterMin: mean(two.map((x) => x.viaTotalMin - x.directMin)),
    };
  }
  return {
    stepKm,
    rows,
    summary,
    warning:
      'Hospital tiers and positions are PLACEHOLDERS, not verified. Times are straight-line estimates plus an assumed handover time. Do not quote these numbers until the hospital file is checked.',
  };
}

module.exports = { compare };
