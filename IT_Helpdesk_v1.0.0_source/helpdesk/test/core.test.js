const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { openDb, createUser } = require('../src/db');
const { seed, DEMO_PASSWORD, DEMO_USERS } = require('../src/seed');
const { createCore } = require('../src/core');
let server,
  db,
  url,
  employee,
  agent,
  manager,
  other,
  wrongTeam,
  secondAgent,
  lead,
  ts = '2026-12-15T08:00:00+07:00';
async function call(route, { token, method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(url + '/api/' + route, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, data: r.status === 204 ? null : await r.json() };
}
async function sign(profile) {
  const r = await call('auth/login', {
    method: 'POST',
    body: { email: profile.email, password: DEMO_PASSWORD },
  });
  assert.equal(r.status, 200);
  return r.data.token;
}
before(async () => {
  db = openDb(':memory:');
  seed(db);
  const extra = {
    email: 'extra-network@helpdesk.local',
    fullName: 'Technician 2',
    role: 'agent',
    teamName: 'Nhóm Mạng',
    password: DEMO_PASSWORD,
  };
  createUser(db, extra);
  server = await new Promise((done) => {
    const s = createCore({ db, clock: () => new Date(ts) }).listen(0, '127.0.0.1', () => done(s));
  });
  url = 'http://127.0.0.1:' + server.address().port;
  secondAgent = await sign(extra);
  lead = await sign(DEMO_USERS.find((x) => x.role === 'teamlead'));
  employee = await sign(DEMO_USERS.find((x) => x.role === 'employee'));
  other = await sign(DEMO_USERS.filter((x) => x.role === 'employee')[1]);
  agent = await sign(DEMO_USERS.find((x) => x.teamName === 'Nhóm Mạng'));
  wrongTeam = await sign(DEMO_USERS.find((x) => x.teamName === 'Nhóm Phần cứng'));
  manager = await sign(DEMO_USERS.find((x) => x.role === 'manager'));
});
after(async () => {
  await new Promise((r) => server.close(r));
  db.close();
});
beforeEach(() => {
  db.exec("DELETE FROM tickets; DELETE FROM sqlite_sequence WHERE name='tickets'");
  ts = '2026-12-15T08:00:00+07:00';
});
const network = { title: 'Phòng máy mất Wi-Fi', category: 'Mạng', priority: 'High' };
async function submit(fields = network) {
  const result = await call('tickets', { token: employee, method: 'POST', body: fields });
  assert.equal(result.status, 201);
  return result.data;
}
function take(id, token = agent) {
  return call('tickets/' + id + '/take', { token, method: 'POST' });
}
function change(id, token, status, comment) {
  return call('tickets/' + id + '/status', { token, method: 'PATCH', body: { status, comment } });
}
async function resolvedTicket() {
  const { id } = await submit();
  assert.equal((await take(id)).status, 200);
  ts = '2026-12-15T11:00:00+07:00';
  assert.equal((await change(id, agent, 'Resolved', 'Đã khôi phục Wi-Fi')).status, 200);
  return id;
}
test('C01 · An empty dashboard has no average', async () => {
  const r = await call('dashboard', { token: manager });
  assert.deepEqual(r.data, { total: 0, open: 0, resolved: 0, avgHours: null });
});
test('C02 · An invalid submission leaves the queue empty', async () => {
  for (const body of [
    { ...network, title: ' ' },
    { ...network, category: 'Unknown' },
    { ...network, description: 42 },
    { ...network, priority: 'Invalid' },
  ]) {
    assert.equal((await call('tickets', { token: employee, method: 'POST', body })).status, 400);
  }
  assert.equal((await call('tickets', { token: manager, method: 'POST', body: network })).status, 403);
  assert.equal((await call('tickets', { token: agent })).data.length, 0);
});
test('C03 · A categorized ticket gets an HD code and its team', async () => {
  const t = await submit();
  assert.equal(t.team, 'Nhóm Mạng');
  assert.equal(t.code, 'HD-0001');
  assert.equal(t.assignee_id, null);
  assert.equal(t.status, 'New');
  const urgent = await submit({ ...network, priority: 'Critical' });
  const queue = await call('tickets', { token: agent });
  assert.deepEqual(
    queue.data.map((t) => t.id),
    [urgent.id, t.id],
  );
});
test('C04 · Requester ownership and team queues are respected', async () => {
  const { id } = await submit();
  assert.equal((await call('tickets', { token: employee })).data.length, 1);
  for (const token of [other, wrongTeam]) assert.equal((await call('tickets', { token })).data.length, 0);
  assert.equal((await take(id, wrongTeam)).status, 403);
});
test('C05 · Claiming records one technician; a second claim is refused', async () => {
  const { id } = await submit();
  const results = await Promise.all([take(id, agent), take(id, secondAgent)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const winner = results.find((r) => r.status === 200).data;
  assert.equal(winner.status, 'In Progress');
  assert.ok(winner.assignee_id);
  assert.equal((await call('tickets', { token: employee })).data[0].assignee_id, winner.assignee_id);
  const events = db
    .prepare("SELECT actor_id FROM ticket_events WHERE ticket_id=? AND type='status'")
    .all(id);
  assert.deepEqual(
    events.map((e) => e.actor_id),
    [winner.assignee_id],
  );
});
test('C06 · Resolution requires a note, the assigned technician and a valid step', async () => {
  const { id } = await submit();
  await take(id);
  assert.equal((await change(id, agent, 'Resolved', '  ')).status, 400);
  assert.equal((await change(id, secondAgent, 'Resolved', 'Fixed')).status, 403);
  assert.equal((await change(id, employee, 'Closed')).status, 400);
  const r = await change(id, agent, 'Resolved', 'Khôi phục Wi-Fi');
  assert.equal(r.data.status, 'Resolved');
  assert.equal(r.data.note, 'Khôi phục Wi-Fi');
});
test('C07 · The requester closes the ticket and the resolution timestamp is preserved', async () => {
  const id = await resolvedTicket();
  ts = '2026-12-15T11:20:00+07:00';
  assert.equal((await change(id, other, 'Closed')).status, 403);
  const r = await change(id, employee, 'Closed');
  assert.equal(r.data.status, 'Closed');
  assert.equal(r.data.resolved_at, '2026-12-15T04:00:00.000Z');
  assert.equal((await change(id, employee, 'Closed')).status, 400);
});
test('C08 · One completed ticket gives three hours and one resolution', async () => {
  const id = await resolvedTicket();
  await change(id, employee, 'Closed');
  assert.deepEqual((await call('dashboard', { token: manager })).data, {
    total: 1,
    open: 0,
    resolved: 1,
    avgHours: 3,
  });
  assert.equal((await call('dashboard', { token: employee })).status, 403);
  await submit();
  assert.deepEqual((await call('dashboard', { token: lead })).data, {
    total: 2,
    open: 1,
    resolved: 1,
    avgHours: 3,
  });
});
