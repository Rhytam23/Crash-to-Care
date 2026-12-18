# Handoff: what only a human can do

The code and generated evidence are in the repository. These items need a person, a phone, a hospital or an account. Deadline: Sunday 20 December 2026.

## Before submitting (required)

1. Register the team on Unstop (free) and submit the idea fields.
2. Submission is through Google Drive, not GitHub. Make a ZIP of the repository (source only; there is no node_modules, and dist/ and .git are not needed), upload it to Drive, share the folder as view and download, and test every link in a private window. The idea file is docs/idea-submission.md (HTML copy: open docs/idea-submission.html in a browser and print to PDF, or paste into a Google Doc).
3. Build the pitch deck, 10 slides or fewer. Use only numbers from VALIDATION.md and label them synthetic. Do not put routing minutes or hospital capability claims on slides.
4. Record the 2 minute demo video (worth 10 marks) following docs/judge-demo-script.md. Everything shown must run from the repo. Then add the link to README.md.
5. Check the 21.6 to 36.3 deaths per 100 accidents figure against the original MoRTH source before quoting it as your own evidence.
6. Add real team names and roles to the README if you want a team section.

## Evidence that raises the score (do what time allows)

| Task | Why it matters | Where it goes |
| --- | --- | --- |
| Moving-phone sensor logs: normal ride, potholes, hard braking, speed breakers (Samsung phone, tag each with the label control) | The only real data for false alarms. Replay with `node tools/replay.js` | Save CSVs under `docs/field/`, report counts in VALIDATION.md, good or bad |
| Staged drop onto a cushion or crash pad in bench mode | Shows the trigger fires on a real impact. Dummy or cushion only, nobody rides into anything | VALIDATION.md |
| Call 3 to 5 hospitals on the corridor to confirm trauma, CT and blood bank capability | Replaces placeholder data. Use docs/hospital-verification-guide.md and the CSV template | data/hospitals.json, mark `verified` only for confirmed entries |
| Short talks with one clinician or ambulance operator | Feedback on the handover card and routing logic | VALIDATION.md and the pitch |
| 5 user tests of the cancel button and emergency screen | Usability evidence | VALIDATION.md |

## Before and after any deploy

The assistant did not deploy. If you deploy, then check by hand:

- The root URL loads the home page (not a 404 or 500).
- `/app.html`, `/dashboard.html`, `/lab.html` load and show no console errors.
- `/api/hospitals` returns JSON.
- Vercel Deployment Protection is off if organisers must open it anonymously, or give them the repository only.
- Hosted alerts live in function memory, so use the local server for the recorded demo.

## Known risks

- Detector sensitivity on the synthetic benchmark is 59.48%. Do not describe it as crash detection accuracy.
- The false-alarm figures per hour are assumption-driven.
- Hospital routing output is placeholder.
- Android parity covers the v2 default only, not the optional strict mode.
- Uncommitted changes: this pass is not committed. Review `git status`, then commit when satisfied.
- `docs/handoff.md` is another agent's duplicate-incident report. It is separate from this file.
