<a id="top"></a>

<p align="center">
  <img src="assets/readme/hero.svg" alt="Crash-to-Care: the right hospital, not just the nearest" width="100%">
</p>

<p align="center">
  <a href="https://crash-to-care.vercel.app"><img src="https://img.shields.io/badge/Live_Preview-crash--to--care.vercel.app-085f4f?style=for-the-badge" alt="Open the live preview"></a>
  <a href="#tests-and-tools"><img src="https://img.shields.io/badge/Web_Tests-85_Passing-085f4f?style=for-the-badge" alt="85 web tests passing"></a>
  <a href="#quick-start"><img src="https://img.shields.io/badge/Server-Node_20%2B_%C2%B7_0_Dependencies-102830?style=for-the-badge" alt="Node 20 or newer, no dependencies"></a>
  <a href="#limitations"><img src="https://img.shields.io/badge/Status-Prototype_%C2%B7_Mock_Alerts-b86a00?style=for-the-badge" alt="Prototype with mock alerts"></a>
</p>

<p align="center">
  <a href="#the-problem"><b>Problem</b></a> &nbsp;·&nbsp;
  <a href="#how-it-works"><b>How it works</b></a> &nbsp;·&nbsp;
  <a href="#app-tour"><b>App tour</b></a> &nbsp;·&nbsp;
  <a href="#choosing-the-hospital"><b>Routing</b></a> &nbsp;·&nbsp;
  <a href="#architecture"><b>Architecture</b></a> &nbsp;·&nbsp;
  <a href="#results-so-far"><b>Results</b></a> &nbsp;·&nbsp;
  <a href="#limitations"><b>Limitations</b></a> &nbsp;·&nbsp;
  <a href="#quick-start"><b>Quick start</b></a> &nbsp;·&nbsp;
  <a href="#the-team"><b>Team</b></a>
</p>

Crash-to-Care is a working prototype for the Chennai to Tindivanam stretch of GST Road. It detects a possible road crash, gives the rider time to cancel, and shows the receiving hospital a handover card. It picks that hospital by what it can treat, not by distance alone.

