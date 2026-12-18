# Crash-to-Care for Android

Native Java app, Android 8.0 (API 26) and newer, targeting API 35. Test build only. No WebView or third-party runtime libraries. The Android application is separate from the website.

## Android 0.5

Open **Practice** and choose **Play sensor trace**. See the [Simulation Lab protocol](../docs/simulation-lab.md) for cases, cancellation and the mock dashboard.

**Ride** shows monitoring controls, sensor availability, the manual dialler and field reports. **Practice** isolates the simulated countdown from actual dialling controls. **Setup** holds a temporary contact. A possible crash brings the SOS controls to the front within the activity. The app cannot unlock a phone.

For a supervised USB check, unlock the device, enable USB debugging and approve this computer. Check that `adb devices -l` shows exactly the intended device as `device`. Use only the practice controls during the demo. Revoke debugging access when finished.

## Install and try it

Transfer Crash-to-Care.apk to a test phone and open it with the Android package installer, or use `adb install -r Crash-to-Care.apk` with an authorised device. The local test certificate is not a Play Store release certificate. Keep normal device protections enabled.

- **112 and 1033 are real numbers. Do not use them for testing.** These buttons use ACTION_DIAL. No emergency call is placed automatically. A user must confirm in the phone app. Opening the dialler during an alert mutes the sound and keeps SOS visible. Return to review it. The app cannot tell whether a call connected. No CALL_PHONE, SEND_SMS, contact access or default dialler role is requested.
- With ride mode off, tap **Practice**. Test alarm and voice plays a short alarm and an English practice phrase. A missing speech engine, muted alarm channel or device settings may suppress sound.
- The 20-second drill uses a fixed fictional report. Cancel it to test cancellation. Leaving the activity during the countdown cancels the drill. It never uses the real emergency numbers or your location.
- For live monitoring, grant precise location and notifications, enable GPS and tap **Start ride** while the screen is visible. Check the ongoing notification. Use **Stop ride** when finished. A partial wake lock, GPS and motion sampling use battery. Android or manufacturer restrictions can still stop monitoring.
- Under **Setup**, an optional contact is held by the activity and can be lost on rotation or exit. The share button is available for a GPS fix no older than 30 seconds. A conscious user selects the recipient. Coordinates are not sent to the mock hospital server by ride mode.

## Test on a real phone

1. Enable **Record field test** before starting a ride. This replaces the previous local summary. Copy any results you want to keep first.
2. Stay stationary outdoors for two minutes. Lock the phone for the middle minute, then unlock and stop the ride. Check the sample gaps, locked and screen-off counts, GPS fixes and speed availability. A GPS accuracy estimate alone cannot establish actual position error.
3. Copy or delete the summary after stopping. The app saves a checkpoint about every 15 seconds. An interrupted run may leave only a partial report. The report excludes coordinates and contacts and stays on the device unless you share it.
4. For battery testing, repeat for an hour unplugged. Record phone model, Android version, duration, charging status and battery change with your results. Track false alarms separately during ordinary trips as a passenger.

These checks measure monitoring continuity. Crash sensitivity requires independent labelled data. Never stage a crash or call emergency lines to test. For a failed practice upload, use the retry button after restoring the test server connection while the same screen is open.

Save each completed ordinary ride summary as a private UTF-8 text file outside the repository. From the project root run `node tools/rides.js ride1.txt ride2.txt` with your own paths. Keep drills and stationary tests separate. Review every alert with the passenger before calling it a false alarm.

## Show the hospital dashboard with a USB test phone

Use a trusted local computer. Keep the server in a private test environment. Use fabricated reports only.

1. From the project root, run `npm start`. Open http://localhost:3000/dashboard.html on the computer.
2. For an authorised Android test device with USB debugging, run `adb reverse tcp:3000 tcp:3000`. The phone uses 127.0.0.1 through USB. On the standard Android emulator select the emulator checkbox instead, which uses 10.0.2.2.
3. Leave ride mode off, run the practice drill and keep the app visible. The timer sends a simulated km 68 incident after 20 seconds. The app displays the first mock destination or an error. The dashboard can mark the drill received. The local backend merges repeated drills near the same location within five minutes. Use the browser demo reset between runs.
4. Remove the forwarding with `adb reverse --remove tcp:3000` after testing. Stop the server with Ctrl+C. No remote dispatch service is involved.

The cleartext exceptions are limited to the two local development addresses. A production deployment would require authenticated HTTPS and an authorised partner.

## What the detector does

The foreground location service samples the accelerometer at a requested 50 Hz and uses GPS speed. A 4 g peak following at least 15 km/h within five seconds arms the detector. It evaluates stillness after the first second and checks for a stop at four seconds. A missing fresh speed after impact is tolerated. A motion gap over one second discards an incomplete observation. These rules are experimental.

A possible crash starts a 20-second cancellation window, vibration, notification and alarm tones. Tap I'm OK to cancel. On expiry the service attempts to speak an English request for bystander help five times at 12-second intervals. Tap the notification to see the SOS controls. It does not force the lock screen open. If nobody can operate the phone, emergency services may never be notified. Do not rely on this prototype for emergency protection. Never stage a road crash or handle a phone while driving.

## Rebuild and test on Windows

Use JDK 21 with java, javac, jar and keytool on PATH. Set ANDROID_HOME to an Android SDK containing platforms/android-35 and build-tools/35.0.0. From mobile, run `./build.ps1` in PowerShell. Alternatively pass -Platform and -Tools with the respective directories. Output is build/Crash-to-Care.apk. The script generates a local test key outside the project. Rebuilding with a different key cannot update an existing installation signed by another key.

With Node 20+, JDK 21 and port 3000 free, run `./test.ps1` from mobile. The tests run on the desktop JVM and an in-memory instance of the Node server. They do not establish Android runtime, locked-screen reliability or actual crash accuracy. The synthetic pothole-then-stop case demonstrates a known false alarm. Only conduct physical checks in safe stationary conditions.

For more details see [Android dialler roles](https://developer.android.com/develop/connectivity/telecom/dialer-app), [foreground services](https://developer.android.com/develop/background-work/services/fgs/service-types) and [Pixel safety](https://support.google.com/pixelphone/answer/7055029?hl=en-in).
