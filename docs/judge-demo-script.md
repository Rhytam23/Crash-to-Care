# Judge demo script (about 2 minutes)

Everything shown runs from this repository with `npm start`. Everything is a prototype: notifications are mocks and hospital data is placeholder. Say so on camera.

Before recording: run `npm start`, open http://localhost:3000, use a clean browser window, and tick nothing in "Show placeholder minutes" unless you will say they are assumptions.

| Time | Show | Say |
| --- | --- | --- |
| 0:00 | Home page | "After a crash, two delays kill: nobody knows it happened, and nobody knows which hospital can treat it. This is a prototype for the Chennai to Tindivanam corridor." |
| 0:15 | Simulation Lab, press "Play trace" on a collision, then on a pothole | "The detector needs a hard impact after real speed, then stillness. Same code runs in the browser and on Android, and they match on 10,000 generated clips." Show the reasons and evidence score. |
| 0:40 | Lab "Run 10,000 clips" | "On generated clips it finds 59 percent of collisions and flags 10.7 percent of ordinary clips. These are synthetic, from our own generator. We have no real crash data yet." |
| 1:00 | Rider page, "Simulate crash" | "The rider gets 20 seconds and a big cancel button. The screen shows why it fired, GPS, network and delivery state." Let the timer run. |
| 1:20 | Emergency screen status list | "The report reached the server. The destination is chosen by capability, not only distance. Hospital data here is a placeholder." |
| 1:35 | Dashboard | "The receiving team sees a handover card and the time from impact to server." Press "Mark received". |
| 1:50 | README limitations | "Honest limits: browser apps cannot place calls on their own, no real-road validation, no clinician review. Next step is field data." |

Do not show or say: real hospital capability claims, outcome claims, "112 integration", or any minute figure as fact.

If something fails on camera, say it failed and show the log. Rules require honest results.
