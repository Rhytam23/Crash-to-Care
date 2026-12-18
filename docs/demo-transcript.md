# Crash-to-Care video transcript

Edited screen captures of a local simulation, with synthetic English narration (Microsoft Zira). All hospital details are illustrative. The demonstration uses the initial unfiltered directory, the unresponsive rider scenario, the comparison at approximate km 64, and a separate diversion at km 68. See README for the local steps.

## Crash-to-Care

A rider falls on a highway outside Chennai. The rider cannot answer. A hospital is nearby, but can it receive the patient?

## 01    Report a possible crash

We built Crash to Care to test that question. This local simulation connects a rider report to a hospital screen. No emergency service is contacted.

## 02    Give the rider time to cancel

Here we simulate an impact. The rider can cancel a false alarm. We shortened the countdown to five seconds for the demo.

## 03    Confirm receipt

The server creates a handover card. The dashboard shows the location, a priority hint, and a proposed first stop. Watch the acknowledgement.

## 04    Measure the response

A click records the delay from the mock notification to receipt. This measures a software interaction, not ambulance response time.

## 05    Compare both legs

Now compare two routes. An earlier first stop can mean a later arrival at the final hospital. The model includes the handover delay.

## 06    Change the scenario

Change the priority, and the transfer disappears in this example. Reviewers can download all twenty eight scenarios to check the calculations.

## 07    Test a diversion

What happens when a hospital stops accepting arrivals? At kilometre sixty eight, both panels start with the same first stop.

## 08    Publish a facility update

A simulated hospital operator selects diversion and submits the update with a facility code. Only the acceptance status affects this routing experiment.

## 09    Inspect the change

The first destination changes, while the original plan stays visible. A report expires after fifteen minutes, excluding the facility until it updates again.

## 10    Validate before deployment

Hospital data and times are illustrative. Our proposed pilot would verify facilities, replay historical journeys, and measure false alarms on real phones before any operational use.
