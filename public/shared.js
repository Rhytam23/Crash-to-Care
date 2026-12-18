'use strict';
// Shared DOM helpers and routing labels.
(function (root) {
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  };

  const TIER = {
    definitive: 'Definitive trauma care',
    stabilisation: 'Stabilisation only',
    unknown: 'Capability unknown',
  };
  const PLAN = {
    direct: 'Straight to definitive care: it is close enough that stopping first would not help.',
    two_stage: 'Stabilise first at the nearest hospital that can, then transfer for definitive care.',
    single: 'One hospital is enough for this priority.',
    none: 'No hospital known to be capable, so the nearest is shown.',
  };

  const tierText = (h) => `${TIER[h.tier] || h.tier}${h.verified ? '' : ' (unverified)'}`;

  /** Label and value pairs describing where to go. */
  function routeRows(r) {
    const rows = [
      ['Go to', r.chosen.name],
      ['Capability', tierText(r.chosen)],
      ['Estimate', `${r.chosen.distanceKm} km, about ${r.chosen.etaMin} min`],
      ['Plan', PLAN[r.plan] || r.plan],
    ];
    if (r.onward) {
      rows.push(
        ['Then transfer to', r.onward.name],
        ['Capability', tierText(r.onward)],
        ['Transfer estimate', `${r.onward.transferDistanceKm} km, about ${r.onward.transferEtaMin} min more`]
      );
    }
    return rows;
  }

  /** Sentences explaining choices that might surprise a reader. */
  function routeNotes(r) {
    const notes = [];
    const n = r.nearest;
    if (r.differs) {
      if (n.tier === 'unknown' || n.tier === 'none') {
        notes.push(`Nearest hospital ${n.name} is not known to be able to stabilise a patient, so it is skipped (adds about ${r.extraMinVsNearest} min).`);
      } else if (r.plan === 'direct') {
        notes.push(`Nearest hospital ${n.name} (${TIER[n.tier] || n.tier}) is skipped: definitive care is only ${r.extraMinVsNearest} min further.`);
      }
    }
    if (r.plan === 'two_stage' && r.timeToFirstCareSavedMin > 0) {
      notes.push(
        `First care starts in about ${r.chosen.etaMin} min instead of about ${r.directMin} min if driven straight to definitive care. ` +
        `Reaching definitive care via the stop takes about ${r.viaTotalMin} min, so it can be longer overall. This includes an assumed handover time of ${r.handoverMin} min at the first stop.`
      );
    }
    notes.push(r.estimateNote);
    return notes;
  }

  root.CTC = root.CTC || {};
  root.CTC.shared = { $, el, TIER, PLAN, tierText, routeRows, routeNotes };
})(window);
