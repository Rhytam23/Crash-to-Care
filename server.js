'use strict';
// Crash-to-Care prototype server. No dependencies. Run: node server.js
// The 112 and hospital notifications are MOCKS: they are recorded and shown
// on the dashboard but nothing is sent to any real emergency service.

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const { validateAlert } = require('./lib/packet');
const { buildCard } = require('./lib/card');
const { buildCap } = require('./lib/cap');
const { decode } = require('./lib/sms');
const { haversineKm } = require('./lib/geo');
const corridor = require('./lib/corridor');
const { compare } = require('./lib/comparison');

const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_BODY = 20000;
const RATE_LIMIT_PER_MIN = 60;
const MERGE_KM = 0.15;
const MERGE_MS = 5 * 60 * 1000;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

/**
 * Delays in ms from the phone's own timestamps to the server clock. Phone and
 * server clocks can differ, so a negative value means clock skew, not time travel.
 */
function latencyOf(timing, receivedAt) {
  const d = (from) => (Number.isFinite(from) ? receivedAt - from : null);
  const cancelWindowMs = Number.isFinite(timing.cancelWindowEndedAt) && Number.isFinite(timing.impactAt) ? timing.cancelWindowEndedAt - timing.impactAt : null;
  const out = { impactToServerMs: d(timing.impactAt), sentToServerMs: d(timing.sentAt), cancelWindowMs };
  out.clockSkewSuspected = [out.impactToServerMs, out.sentToServerMs].some((x) => x !== null && x < -2000);
  return out;
}

