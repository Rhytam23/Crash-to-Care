'use strict';
// Presentation only: mirrors the ride and sensor state into the status dots and the ride title.
(function () {
  const $ = (s) => document.querySelector(s);
  const OFF = /not started|: off|not available|problem|denied|unavailable/i;
  function sync() {
    $('#dot-gps').classList.toggle('on', !OFF.test($('#gps-status').textContent));
    $('#dot-sensor').classList.toggle('on', !OFF.test($('#sensor-status').textContent));
    const on = /is on/i.test($('#ride-status').textContent);
    $('#ride-title').textContent = on ? 'Ride mode: on' : 'Ride mode: off';
    $('#ride-btn').classList.toggle('stop', on);
  }
  const opts = { childList: true, characterData: true, subtree: true };
  ['#gps-status', '#sensor-status', '#ride-status'].forEach((s) => new MutationObserver(sync).observe($(s), opts));
  sync();
})();
