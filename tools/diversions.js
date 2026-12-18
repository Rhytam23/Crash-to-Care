'use strict';
// Exhaustive single-facility diversions for the supplied synthetic corridor.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { compare } = require('../lib/comparison');
const { readiness } = require('../lib/readiness');
const { hospitals } = require('../data/hospitals.json');

function generate() {
  const baseline = compare(hospitals).rows;
  const table = [['simulation_only','approx_km','town','priority','plan','nearest','nearest_min','first','first_min','handover_min','transfer_min','via_total_min','direct_min']];
  for (const r of baseline) {
    table.push(['unvalidated estimates', r.km, r.nearTown, r.level, r.plan, r.nearest.name,
      r.nearest.etaMin, r.first.name, r.first.etaMin, r.handoverMin, r.onward?.transferEtaMin, r.viaTotalMin, r.directMin]);
  }
  const trials = [['simulation_only','diverted_id','approx_km','priority','baseline_first','updated_first','baseline_transfer_to','updated_transfer_to','updated_plan']];
  for (const h of hospitals) {
    const board = readiness(hospitals, () => 0);
    const report = { id:h.id, version:0, accepting:false, beds:0, specialist:false, equipment:false };
    assert.equal(board.update(report,board.keys.get(h.id)),200);
    for (const r of baseline) {
      const { current, baseline: original } = board.preview(r.km,r.level);
      assert.equal(original.chosen.id,r.first.id);
      assert.notEqual(current?.chosen.id,h.id);
      assert.notEqual(current?.onward?.id,h.id);
      trials.push(['simulation',h.id,r.km,r.level,r.first.id,current?.chosen.id,
        r.onward?.id,current?.onward?.id,current?.plan ?? 'unavailable']);
    }
  }
  return {table,trials};
}
function csv(rows) {
  return rows.map(row=>row.map(v=>'"'+String(v ?? '').replaceAll('"','""')+'"').join(',')).join('\r\n');
}
if (require.main === module) {
  const {table,trials}=generate();
  for (const [name,rows] of [['simulated-corridor',table],['diversions',trials]]) {
    fs.writeFileSync(path.join(__dirname,'../docs/',name+'.csv'),csv(rows));
  }
  const cases=trials.slice(1);
  console.log({cases:cases.length,changedFirst:cases.filter(r=>r[4]!==r[5]).length,
    changedTransferOnly:cases.filter(r=>r[4]===r[5] && r[6]!==r[7]).length,
    unavailable:cases.filter(r=>r[8]==='unavailable').length});
}
module.exports={generate,csv};
