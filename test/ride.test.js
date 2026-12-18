'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

test('ride stop invalidates GPS callbacks and pending sensor permissions', async () => {
  const nodes = {};
  const watches = [];
  const sensors = [];
  const document = {
    querySelectorAll: () => [],
    querySelector: id => nodes[id] ??= { classList: { toggle() {}, add() {}, remove() {} }, addEventListener(name, fn) { this[name] = fn; } },
  };
  class CrashDetector {
    constructor() { sensors.push(this); }
    feedSpeed() {}
    async start() {
      await new Promise(resolve => { this.grant = resolve; });
      this.running = true;
    }
    stop() { this.running = false; }
  }
  const geolocation = {
    watchPosition(ok, fail) { return watches.push({ ok, fail }); },
    clearWatch() {},
  };
  const context = {
    document, location: { hash: '' }, AbortSignal, navigator: { geolocation }, window: { addEventListener() {}, CTC: { CrashDetector } },
    fetch: () => new Promise(() => {}), clearInterval() {}, setInterval() {},
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../public/shared.js'), 'utf8'), context);
  const source = fs.readFileSync(require.resolve('../public/app.js'), 'utf8');
  vm.runInNewContext(source.replace(/\}\)\(\);\s*$/, 'window.locationFor = locationFor; })();'), context);
  const ride = nodes['#ride-btn'];
  const mode = () => context.window.locationFor('gps').mode;
  const fix = { coords: { latitude: 13, longitude: 80, accuracy: 5 } };
  const first = ride.click();
  watches[0].ok(fix);
  assert.equal(mode(), 'gps');
  watches[0].fail({ message: 'timeout' });
  assert.equal(mode(), 'demo');
  watches[0].ok(fix);
  await ride.click();
  assert.equal(mode(), 'demo');
  const second = ride.click();
  watches[0].ok(fix);
  assert.equal(mode(), 'demo');
  sensors[1].grant();
  await second;
  sensors[0].grant();
  await first;
  assert.equal(sensors[0].running, false);
  assert.equal(sensors[1].running, true);
});
