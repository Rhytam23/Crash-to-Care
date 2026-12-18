'use strict';
const {createApp}=require('../../server');
const {execFile}=require('node:child_process');
const run=require('node:util').promisify(execFile);
const assert=require('node:assert/strict');
const {server,events}=createApp({verifiedOnly:false});
// First request gets a controlled outage, then the same transport retries.
const gate=require('node:http').createServer((req,res)=>{
  req.resume();
  res.writeHead(503);
  res.end('Test outage');
});
gate.listen(3000,'127.0.0.1',async()=>{
  try {
    await assert.rejects(run('java',['-cp','build/tests','in.crashtocare.ride.RideTest','post']), /Request declined/);
    console.log('PASS simulated server outage reaches the Android transport as a failure');
  } finally {
    gate.close(startHealthyServer);
  }
});
function startHealthyServer(){
server.listen(3000,'127.0.0.1',async()=>{
  try {
    const post=async()=>JSON.parse((await run('java',['-cp','build/tests','in.crashtocare.ride.RideTest','post'])).stdout);
    // Lose every response to this submission, including JVM-level retries.
    const disconnect = (req,res) => {
      if (req.url === '/api/alert') res.end = () => res.destroy();
    };
    server.prependListener('request',disconnect);
    try {
      await assert.rejects(post(), /IOException|SocketException|EOFException/);
      assert.equal(events.length,1);
    } finally {
      server.removeListener('request',disconnect);
    }
    const first=await post();
    assert.equal(first.merged,true);
    assert.equal(first.id,events[0].id);
    console.log('PASS lost connection after acceptance, retry returned the original incident');
    assert.equal(first.card.triage.level,'High');
    assert.equal(first.card.routing.chosen.id,'chengalpattu-gh');
    assert.equal(events[0].packet.simulated,true);
    assert.equal(events[0].packet.highwayRef.km,68);
    assert.equal((await post()).merged,true);
    assert.equal(events.length,1);
    const ack=await fetch('http://127.0.0.1:3000/api/events/'+first.id+'/ack',{method:'POST',body:'{}'});
    assert.equal(ack.status,200);
    assert.ok(events[0].ack);
    console.log('PASS Android drill transport, simulation flag, routing, duplicate merge and mock acknowledgement');
    // Run fixed examples through the actual Java transport, on this isolated in-memory server.
    for (const kind of [0,1,2,3,9]) {
      events.length=0;
      await run('java',['-cp','build/tests','in.crashtocare.ride.RideTest','post',String(kind)]);
      assert.equal(events.length,1);
      const {packet}=events[0];
      assert.equal(packet.simulated,true);
      assert.equal(packet.highwayRef.km,68);
      assert.equal(packet.vehicle,kind===1?'car':'two_wheeler');
      assert.equal(packet.speedBeforeKmh,60);
      assert.equal(packet.peakG,8);
      assert.equal(packet.conscious,kind===2?false:null);
    }
    console.log('PASS simulation transport carries the selected scenario and no real location');
  } finally { server.close(); }
});
}
