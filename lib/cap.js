'use strict';
// Builds a Common Alerting Protocol (CAP 1.2) message for one stored event, so the alert
// can be handed to a 112 / 108 / dispatch system that reads the standard format.
//
// This is a PROTOTYPE export:
//   * status is always "Exercise" so no receiver treats it as a real emergency;
//   * rider personal data is never included (only what the hospital card needs);
//   * the sender id is a placeholder until a real organisation owns it.

const SENDER = 'crash-to-care-prototype@example.invalid';
const IST_OFFSET_MIN = 330;

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// CAP wants a time with an offset, for example 2026-12-13T14:38:56+05:30.
function capTime(epochMs) {
  const d = new Date(epochMs + IST_OFFSET_MIN * 60000);
  return d.toISOString().slice(0, 19) + '+05:30';
}

const LEVEL = {
  High: { urgency: 'Immediate', severity: 'Severe', certainty: 'Likely' },
  Medium: { urgency: 'Expected', severity: 'Moderate', certainty: 'Likely' },
  Low: { urgency: 'Future', severity: 'Minor', certainty: 'Possible' },
};

function buildCap(ev) {
  const card = ev.card;
  const level = card.triage.level;
  const m = LEVEL[level] || LEVEL.Medium;
  const r = card.routing;
  const loc = card.where;
  const place = loc.nearTown || (loc.highwayRef ? `Highway ${loc.highwayRef}` : 'Location by coordinates');

  const plan = r
    ? `Go first to ${r.chosen.name}` + (r.onward ? `, then transfer to ${r.onward.name}` : '') + '.'
    : 'No hospital recommendation available.';

  const description = [
    `Road crash reported by ${ev.packet.source}. Priority hint: ${level} (a rule-based hint, not a diagnosis).`,
    card.triage.reasons && card.triage.reasons.length ? `Reasons: ${card.triage.reasons.join('; ')}.` : '',
    plan,
    card.dataWarning ? `Warning: ${card.dataWarning}` : '',
    'PROTOTYPE EXERCISE MESSAGE. Hospital data is unverified.',
  ].filter(Boolean).join(' ');

  const param = (name, value) => `      <parameter><valueName>${esc(name)}</valueName><value>${esc(value)}</value></parameter>`;
  const params = [
    param('CrashToCare.triageLevel', level),
    param('CrashToCare.vehicle', card.what.vehicle || 'unknown'),
    param('CrashToCare.routingPlan', r ? r.plan : 'none'),
    r ? param('CrashToCare.firstStop', r.chosen.name) : '',
    r && r.onward ? param('CrashToCare.onwardStop', r.onward.name) : '',
    param('CrashToCare.hospitalDataVerified', r && r.chosen.verified && (!r.onward || r.onward.verified) ? 'true' : 'false'),
  ].filter(Boolean);

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">',
    `  <identifier>${esc(ev.id)}</identifier>`,
    `  <sender>${esc(SENDER)}</sender>`,
    `  <sent>${capTime(ev.receivedAt)}</sent>`,
    '  <status>Exercise</status>',
    '  <msgType>Alert</msgType>',
    '  <scope>Restricted</scope>',
    '  <restriction>Emergency and hospital use only. Prototype exercise.</restriction>',
    '  <note>Prototype export. Not a real emergency. Rider personal data is not included.</note>',
    '  <info>',
    '    <language>en-IN</language>',
    '    <category>Transport</category>',
    '    <event>Road traffic crash</event>',
    '    <responseType>Evacuate</responseType>',
    `    <urgency>${m.urgency}</urgency>`,
    `    <severity>${m.severity}</severity>`,
    `    <certainty>${m.certainty}</certainty>`,
    `    <headline>${esc(`${level} priority road crash near ${place}`)}</headline>`,
    `    <description>${esc(description)}</description>`,
    '    <instruction>Call 112. Send an ambulance to the position given.</instruction>',
    ...params.map((p) => '  ' + p).map((p) => p.replace(/^ {8}/, '    ')),
    '    <area>',
    `      <areaDesc>${esc(place)}</areaDesc>`,
    `      <circle>${loc.lat},${loc.lon} 0.1</circle>`,
    '    </area>',
    '  </info>',
    '</alert>',
    '',
  ].join('\n');
}

module.exports = { buildCap, capTime, esc };
