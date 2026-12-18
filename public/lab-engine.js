'use strict';
// Deterministic twin of mobile/src/Simulation.java. The parity test checks each verdict.
// The detector itself lives in detector-core.js (shared with the browser rider).
const Core = (() => {
  if (globalThis.CTC && globalThis.CTC.Detector) return globalThis.CTC.Detector;
  if (typeof require === 'function') return require('./detector-core.js').Detector;
  importScripts('detector-core.js');
  return globalThis.CTC.Detector;
})();
const DEFAULT_VERSION = 'v2';
const names = ['Motorcycle collision','Car collision','Collision / no response','Collision / network outage',
  'Highway cruising','Speed breaker','Pothole','Sudden braking','Phone drop','Pothole then stop'];

function simulate(kind, trial = -1, trace = false, seedBase = 20271209, version = DEFAULT_VERSION) {
  let seed = seedBase + trial;
  const pick = n => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 1) % n;
  };
  const demo = trial < 0, crash = kind < 4;
  const speed = kind === 8 ? 0 : demo ? 60 : 10 + pick(91);
  let peak = demo ? 8 : (250 + pick(951))/100;
  if (kind === 4) peak = 1.1;
  if (kind === 5) peak = demo ? 2.2 : (130+pick(211))/100;
  if (kind === 7) peak = demo ? 1.6 : (100+pick(131))/100;
  const stopped = crash || kind >= 7;
  const lostGps = !demo && pick(10) === 0;
  const vibration = demo ? (stopped ? .03 : .18) : (stopped ? pick(60) : 10+pick(60))/100;
  const samples = [];
  const det = new Core(typeof version === 'string' ? { version } : version);
  let alert = -1, decision = null;
  for (let t = 0; t <= 9000; t += 20) {
    const after = stopped ? 0 : kind === 5 ? speed*.45 : speed;
    const kmh = speed + (after-speed)*Math.min(1, Math.max(0,(t-2600)/800));
    const fix = t%1000 === 0 && !(lostGps && t>=3000);
    if (fix) det.speed(t, kmh);
    const noise = (pick(2001)-1000)/1000;
    const g = t === 3000 ? peak : 1+noise*(t < 3000 ? .08 : vibration);
    if (trace) samples.push({t,g,kmh,fix});
    if (alert >= 0) continue;
    const d = det.sample(t, g);
    if (d) {
      decision = d;
      if (d.alert) alert = t;
    }
  }
  return {trial,kind,crash,alert,speed,peak,vibration,lostGps,decision,samples};
}

function batch(seedBase = 20271209, n = 10000, version = DEFAULT_VERSION) {
  const counts = {tp:0,fn:0,fp:0,tn:0};
  const rows = [];
  for (let i=0;i<n;i++) {
    const {samples,...r} = simulate(i%10,i,false,seedBase,version);
    const outcome = r.crash ? (r.alert>=0?'tp':'fn') : (r.alert>=0?'fp':'tn');
    counts[outcome]++;
    rows.push({...r,outcome});
  }
  return {counts,rows};
}
if (typeof module !== 'undefined') module.exports = {names, simulate, batch};
else if (typeof document === 'undefined') self.onmessage = () => self.postMessage(batch());
