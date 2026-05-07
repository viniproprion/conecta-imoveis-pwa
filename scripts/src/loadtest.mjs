/**
 * Load test v2: 300–500 concurrent users
 * Uses global per-phase headers so autocannon passes cookies reliably.
 */
import autocannon from 'autocannon';
import http from 'http';

const BASE = 'http://localhost:80';
const NUM_SESSIONS = 15;
const TEST_PASSWORD = 'LoadTest@1234';
const TEST_EMAIL_PREFIX = 'loadtest_u';
const TEST_EMAIL_SUFFIX = '@lt.internal';

// ──────────────────────────────────────────────────────────────────────────────
// helpers
// ──────────────────────────────────────────────────────────────────────────────

function rawReq(method, path, body, cookies, csrfToken) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const headers = {
      'content-type': 'application/json',
      ...(cookies     ? { cookie: cookies }                 : {}),
      ...(csrfToken   ? { 'x-csrf-token': csrfToken }       : {}),
    };
    if (payload) headers['content-length'] = String(Buffer.byteLength(payload));

    const u = new URL(BASE + path);
    const r = http.request(
      { hostname: u.hostname, port: Number(u.port) || 80, path: u.pathname + u.search, method, headers },
      (res) => {
        let data = '';
        res.on('data', d => (data += d));
        res.on('end', () => {
          try   { resolve({ status: res.statusCode, body: JSON.parse(data), headers: res.headers }); }
          catch { resolve({ status: res.statusCode, body: data, headers: res.headers }); }
        });
      },
    );
    r.on('error', reject);
    if (payload) r.write(payload);
    r.end();
  });
}

function extractCookies(headers) {
  const raw = headers['set-cookie'];
  if (!raw) return '';
  return (Array.isArray(raw) ? raw : [raw]).map(c => c.split(';')[0]).join('; ');
}

// ──────────────────────────────────────────────────────────────────────────────
// 1. Setup: login N users, collect sessions
// ──────────────────────────────────────────────────────────────────────────────

async function setupSessions() {
  console.log(`\n[SETUP] Logging in ${NUM_SESSIONS} test sessions…`);
  const sessions = [];
  for (let i = 0; i < NUM_SESSIONS; i++) {
    const email = `${TEST_EMAIL_PREFIX}${i}${TEST_EMAIL_SUFFIX}`;
    const loginRes = await rawReq('POST', '/api/auth/login', { email, password: TEST_PASSWORD });
    if (loginRes.status !== 200) { console.warn(`  ⚠ User ${i} login failed ${loginRes.status}`); continue; }
    const cookies   = extractCookies(loginRes.headers);
    const meRes     = await rawReq('GET', '/api/auth/me', null, cookies);
    const csrfToken = meRes.body?.data?.csrfToken ?? '';
    const crmRes    = await rawReq('GET', '/api/crm/items', null, cookies);
    const crmItems  = crmRes.body?.data ?? [];
    sessions.push({ email, cookies, csrfToken, crmItemId: crmItems[0]?.id ?? null });
    process.stdout.write('.');
  }
  console.log(`\n[SETUP] ${sessions.length} sessions ready.\n`);
  return sessions;
}

// ──────────────────────────────────────────────────────────────────────────────
// autocannon runner
// ──────────────────────────────────────────────────────────────────────────────

function bench(title, opts) {
  return new Promise((resolve) => {
    console.log(`\n${'─'.repeat(62)}`);
    console.log(`▶  ${title}`);
    console.log(`   conns=${opts.connections}  dur=${opts.duration}s  pipeline=${opts.pipelining ?? 1}`);
    console.log('─'.repeat(62));
    const inst = autocannon({ ...opts, silent: true }, (err, r) => resolve(err ? null : r));
    autocannon.track(inst, { renderProgressBar: true });
  });
}

