'use strict';
// PLACEHOLDER rule-based triage hint. These weights are my guesses.
// They must be aligned to a published trauma triage guideline (Day 1 task for
// the team) and are NOT clinically validated. The output is a hint for the
// receiving team, never a diagnosis.

const RULES_STATUS = 'placeholder-not-validated';

function triageHint(p) {
  let score = 0;
  const reasons = [];
  const add = (pts, why) => {
    score += pts;
    reasons.push(why);
  };

  if (p.conscious === false) add(4, 'Person not conscious (reported)');
  if (p.bleeding === true) add(2, 'Heavy bleeding (reported)');

  if (Number.isFinite(p.speedBeforeKmh)) {
    if (p.speedBeforeKmh >= 60) add(2, `High speed before impact (${p.speedBeforeKmh} km/h)`);
    else if (p.speedBeforeKmh >= 40) add(1, `Moderate speed before impact (${p.speedBeforeKmh} km/h)`);
  }
  if (Number.isFinite(p.peakG)) {
    if (p.peakG >= 8) add(2, `Strong impact (peak ${p.peakG} g)`);
    else if (p.peakG >= 4) add(1, `Notable impact (peak ${p.peakG} g)`);
  }
  if (p.vehicle === 'two_wheeler') add(1, 'Two-wheeler rider (no body protection)');
  if (p.vehicle === 'pedestrian') add(2, 'Pedestrian struck');
  if (Number.isFinite(p.people) && p.people >= 3) add(1, `${p.people} people hurt`);

  const isSet = (v) => v !== null && v !== undefined;
  const known =
    isSet(p.conscious) ||
    isSet(p.bleeding) ||
    Number.isFinite(p.speedBeforeKmh) ||
    Number.isFinite(p.peakG);

  let level;
  if (!known) {
    level = 'Medium';
    reasons.push('Little information; treated as Medium until known');
  } else if (score >= 5) level = 'High';
  else if (score >= 3) level = 'Medium';
  else level = 'Low';

  return {
    level,
    score,
    reasons,
    rulesStatus: RULES_STATUS,
    note: 'Rough hint from phone data and reports. Not a diagnosis. Rules not yet clinically validated.',
  };
}

module.exports = { triageHint, RULES_STATUS };