function createApp({ now = Date.now, eventsFile = null, hospitals, verifiedOnly = process.env.VERIFIED_ONLY === '1', rateLimitPerMin = RATE_LIMIT_PER_MIN } = {}) {
  const allHospitals = hospitals || require('./data/hospitals.json').hospitals;
  // In verified-only mode routing ignores any hospital not marked verified. Use this once the list is checked.
  const hospitalList = verifiedOnly ? allHospitals.filter((h) => h.verified === true) : allHospitals;
  const board = require('./lib/readiness').readiness(hospitalList, now);
  const events = [];
  const clients = new Set();
  const hits = new Map();

  if (eventsFile && fs.existsSync(eventsFile)) {
    try {
      events.push(...JSON.parse(fs.readFileSync(eventsFile, 'utf8')));
    } catch {
      /* start empty if the file is unreadable */
    }
  }

  const persist = () => {
    if (!eventsFile) return;
    try {
      fs.writeFileSync(eventsFile, JSON.stringify(events.slice(-500)));
    } catch (e) {
      console.error('Could not save events:', e.message);
    }
  };
  const broadcast = (type, payload) => {
    const msg = `data: ${JSON.stringify({ type, payload })}\n\n`;
    for (const c of clients) c.write(msg);
  };

  const send = (res, code, obj) => {
    res.writeHead(code, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(code === 413 ? { Connection: 'close' } : {}),
    });
    res.end(JSON.stringify(obj));
  };

  const limited = (req) => {
    const ip = req.socket.remoteAddress || 'unknown';
    const minute = Math.floor(Date.now() / 60000);
    const rec = hits.get(ip);
    if (!rec || rec.minute !== minute) {
      hits.set(ip, { minute, count: 1 });
      return false;
    }
    rec.count += 1;
    return rec.count > rateLimitPerMin;
  };

  const readJson = (req) =>
    new Promise((resolve, reject) => {
      let size = 0;
      let tooBig = false;
      const chunks = [];
      req.on('data', (c) => {
        if (tooBig) return; // drain the rest so the 413 can be delivered
        size += c.length;
        if (size > MAX_BODY) {
          tooBig = true;
          reject(Object.assign(new Error('Body too large'), { status: 413 }));
          return;
        }
        chunks.push(c);
      });
      req.on('end', () => {
        if (tooBig) return;
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
        } catch {
          reject(Object.assign(new Error('Invalid JSON'), { status: 400 }));
        }
      });
      req.on('error', reject);
    });

  function processAlert(input) {
    const v = validateAlert(input);
    if (!v.ok) return { status: 400, body: { error: v.error } };

    const receivedAt = Date.now();
    const packet = v.packet;

    // A retry of the same report (same client-made reportId) returns the original incident.
    if (packet.reportId) {
      const same = events.find((e) => e.packet.reportId === packet.reportId ||
        (e.additionalReports || []).some((a) => a.reportId === packet.reportId));
      if (same) return { status: 200, body: { id: same.id, merged: true, duplicate: true, card: same.card, latency: same.latency } };
    }

    // Merge duplicate reports of the same crash (e.g. rider plus bystander).
    const dup = events.find(
      (e) =>
        !e.mergedInto &&
        !!e.packet.simulated === packet.simulated &&
        receivedAt - e.receivedAt < MERGE_MS &&
        haversineKm(e.packet.location, packet.location) < MERGE_KM
    );
    if (dup) {
      dup.additionalReports = dup.additionalReports || [];
      dup.additionalReports.push({ source: packet.source, receivedAt, ...(packet.reportId ? { reportId: packet.reportId } : {}) });
      persist();
      broadcast('event', dup);
      return { status: 200, body: { id: dup.id, merged: true, card: dup.card, latency: latencyOf(packet.timing, receivedAt) } };
    }

    const card = buildCard(packet, packet.simulated ? board.available() : hospitalList);
    const notifiedAt = Date.now();
    const event = {
      id: crypto.randomUUID(),
      receivedAt,
      notifiedAt,
      serverProcessingMs: notifiedAt - receivedAt,
      latency: latencyOf(packet.timing, receivedAt),
      packet,
      card,
      // MOCK notifications: recorded only.
      notifications: {
        dispatch112: { mock: true, at: notifiedAt },
        hospital: card.routing ? { mock: true, hospital: card.routing.chosen.name, at: notifiedAt } : null,
        contacts: { mock: true, at: notifiedAt },
      },
      ack: null,
      additionalReports: [],
    };
    events.push(event);
    persist();
    broadcast('event', event);
    return { status: 201, body: { id: event.id, merged: false, card, receivedAt, notifiedAt, latency: event.latency } };
  }

  async function handleApi(req, res, url) {
    const { pathname } = url;

    if (req.method === 'GET' && pathname === '/api/readiness') {
      const view = board.preview(Number(url.searchParams.get('km')), url.searchParams.get('level'));
      return view ? send(res, 200, view) : send(res, 400, { error: 'Invalid scenario' });
    }
    if (req.method === 'GET' && pathname === '/api/hospitals') {
      return send(res, 200, {
        hospitals: allHospitals,
        verifiedOnly,
        corridor: {
          name: corridor.name,
          totalKm: corridor.totalKm,
          waypoints: corridor.waypoints.map((w) => ({ name: w.name, km: w.km, lat: w.lat, lon: w.lon })),
        },
      });
    }
    if (req.method === 'GET' && pathname === '/api/config') {
      return send(res, 200, { verifiedOnly, hospitalsTotal: allHospitals.length, hospitalsUsedForRouting: hospitalList.length });
    }
    const capMatch = pathname.match(/^\/api\/events\/([0-9a-f-]{36})\/cap$/);
    if (req.method === 'GET' && capMatch) {
      const ev = events.find((e) => e.id === capMatch[1]);
      if (!ev) return send(res, 404, { error: 'No such event.' });
      res.writeHead(200, { 'Content-Type': 'application/cap+xml; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(buildCap(ev));
    }
    if (req.method === 'GET' && pathname === '/api/comparison') {
      return send(res, 200, compare(hospitalList));
    }
    if (req.method === 'GET' && pathname === '/api/events') {
      return send(res, 200, { events: events.slice(-100).reverse() });
    }
    if (req.method === 'GET' && pathname === '/api/stream') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive',
      });
      res.write(': connected\n\n');
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return undefined;
    }

    if (req.method === 'POST') {
      if (limited(req)) return send(res, 429, { error: 'Too many requests' });

      if (pathname === '/api/readiness') {
        const status = board.update(await readJson(req), req.headers['x-facility-key']);
        const errors = { 400: 'Check the facility fields.', 403: 'Check the facility code.', 409: 'A newer update exists. Reload before editing.' };
        if (status !== 200) return send(res, status, { error: errors[status] });
        broadcast('readiness', {});
        return send(res, 200, { ok: true });
      }
      if (pathname === '/api/alert') {
        const out = processAlert(await readJson(req));
        return send(res, out.status, out.body);
      }
      if (pathname === '/api/sms') {
        const body = await readJson(req);
        const decoded = decode(body.text);
        if (!decoded) return send(res, 400, { error: 'Unrecognised code' });
        const out = processAlert(decoded);
        return send(res, out.status, out.body);
      }
      if (pathname === '/api/demo/reset') {
        // Removes only simulated events, so real reports are never wiped by the demo.
        for (let i = events.length - 1; i >= 0; i--) if (events[i].packet.simulated) events.splice(i, 1);
        persist();
        broadcast('reset', {});
        return send(res, 200, { ok: true, remaining: events.length });
      }
      if (pathname === '/api/falsealarm') {
        const body = await readJson(req);
        broadcast('falsealarm', { at: Date.now(), reason: String(body.reason || '').slice(0, 80) });
        return send(res, 200, { ok: true });
      }
      const ackMatch = pathname.match(/^\/api\/events\/([0-9a-f-]{36})\/ack$/);
      if (ackMatch) {
        const ev = events.find((e) => e.id === ackMatch[1]);
        if (!ev) return send(res, 404, { error: 'Not found' });
        if (!ev.notifications?.hospital) return send(res, 409, { error: 'No hospital was notified' });
        if (!ev.ack) {
          const at = Date.now();
          ev.ack = { at, secondsAfterNotified: Math.round((at - ev.notifiedAt) / 1000) };
          persist();
          broadcast('event', ev);
        }
        return send(res, 200, { ok: true, ack: ev.ack });
      }
    }
    return send(res, 404, { error: 'Not found' });
  }

  function serveStatic(req, res, url) {
    if (req.method !== 'GET') {
      res.writeHead(405);
      return res.end();
    }
    const rel = url.pathname === '/' ? '/index.html' : url.pathname;
    const file = path.normalize(path.join(PUBLIC_DIR, rel));
    if (!file.startsWith(PUBLIC_DIR + path.sep)) {
      res.writeHead(403);
      return res.end();
    }
    fs.readFile(file, (err, buf) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        return res.end('Not found');
      }
      res.writeHead(200, {
        'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy':
          "default-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'",
        'Cache-Control': 'no-cache',
      });
      res.end(buf);
    });
  }

  async function handleRequest(req, res) {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname.startsWith('/api/')) await handleApi(req, res, url);
      else serveStatic(req, res, url);
    } catch (e) {
      if (!res.headersSent) send(res, e.status || 500, { error: e.status ? e.message : 'Server error' });
      if (!e.status) console.error(e);
    }
  }

  return { server: http.createServer(handleRequest), handleRequest, events, facilityKeys: board.keys };
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const eventsFile = path.join(__dirname, 'data', 'events.json');
  const { server, facilityKeys } = createApp({ eventsFile });
  console.log('Local simulation only. Facility codes rotate at restart.');
  for (const [id, code] of facilityKeys) console.log(id, code);
  server.listen(port, () => console.log(`Crash-to-Care prototype on http://localhost:${port}`));
}

module.exports = { createApp };
