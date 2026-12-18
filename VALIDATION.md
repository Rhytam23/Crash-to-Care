# Validation

What has been tested, how to repeat it, and what it does and does not show.
Every number below comes from a command in this repository. Generated data is
labelled SYNTHETIC. Nothing here is validation on real crashes, real roads or
real hospitals.

## Evidence ladder

| Level | Status |
| --- | --- |
| Code runs and behaves as specified (unit and integration tests) | Done. 85 web tests, 39 Android logic checks, plus the Android checks listed below |
| Detector tested on generated sensor clips | Done, SYNTHETIC. Self-made generator; not independent |
| Detector tested on generated ordinary journeys | Done, SYNTHETIC. Event rates are assumptions |
| Alert delivery under outage, retry, duplicates and delay | Done in process, with injected faults. No cellular network |
| Phone sensors on a real device | Stationary Samsung SM-A127F only (locked, 82.3 s, 4,095 timely samples). Nothing moving |
| Detector on real rides (false alarms per hour) | Not done |
| Detector on real or staged crash data | Not done. No independent crash dataset is included or used |
| Hospital capabilities and travel times | Not verified. All hospital entries are placeholders |
| Clinician or ambulance-operator review | Not done |
| Integration with 112 or any dispatcher | Does not exist. All notifications are mocks |

## 1. Detector on synthetic clips

Generator: `public/lab-engine.js` (10 scenario types, 1,000 clips each, 451
samples at 50 Hz, seed 20271209 for the published benchmark). The Android
`Detector.java` reaches the same decision as the browser code on all 10,000
clips (`mobile/test.ps1`).

Repeat: `node tools/analyze-benchmark.js` and `node tools/compare-detectors.js`.

### Before and after

The default detector (v2) gives the SAME counts as the original (v1) on the
benchmark and on two independent draws. v2 did not improve detection on this
benchmark, and it did not make it worse.

| Seed | Detector | TP | FN | FP | TN | Sensitivity | Precision | Accuracy |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Published benchmark | v1 | 2379 | 1621 | 641 | 5359 | 59.48% | 78.77% | 77.38% |
| Published benchmark | v2 (default) | 2379 | 1621 | 641 | 5359 | 59.48% | 78.77% | 77.38% |
| Draw A (31000000) | v1 and v2 | 2383 | 1617 | 607 | 5393 | 59.58% | 79.70% | 77.76% |
| Draw B (47000000) | v1 and v2 | 2307 | 1693 | 603 | 5397 | 57.67% | 79.28% | 77.04% |

Two optional settings were measured. Neither is the default.

| Setting (published benchmark) | TP | FN | FP | TN | Sensitivity | Precision | FPR |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Strict stillness (0.15 g) when GPS is missing | 2293 | 1707 | 591 | 5409 | 57.33% | 79.51% | 9.85% |
| Looser stillness (0.35 g) when GPS confirms a stop | 3126 | 874 | 824 | 5176 | 78.15% | 79.14% | 13.73% |

- Strict GPS-lost stillness removes some false alarms and misses more crashes
  (about 2 points of sensitivity on all three seeds). It is off because it lowers
  the sensitivity of a safety feature without real-world evidence that it helps.
- Looser stillness raises sensitivity by about 19 points and false positives by
  about 3 points of the negative rate. It is NOT adopted. 0.35 g sits just above the
  generator's largest crash movement (about 0.346 g), so the gain says how the
  generator was built, not how roads behave.

### Why the false positives and false negatives happen

Run on the published benchmark with the original rules:

| False negatives (1,621 missed collisions), by first rule that failed | Count |
| --- | ---: |
| Impact below the 4 g trigger (generator draws 2.5 to 12 g) | 611 |
| Phone moved too much afterwards (generator allows up to 0.59 g restlessness) | 799 |
| Speed before impact below 15 km/h (generator draws 10 to 100) | 183 |
| Other | 28 |

| False positives (641 ordinary clips flagged) | Count |
| --- | ---: |
| Pothole then stop | 591 (524, plus 67 with GPS lost) |
| Pothole while riding, GPS lost | 50 |

Important limit on any improvement: "Pothole then stop" is generated from the same
distribution as the collisions and labelled the opposite way. It alerts on 59.1%
of clips; the four collision scenarios alert on 58.3% to 60.9%. No detector can
separate identical inputs, so those 591 false positives cannot be removed on this
benchmark, and any change that finds more collisions finds more of them too.
Treat sensitivity, precision and accuracy here as a regression check, not a
performance estimate.

### What changed in the detector (v2)

`public/detector-core.js` is now the single JavaScript implementation, used by the
browser rider, the Simulation Lab and the Node tools. `mobile/src/Detector.java`
mirrors it.

- Every decision, including a rejection, carries plain-language reasons, an
  evidence score from 0 to 100 and a state (monitoring, confirming, cooldown).
  The score counts agreeing signals; it is not a probability and is not calibrated.
- At least 25 motion readings must cover the confirmation window, so a sparsely
  sampled window cannot pass as "still".
- A pre-impact speed above 250 km/h is ignored as a glitch.
- A 10 second cooldown stops one event raising repeated alerts. A first draft used
  30 seconds; an existing test showed it would hide a real second crash 13 seconds
  after a false alarm, so it was shortened.
- A motion gap longer than 1 second abandons the check and records why.

