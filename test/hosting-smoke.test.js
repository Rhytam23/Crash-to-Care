'use strict';
// Production-build smoke test. Builds dist/ exactly as Vercel does (buildCommand
// in vercel.json), then serves it through a small emulator of Vercel's routing:
//   1. a file in the output directory wins,
//   2. otherwise the first matching rewrite applies,
//   3. otherwise 404 (Vercel's NOT_FOUND), never a crash.
// It cannot prove how Vercel itself behaves; it catches the faults that caused
// the earlier failures (bad export, missing build output, broken asset links).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { once } = require('node:events');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const config = require('../vercel.json');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };

test.before(() => { execFileSync(process.execPath, [path.join(root, 'tools/build-site.js')], { cwd: root }); });

function emulator() {
  const handler = require('../api/index.js');
  const out = path.join(root, config.outputDirectory);
  const rewrites = config.rewrites.map((r) => ({
    re: new RegExp('^' + r.source.replace(/:(\w+)\(([^)]+)\)/g, '(?<$1>$2)') + '$'),
    destination: r.destination,
  }));
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const rel = url.pathname === '/' ? '/index.html' : url.pathname;
    const file = path.join(out, path.normalize(rel));
    if (file.startsWith(out) && fs.existsSync(file) && fs.statSync(file).isFile()) {
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
      return res.end(fs.readFileSync(file));
    }
    for (const r of rewrites) {
      const m = r.re.exec(url.pathname);
      if (!m) continue;
      let dest = r.destination;
      for (const [k, v] of Object.entries(m.groups || {})) dest = dest.replace(':' + k, encodeURIComponent(v));
      const d = new URL(dest, 'http://x');
      for (const [k, v] of url.searchParams) d.searchParams.append(k, v);
      req.url = d.pathname + d.search;
      return Promise.resolve(handler(req, res)).catch((e) => { res.writeHead(500); res.end(String(e)); });
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('NOT_FOUND');
  });
}

async function withApp(t) {
  const server = emulator().listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections?.(); server.close(); });
  return 'http://127.0.0.1:' + server.address().port;
}

test('the API entry point exports a function, which Vercel requires (an object export caused HTTP 500)', () => {
  assert.equal(typeof require('../api/index.js'), 'function');
});

test('the build produces the output directory with the pages and scripts the site needs', () => {
  const out = path.join(root, config.outputDirectory);
  for (const f of ['index.html', 'app.html', 'dashboard.html', 'demo.html', 'lab.html', 'detector-core.js', 'delivery.js', 'sensor.js', 'styles.css', 'preview.json']) {
    assert.ok(fs.existsSync(path.join(out, f)), f + ' missing from dist');
  }
});

test('every local script, stylesheet and page link in dist resolves to a file', () => {
  const out = path.join(root, config.outputDirectory);
  const missing = [];
  for (const page of fs.readdirSync(out).filter((f) => f.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(out, page), 'utf8');
    for (const m of html.matchAll(/(?:src|href)="([^"#?]+)"/g)) {
      const ref = m[1];
      if (/^(https?:|mailto:|tel:|data:|\/\/)/.test(ref)) continue;
      const target = ref === './' || ref === '/' ? 'index.html' : ref.replace(/^\.?\//, '');
      if (!fs.existsSync(path.join(out, target))) missing.push(page + ' -> ' + ref);
    }
  }
  assert.deepEqual(missing, []);
});

test('hosted pages are marked so they do not wait on the live event stream', () => {
  const out = path.join(root, config.outputDirectory);
  for (const page of ['dashboard', 'demo', 'readiness']) {
    assert.match(fs.readFileSync(path.join(out, page + '.html'), 'utf8'), /<html data-hosted="true"/);
  }
});

test('root route, static assets and API routes behave as on Vercel', async (t) => {
  const base = await withApp(t);
  const root = await fetch(base + '/');
  assert.equal(root.status, 200);
  assert.match(root.headers.get('content-type'), /text\/html/);
  assert.match(await root.text(), /<title>/);
  assert.equal((await fetch(base + '/app.html')).status, 200);
  const js = await fetch(base + '/detector-core.js');
  assert.equal(js.status, 200);
  assert.match(js.headers.get('content-type'), /javascript/);
  assert.equal((await fetch(base + '/styles.css')).status, 200);
  const cfg = await fetch(base + '/api/config');
  assert.equal(cfg.status, 200);
  assert.equal((await fetch(base + '/api/hospitals')).status, 200);
  assert.equal((await fetch(base + '/api/comparison')).status, 200);
});

test('fallback: an unknown page is a clean 404, an unknown API route is a clean 404, never a 500', async (t) => {
  const base = await withApp(t);
  assert.equal((await fetch(base + '/no-such-page.html')).status, 404);
  assert.equal((await fetch(base + '/no/such/path')).status, 404);
  assert.equal((await fetch(base + '/api/no-such-endpoint')).status, 404);
});

test('a report posted through the production routing is recorded with latency and a retry is recognised', async (t) => {
  const base = await withApp(t);
  const body = { source: 'rider', simulated: true, highwayRef: { km: 68 }, speedBeforeKmh: 70, peakG: 9, conscious: false, reportId: 'smoke-report-0001', timing: { impactAt: Date.now() - 20000 } };
  const post = () => fetch(base + '/api/alert', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const a = await post();
  assert.equal(a.status, 201);
  assert.ok((await a.json()).latency.impactToServerMs >= 20000);
  const again = await post();
  assert.equal(again.status, 200);
  assert.equal((await again.json()).duplicate, true);
});
