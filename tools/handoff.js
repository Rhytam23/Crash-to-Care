'use strict';
const { createApp } = require('../server');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');

async function run(verifiedOnly) {
  const {server, events} = createApp({verifiedOnly});
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const rows = [];
  async function post(path, body, expected) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
      method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body)
    });
    const result = await response.json();
    assert.equal(response.status, expected, JSON.stringify(result));
    return result;
  }
  try {
    for (let km = 5; km <= 70; km += 5) {
      const packet = {simulated:true, highwayRef:{km}, vehicle:'two_wheeler', conscious:false};
      const start = performance.now();
      const first = await post('alert', packet, 201);
      const elapsed = performance.now() - start;
      assert.equal(first.card.triage.level, 'High');
      const duplicate = await post('alert', packet, 200);
      assert.equal(duplicate.id, first.id);
      assert.equal(duplicate.merged, true);
      const path = 'events/' + first.id + '/ack';
      const event = events.at(-1);
      assert.equal(event.packet.simulated, true);
      if (verifiedOnly) {
        assert.ok(!first.card.routing && !event.notifications.hospital);
        await post(path, {}, 409);
        assert.equal(event.ack, null);
      } else {
        assert.equal(event.notifications.hospital.mock, true);
        const ack = await post(path, {}, 200);
        assert.ok(ack.ack);
        assert.deepEqual((await post(path, {}, 200)).ack, ack.ack);
      }
      rows.push({km, destination:first.card.routing?.chosen.name, elapsed});
    }
    assert.equal(events.length, rows.length);
    return rows;
  } finally { server.close(); }
}

(async () => {
  const rows = await run(false);
  const blocked = await run(true);
  const times = rows.map(r => r.elapsed).sort((a,b) => a-b);
  console.log(`# Can a second report create a duplicate incident?

**Local simulation · ${process.version} · ${process.platform} · ${process.arch}**

At 14 highway markers, the server received two identical artificial reports of an unresponsive rider. Each pair produced one incident. We repeated the experiment with the bundled directory restricted to verified facilities.

| Observed outcome | Result |
|---|---:|
| Duplicate reports merged across both runs | ${rows.length + blocked.length}/28 |
| Practice routes with a mock acknowledgement | ${rows.length}/14 |
| Repeated acknowledgements preserved the original record | ${rows.length}/14 |
| Routes withheld and acknowledgement refused with no verified destination | ${blocked.length}/14 |

## Local API timings

Median **${((times[6]+times[7])/2).toFixed(2)} ms** for the initial alert in demo mode. Range ${times[0].toFixed(2)} to ${times.at(-1).toFixed(2)} ms. Includes the first connection. Each measurement ends when the client reads the response, before the scripted acknowledgement.

| Approx. km | Illustrative destination | Alert round trip (ms) |
|---:|---|---:|
${rows.map(r => '| ' + r.km + ' | ' + r.destination + ' | ' + r.elapsed.toFixed(2) + ' |').join('\n')}

## Interpretation

This exercise checks retries at identical locations and the empty verified directory. It leaves open whether two distinct nearby crashes could be incorrectly merged. Timings exclude phone detection, mobile networks, human response, ambulance travel and clinical care. No emergency service received a message.

Run \`node tools/handoff.js\` from the project root to repeat both trials in memory. Times vary by computer. Assertions stop the run if any expected outcome fails. The verified-only test assumes the bundled directory has zero verified facilities.

[Android field protocol](../mobile/README.md#test-on-a-real-phone) · [Reviewer checklist](reviewer.md)`);
})().catch(error => { console.error(error); process.exitCode = 1; });
