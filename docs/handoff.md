# Can a second report create a duplicate incident?

**Local simulation · v26.15.0 · win32 · x64**

At 14 highway markers, the server received two identical artificial reports of an unresponsive rider. Each pair produced one incident. We repeated the experiment with the bundled directory restricted to verified facilities.

| Observed outcome | Result |
|---|---:|
| Duplicate reports merged across both runs | 28/28 |
| Practice routes with a mock acknowledgement | 14/14 |
| Repeated acknowledgements preserved the original record | 14/14 |
| Routes withheld and acknowledgement refused with no verified destination | 14/14 |

## Local API timings

Median **1.37 ms** for the initial alert in demo mode. Range 1.06 to 50.67 ms. Includes the first connection. Each measurement ends when the client reads the response, before the scripted acknowledgement.

| Approx. km | Illustrative destination | Alert round trip (ms) |
|---:|---|---:|
| 5 | Government Royapettah Hospital | 50.67 |
| 10 | Tambaram Government Hospital | 2.87 |
| 15 | Tambaram Government Hospital | 2.62 |
| 20 | Tambaram Government Hospital | 2.42 |
| 25 | Tambaram Government Hospital | 1.36 |
| 30 | Tambaram Government Hospital | 1.13 |
| 35 | Chengalpattu Government Hospital | 1.41 |
| 40 | Chengalpattu Government Hospital | 1.38 |
| 45 | Chengalpattu Government Hospital | 1.59 |
| 50 | Chengalpattu Government Hospital | 1.27 |
| 55 | Chengalpattu Government Hospital | 1.06 |
| 60 | Chengalpattu Government Hospital | 1.24 |
| 65 | Chengalpattu Government Hospital | 1.25 |
| 70 | Chengalpattu Government Hospital | 1.06 |

## What if the reply never arrives?

Run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File mobile/test.ps1` on Windows with a JDK and Node installed. Leave port 3000 free. The Android practice transport runs on the desktop JVM.

- A test server returned HTTP 503. The client reported failure.
- The local application accepted a practice report at km 68. The test closed the socket before the client received a reply. The client reported failure even though the server had one incident.
- After restoring replies, a retry returned that incident's original ID. A further retry still left one incident. The mock acknowledgement succeeded.

This tests immediate retries within the server's merge window. It does not demonstrate offline persistence, Android radio recovery or delivery to a dispatcher.

## Interpretation

This exercise checks retries at identical locations and the empty verified directory. It leaves open whether two distinct nearby crashes could be incorrectly merged. Timings exclude phone detection, mobile networks, human response, ambulance travel and clinical care. No emergency service received a message.

Run `node tools/handoff.js` from the project root to repeat both trials in memory. Times vary by computer. Assertions stop the run if any expected outcome fails. The verified-only test assumes the bundled directory has zero verified facilities.

[Android field protocol](../mobile/README.md#test-on-a-real-phone) · [Reviewer checklist](reviewer.md)
