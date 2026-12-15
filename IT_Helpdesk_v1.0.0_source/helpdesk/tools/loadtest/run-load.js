// Thử tải R-6: chạy server thật trên một bản sao database, đo bằng autocannon.
// Cách dùng: node tools/loadtest/run-load.js <database> <nhãn> <file-kết-quả.json>
const path = require('node:path');
const os = require('node:os');
const ROOT = path.join(__dirname, '..', '..');
const autocannon = require('autocannon');
const { fork } = require('node:child_process');
const { once } = require('node:events');
const { DEMO_PASSWORD } = require('../../src/seed');
const fs = require('node:fs');
const [dbSrc, label, outFile] = process.argv.slice(2);
const run = (opts) => new Promise((res, rej) => autocannon({ duration: 15, ...opts }, (e, r) => (e ? rej(e) : res(r))));
async function benchmark(base, count, agent, mgr, emp) {
  const scenarios = [
    ['Agent queue (GET /api/tickets/queue)', { connections: 50, headers: { Authorization: 'Bearer ' + agent }, url: base + '/api/tickets/queue' }],
    ['Employee list (GET /api/tickets/mine)', { connections: 50, headers: { Authorization: 'Bearer ' + emp }, url: base + '/api/tickets/mine' }],
    ['Manager dashboard (GET /api/dashboard?days=30)', { connections: 50, headers: { Authorization: 'Bearer ' + mgr }, url: base + '/api/dashboard?days=30' }],
    ['Create ticket (POST /api/tickets, multipart)', { connections: 50, method: 'POST', headers: { Authorization: 'Bearer ' + emp }, url: base + '/api/tickets',
      form: { title: { type: 'text', value: 'Load test ticket' }, category: { type: 'text', value: 'Mạng' }, priority: { type: 'text', value: 'Medium' } } }],
  ];
  const rows = [];
  for (const [name, o] of scenarios) {
    const r = await run(o);
    rows.push({ dataset: label, ticketsInDb: count, scenario: name, connections: o.connections, durationS: 15, requests: r.requests.total,
      reqPerSec: Math.round(r.requests.average), p50: r.latency.p50, p90: r.latency.p90, p99: r.latency.p99, max: r.latency.max,
      errors: r.errors + r.timeouts, non2xx: r.non2xx, avgKB: Math.round(r.throughput.average / Math.max(1, r.requests.average) / 1024 * 10) / 10 });
    console.log(JSON.stringify(rows.at(-1)));
  }
  return rows;
}

async function main() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'helpdesk-load-'));
  let server, closed;
  try {
    const db = path.join(temp, 'benchmark.db');
    fs.copyFileSync(dbSrc, db);
    server = fork(path.join(ROOT, 'src/server.js'), [], { cwd: ROOT, silent: true,
      env: { ...process.env, PORT: '0', DB_FILE: db, UPLOAD_DIR: path.join(temp, 'uploads'), SMTP_HOST: '', ESCALATION_INTERVAL_SECONDS: '3600' },
    });
    server.stdout.resume();
    server.stderr.pipe(process.stderr, { end: false });
    closed = once(server, 'exit');
    const [{ port }] = await Promise.race([
      once(server, 'message'),
      closed.then(() => { throw new Error('Benchmark server exited before startup'); }),
    ]);
    const base = 'http://127.0.0.1:' + port;
    async function login(account) {
      const response = await fetch(base + '/api/auth/login', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: account + '@helpdesk.local', password: DEMO_PASSWORD }),
      });
      if (!response.ok) throw new Error('Fixture login returned HTTP ' + response.status);
      return (await response.json()).token;
    }
    const agent = await login('agent.cuong');
    const mgr = await login('manager.hai');
    const emp = await login('an.nguyen');
    const dashboard = await fetch(base + '/api/dashboard?days=0', { headers: { Authorization: 'Bearer ' + mgr } });
    if (!dashboard.ok) throw new Error('Fixture dashboard returned HTTP ' + dashboard.status);
    const count = (await dashboard.json()).summary.total;
    const rows = await benchmark(base, count, agent, mgr, emp);
    const prev = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile)) : [];
    fs.writeFileSync(outFile, JSON.stringify([...prev.filter((x) => x.dataset !== label), ...rows], null, 2));
    if (rows.some(row => row.errors || row.non2xx || !row.requests)) throw new Error('Benchmark contains unsuccessful requests');
  } finally {
    if (server && server.exitCode === null && server.signalCode === null) server.kill();
    if (closed) await closed;
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
