# Crash-to-Care

A prototype for the Chennai to Tindivanam stretch of GST Road. When a phone detects a possible crash, the rider has 20 seconds to cancel. If nobody cancels, the system builds a handover card, picks a destination hospital by capability rather than distance alone, and shows it to a receiving team. A bystander can also report a crash by hand.

Built for Theme 3, "Emergency Care that Saves Crash Victims", of the [IIT Madras Road Safety Hackathon 2027](https://coers.iitm.ac.in/road-safety-hackathon-2027/).

**Status: working prototype, not a deployed service.** All 112 and hospital notifications are mocks. Hospital data is placeholder and unverified. There is no real-world validation yet. See [Limitations](#limitations) and [VALIDATION.md](VALIDATION.md).

## Emergency-call safety notice

This software does not place emergency calls on its own. A browser page cannot do it, and an ordinary Android app cannot reliably place an unattended call either. In every flow a person must tap a number and confirm the call on the phone. Do not rely on this prototype in a real emergency. Call 112 yourself. If your phone has built-in crash detection, turn it on.

## The problem and why it fits Theme 3

After a serious crash, the nearest hospital is not always the one that can treat the injury. A rider with a head injury may be better served by a distant trauma centre, after stabilisation nearby. Crash-to-Care targets two delays: the time before anyone knows a crash happened, and the time lost choosing where to go. The hackathon site cites 21.6 to 36.3 deaths per 100 accidents (2005 to 2024). These figures come from the organisers' page and have not been re-checked against the original source.

The prototype addresses detection, cancellation, handover and routing. It does not claim to change outcomes. No outcome data exists.

## User flow

1. The rider starts ride mode. The phone reads motion sensors and GPS speed.
2. A candidate crash needs a hard impact after real travel speed, followed by stillness. The detector records its reasons and an evidence score.
3. The phone shows a 20 second countdown with a large "I'm OK, cancel" button. The emergency screen also shows why it fired, GPS state, network state, delivery state and the chosen destination.
4. If nobody cancels, the report is sent. The client retries on failure with a stable `reportId`, so a lost reply does not create a second incident.
5. The server merges duplicate reports, triages, and picks a first-stop hospital and, if needed, an onward transfer. The hospital dashboard shows the handover card and an acknowledgement button.
6. A bystander can use the Help tab to report a crash and read the emergency numbers aloud to an operator.

## Architecture

| Part | Location | Role |
| --- | --- | --- |
| Detector core | `public/detector-core.js` | One JavaScript implementation (rule sets v1 and v2). Used by the browser rider, the Simulation Lab and the Node tools |
| Browser rider and bystander | `public/app.html`, `app.js`, `sensor.js`, `delivery.js`, `sos.js` | Sensors, countdown, retry delivery, emergency screen |
| Hospital dashboard | `public/dashboard.html`, `dashboard.js` | Live incident cards, latency, acknowledgement |
| Simulation Lab | `public/lab.html`, `lab-engine.js` | Synthetic benchmark, trace playback, CSV export |
| Server | `server.js`, `lib/` | Alert intake, duplicate merge, triage, routing, CAP export, events stream |
| Android app | `mobile/` | Java mirror of the detector, 20 s countdown, practice mode, USB drill |
| Hosting | `api/index.js`, `vercel.json`, `tools/build-site.js` | Static site plus one serverless function |
| Data | `data/` | Corridor waypoints and a placeholder hospital directory |

The server uses only Node's standard library. There is no database. Alerts live in memory, or in a JSON-lines file when `eventsFile` is set.

## Setup

Needs Node.js 20 or newer.

```sh
git clone https://github.com/Rhytam23/Crash-to-Care.git
cd Crash-to-Care
npm start
```

Open http://localhost:3000. Pages: `/` (overview), `/app.html` (rider and bystander), `/dashboard.html`, `/demo.html`, `/lab.html`, `/film.html` (walkthrough), `/readiness.html`.

The Android app needs JDK 21 and the Android SDK to build. See [mobile/README.md](mobile/README.md).

## Tests and tools

| Task | Command |
| --- | --- |
| Web and server tests (85) | `npm test` |
| Android logic and Java vs browser parity | `powershell -File mobile/test.ps1` (JDK 21, port 3000 free) |
| Reproduce the benchmark and failure analysis | `node tools/analyze-benchmark.js` |
| Compare detector settings on several seeds | `node tools/compare-detectors.js` |
| Synthetic ordinary-journey false alarms | `node tools/journeys.js --hours 20 --seeds 5` |
| Delivery latency with injected network faults | `node tools/latency.js --runs 100` |
| Replay a recorded sensor CSV | `node tools/replay.js <file.csv>` |
| Build the production site | `node tools/build-site.js` (writes `dist/`) |
| Build the offline Simulation Lab | `node tools/build-lab.js` |

## Data and components

No special hardware. It needs a smartphone (the rider's own) and one small server.

| Item | What it is | Cost |
| --- | --- | --- |
| `data/corridor.json` | Approximate waypoints for the Chennai to Tindivanam corridor | None |
| `data/hospitals.json` | Placeholder hospital directory. Unverified. Each row needs two sources before it may be treated as trauma-capable | Staff time to verify by phone; not costed |
| Phone | Rider's existing Android phone (motion sensor and GPS) or browser | None |
| Server | One Node.js process using only the standard library. No database, no paid service | Free hosting tier for the prototype. A pilot server cost has not been quoted |
| Synthetic test data | Generated by this repository's tools, labelled SYNTHETIC. No real crash dataset is used | None |

## Results so far

All detector numbers are on SYNTHETIC clips made by this repository's own generator. Full tables, methods and caveats are in [VALIDATION.md](VALIDATION.md). Saved outputs are in `docs/results/`.

| Measure | Result |
| --- | --- |
| Synthetic benchmark (10,000 clips) | 2,379 of 4,000 collisions detected (59.48%), 641 of 6,000 ordinary clips flagged (10.68%), precision 78.77% |
| v2 detector vs original | Identical counts. v2 adds reasons, evidence score, state, cooldown and sample checks, not new detections |
| Why 591 of the 641 false alarms remain | The "pothole then stop" test clips are drawn from the same distribution as collisions, so they cannot be told apart. This is how the benchmark was built |
| Synthetic ordinary journeys | City 2.2 and highway 0.91 false alerts per hour, under assumed event rates that include a deliberately hard "knock before stopping" case |
| Delivery under injected faults | 100 of 100 delivered, p95 send time 3.1 s, no duplicate incidents. Impact to server is about 24 s, mostly the 20 s cancel window |
| Tests | 85 web tests pass. 39 Android logic checks pass. Java and browser agree on all 10,000 clips |
| Physical phone | Stationary Samsung SM-A127F only: 4,095 motion samples over 82.3 s while locked, plus a USB drill that delivered a fictional report |

## Limitations

- No validation on real crashes, real road journeys or a real crash dataset. None is included or claimed.
- No measured real-world false-alarm rate. The per-hour figures above depend on assumed event rates.
- The synthetic benchmark is self-made. Its sensitivity (59.48%) shows the detector misses weak impacts, low-speed crashes and crashes with a lot of afterwards movement. A missed crash means no alert.
- A crash with no GPS fix in the 5 seconds before impact is not detected.
- The evidence score counts agreeing signals. It is not a probability.
- Hospital names, capabilities and travel times are placeholders. Routing output must not be quoted as real guidance. The 20 minute handover and 45 km/h average speed are assumptions.
- No clinician, ambulance operator or hospital has reviewed this.
- Nothing is connected to 112 or any dispatcher or hospital. Notifications are mocks.
- Browser sensors need the page open and the screen awake. Not tested on iPhone.
- The hosted preview keeps alerts in function memory, so incidents can vanish between requests and duplicate recognition does not hold across instances.
- Staged impact tests must use a dummy, cushion or crash pad only.

## Deployment

The site is static files plus one function. `vercel.json` builds `dist/` with `node tools/build-site.js`, serves the root as `/index.html` and sends `/api/*` to `api/index.js`. `npm test` includes a routing smoke test of the built output. Deploying and pushing are manual steps; see [HANDOFF.md](HANDOFF.md) for the checks to make after a deploy. The `crash-to-care.vercel.app` address has not been re-verified from outside the project's own account, and Vercel Deployment Protection can block anonymous visitors.

## Demo and walkthrough

- [Judge demo script (2 minutes)](docs/judge-demo-script.md)
- `/film.html` is a scripted walkthrough that makes real calls to the local server.
- Demo video: not recorded yet. A link will be added here when it exists.
- Pitch deck: not made yet. A link will be added here when it exists.
- [Idea submission](docs/idea-submission.md): the problem, users, solution, novelty, impact, evidence and feasibility in one page.

## Team

Not listed yet. The team members and what each built will be added here once supplied. Claude and OpenAI Codex assisted, as stated below.

## Project credits

Maintained by [Rhytam23](https://github.com/Rhytam23). Claude and OpenAI Codex assisted with implementation, testing and documentation. Team members and roles are not listed here because they have not been supplied.
