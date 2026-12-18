# Simulation Lab

Run `npm start` from the project root, then open [the local lab](http://localhost:3000/lab.html). The lab never calls emergency services, uses location, or sends alerts. A separate Android practice run can send a fixed simulated report to a local computer.

For a stand-alone copy, run `node tools/build-lab.js` and open `dist/Simulation-Lab.html` in Chrome. No server is required for the charts or the batch.

## Reproduce the experiment

1. Select **Motorcycle collision** and play the nine-second example. The assumed event occurs at 3 s. The alert occurs at 7 s. The four-second difference is a confirmation window, not emergency response time.
2. Compare **Highway cruising** with **Pothole then stop**. The latter deliberately resembles a collision and can trigger a false alarm.
3. Run 10,000 clips. Click a scenario with errors to load its first error and press Play. Export its trace. The Android desktop tool accepts this CSV directly. Labels are for reference and never enter the detector.
4. With JDK 21, Node 20+ and port 3000 free, run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File mobile/test.ps1`. This runs the real Android Detector.java and checks each of the 10,000 decisions against the browser simulation. The web rider's separate browser detector is not being measured.
5. Replay an exported file with `java -cp mobile/build/tests in.crashtocare.ride.TraceReplay example.csv`. The offsets start at zero. Save the results CSV for per-trial parameters, decisions and assigned labels.

## Synthetic benchmark v1

| Assigned class | Alert | No alert |
| --- | ---: | ---: |
| Collision | 2,379 | 1,621 |
| Ordinary | 641 | 5,359 |

Sensitivity 59.48%, precision 78.77%, accuracy 77.38% and false positive rate 10.68% per synthetic negative clip. 591 false positives occurred in pothole-then-stop clips and 50 in continuing pothole clips. These values say nothing about rates per hour on actual roads.

Each trial uses xorshift32 with seed 20271209 plus the zero-based trial ID. Scenario index is the ID modulo 10. Each scenario receives 1,000 traces. Each trace has 451 samples at 20 ms intervals, from 0 through 9 s. Speed fixes arrive each second unless the randomized loss switch cuts them off at 3 s (one in ten probability). The speed line shows the generated trajectory even during missing fixes. The exported speed column only contains fixes delivered to the detector.

Initial speed is 10–100 km/h except a stationary phone drop. The impulse is a single sample at 3 s. Randomized collisions and potholes use 2.50–12.00 g, braking uses 1.00–2.30 g, speed breakers use 1.30–3.40 g and cruising uses 1.10 g. After the event, motion varies around 1 g with a random uniform noise amplitude up to 0.59 g when stopped or 0.69 g otherwise. The fixed interactive examples are separate from these randomized trials.

The four collision names describe demonstration contexts. They share one motion model. Pothole then stop deliberately uses the same input distribution with an opposite label. The detector cannot infer the cause from indistinguishable signals. Results reflect the chosen ranges and class balance. They do not validate impact physics, device placement, crash severity, or clinical effectiveness. No independent crash records were used. Do not tune and evaluate on the same synthetic trials.

## Phone demonstration

On Android 0.5, open **Practice** with monitoring stopped. Select a scenario, tap **Play sensor trace** and keep the app visible. A detection starts a real 20-second cancellation timer. Choose Cancel to stop playback or prevent the report. Normal clips finish without an upload. The outage scenario suppresses the first send and offers an explicit retry. It does not change network settings.

For a complete drill, start the local Node server, open [Alerts](http://localhost:3000/dashboard.html) and use `adb reverse tcp:3000 tcp:3000` with an authorized phone. The default report uses a fictional event at km 68. Mark the practice alert received on the computer. Recent reports at that location can merge. Remove the forwarding rule with `adb reverse --remove tcp:3000` after testing. The original **Run 20-second drill** skips sensor playback.
