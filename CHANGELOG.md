# Changelog

## Unreleased (competitiveness and validation pass)

### Detection
- New `public/detector-core.js`: one shared JavaScript detector with rule sets v1 (original) and v2 (default). `sensor.js`, `lab-engine.js` and the Node tools now use it.
- v2 adds: at least 25 samples across the confirmation window, a 250 km/h speed sanity check, a 10 second cooldown, abandonment on a motion gap over 1 s, plain-language reasons on every decision, an evidence score 0 to 100 (not a probability) and a state (monitoring, confirming, cooldown).
- Optional strict stillness when GPS is missing (`stillStdGpsLostG`), OFF by default because it lowered sensitivity by about 2 points on three seeds.
- `mobile/src/Detector.java` mirrors v2. Java and browser decisions match on all 10,000 synthetic clips.
- Result: detection counts on the synthetic benchmark are unchanged (2379 / 1621 / 641 / 5359). Not an accuracy gain. See VALIDATION.md.

### Delivery and latency
- New `public/delivery.js`: retry with 1 s, 2 s, 4 s backoff, retries on network errors, timeouts, 429 and 5xx, not on 4xx. States: sending, retrying, delivered, refused, failed.
- Reports carry a client-made `reportId`. The server returns the original incident for a repeat (`duplicate: true`).
- Server records `latency` (impact to server, send to server, cancel window, clock-skew flag). The dashboard shows it.
- `createApp` accepts `rateLimitPerMin` (default unchanged).

### Bugs fixed
- Server: a retried report that had been MERGED into an existing incident (for example a bystander report after a lost reply) was counted as a new extra report each time. Merged reports now keep their `reportId` and a retry is recognised. Regression test added in `test/delivery.test.js`.
- Server: the merged-report response now includes `latency` like a new report.
- Rider screen: after all delivery attempts failed, the Network row still said "Online" beside "Not delivered". It now says the phone is online but the server did not answer.

### Interface
- Emergency screen shows why it fired, GPS state, network state, delivery state and the chosen care destination, in a live region. The "I'm OK, cancel" button is the first focus target and is full width.
- Dashboard card shows impact-to-server time or a clock warning.
- Simulation Lab and its offline build load the shared detector.

### Validation tooling and tests
- `tools/analyze-benchmark.js`, `tools/compare-detectors.js`, `tools/journeys.js` (+ `lib/journey.js`), `tools/latency.js`. Outputs in `docs/results/`.
- New tests: `detector-v2` (11), `delivery` (11), `journey` (5), `hosting-smoke` (7). Existing tests were not weakened. Total 85 web tests pass.
- Hosting smoke test builds `dist/` and checks root, assets, API routes, fallbacks and links through an emulation of Vercel routing.

### Docs
- README rewritten as a software README with limitations and the emergency-call notice.
- Added VALIDATION.md, HANDOFF.md, docs/judge-demo-script.md.

### Not changed
- Nothing was pushed or deployed. Hospital data is still placeholder. No real-world validation was added.

## Earlier
See `git log` for the Android app, Simulation Lab, routing evidence, walkthrough and Vercel entry point commits.