Each rule has a regression test in `test/detector-v2.test.js`.

## 2. Ordinary journeys (SYNTHETIC)

`lib/journey.js` generates hours of ordinary riding: stop-and-go or highway
speed profiles, potholes, speed breakers, hard braking, phone handling, GPS
dropouts and sensor gaps. No crash is ever generated, so every alert is false.
Event rates are assumptions chosen to be demanding. They are not measurements.

Repeat: `node tools/journeys.js --hours 20 --seeds 5` (about 1 minute).

| Profile | Ride hours | False alerts | Per hour | Sources |
| --- | ---: | ---: | ---: | --- |
| City, stop and go | 100 | 220 | 2.2 | 170 knock just before stopping, 41 pothole, 9 phone handling |
| Highway | 100 | 91 | 0.91 | 83 knock just before stopping, 8 pothole |

Findings:
- Speed breakers and hard braking produced no false alerts.
- Almost all false alerts come from a hard knock in the seconds before stopping,
  which the detector cannot tell from a crash. The generator includes that case at
  2 per hour (city) and 1 per hour (highway) on purpose, so the per-hour rates
  mostly restate that assumption. They are not predictions for real riders.
- The 20 second cancel window is the only safeguard against these alerts.
- v1, v2 and the strict GPS-lost option gave identical counts on these journeys.

## 3. Alert delivery and latency

Tests: `test/delivery.test.js` (11 tests), run in process against the real server
with a fault-injecting `fetch`.

- Outage that ends before the last attempt: delivered once.
- Permanent outage: ends as failed after the attempt limit; nothing recorded.
- Reply lost after the server accepted: the retry returns the SAME incident
  (client-made `reportId`), no duplicate.
- A bystander report merged into an incident, then retried after a lost reply: counted once (bug fixed, see CHANGELOG).
- Ten identical reports at once: one incident. Two crashes far apart: two incidents.
- A 5xx or 429 is retried; a refused report (400) is not.
- Retries back off 1 s, 2 s, 4 s.
- Delayed delivery: the server records impact-to-server and send-to-server times.
- A phone clock more than 2 s ahead of the server is flagged, not trusted.

Measurement: `node tools/latency.js --runs 100`. Real client retry code and real
server, with INJECTED network conditions (5% of requests fail to connect, 7% take
1.5 to 4 s, the rest 40 to 300 ms). Real wall-clock time.

| Measure | Result |
| --- | --- |
| Delivered | 100 of 100 (mean 1.07 attempts) |
| Send to server, p50 / p95 / max | 198 ms / 3,052 ms / 3,692 ms |
| Impact to server, p50 / p95 / max | 24.2 s / 27.1 s / 27.7 s |

The impact-to-server figure is 4 s of detection (the confirmation window in the
9 s example) plus the 20 s cancel window plus send time. Most of it is a deliberate
waiting period. These are not cellular measurements. The server keeps alerts in
memory, so duplicate recognition does not hold across separate serverless
instances on Vercel.

## 4. Hosting

`test/hosting-smoke.test.js` (7 tests) builds `dist/` with the same command as
Vercel, then serves it through an emulator of Vercel routing (file first, then
rewrite, then 404).

It checks: the API entry exports a function (an object export caused the earlier
HTTP 500, "Invalid export found in module"); the root route, static scripts,
stylesheets and API routes return 200; every local script, stylesheet and page link
in `dist/` resolves; unknown pages and API routes return a clean 404, not a 500;
a posted report is recorded with latency and a retry is recognised.

This could not reproduce the earlier NOT_FOUND page, and it cannot prove Vercel's own
behaviour. A real deployment still needs a manual check (see HANDOFF.md).

## 5. User interface checks

Checked in the browser pane at 375 px width: no horizontal overflow, one `h1`, a
language attribute and an accessible name on every control on the home, rider,
hospital, lab and walkthrough pages. The emergency screen shows why it fired, GPS
state, network state, delivery state and the chosen care destination, and the
"I'm OK, cancel" button is the first focus target. This was not a full accessibility
audit and no screen reader was used.

## 6. Commands and results

| Command | Result |
| --- | --- |
| `npm test` | 85 of 85 pass |
| `powershell -File mobile/test.ps1` (JDK 21, port 3000 free) | 39 Android logic checks pass; Java and browser decisions match on all 10,000 clips; outage, lost reply and retry checks pass |
| `node tools/build-lab.js` | Builds the offline lab |
| `node tools/analyze-benchmark.js` | Reproduces 2379 / 1621 / 641 / 5359 |
| `node tools/compare-detectors.js` | Table above |
| `node tools/journeys.js --hours 20 --seeds 5` | Table above |
| `node tools/latency.js --runs 100` | Table above |

Saved outputs: `docs/results/`.

## 7. What these results do not show

- Whether the detector works on a moving phone in a pocket, mount or bag.
- How many false alarms a real rider gets per hour.
- Whether real crashes look like the generated ones. They likely do not.
- That any hospital named in the data can treat a given injury, or the real
  travel and handover times. The 20 minute handover is an assumption.
- Any effect on response time, survival or injury outcome.
- Behaviour on iPhone, or on Android phones other than the one tested stationary.
- That the browser can place an emergency call. It cannot; neither can an ordinary
  Android app do so silently and reliably. A person must confirm any call.
