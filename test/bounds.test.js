'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { bounds, analyse } = require('../tools/road-bounds');

test('axis peaks at different times only bound a combined peak', () => {
  const g=9.80665;
  const b=bounds([[-3*g,g],[0,4*g],[0,0]]);
  assert.equal(b.lower,4);
  assert.equal(b.upper,5);
});
test('unrecognised data and invalid extrema fail loudly', () => {
  assert.throws(()=>analyse(Buffer.from('bad')), /Unexpected CSV/);
  assert.throws(()=>bounds([[1,-1]]), /Invalid axis/);
});
