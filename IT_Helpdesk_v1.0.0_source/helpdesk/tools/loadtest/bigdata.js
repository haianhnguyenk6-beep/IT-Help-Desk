// Bộ dữ liệu lớn cho thử tải (R-6): N ticket trong 365 ngày, chèn trực tiếp bằng SQL (nhanh).
// Cách dùng: node tools/loadtest/bigdata.js data/big.db 10000
const path = require('node:path');
const fs = require('node:fs');
const H = path.join(__dirname, '..', '..');
const { openDb, dueDate, CATEGORIES, PRIORITIES, SLA_HOURS } = require(H + '/src/db');
const { seed } = require(H + '/src/seed');
const file = process.argv[2]; const N = Number(process.argv[3] || 10000);
for (const f of [file, file + '-wal', file + '-shm']) fs.rmSync(f, { force: true });
const db = openDb(file); seed(db);
const users = db.prepare('SELECT id, role, team_id FROM users').all();
const emps = users.filter((u) => u.role === 'employee').map((u) => u.id);
const teamOf = Object.fromEntries(db.prepare('SELECT category, team_id FROM category_rules').all().map((r) => [r.category, r.team_id]));
const agentOf = Object.fromEntries(users.filter((u) => u.role === 'agent').map((u) => [u.team_id, u.id]));
let x = 42; const rnd = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
const ins = db.prepare(`INSERT INTO tickets (code, title, description, category, priority, status, requester_id, assignee_id, team_id, due_at, resolved_at, rating, created_at, updated_at)
  VALUES (?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
const now = Date.now();
db.exec('BEGIN');
for (let i = 1; i <= N; i += 1) {
  const created = new Date(now - rnd() * 365 * 86400000).toISOString();
  const cat = CATEGORIES[Math.floor(rnd() * 4)]; const pr = PRIORITIES[Math.floor(rnd() * 4)];
  const team = teamOf[cat]; const open = rnd() < 0.05;
  const resolved = open ? null : new Date(Date.parse(created) + rnd() * 1.4 * SLA_HOURS[pr] * 3600000).toISOString();
  const status = open ? (rnd() < 0.5 ? 'New' : 'In Progress') : (rnd() < 0.8 ? 'Closed' : 'Resolved');
  ins.run(`HD-${String(i).padStart(4, '0')}`, `Ticket thử tải ${i}`, cat, pr, status, emps[i % emps.length], status === 'New' ? null : agentOf[team], team,
    dueDate(created, pr), resolved, status === 'Closed' && rnd() < 0.5 ? 1 + Math.floor(rnd() * 5) : null, created, created);
}
db.exec('COMMIT');
console.log(N, 'tickets ->', file, db.prepare('SELECT COUNT(*) n FROM tickets').get().n);
