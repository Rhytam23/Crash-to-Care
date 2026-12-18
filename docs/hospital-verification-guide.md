# Hospital verification guide

Purpose: turn each corridor hospital in `data/hospitals.json` from "placeholder" into "verified", with evidence, so routing can run in verified-only mode (`VERIFIED_ONLY=1`).

Rule: a hospital is marked `"verified": true` only when (a) two independent sources agree on its capability AND (b) one phone call to the hospital confirms 24x7 emergency care. Anything less stays `false`.

## 1. Hospitals to check (start with these 6, add more if the corridor needs them)
| id | name | what we currently assume |
|---|---|---|
| royapettah-gh | Government Royapettah Hospital | definitive |
| rggh | Rajiv Gandhi Government General Hospital | definitive |
| tambaram-gh | Tambaram Government Hospital | stabilisation |
| chengalpattu-gh | Chengalpattu Government Hospital / Medical College Hospital | stabilisation |
| maduranthakam-gh | Maduranthakam government hospital | unknown |
| tindivanam-gh | Tindivanam government hospital (Villupuram district) | unknown |

Also ask each hospital: "Where do you send patients you cannot treat?" The answer shows the real referral chain and may reveal a hospital we missed.

## 2. What to find out, per hospital
Fill one row per hospital (see `hospital-verification-template.csv`).

1. Casualty / emergency open 24 hours, every day? (yes / no / unsure)
2. A doctor present in casualty at night, or only on call?
3. Surgeons available on site at night: general, orthopaedic, neuro? (on site / on call / no)
4. CT scan working 24 hours?
5. Blood bank on site?
6. ICU: any beds, ventilators?
7. Operation theatre usable at night for emergencies?
8. Official trauma level or TAEI (Tamil Nadu Accident and Emergency Care Initiative) designation, if they know it.
9. Where they send patients they cannot treat, and how long that usually takes.
10. Exact location of the casualty entrance (so the map pin is right). Take a GPS pin on the day if you can visit.
11. Name and role of the person who answered, the date, the time.

## 3. Mapping answers to our tiers
- definitive (we treat as Level I or II): 24x7 casualty AND surgeons (general plus orthopaedic or neuro) available at night AND CT 24x7 AND ICU with ventilators AND OT usable at night.
- stabilisation (Level III): 24x7 casualty with a doctor, can give first care and resuscitate, but lacks surgeons at night, or CT, or ICU. Sends serious cases onward.
- unknown: any answer is missing, "unsure", or the two sources disagree. Never promote on a guess.
- If casualty is NOT open 24x7, set `"emergency24x7": false`. Routing already skips these hospitals.

## 4. Two sources
Count a source only if it is independent and dated. Good: an official government page or order, the hospital's own notice, a news report with a date and a named official, the hospital's own staff on a call. Weak: undated articles, business directories, social media, Wikipedia. Wikipedia can point you to a source but does not count as one by itself.
A phone call counts as one source. You need one more written source next to it.
Save links (or a photo of a notice) in the `sources` list for that hospital.

## 5. Before you call
- Call during the day on a weekday, to the hospital's administration or superintendent office, not the casualty line. Casualty staff are busy with patients.
- Never describe a fake emergency. Never ask for a real patient's details.
- Say who you are: a student team at IITM working on a road-safety project. Do not say you represent the government or the hospital.
- Ask permission before noting down names. Do not record the call unless they agree.
- Write down what they said, not what you expected.

## 6. Call script (English; switch to Tamil as needed)
"Good morning. I am [name], a student at IITM. My team is building a road-safety project for the Chennai to Tindivanam highway. We would like to confirm what emergency care your hospital provides, so that our prototype does not give wrong information. May I ask a few short questions? It will take about five minutes."

Then ask questions 1 to 9 from section 2, in that order. Close with:
"Thank you. May I note your name and role, and is there an official notice or webpage we can cite? We will not share your name outside the team without asking."

If they cannot answer: "Who in the hospital would know?" Ask for the best time to call again. Do not push.

## 7. Email to the state programme (send from your IITM address, after a teammate has read it)
Subject: Request for list of designated trauma care centres on the Chennai to Tindivanam highway

"Respectfully, we are students at IITM building a road-safety prototype for the IITM road-safety hackathon. Could you share, or point us to, the published list of centres designated under the Tamil Nadu Accident and Emergency Care Initiative (TAEI), with their levels, along the GST Road between Chennai and Tindivanam? We will use it only to check that our prototype does not route patients to a hospital that cannot treat them, and we will cite the source. Thank you. [name, programme, IITM email]"

Possible recipients: the TAEI cell or Directorate of Medical and Rural Health Services, the state health department, the 108 ambulance service control room. Check each organisation's own website for the right address; do not use an address from a directory.

## 8. Recording the result
1. Fill the CSV row.
2. Open `data/hospitals.json`. For each verified hospital set `"tier"`, `"emergency24x7"`, `"verified": true`, add the links to `"sources"`, and note the call (date, role of the person, not their name) in `"note"`.
3. Fix `lat` and `lon` if you got the casualty entrance pin.
4. Restart the server with `VERIFIED_ONLY=1`. The demo then uses only verified hospitals. Run `npm test` to confirm nothing broke.
5. Keep un-checked hospitals at `"verified": false`.

## 9. What you may say on slides
- After verification: "Routing uses N hospitals verified by two sources and a phone call on [date]."
- Before verification: "Hospital data is placeholder; the app can run on verified hospitals only."
- Do not quote minutes-saved figures from placeholder data.
