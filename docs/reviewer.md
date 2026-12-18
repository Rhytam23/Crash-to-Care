# Reviewer checklist

Use the local prototype in a private test environment. Use only artificial reports.

| Check | Expected result |
| --- | --- |
| High priority at 14 sample points | 13 transfer plans, 1 direct plan on the bundled data |
| Medium priority | 14 single-stop plans |
| Open demo and app at the same location | Simulations remain separate from regular reports |
| No verified hospitals | No route or hospital acknowledgement |
| Switch form language | Answers stay selected |
| Disconnect after opening app, report a marker | Retry and discard are available, with no fabricated GPS code |

## Pilot design

Request a district ambulance partner and independent hospital reviewers. Verify hospital capabilities and hours, document refusals and missing data, and review thresholds with a clinician. Compare de-identified historical journeys with the model without changing operational dispatch. Measure time to first and final destinations separately, including handover. Report both adverse and favourable differences.

Replay labelled traces with node tools/replay.js log.csv --sweep. Use separate tuning and evaluation traces. Record device, sample rate, placement, conditions, duration and missed staged events. Report false alarms per hour and missing GPS intervals. No live crash tests. Field accuracy is unknown.