Built for Theme 3, "Emergency Care that Saves Crash Victims", of the [IIT Madras Road Safety Hackathon 2027](https://coers.iitm.ac.in/road-safety-hackathon-2027/).

> [!WARNING]
> **Do not rely on this in a real emergency. Call 112 yourself.** This software never places a call on its own: a person must tap a number and confirm it on the phone. All 112 and hospital notifications are mocks, and the hospital data is unverified. If your phone has built-in crash detection, turn it on.

## The problem

After a serious crash, time is lost twice:

1. **Nobody knows.** A rider who is alone or unconscious cannot call for help.
2. **The wrong first stop.** The nearest hospital may not be able to treat the injury, so the patient has to be moved again.

The hackathon organisers cite a rise from 21.6 to 36.3 deaths per 100 accidents between 2005 and 2024. We have not yet checked those figures against the original source.

## How it works

<p align="center"><img src="assets/readme/how-it-works.svg" alt="Five steps: sense, ask, send, choose, prepare" width="100%"></p>

A **bystander** can also report a crash by hand. The form asks where it happened, whether the person is awake, whether there is heavy bleeding and how many people are hurt. It works in English, Tamil, Hindi and Odia.

## App tour

<p align="center"><img src="assets/readme/screens/home.png" alt="Home page with role picker and a crash marker on the corridor" width="100%"></p>
<p align="center"><sub><b>Home.</b> Choose a role, or move the crash marker along the highway to compare hospitals.</sub></p>

<table>
<tr>
<td width="50%" valign="top"><img src="assets/readme/screens/demo.png" alt="Demo page with a scenario and the hospital screen side by side"><br><sub><b>Live demo.</b> Run a simulated crash and watch the hospital screen update beside it.</sub></td>
<td width="50%" valign="top"><img src="assets/readme/screens/dashboard.png" alt="Hospital dashboard with a high priority handover card"><br><sub><b>Hospital dashboard.</b> Priority with its reasons, the proposed route, and one button to confirm receipt.</sub></td>
</tr>
<tr>
<td valign="top"><img src="assets/readme/screens/lab.png" alt="Simulation Lab playing a motorcycle collision trace"><br><sub><b>Simulation Lab.</b> Replay speed and impact traces through the detector.</sub></td>
<td valign="top"><img src="assets/readme/screens/routes.png" alt="Route comparison between a two-stage plan and a direct trip"><br><sub><b>Route comparison.</b> Shows both legs, including when stopping first means reaching the final hospital later.</sub></td>
</tr>
</table>

<table>
<tr>
<td width="33%" valign="top"><img src="assets/readme/screens/phone-countdown.png" alt="Phone countdown with a large cancel button"><br><sub><b>20 seconds to cancel.</b> The screen says why it fired and what has been sent.</sub></td>
<td width="33%" valign="top"><img src="assets/readme/screens/phone-bystander.png" alt="Bystander form in English"><br><sub><b>Help someone.</b> Short questions for a passer-by.</sub></td>
<td width="33%" valign="top"><img src="assets/readme/screens/phone-tamil.png" alt="Bystander form in Tamil"><br><sub><b>The same form in Tamil.</b> Switching language keeps the answers.</sub></td>
</tr>
</table>

<p align="center"><sub>Screenshots are from a local run with simulated crashes. Hospital capabilities, distances and minutes on screen are placeholder estimates.</sub></p>

## Choosing the hospital

<p align="center"><img src="assets/readme/corridor.svg" alt="Worked example: a crash near km 68 goes to Chengalpattu first, then transfers to Government Royapettah Hospital" width="100%"></p>

1. Go first to the nearest hospital known to be able to **stabilise** the patient.
2. For **High** priority, the patient also needs **definitive care**. If a definitive hospital is at most 10 estimated minutes further than the first stop, go straight there. Otherwise stabilise first, then transfer.
3. Never choose a hospital of **unknown** capability when a known-capable one exists.

Every plan shows its trade-off. Priority comes from simple rules, and the card lists the reasons. The rules and thresholds are placeholders that no clinician has reviewed.

## Architecture

<p align="center"><img src="assets/readme/architecture.svg" alt="Four layers: people, phone, server and output" width="100%"></p>

The server uses only Node's standard library. There is no database: alerts live in memory, or in a local JSON file when you run `npm start`.

<details>
<summary><b>Where each part lives</b></summary>
<br>

| Part | Location | Role |
| --- | --- | --- |
| Detector core | `public/detector-core.js` | One JavaScript detector (rule sets v1 and v2) for the browser rider, Simulation Lab and Node tools |
| Rider and bystander | `public/app.html`, `app.js`, `sensor.js`, `delivery.js`, `sos.js`, `languages.js` | Sensors, countdown, retry delivery, emergency screen, translations |
| Hospital dashboard | `public/dashboard.html`, `dashboard.js` | Live incident cards, latency, acknowledgement |
| Hospital status | `public/readiness.html`, `lib/readiness.js` | What happens to a route when a hospital stops accepting arrivals |
| Simulation Lab | `public/lab.html`, `lab-engine.js` | Synthetic benchmark, trace playback, CSV export |
| Server | `server.js`, `lib/` | Alert intake, duplicate merge, triage, routing, CAP export, event stream |
| Android app | `mobile/` | Java mirror of the detector, 20 s countdown, practice mode, USB drill |
| Hosting | `api/index.js`, `vercel.json`, `tools/build-site.js` | Static site plus one serverless function |
| Data | `data/` | Approximate corridor waypoints and a placeholder hospital directory |

</details>

<details>
<summary><b>Detector rules</b></summary>
<br>

| Check | Rule |
| --- | --- |
| Impact | A peak of at least 4 g |
| Real travel before it | 15 to 250 km/h within the previous 5 seconds |
| Stillness after it | Movement below 0.25 g, judged over a 4 second window with at least 25 readings |
| Stopped | If GPS is fresh, speed must be 5 km/h or less |
| Repeat alerts | 10 second cooldown |

Every decision carries plain-language reasons and an evidence score from 0 to 100. The score counts agreeing signals. It is not a probability. Thresholds were tuned only on synthetic data.

</details>

<details>
<summary><b>HTTP API</b></summary>
<br>

| Endpoint | Purpose |
| --- | --- |
| `POST /api/alert` | Submit a report. A repeated `reportId` returns the original incident |
| `POST /api/sms` | Decode a compact `CC1;...` text code. The app only previews this code; no SMS is sent |
| `GET /api/events` | The latest 100 incidents |
| `GET /api/stream` | Live updates (server-sent events) |
| `POST /api/events/:id/ack` | Hospital marks the alert received |
| `GET /api/events/:id/cap` | CAP 1.2 export, always marked "Exercise" |
| `GET /api/hospitals`, `/api/config`, `/api/comparison` | Directory, routing mode, corridor-wide comparison |
| `GET` and `POST /api/readiness` | Preview a route, or update a hospital's simulated status |

Reports within 150 m and 5 minutes of each other are merged into one incident. Set `VERIFIED_ONLY=1` to route only to verified hospitals; none are verified yet.

</details>

## Results so far

<p align="center"><img src="assets/readme/results.svg" alt="Synthetic benchmark: 59.48 percent of collision clips detected, 10.68 percent of ordinary clips flagged" width="100%"></p>

| Measure | Result |
| --- | --- |
| Precision on the synthetic benchmark | 78.77% |
| Java and browser detectors | Same decision on all 10,000 clips |
| Synthetic ordinary journeys | 2.2 false alerts per hour in the city and 0.91 on the highway, under assumed event rates |
| Delivery with injected network faults | 100 of 100 delivered, no duplicate incidents, p95 send time 3.1 s |
| Impact to server | About 24 s, mostly the 20 s cancel window |
| Automated checks | 85 web tests and 39 Android logic checks pass |
| Physical phone | One stationary Samsung SM-A127F: 4,095 motion samples over 82.3 s while locked, plus a USB drill |

Methods, caveats and the v1 to v2 comparison are in [VALIDATION.md](VALIDATION.md). Saved outputs are in [`docs/results/`](docs/results).

## Limitations

- **No real-world validation.** Nothing has been tested on real crashes, real journeys or a moving phone.
- **The detector misses crashes.** It misses weak impacts, low-speed crashes and crashes with a lot of movement afterwards. With no GPS speed in the 5 seconds before impact, it detects nothing. A missed crash means no alert.
- **Hospital data is a placeholder.** Names, capabilities and travel times must not be used as real guidance. The 45 km/h average speed and 20 minute handover are assumptions.
- **No outside review.** No clinician, ambulance operator or hospital has reviewed this.
- **No real connections.** Nothing reaches 112, a dispatcher or a hospital.

<details>
<summary><b>More limits</b></summary>
<br>

- The per-hour false-alarm figures depend on assumed event rates. They are not predictions for real riders.
- Browser sensors need the page open and the screen awake. Not tested on iPhone.
- The hosted preview keeps alerts in function memory, so incidents can vanish between requests and duplicates may not be recognised. Use a local server for a reliable demo.
- Staged impact tests must use a dummy, cushion or crash pad only.

</details>

## Quick start

You need Node.js 20 or newer. There is nothing to install.

```sh
git clone https://github.com/Rhytam23/Crash-to-Care.git
cd Crash-to-Care
npm start
```

Open http://localhost:3000, then try:

| Page | What to do |
| --- | --- |
| `/demo.html` | Choose **Rider unresponsive, high speed** and let the timer run out |
| `/app.html` | Simulate a crash as a rider, or report one as a bystander |
| `/dashboard.html` | See the alert arrive and press **Mark received** |
| `/lab.html` | Play a trace, then run all 10,000 clips |
| `/readiness.html` | Divert a hospital and compare the routes |
| `/film.html` | Watch a scripted walkthrough that uses the local server |

The Android app needs JDK 21 and the Android SDK. See [mobile/README.md](mobile/README.md).

### Tests and tools

| Task | Command |
| --- | --- |
| Web and server tests | `npm test` |
| Android logic, and Java vs browser parity | `powershell -File mobile/test.ps1` (JDK 21, port 3000 free) |

<details>
<summary><b>Benchmarks and build tools</b></summary>
<br>

| Task | Command |
| --- | --- |
| Reproduce the benchmark and failure analysis | `node tools/analyze-benchmark.js` |
| Compare detector settings on several seeds | `node tools/compare-detectors.js` |
| Synthetic ordinary-journey false alarms | `node tools/journeys.js --hours 20 --seeds 5` |
| Delivery latency with injected faults | `node tools/latency.js --runs 100` |
| Replay a recorded sensor CSV | `node tools/replay.js <file.csv>` |
| Build the production site | `node tools/build-site.js` (writes `dist/`) |
| Build the offline Simulation Lab | `node tools/build-lab.js` |

</details>

<details>
<summary><b>Deployment</b></summary>
<br>

`vercel.json` builds `dist/` with `node tools/build-site.js`, serves the root as `/index.html` and sends `/api/*` to `api/index.js`. `npm test` includes a routing smoke test of the built output. See [HANDOFF.md](HANDOFF.md) for the checks to make after a deploy.

</details>

<details>
<summary><b>Components and cost</b></summary>
<br>

| Item | What it is | Cost |
| --- | --- | --- |
| Phone | The rider's own Android phone (motion sensor and GPS) or browser | None |
| Server | One Node.js process, no database or paid service | Free hosting tier for the prototype. A pilot cost has not been quoted |
| `data/corridor.json` | Approximate waypoints for the corridor | None |
| `data/hospitals.json` | Placeholder directory. Each row needs two sources before it may be treated as trauma-capable | Staff time to verify by phone; not costed |
| Test data | Generated by this repository and labelled SYNTHETIC | None |

</details>

## What comes next

1. Verify the corridor hospitals by phone, with two sources each.
2. Review the handover card and routing with a clinician or ambulance operator.
3. Log false alarms on moving phones during ordinary trips.
4. Run a supervised pilot with the ambulance service.

## The team

<p align="center"><img src="assets/readme/team.svg" alt="The team: Rhytam Biswas, Shristi Choudhary, Pranav Pal and Deboborni Roy" width="100%"></p>

**Rhytam Biswas · Shristi Choudhary · Pranav Pal · Deboborni Roy**

Repository maintained by [Rhytam23](https://github.com/Rhytam23) and [Shristi-LG](https://github.com/Shristi-LG).

## Read more

| Document | What is inside |
| --- | --- |
| [Idea submission](docs/idea-submission.md) | Problem, users, novelty, evidence and feasibility |
| [Validation](VALIDATION.md) | Every test, how to repeat it and what it does not show |
| [Simulation Lab protocol](docs/simulation-lab.md) | How the synthetic clips are made |
| [Judge demo script](docs/judge-demo-script.md) | A two-minute walkthrough |
| [Hospital verification guide](docs/hospital-verification-guide.md) | How to replace the placeholder data |
| [Changelog](CHANGELOG.md) | What changed in the latest pass |

<p align="center"><a href="#top"><b>↑ Back to top</b></a></p>
