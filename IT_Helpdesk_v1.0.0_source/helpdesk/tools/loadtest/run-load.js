// Thử tải R-6: chạy server thật trên một bản sao database, đo bằng autocannon.
// Cách dùng: node tools/loadtest/run-load.js <database> <nhãn> <file-kết-quả.json>
const path = require('node:path');
const os = require('node:os');
const ROOT = path.join(__dirname, '..', '..');
const autocannon = require('autocannon');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const [dbSrc, label, outFile] = process.argv.slice(2);
const db = path.join(os.tmpdir(), `helpdesk-load-${label}.db`);
for (const f of [db, db + '-wal', db + '-shm']) fs.rmSync(f, { force: true });
fs.copyFileSync(dbSrc, db);
const B = 'http://127.0.0.1:3457';
const run = (opts) => new Promise((res, rej) => autocannon({ duration: 15, ...opts }, (e, r) => (e ? rej(e) : res(r))));
(async () => {
  const srv = spawn('node', ['src/server.js'], { cwd: ROOT, env: { ...process.env, PORT: '3457', DB_FILE: db, UPLOAD_DIR: path.join(os.tmpdir(), 'helpdesk-load-uploads'), ESCALATION_INTERVAL_SECONDS: '3600' }, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 1500));
  const tok = async (u) => (await (await fetch(B + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: u + '@helpdesk.local', password: 'Helpdesk@123' }) })).json()).token;
  const agent = await tok('agent.cuong'); const mgr = await tok('manager.hai'); const emp = await tok('an.nguyen');
  const count = (await (await fetch(B + '/api/dashboard?days=0', { headers: { Authorization: 'Bearer ' + mgr } })).json()).summary.total;
  const scenarios = [
    ['Agent queue (GET /api/tickets/queue)', { connections: 50, headers: { Authorization: 'Bearer ' + agent }, url: B + '/api/tickets/queue' }],
    ['Employee list (GET /api/tickets/mine)', { connections: 50, headers: { Authorization: 'Bearer ' + emp }, url: B + '/api/tickets/mine' }],
    ['Manager dashboard (GET /api/dashboard?days=30)', { connections: 50, headers: { Authorization: 'Bearer ' + mgr }, url: B + '/api/dashboard?days=30' }],
    ['Create ticket (POST /api/tickets, multipart)', { connections: 20, method: 'POST', headers: { Authorization: 'Bearer ' + emp }, url: B + '/api/tickets',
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
  srv.kill();
  const prev = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile)) : [];
  fs.writeFileSync(outFile, JSON.stringify([...prev.filter((x) => x.dataset !== label), ...rows], null, 2));
})();
