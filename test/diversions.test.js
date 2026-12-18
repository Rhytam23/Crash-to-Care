'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {generate,csv}=require('../tools/diversions');
const {hospitals}=require('../data/hospitals.json');

test('published corridor and diversion tables reproduce from the current directory',()=>{
  const {table,trials}=generate();
  assert.equal(trials.length-1,(table.length-1)*hospitals.length);
  assert.equal(new Set(trials.slice(1).map(r=>r.slice(1,4).join('/'))).size,trials.length-1);
  for(const [file,rows] of [['simulated-corridor',table],['diversions',trials]]) {
    const published=fs.readFileSync(require.resolve('../docs/'+file+'.csv'),'utf8');
    assert.equal(published.replaceAll('\r\n','\n'),csv(rows).replaceAll('\r\n','\n'));
  }
});
