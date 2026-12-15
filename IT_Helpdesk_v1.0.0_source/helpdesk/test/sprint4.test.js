// Test tự động Sprint 4: TC-25 đến TC-30 từ acceptance criteria của US-11 (dashboard quản lý), TC-31 cho R-6 (dữ liệu lớn).
// Dữ liệu được dựng với đồng hồ giả lập để biết trước mọi con số cần kiểm tra.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const { openDb } = require('../src/db');
const { createApp } = require('../src/app');
const { seed, DEMO_PASSWORD } = require('../src/seed');
const { csvCell } = require('../src/reports');

const HOUR = 3600 * 1000;
let fakeNow = Date.parse('2026-10-31T03:00:00.000Z');
const clock = () => new Date(fakeNow);
const setNow = (iso) => { fakeNow = Date.parse(iso); };
const advance = (ms) => { fakeNow += ms; };

let server;
let base;
let uploadDir;
const ids = {};

async function login(email) {
  const res = await fetch(`${base}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: DEMO_PASSWORD }),
  });
  return (await res.json()).token;
}

async function call(token, urlPath, { method = 'GET', json, form } = {}) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  let body;
  if (json) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
  if (form) { body = new FormData(); for (const [k, v] of Object.entries(form)) body.append(k, v); }
  const res = await fetch(`${base}${urlPath}`, { method, headers, body });
  const type = res.headers.get('content-type') || '';
  let data = null;
  if (res.status !== 204) data = type.includes('json') ? await res.json() : await res.text();
  return { status: res.status, body: data, headers: res.headers };
}

const create = async (token, fields) => (await call(token, '/api/tickets', { method: 'POST', form: fields })).body.ticket;

async function resolve(id) {
  const agent = await login('agent.cuong@helpdesk.local');
  await call(agent, `/api/tickets/${id}/take`, { method: 'POST' });
  await call(agent, `/api/tickets/${id}/status`, { method: 'PATCH', json: { status: 'Resolved', comment: 'Đã xử lý xong.' } });
}

before(async () => {
  uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'helpdesk-s4-'));
  const db = openDb(':memory:');
  seed(db);
  const app = createApp({ db, uploadDir, clock });
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;

  const an = await login('an.nguyen@helpdesk.local');
  const binh = await login('binh.tran@helpdesk.local');
  // T5: tạo 40 ngày trước, nằm ngoài kỳ 30 ngày
  ids.t5 = (await create(binh, { title: 'Quên mật khẩu email', category: 'Tài khoản', priority: 'Low' })).id;
  // 10/12, 08:00 giờ Việt Nam
  setNow('2026-12-10T01:00:00.000Z');
  ids.t1 = (await create(an, { title: 'Máy chiếu không lên hình', category: 'Phần cứng', priority: 'High' })).id;
  ids.t2 = (await create(an, { title: 'Máy chủ in không phản hồi', category: 'Phần cứng', priority: 'Critical' })).id;
  ids.t3 = (await create(binh, { title: 'Wi-Fi tầng 2 chập chờn', category: 'Mạng', priority: 'Medium' })).id;
  advance(2 * HOUR); await resolve(ids.t1); // giải quyết sau 2 giờ, hạn 4 giờ → đúng SLA
  advance(1 * HOUR); await resolve(ids.t2); // giải quyết sau 3 giờ, hạn 2 giờ → trễ SLA
  for (const [id, score] of [[ids.t1, 5], [ids.t2, 3]]) {
    await call(an, `/api/tickets/${id}/status`, { method: 'PATCH', json: { status: 'Closed' } });
    await call(an, `/api/tickets/${id}/rating`, { method: 'POST', json: { score } });
  }
  // 11/12 17:30 UTC = 12/12 00:30 giờ Việt Nam: phải tính vào ngày 12/12
  setNow('2026-12-11T17:30:00.000Z');
  ids.t4 = (await create(binh, { title: 'Cài phần mềm vẽ sơ đồ', category: 'Phần mềm', priority: 'Low' })).id;
  // Thời điểm xem báo cáo: 12/12 12:00 giờ Việt Nam; T3 (hạn 24 giờ) đã quá hạn
  setNow('2026-12-12T05:00:00.000Z');
});

after(() => {
  server.close();
  fs.rmSync(uploadDir, { recursive: true, force: true });
});

const asMap = (items) => Object.fromEntries(items.map((x) => [x.key, x.count]));

describe('US-11 Dashboard quản lý', () => {
  it('TC-25 Quản lý xem số ticket theo trạng thái, danh mục, mức ưu tiên; lọc theo kỳ', async () => {
    const mgr = await login('manager.hai@helpdesk.local');
    const { status, body } = await call(mgr, '/api/dashboard?days=30');
    assert.equal(status, 200);
    assert.equal(body.summary.total, 4, 'T5 tạo 42 ngày trước nằm ngoài kỳ 30 ngày');
    assert.equal(body.summary.open, 2);
    assert.equal(body.summary.resolved, 2);
    assert.deepEqual(asMap(body.byStatus), { New: 2, 'In Progress': 0, Resolved: 0, Closed: 2 });
    assert.deepEqual(asMap(body.byCategory), { 'Phần cứng': 2, 'Phần mềm': 1, 'Mạng': 1, 'Tài khoản': 0 });
    assert.deepEqual(body.byPriority.map((x) => x.key), ['Critical', 'High', 'Medium', 'Low']);
    assert.deepEqual(asMap(body.byPriority), { Critical: 1, High: 1, Medium: 1, Low: 1 });
    const all = await call(mgr, '/api/dashboard?days=0');
    assert.equal(all.body.summary.total, 5);
    assert.equal(asMap(all.body.byCategory)['Tài khoản'], 1);
  });

  it('TC-26 Tỉ lệ đúng SLA, thời gian xử lý trung bình và số ticket quá hạn, tính chung và theo nhóm', async () => {
    const lead = await login('lead.dung@helpdesk.local');
    const { body } = await call(lead, '/api/dashboard?days=30');
    const s = body.summary;
    assert.equal(s.slaMet, 1);
    assert.equal(s.slaBreached, 1);
    assert.equal(s.slaCompliance, 50);
    assert.equal(s.avgResolutionHours, 2.5);
    assert.equal(s.medianResolutionHours, 2.5);
    assert.equal(s.overdueOpen, 1, 'Wi-Fi (Medium, hạn 24 giờ) đã quá hạn');
    const hw = body.byTeam.find((t) => t.name === 'Nhóm Phần cứng');
    assert.equal(hw.total, 2);
    assert.equal(hw.slaCompliance, 50);
    assert.equal(hw.avgResolutionHours, 2.5);
    const net = body.byTeam.find((t) => t.name === 'Nhóm Mạng');
    assert.equal(net.overdueOpen, 1);
    assert.equal(net.slaCompliance, null, 'Chưa có ticket giải quyết thì không tính tỉ lệ');
    assert.equal(body.byTeam.length, 4);
  });

  it('TC-27 Biểu đồ theo ngày: đủ số ngày, ngày tính theo giờ Việt Nam', async () => {
    const mgr = await login('manager.hai@helpdesk.local');
    const month = (await call(mgr, '/api/dashboard?days=30')).body.daily;
    assert.equal(month.length, 30);
    assert.equal(month.at(-1).date, '2026-12-12');
    const byDate = Object.fromEntries(month.map((d) => [d.date, d]));
    assert.deepEqual(byDate['2026-12-10'], { date: '2026-12-10', created: 3, resolved: 2 });
    assert.deepEqual(byDate['2026-12-11'], { date: '2026-12-11', created: 0, resolved: 0 });
    assert.deepEqual(byDate['2026-12-12'], { date: '2026-12-12', created: 1, resolved: 0 }, 'Ticket tạo 00:30 giờ VN thuộc ngày 12/12');
    const week = (await call(mgr, '/api/dashboard?days=7')).body;
    assert.equal(week.daily.length, 7);
    assert.equal(week.summary.total, 4);
    const quarter = (await call(mgr, '/api/dashboard?days=90')).body;
    assert.equal(quarter.daily.length, 90);
    assert.equal(new Set(quarter.daily.map((day) => day.date)).size, 90);
    assert.equal(quarter.daily.reduce((total, day) => total + day.created, 0), 5);
    const all = (await call(mgr, '/api/dashboard?days=0')).body;
    assert.equal(all.daily.length, 30);

  });

  it('TC-28 Điểm đánh giá trung bình và phân bố 1–5 sao', async () => {
    const mgr = await login('manager.hai@helpdesk.local');
    const { body } = await call(mgr, '/api/dashboard?days=30');
    assert.equal(body.summary.ratingCount, 2);
    assert.equal(body.summary.ratingAvg, 4);
    assert.deepEqual(body.ratingDist.map((r) => r.count), [0, 0, 1, 0, 1]);
  });

  it('TC-29 Chỉ quản lý và trưởng nhóm xem được; kỳ không hợp lệ bị từ chối', async () => {
    assert.equal((await call(null, '/api/dashboard')).status, 401);
    assert.equal((await call(await login('an.nguyen@helpdesk.local'), '/api/dashboard')).status, 403);
    assert.equal((await call(await login('agent.cuong@helpdesk.local'), '/api/dashboard')).status, 403);
    assert.equal((await call(await login('agent.cuong@helpdesk.local'), '/api/dashboard/export.csv')).status, 403);
    const mgr = await login('manager.hai@helpdesk.local');
    assert.equal((await call(mgr, '/api/dashboard?days=15')).status, 400);
    assert.equal((await call(mgr, '/api/dashboard?days=abc')).status, 400);
    assert.equal((await call(mgr, '/api/dashboard')).body.days, 30, 'Mặc định 30 ngày');
  });

  it('TC-30 Xuất CSV: một dòng mỗi ticket, đúng cột SLA, chống CSV injection', async () => {
    const an = await login('an.nguyen@helpdesk.local');
    await create(an, { title: '=HYPERLINK("http://x","bấm")', category: 'Mạng', priority: 'High' });
    await create(an, { title: 'Chuột, bàn phím "không nhận"', category: 'Phần cứng', priority: 'Low' });
    const mgr = await login('manager.hai@helpdesk.local');
    const res = await call(mgr, '/api/dashboard/export.csv?days=30');
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /text\/csv/);
    assert.match(res.headers.get('content-disposition'), /helpdesk-tickets-30d-2026-12-12\.csv/);
    const text = res.body.replace(/^﻿/, '');
    const lines = text.trim().split('\r\n');
    assert.equal(lines[0], 'Code,Title,Category,Priority,Status,Team,Requester,Assignee,Created,Due,Resolved,SLA,Escalated,Rating');
    assert.equal(lines.length, 1 + 6, '4 ticket cũ trong kỳ + 2 ticket vừa tạo');
    const sla = Object.fromEntries(lines.slice(1).map((l) => [l.split(',')[0], l]));
    assert.match(sla[`HD-${String(ids.t1).padStart(4, '0')}`], /,Met,No,5$/);
    assert.match(sla[`HD-${String(ids.t2).padStart(4, '0')}`], /,Breached,No,3$/);
    assert.match(sla[`HD-${String(ids.t3).padStart(4, '0')}`], /,Overdue,No,$/);
    assert.match(text, /,"'=HYPERLINK\(""http:\/\/x"",""bấm""\)",/);
    assert.match(text, /,"Chuột, bàn phím ""không nhận""",/);
    assert.equal(csvCell('-2+3'), "'-2+3");
    assert.equal(csvCell(null), '');
  });
});

describe('R-6 Hiệu năng khi dữ liệu lớn (thử tải Sprint 4)', () => {
  it('TC-31 Ticket của tôi trả tối đa 200 ticket gần nhất kèm tổng số; dashboard cập nhật ngay khi dữ liệu đổi', async () => {
    const an = await login('an.nguyen@helpdesk.local');
    const before = (await call(an, '/api/tickets/mine')).body;
    assert.equal(before.limit, 200);
    assert.equal(before.total, before.tickets.length);
    for (let i = 0; i < 201; i += 1) await create(an, { title: `Ticket số ${i}`, category: 'Mạng', priority: 'Low' });
    const after = (await call(an, '/api/tickets/mine')).body;
    assert.equal(after.tickets.length, 200);
    assert.equal(after.total, before.total + 201);
    assert.equal(after.tickets[0].title, 'Ticket số 200', 'Ticket mới nhất đứng đầu');
    // Dashboard dùng cache nhưng phải thấy ngay ticket vừa tạo
    const mgr = await login('manager.hai@helpdesk.local');
    const d1 = (await call(mgr, '/api/dashboard?days=30')).body.summary.total;
    await create(an, { title: 'Thêm một ticket', category: 'Mạng', priority: 'Low' });
    const d2 = (await call(mgr, '/api/dashboard?days=30')).body.summary.total;
    assert.equal(d2, d1 + 1);
  });
});

it('TC-32 Reassigning a resolved ticket restarts its SLA and removes it from resolved statistics and CSV', async () => {
  const emp = await login('an.nguyen@helpdesk.local');
  const lead = await login('lead.dung@helpdesk.local');
  const t = await create(emp, { title: 'Reassignment regression', category: 'Phần cứng', priority: 'Medium' });
  await resolve(t.id);
  const beforeMove = (await call(lead, '/api/dashboard?days=0')).body.summary;
  const teams = (await call(lead, '/api/teams')).body.teams;
  const target = teams.find(team => team.name === 'Nhóm Mạng');
  const result = await call(lead, '/api/tickets/' + t.id + '/reassign', {
    method: 'POST', json: { teamId: target.id },
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.ticket.status, 'New');
  assert.ok(Number.isFinite(result.body.ticket.sla.remainingMs));
  const afterMove = (await call(lead, '/api/dashboard?days=0')).body.summary;
  assert.equal(afterMove.total, beforeMove.total);
  assert.equal(afterMove.open, beforeMove.open + 1);
  assert.equal(afterMove.resolved, beforeMove.resolved - 1);
  const csv = (await call(lead, '/api/dashboard/export.csv?days=0')).body;
  const row = csv.split(/\r?\n/).find(line => line.startsWith(t.code + ',')).split(',');
  assert.equal(row[4], 'New');
  assert.equal(row[10], '');
  assert.equal(row[11], 'Open');
});