function printResult(label, r) {
  if (!r) { console.log(`\n❌ ${label}: no result`); return null; }
  const lat = r.latency;
  const rps = r.requests;
  const total = r.requests.total;
  const errs  = r.errors + r.timeouts + (r['4xx'] ?? 0) + (r['5xx'] ?? 0);
  const errPct = total > 0 ? ((errs / total) * 100).toFixed(2) : '0.00';
  console.log(`\n📊 ${label}`);
  console.log(`   RPS           p50      p99      max      err%     2xx      4xx      5xx      total`);
  console.log(`   ${String(rps.average.toFixed(0)).padEnd(14)}${String(lat.p50).padEnd(9)}${String(lat.p99).padEnd(9)}${String(lat.max).padEnd(9)}${String(errPct+'%').padEnd(9)}${String(r['2xx']??0).padEnd(9)}${String(r['4xx']??0).padEnd(9)}${String(r['5xx']??0).padEnd(9)}${total}`);
  return { label, rps: rps.average, p50: lat.p50, p99: lat.p99, pmax: lat.max,
           errPct: parseFloat(errPct), ok: r['2xx'] ?? 0, c4: r['4xx'] ?? 0, c5: r['5xx'] ?? 0,
           timeouts: r.timeouts, total };
}

// ──────────────────────────────────────────────────────────────────────────────
// MAIN
// ──────────────────────────────────────────────────────────────────────────────

