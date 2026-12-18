'use strict';
(function (root) {
  const get = id => document.getElementById(id);
  let audio, timer, sounding = false, lastFix;
  function enableSound() {
    try {
      audio ??= new (root.AudioContext || root.webkitAudioContext)();
      audio.resume().catch(() => {});
    } catch { /* The visual prompt works without audio support. */ }
  }
  function beep() {
    try {
      if (audio?.state !== 'running') return;
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.frequency.value = 790;
      volume.gain.value = 0.08;
      tone.connect(volume).connect(audio.destination);
      tone.start();
      tone.stop(audio.currentTime + 0.25);
    } catch { /* Optional output. */ }
  }
  function silence() {
    clearInterval(timer);
    if (!sounding) return;
    sounding = false;
    try { navigator.vibrate?.(0); root.speechSynthesis?.cancel(); } catch {}
  }
  function showLocation(fix) {
    lastFix = fix;
    const age = Date.now() - fix?.at;
    const valid = Number.isFinite(fix?.lat) && Number.isFinite(fix?.lon) && age >= 0 && age <= 30000;
    get('sos-location').textContent = valid
      ? 'GPS at ' + new Date(fix.at).toLocaleTimeString() + ' · ' + fix.lat.toFixed(5) + ', ' + fix.lon.toFixed(5) + ' (±' + fix.accuracyM + ' m)'
      : 'No recent GPS fix. Tell the operator your location or a nearby landmark.';
    get('share-location').classList.toggle('hidden', !valid || !(navigator.share || navigator.clipboard?.writeText));
    return valid;
  }
  function open({practice=false, counting=false, fix=null, manual=false} = {}) {
    silence();
    const dialog = get('overlay');
    get('sos-clock').classList.toggle('hidden', !counting);
    get('close-sos').classList.toggle('hidden', counting);
    get('sos-actions').classList.toggle('hidden', practice);
    get('ov-title').textContent = practice ? 'Practice only' : manual ? 'Emergency help' : counting ? 'Possible crash' : 'Help needed';
    get('sos-state').textContent = practice
      ? counting ? 'Demo report countdown. No real calls.' : 'Practice ended. No emergency services contacted.'
      : counting ? 'Cancel if safe. When the timer ends the phone will try to ask bystanders for help. No automatic call.'
      : 'No automatic call has been placed. Tap a number and confirm the call on your phone.';
    const number = get('trusted').value.replace(/[ -]/g,'').replace(/^\+91/,'');
    const link = get('trusted-call');
    link.removeAttribute('href');
    if (!practice && /^[6-9]\d{9}$/.test(number)) link.href = 'tel:+91' + number;
    link.classList.toggle('hidden', !link.hasAttribute('href'));
    showLocation(practice ? null : fix);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    get(counting ? 'ok-btn' : 'ov-title').focus();
    if (practice || manual) return;
    sounding = true;
    if (counting) { beep(); timer = setInterval(beep, 2000); }
    else {
      const ask = () => {
        beep();
        try {
          if (root.speechSynthesis && !root.speechSynthesis.speaking) {
            const speech = new root.SpeechSynthesisUtterance('Possible crash. Please help. Call one one two. No automatic call was made.');
            speech.lang = 'en-IN';
            root.speechSynthesis.speak(speech);
          }
        } catch {}
      };
      ask();
      let repeats = 0;
      timer = setInterval(() => { if (++repeats >= 5) clearInterval(timer); else ask(); }, 12000);
    }
    try { navigator.vibrate?.([400,180,400]); } catch {}
  }
  function close() { silence(); get('overlay').close(); }
  get('sound-test').onclick = () => {
    enableSound();
    beep();
    const note = get('sound-note');
    note.textContent = 'If you hear no sound, check volume and browser permissions. Do not rely on this alarm.';
    try {
      const sample = new root.SpeechSynthesisUtterance('Practice only. This is a test of the crash alarm.');
      sample.lang = 'en-IN';
      root.speechSynthesis.speak(sample);
    } catch { note.textContent = 'Speech unavailable on this device.'; }
  };
  get('close-sos').onclick = close;
  get('overlay').oncancel = event => {
    if (!get('sos-clock').classList.contains('hidden')) event.preventDefault();
    else silence();
  };
  get('sos-actions').addEventListener('click', e => { if (e.target.closest('a')) silence(); });
  get('share-location').onclick = async () => {
    if (!showLocation(lastFix)) return;
    const text = get('sos-location').textContent + ' https://maps.google.com/?q=' + lastFix.lat + ',' + lastFix.lon;
    try {
      if (navigator.share) await navigator.share({text});
      else { await navigator.clipboard.writeText(text); get('sos-location').textContent += ' · Copied'; }
    } catch (err) {
      if (err.name !== 'AbortError') get('sos-location').textContent += ' · Share unavailable';
    }
  };
  root.CTC = root.CTC || {};
  root.CTC.sos = { open, close, enableSound, showLocation };
})(window);
