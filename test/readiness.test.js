'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../server');
const { hospitals } = require('../data/hospitals.json');
const { readiness } = require('../lib/readiness');

test('facility updates are scoped, expire and never upgrade capabilities', () => {
  let clock = 0;
  const board = readiness(hospitals, () => clock);
  const id = board.preview(68,'High').baseline.chosen.id;
  const key = board.keys.get(id);
  const report = { id, accepting:false, beds:1, equipment:true, specialist:true, version:0 };
  assert.equal(board.update(report, board.keys.get('rggh')),403);
  assert.equal(board.update({...report,beds:-1},key),400);
  assert.equal(board.update(report,key),200);
  assert.equal(board.update(report,key),409);
  assert.notEqual(board.preview(68,'High').current.chosen.id,id);
  assert.equal(board.update({...report,version:1,accepting:true,tier:'definitive'},key),200);
  assert.deepEqual(board.preview(68,'High').current,board.preview(68,'High').baseline);
  clock = 900000;
  assert.equal(board.preview(68,'High').facilities.find(h=>h.id===id).status,'Expired');
  assert.ok(!board.available().some(h=>h.id===id));
  for (const h of hospitals.filter(h => h.tier !== 'unknown' && h.id !== id)) {
    assert.equal(board.update({...report,id:h.id},board.keys.get(h.id)),200);
  }
  assert.equal(board.preview(68,'High').current,null);
  assert.deepEqual(board.available(),[]);
  assert.equal(readiness([]).preview(68,'High').current,null);
});

test('a diversion changes new simulations only and never publishes facility keys',async t => {
  const { server, facilityKeys } = createApp({verifiedOnly:false});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  const base='http://127.0.0.1:'+server.address().port+'/api/';
  const post=(path,body,key='')=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json','X-Facility-Key':key},body:JSON.stringify(body)});
  const view=await (await fetch(base+'readiness?km=68&level=High')).json();
  const id=view.baseline.chosen.id;
  const report={id,version:0,accepting:false,beds:0,specialist:false,equipment:false};
  assert.ok(!JSON.stringify(view).includes(facilityKeys.get(id)));
  assert.equal((await post('readiness',report)).status,403);
  assert.equal((await post('readiness',report,facilityKeys.get(id))).status,200);
  const alert=async simulated=>(await (await post('alert',{highwayRef:{km:68},simulated,conscious:false,peakG:9,speedBeforeKmh:70})).json()).card.routing.chosen.id;
  assert.notEqual(await alert(true),id);
  assert.equal(await alert(false),id);
});
