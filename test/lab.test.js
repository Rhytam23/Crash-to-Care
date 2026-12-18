'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {simulate,batch,names} = require('../public/lab-engine');

test('fixed examples include a false alarm and produce replayable 50 Hz traces',()=>{
  for (let k=0;k<names.length;k++){
    const r=simulate(k,-1,true);
    assert.equal(r.samples.length,451);
    assert.equal(r.samples.filter(s=>s.fix).length,10);
    assert.equal(r.samples[150].t,3000);
    assert.equal(r.alert,k<4 || k===9 ? 7000 : -1);
    assert.equal(r.crash,k<4);
  }
});

test('original (v1) rules still reproduce the published benchmark counts exactly',()=>{
  const {counts,rows}=batch(20271209,10000,'v1');
  assert.deepEqual(counts,{tp:2379,fn:1621,fp:641,tn:5359});
  assert.equal(rows.length,10000);
});

test('current (v2) rules give the same benchmark counts as v1 and each error can be reconstructed',()=>{
  const {counts,rows}=batch();
  assert.deepEqual(counts,{tp:2379,fn:1621,fp:641,tn:5359});
  assert.equal(rows.length,10000);
  for(const row of rows){
    assert.equal(row.kind,row.trial%10);
    if(['fp','fn'].includes(row.outcome)){
      assert.equal(simulate(row.kind,row.trial,true).alert,row.alert);
    }
  }
});

test('v2 never alerts on ordinary driving, speed breakers, hard braking or a stationary phone drop',()=>{
  const {rows}=batch();
  for(const r of rows) if([4,5,7,8].includes(r.kind)) assert.equal(r.alert,-1,'kind '+r.kind+' trial '+r.trial);
});

test('optional strict GPS-lost mode: fewer pothole false alarms, fewer detected crashes (measured trade-off)',()=>{
  const strict=batch(20271209,10000,{stillStdGpsLostG:0.15});
  assert.deepEqual(strict.counts,{tp:2293,fn:1707,fp:591,tn:5409});
  assert.equal(strict.rows.filter(r=>r.kind===6&&r.outcome==='fp').length,29);
});