async function main() {
  console.log('═'.repeat(62));
  console.log('  LOAD TEST v2 — Real Estate API');
  console.log(`  Target: ${BASE}`);
  console.log('═'.repeat(62));

  const sessions = await setupSessions();
  if (sessions.length === 0) { console.error('No sessions — aborting'); process.exit(1); }

  const ws = sessions[0];  // primary write session
  const crmId = sessions.find(s => s.crmItemId)?.crmItemId ?? null;
  const results = [];

  // ── helpers to build correct autocannon headers ──────────────────────────
  // Global headers so autocannon reliably sends cookie on every request
  const authHeaders = { cookie: ws.cookies };
  const writeHeaders = { cookie: ws.cookies, 'x-csrf-token': ws.csrfToken, 'content-type': 'application/json' };

  // ── Check what auth gives us ──────────────────────────────────────────────
  console.log('\n[PRE-CHECK] Verifying auth headers work…');
  const chk = await rawReq('GET', '/api/properties', null, ws.cookies);
  console.log(`  GET /properties → ${chk.status} (want 200)`);
  if (chk.status !== 200) { console.error('Auth broken — aborting'); process.exit(1); }
  const chkCrm = await rawReq('GET', '/api/crm/items', null, ws.cookies);
  console.log(`  GET /crm/items  → ${chkCrm.status} (want 200)`);
  const chkAgio = await rawReq('GET', '/api/agios', null, ws.cookies);
  console.log(`  GET /agios      → ${chkAgio.status} (want 200)`);

  // ═══════════════════════════════════════════════════════════════════════════
  // PHASE 1 — Cache MISS vs HIT (50 connections)
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n\n🔥 PHASE 1 — Cache MISS vs HIT comparison (50 conn, GET /properties)');

  // Cold: first hit will miss cache, then TTL=30s so all subsequent hits are HIT
  const p1miss = await bench('GET /properties — cold (cache MISS first requests)', {
    url: `${BASE}/api/properties`,
    connections: 50,
    duration: 15,
    headers: authHeaders,
  });
  results.push(printResult('GET /properties  COLD  50 conn', p1miss));

  // Warm: cache is populated now
  const p1hit = await bench('GET /properties — warm (cache HIT)', {
    url: `${BASE}/api/properties`,
    connections: 50,
    duration: 15,
    headers: authHeaders,
  });
  results.push(printResult('GET /properties  WARM  50 conn', p1hit));

  // ═══════════════════════════════════════════════════════════════════════════
  // PHASE 2 — 300 concurrent GET-heavy (authenticated, cached reads)
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n\n🔥 PHASE 2 — 300 concurrent users, GET-heavy (auth, 30 s)');

  const p2 = await bench('GET mix: /properties + /crm/items + /agios (300 conn, 30 s)', {
    url: BASE,
    connections: 300,
    duration: 30,
    headers: authHeaders,
    requests: [
      { method: 'GET', path: '/api/properties' },
      { method: 'GET', path: '/api/properties' },
      { method: 'GET', path: '/api/properties' },
      { method: 'GET', path: '/api/crm/items' },
      { method: 'GET', path: '/api/crm/items' },
      { method: 'GET', path: '/api/agios' },
      { method: 'GET', path: '/api/healthz' },
    ],
  });
  results.push(printResult('GET-heavy  300 conn  30 s', p2));

  // ═══════════════════════════════════════════════════════════════════════════
  // PHASE 3 — 500 concurrent GET-heavy
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n\n🔥 PHASE 3 — 500 concurrent users, GET-heavy (auth, 30 s)');

  const p3 = await bench('GET mix: /properties + /crm/items + /agios (500 conn, 30 s)', {
    url: BASE,
    connections: 500,
    duration: 30,
    headers: authHeaders,
    requests: [
      { method: 'GET', path: '/api/properties' },
      { method: 'GET', path: '/api/properties' },
      { method: 'GET', path: '/api/properties' },
      { method: 'GET', path: '/api/crm/items' },
      { method: 'GET', path: '/api/crm/items' },
      { method: 'GET', path: '/api/agios' },
      { method: 'GET', path: '/api/healthz' },
    ],
  });
  results.push(printResult('GET-heavy  500 conn  30 s', p3));

  // ═══════════════════════════════════════════════════════════════════════════
  // PHASE 4 — Mixed: 70% GET + 20% PATCH + 10% POST/400 (300 conn)
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n\n🔥 PHASE 4 — Mixed workload 300 conn (70% GET, 20% PATCH CRM, 10% invalid POST)');

  const mixReqs = [
    { method: 'GET',   path: '/api/properties',             headers: authHeaders },
    { method: 'GET',   path: '/api/properties',             headers: authHeaders },
    { method: 'GET',   path: '/api/properties',             headers: authHeaders },
    { method: 'GET',   path: '/api/crm/items',              headers: authHeaders },
    { method: 'GET',   path: '/api/crm/items',              headers: authHeaders },
    { method: 'GET',   path: '/api/agios',                  headers: authHeaders },
    { method: 'GET',   path: '/api/healthz',                headers: {} },
  ];
  if (crmId) {
    mixReqs.push(
      { method: 'PATCH', path: `/api/crm/items/${crmId}`,
        headers: writeHeaders,
        body: JSON.stringify({ status: 'em_negociacao' }) },
      { method: 'PATCH', path: `/api/crm/items/${crmId}`,
        headers: writeHeaders,
        body: JSON.stringify({ status: 'novo_contato' }) },
    );
  }
  mixReqs.push(
    { method: 'POST', path: '/api/properties',
      headers: writeHeaders,
      body: JSON.stringify({ title: '' }) }, // expects 400 — exercises validation path
  );

  const p4 = await bench('Mixed R/W 300 conn 30 s', {
    url: BASE,
    connections: 300,
    duration: 30,
    requests: mixReqs,
  });
  results.push(printResult('Mixed R+W  300 conn  30 s', p4));

  // ═══════════════════════════════════════════════════════════════════════════
  // PHASE 5 — Cache invalidation storm (100 concurrent PATCHes)
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n\n🔥 PHASE 5 — Cache invalidation storm (100 conn, write-only)');

  const stormReqs = crmId ? [
    { method: 'PATCH', path: `/api/crm/items/${crmId}`,
      headers: writeHeaders,
      body: JSON.stringify({ status: 'em_negociacao' }) },
    { method: 'PATCH', path: `/api/crm/items/${crmId}`,
      headers: writeHeaders,
      body: JSON.stringify({ status: 'novo_contato' }) },
  ] : [{ method: 'GET', path: '/api/healthz', headers: {} }];

  const p5 = await bench('Cache invalidation storm 100 conn 15 s', {
    url: BASE,
    connections: 100,
    duration: 15,
    requests: stormReqs,
  });
  results.push(printResult('Cache storm  100 conn  15 s', p5));

  // ═══════════════════════════════════════════════════════════════════════════
  // PHASE 6 — Pool saturation: 500 conn, no cache (vary query string)
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n\n🔥 PHASE 6 — Pool saturation: 500 conn, cache-busting query params');

  // Vary ?_t= so cache never hits → every request goes to DB
  const poolReqs = Array.from({ length: 20 }, (_, i) => ({
    method: 'GET',
    path: `/api/properties?page=1&limit=20&_t=${i}`,
    headers: authHeaders,
  }));

  const p6 = await bench('Pool saturation: 500 conn cache-bust 20 s', {
    url: BASE,
    connections: 500,
    duration: 20,
    requests: poolReqs,
  });
  results.push(printResult('Pool sat.  500 conn  no-cache', p6));

  // ═══════════════════════════════════════════════════════════════════════════
  // PHASE 7 — Progressive ramp: check where degradation starts
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n\n🔥 PHASE 7 — Progressive ramp (100 → 300 → 500 → 800, GET /properties cached)');

  for (const conns of [100, 300, 500, 800]) {
    const r = await bench(`Ramp ${conns} conn`, {
      url: `${BASE}/api/properties`,
      connections: conns,
      duration: 10,
      headers: authHeaders,
    });
    results.push(printResult(`Ramp  ${conns} conn`, r));
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SERVER HEALTH AFTER TESTS
  // ═══════════════════════════════════════════════════════════════════════════
  const hBefore = await rawReq('GET', '/api/healthz');
  console.log('\n\n📦 Server health after all tests:', JSON.stringify(hBefore.body));

  // ═══════════════════════════════════════════════════════════════════════════
  // FINAL SUMMARY TABLE
  // ═══════════════════════════════════════════════════════════════════════════
  const clean = results.filter(Boolean);
  console.log('\n\n' + '═'.repeat(62));
  console.log('  FINAL RESULTS TABLE');
  console.log('═'.repeat(62));
  console.log('Phase                               RPS   p50   p99   max    err%');
  console.log('─'.repeat(62));
  for (const r of clean) {
    const l = r.label.padEnd(36);
    console.log(`${l}${String(r.rps.toFixed(0)).padEnd(6)}${String(r.p50).padEnd(6)}${String(r.p99).padEnd(6)}${String(r.pmax).padEnd(7)}${r.errPct.toFixed(2)}%`);
  }
  console.log('─'.repeat(62));

  // ── VERDICT ────────────────────────────────────────────────────────────────
  console.log('\n\n⚡ VERDICT');

  const phaseGet300 = clean.find(r => r.label.includes('GET-heavy  300'));
  const phaseGet500 = clean.find(r => r.label.includes('GET-heavy  500'));
  const phaseMix300 = clean.find(r => r.label.includes('Mixed R+W  300'));
  const phasePool   = clean.find(r => r.label.includes('Pool sat.'));
  const ramp500     = clean.find(r => r.label.includes('Ramp  500'));
  const ramp800     = clean.find(r => r.label.includes('Ramp  800'));

  function verdict(label, r, maxP99, maxErr) {
    if (!r) return;
    const pass = r.errPct <= maxErr && r.p99 <= maxP99;
    console.log(`  ${pass ? '✅' : '❌'} ${label}`);
    console.log(`     RPS=${r.rps.toFixed(0)}  p50=${r.p50}ms  p99=${r.p99}ms  err=${r.errPct.toFixed(2)}%  timeouts=${r.timeouts}`);
  }

  verdict('300 users GET-heavy (cached)',      phaseGet300, 1000, 1);
  verdict('500 users GET-heavy (cached)',      phaseGet500, 1500, 1);
  verdict('300 users mixed R/W',               phaseMix300, 2000, 5);
  verdict('500 conn no-cache (DB every req)',  phasePool,   5000, 5);
  verdict('Ramp 500 conn',                     ramp500,     1500, 1);
  verdict('Ramp 800 conn',                     ramp800,     3000, 5);

  // Summary statement
  console.log('\n' + '═'.repeat(62));
}

main().catch(err => { console.error(err); process.exit(1); });
