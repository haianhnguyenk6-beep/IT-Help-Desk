// Test tự động Sprint 3: TC-17 đến TC-24 viết từ acceptance criteria của US-08, US-09, US-10.
// Dùng đồng hồ giả lập để "tua" thời gian thay vì chờ hàng giờ.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const { openDb } = require('../src/db');
const { createApp } = require('../src/app');
const { seed, DEMO_PASSWORD } = require('../src/seed');

const HOUR = 3600 * 1000;
let fakeNow = Date.parse('2026-12-07T08:00:00.000Z');
const clock = () => new Date(fakeNow);
const advance = (ms) => { fakeNow += ms; };

let server;
let base;
let db;
let app;
let uploadDir;

async function login(email) {
  const res = await fetch(`${base}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: DEMO_PASSWORD }),
  });
  return (await res.json()).token;
}

async function call(token, urlPath, { method = 'GET', json, form } = {}) {
  const headers = { Authorization: `Bearer ${token}` };
  let body;
  if (json) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
  if (form) { body = new FormData(); for (const [k, v] of Object.entries(form)) body.append(k, v); }
  const res = await fetch(`${base}${urlPath}`, { method, headers, body });
  return { status: res.status, body: res.status === 204 ? null : await res.json() };
}

const createTicket = (token, fields) => call(token, '/api/tickets', { method: 'POST', form: fields });

async function resolveTicket(id, note = 'Đã xử lý xong.') {
  const agent = await login('agent.cuong@helpdesk.local');
  await call(agent, `/api/tickets/${id}/take`, { method: 'POST' });
  return call(agent, `/api/tickets/${id}/status`, { method: 'PATCH', json: { status: 'Resolved', comment: note } });
}

before(async () => {
  uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'helpdesk-s3-'));
  db = openDb(':memory:');
  seed(db);
  app = createApp({ db, uploadDir, clock });
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
  fs.rmSync(uploadDir, { recursive: true, force: true });
});

describe('US-08 Đồng hồ SLA theo mức ưu tiên', () => {
  it('TC-17 Tạo ticket High → hạn xử lý = lúc tạo + 4 giờ, hiển thị thời gian còn lại', async () => {
    const emp = await login('an.nguyen@helpdesk.local');
    const { body } = await createTicket(emp, { title: 'Máy chiếu phòng họp không lên', category: 'Phần cứng', priority: 'High' });
    const { sla } = body.ticket;
    assert.equal(sla.hours, 4);
    assert.equal(Date.parse(sla.dueAt) - Date.parse(body.ticket.createdAt), 4 * HOUR);
    assert.equal(sla.state, 'on_track');
    assert.equal(sla.text, 'Còn 4 giờ');
    advance(3.5 * HOUR); // còn 30 phút < 25% của 4 giờ
    const view = await call(emp, `/api/tickets/${body.ticket.id}`);
    assert.equal(view.body.ticket.sla.state, 'at_risk');
    assert.equal(view.body.ticket.sla.text, 'Còn 30 phút');
  });

  it('TC-18 Ticket Critical (2 giờ) chưa giải quyết sau 2 giờ 1 phút → đánh dấu Quá hạn ở hàng đợi', async () => {
    const emp = await login('binh.tran@helpdesk.local');
    const { body } = await createTicket(emp, { title: 'Máy chủ file không truy cập được', category: 'Phần cứng', priority: 'Critical' });
    assert.equal(body.ticket.sla.hours, 2);
    advance(2 * HOUR + 60 * 1000);
    const agent = await login('agent.cuong@helpdesk.local');
    const queue = await call(agent, '/api/tickets/queue');
    const t = queue.body.tickets.find((x) => x.id === body.ticket.id);
    assert.equal(t.sla.state, 'overdue');
    assert.equal(t.sla.text, 'Quá hạn 1 phút');
  });

  it('TC-19 Giải quyết trước hạn → Đạt SLA, đồng hồ dừng; giải quyết sau hạn → Trễ SLA', async () => {
    const emp = await login('an.nguyen@helpdesk.local');
    const fast = (await createTicket(emp, { title: 'Chuột không nhận', category: 'Phần cứng', priority: 'Medium' })).body.ticket;
    advance(2 * HOUR);
    await resolveTicket(fast.id);
    advance(48 * HOUR); // đã quá 24 giờ kể từ lúc tạo nhưng ticket đã giải quyết
    const after = await call(emp, `/api/tickets/${fast.id}`);
    assert.equal(after.body.ticket.sla.state, 'met');
    const slow = (await createTicket(emp, { title: 'Bàn phím liệt phím', category: 'Phần cứng', priority: 'Critical' })).body.ticket;
    advance(3 * HOUR);
    await resolveTicket(slow.id);
    const late = await call(emp, `/api/tickets/${slow.id}`);
    assert.equal(late.body.ticket.sla.state, 'breached');
  });
});

describe('US-09 Escalation ticket quá hạn', () => {
  it('TC-20 Ticket quá hạn → hệ thống escalation, ghi lịch sử, gửi email cho trưởng nhóm', async () => {
    const emp = await login('an.nguyen@helpdesk.local');
    const t = (await createTicket(emp, { title: 'Mất mạng cả tầng 4', category: 'Mạng', priority: 'Critical' })).body.ticket;
    advance(2 * HOUR + 10 * 60 * 1000);
    const result = await app.locals.runEscalation();
    const mine = result.escalated.find((e) => e.code === t.code);
    assert.ok(mine, 'Ticket quá hạn phải được escalation');
    assert.equal(mine.overdue, '10 phút');
    const lead = await login('lead.dung@helpdesk.local');
    const detail = await call(lead, `/api/tickets/${t.id}`);
    assert.ok(detail.body.ticket.sla.escalatedAt);
    assert.ok(detail.body.events.some((e) => e.type === 'escalated'));
    const mail = db.prepare("SELECT * FROM emails WHERE ticket_id = ? AND to_email = 'lead.dung@helpdesk.local'").get(t.id);
    assert.match(mail.subject, new RegExp(`\\[${t.code}\\] Quá hạn SLA`));
    assert.match(mail.body, /quá hạn SLA 10 phút/);
  });

  it('TC-21 Chạy escalation lần hai → không gửi trùng; ticket còn hạn hoặc đã giải quyết thì không escalation', async () => {
    const emp = await login('binh.tran@helpdesk.local');
    const fresh = (await createTicket(emp, { title: 'Cài phần mềm kế toán', category: 'Phần mềm', priority: 'Low' })).body.ticket;
    const done = (await createTicket(emp, { title: 'Đổi hộp mực máy in', category: 'Phần cứng', priority: 'Critical' })).body.ticket;
    await resolveTicket(done.id);
    advance(3 * HOUR); // fresh còn hạn (72 giờ); done đã giải quyết
    const mailsBefore = db.prepare('SELECT COUNT(*) AS n FROM emails').get().n;
    const first = await app.locals.runEscalation();
    const second = await app.locals.runEscalation();
    assert.equal(second.escalated.length, 0, 'Lần chạy thứ hai không escalation lại');
    const codes = first.escalated.map((e) => e.code);
    assert.ok(!codes.includes(fresh.code));
    assert.ok(!codes.includes(done.code));
    const mailsAfter = db.prepare('SELECT COUNT(*) AS n FROM emails').get().n;
    assert.equal(mailsAfter - mailsBefore, first.escalated.length, 'Mỗi ticket escalation đúng 1 email cho 1 trưởng nhóm');
  });
});

describe('US-10 Đánh giá kết quả xử lý', () => {
  it('TC-22 Người gửi đánh giá 5 sao kèm nhận xét sau khi đóng → lưu và hiển thị', async () => {
    const emp = await login('an.nguyen@helpdesk.local');
    const t = (await createTicket(emp, { title: 'Màn hình nhấp nháy', category: 'Phần cứng', priority: 'High' })).body.ticket;
    await resolveTicket(t.id, 'Đã thay cáp màn hình.');
    await call(emp, `/api/tickets/${t.id}/status`, { method: 'PATCH', json: { status: 'Closed' } });
    const before = await call(emp, `/api/tickets/${t.id}`);
    assert.equal(before.body.can.rate, true);
    const res = await call(emp, `/api/tickets/${t.id}/rating`, { method: 'POST', json: { score: 5, comment: 'Xử lý nhanh, rất hài lòng.' } });
    assert.equal(res.status, 201);
    assert.equal(res.body.ticket.rating.score, 5);
    const after = await call(emp, `/api/tickets/${t.id}`);
    assert.equal(after.body.can.rate, false);
    assert.equal(after.body.ticket.rating.comment, 'Xử lý nhanh, rất hài lòng.');
    assert.ok(after.body.events.some((e) => e.type === 'rated' && e.toValue === '5'));
  });

  it('TC-23 Quy tắc đánh giá: chưa đóng, người khác, đánh giá lần hai, số sao sai → bị từ chối', async () => {
    const emp = await login('an.nguyen@helpdesk.local');
    const t = (await createTicket(emp, { title: 'Loa máy tính rè', category: 'Phần cứng', priority: 'Low' })).body.ticket;
    const notClosed = await call(emp, `/api/tickets/${t.id}/rating`, { method: 'POST', json: { score: 4 } });
    assert.equal(notClosed.status, 400);
    await resolveTicket(t.id);
    await call(emp, `/api/tickets/${t.id}/status`, { method: 'PATCH', json: { status: 'Closed' } });
    const lead = await login('lead.dung@helpdesk.local');
    assert.equal((await call(lead, `/api/tickets/${t.id}/rating`, { method: 'POST', json: { score: 5 } })).status, 403);
    assert.equal((await call(emp, `/api/tickets/${t.id}/rating`, { method: 'POST', json: { score: 6 } })).status, 400);
    assert.equal((await call(emp, `/api/tickets/${t.id}/rating`, { method: 'POST', json: { score: 3 } })).status, 201);
    assert.equal((await call(emp, `/api/tickets/${t.id}/rating`, { method: 'POST', json: { score: 1 } })).status, 409);
  });
});

describe('US-08, US-09 Trang theo dõi SLA', () => {
  it('TC-24 Trưởng nhóm xem SLA: ticket quá hạn xếp đầu, có số liệu tổng hợp; nhân viên không xem được', async () => {
    const lead = await login('lead.dung@helpdesk.local');
    const { status, body } = await call(lead, '/api/sla');
    assert.equal(status, 200);
    assert.ok(body.summary.overdue >= 1);
    assert.equal(body.tickets[0].sla.state, 'overdue');
    const states = body.tickets.map((t) => t.sla.state);
    const rank = { overdue: 0, at_risk: 1, on_track: 2 };
    assert.deepEqual(states, [...states].sort((a, b) => rank[a] - rank[b]));
    assert.ok(body.summary.resolved >= 1);
    assert.equal(body.summary.ratingCount, 2);
    assert.equal(body.summary.ratingAvg, 4);
    const emp = await login('an.nguyen@helpdesk.local');
    assert.equal((await call(emp, '/api/sla')).status, 403);
    assert.equal((await call(await login('manager.hai@helpdesk.local'), '/api/sla')).status, 200);
  });
});
