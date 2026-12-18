'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

function harness() {
  const nodes = {};
  const spoken = [];
  const get = id => nodes[id] ??= {
    value:'', focus(){}, addEventListener(){}, showModal(){this.open=true;}, close(){this.open=false;},
    removeAttribute(k){delete this[k];}, hasAttribute(k){return k in this;},
    classList:{toggle(k,v){this[k]=v;},contains(k){return this[k];}},
  };
  const window = { speechSynthesis:{speak:s=>spoken.push(s),cancel(){}}, SpeechSynthesisUtterance:class {} };
  const context = {window, document:{getElementById:get},navigator:{share(){}},setInterval(){},clearInterval(){}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../public/sos.js'),'utf8'),context);
  return {get,spoken,sos:window.CTC.sos};
}

test('practice never presents calling actions or a real location',()=>{
  const {get,sos,spoken}=harness();
  get('trusted').value='9876543210';
  sos.open({practice:true,fix:{lat:13,lon:80,at:Date.now()}});
  assert.equal(get('sos-actions').classList.hidden,true);
  assert.equal(get('trusted-call').href,undefined);
  assert.equal(get('share-location').classList.hidden,true);
  assert.equal(spoken.length,0);
});

test('SOS shares recent GPS only and clears invalid contact numbers',()=>{
  const {get,sos,spoken}=harness();
  get('trusted').value='+91 98765 43210';
  sos.open({fix:{lat:13,lon:80,accuracyM:4,at:Date.now()}});
  assert.equal(spoken.length,1);
  assert.equal(get('trusted-call').href,'tel:+919876543210');
  assert.equal(get('share-location').classList.hidden,false);
  get('trusted').value='112';
  sos.open({manual:true,fix:{lat:13,lon:80,at:Date.now()-60000}});
  assert.equal(get('trusted-call').href,undefined);
  assert.equal(get('share-location').classList.hidden,true);
  assert.equal(spoken.length,1);
});
