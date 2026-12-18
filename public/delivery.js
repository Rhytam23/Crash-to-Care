'use strict';
// Alert delivery with retry. Used by the browser rider; also run by the tests.
// Every packet gets a reportId once, so a retry after a lost reply is recognised
// by the server as the same report instead of a second incident.
// Retries only network errors, timeouts, 429 and 5xx. Never retries 4xx (the
// report itself was refused). Delivery is to THIS prototype's server only; it is
// not an emergency-service integration.
(function (root) {
  function newId() {
    const c = root.crypto;
    if (c && typeof c.randomUUID === 'function') return c.randomUUID();
    let s = '';
    for (let i = 0; i < 24; i++) s += Math.floor(Math.random() * 16).toString(16);
    return s;
  }

  /**
   * @param packet  the alert body (reportId is added if missing)
   * @param opts    { url, fetchFn, attempts=4, baseDelayMs=1000, timeoutMs=8000, sleep, now, onState }
   * @returns { state: 'delivered'|'refused'|'failed', attempts, body, status, elapsedMs }
   *   states passed to onState: sending, retrying (with attempt and waitMs), delivered, refused, failed
   */
  async function deliver(packet, opts = {}) {
    const o = Object.assign({ url: '/api/alert', attempts: 4, baseDelayMs: 1000, timeoutMs: 8000 }, opts);
    const fetchFn = o.fetchFn || root.fetch.bind(root);
    const sleep = o.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
    const now = o.now || Date.now;
    const say = o.onState || (() => {});
    packet.reportId = packet.reportId || newId();
    packet.timing = packet.timing || {};
    const started = now();
    let last = { status: 0, body: null };
    for (let attempt = 1; attempt <= o.attempts; attempt++) {
      say({ state: 'sending', attempt });
      packet.timing.sentAt = now();
      let retryable = true;
      try {
        const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ctl ? setTimeout(() => ctl.abort(), o.timeoutMs) : null;
        let res;
        try {
          res = await fetchFn(o.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(packet), signal: ctl && ctl.signal });
        } finally { if (timer) clearTimeout(timer); }
        const body = await res.json().catch(() => ({}));
        last = { status: res.status, body };
        if (res.ok) {
          say({ state: 'delivered', attempt });
          return { state: 'delivered', attempts: attempt, body, status: res.status, elapsedMs: now() - started };
        }
        retryable = res.status === 429 || res.status >= 500;
      } catch (e) {
        last = { status: 0, body: null };
      }
      if (!retryable) { say({ state: 'refused', attempt }); return { state: 'refused', attempts: attempt, body: last.body, status: last.status, elapsedMs: now() - started }; }
      if (attempt < o.attempts) {
        const waitMs = o.baseDelayMs * 2 ** (attempt - 1);
        say({ state: 'retrying', attempt, waitMs });
        await sleep(waitMs);
      }
    }
    say({ state: 'failed', attempt: o.attempts });
    return { state: 'failed', attempts: o.attempts, body: last.body, status: last.status, elapsedMs: now() - started };
  }

  root.CTC = root.CTC || {};
  root.CTC.deliver = deliver;
  if (typeof module === 'object' && module.exports) module.exports = { deliver };
})(typeof window !== 'undefined' ? window : globalThis);
