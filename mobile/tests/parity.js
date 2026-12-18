'use strict';
const {execFileSync}=require('node:child_process');
const {batch}=require('../../public/lab-engine');
const actual=execFileSync('java',['-cp','build/tests','in.crashtocare.ride.SimulationTest','bits'],{encoding:'utf8'});
const {counts,rows}=batch();
if (actual.length!==rows.length) throw Error('Missing trials');
for (const row of rows) {
  if ((row.alert>=0)!==(actual[row.trial]==='1')) throw Error('Detector mismatch at trial '+row.trial);
}
console.log('PASS all 10,000 synthetic browser and native decisions match', counts);
