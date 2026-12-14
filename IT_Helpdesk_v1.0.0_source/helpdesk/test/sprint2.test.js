// Test tự động Sprint 2: TC-09 đến TC-16 viết từ acceptance criteria của US-05, US-06, US-07
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const { openDb } = require('../src/db');
const { createApp } = require('../src/app');
const { createMailer } = require('../src/mailer');
const { seed, DEMO_PASSWORD } = require('../src/seed');

const servers = [];
const dirs = [];

async function start(mailerFactory) {
  const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'helpdesk-s2-'));
  dirs.push(uploadDir);
  const db = openDb(':memory:');
  seed(db);
  const app = createApp({ db, uploadDir, ...(mailerFactory ? { mailer: mailerFactory(db) } : {}) });
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  servers.push(server);
  return { db, base: `http://127.0.0.1:${server.address().port}` };
}

function client(base) {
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
  return { login, call, createTicket };
}

let env;
let c;
before(async () => {
  env = await start();
  c = client(env.base);
});

after(() => {
  servers.forEach((s) => s.close());
  dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true }));
});

describe('US-05 Phân công tự động theo danh mục', () => {
  it('TC-09 Nhân viên tạo ticket Phần cứng → ticket vào hàng đợi Nhóm Phần cứng', async () => {
    const emp = await c.login('an.nguyen@helpdesk.local');
    const { status, body } = await c.createTicket(emp, { title: 'Máy in tầng 3 kẹt giấy', category: 'Phần cứng', priority: 'High' });
    assert.equal(status, 201);
    assert.equal(body.ticket.team.name, 'Nhóm Phần cứng');
    const agent = await c.login('agent.cuong@helpdesk.local');
    const queue = await c.call(agent, '/api/tickets/queue');
    assert.equal(queue.body.team.name, 'Nhóm Phần cứng');
    assert.ok(queue.body.tickets.some((t) => t.id === body.ticket.id));
  });

  it('TC-10 Agent Nhóm Mạng không thấy và không nhận được ticket Phần cứng', async () => {
    const emp = await c.login('an.nguyen@helpdesk.local');
    const { body } = await c.createTicket(emp, { title: 'Bàn phím bị liệt phím', category: 'Phần cứng', priority: 'Low' });
    const netAgent = await c.login('agent.khanh@helpdesk.local');
    const queue = await c.call(netAgent, '/api/tickets/queue');
    assert.ok(!queue.body.tickets.some((t) => t.id === body.ticket.id));
    const take = await c.call(netAgent, `/api/tickets/${body.ticket.id}/take`, { method: 'POST' });
    assert.equal(take.status, 403);
  });

  it('TC-11 Ticket bị phân sai nhóm → trưởng nhóm chuyển sang Nhóm Mạng, ticket rời hàng đợi cũ', async () => {
    const emp = await c.login('binh.tran@helpdesk.local');
    // Nhân viên chọn nhầm danh mục Phần cứng cho sự cố Wi-Fi
    const { body } = await c.createTicket(emp, { title: 'Wi-Fi phòng họp chập chờn', category: 'Phần cứng', priority: 'Medium' });
    const lead = await c.login('lead.dung@helpdesk.local');
    const teams = (await c.call(lead, '/api/teams')).body.teams;
    const network = teams.find((t) => t.name === 'Nhóm Mạng');
    const res = await c.call(lead, `/api/tickets/${body.ticket.id}/reassign`, { method: 'POST', json: { teamId: network.id } });
    assert.equal(res.status, 200);
    assert.equal(res.body.ticket.team.name, 'Nhóm Mạng');
    const hwQueue = await c.call(await c.login('agent.cuong@helpdesk.local'), '/api/tickets/queue');
    assert.ok(!hwQueue.body.tickets.some((t) => t.id === body.ticket.id));
    const netQueue = await c.call(await c.login('agent.khanh@helpdesk.local'), '/api/tickets/queue');
    assert.ok(netQueue.body.tickets.some((t) => t.id === body.ticket.id));
    const agentTry = await c.call(await c.login('agent.khanh@helpdesk.local'), `/api/tickets/${body.ticket.id}/reassign`, { method: 'POST', json: { teamId: teams[0].id } });
    assert.equal(agentTry.status, 403);
  });
});

describe('US-06 Cập nhật trạng thái và bình luận', () => {
  it('TC-12 Agent đang xử lý đổi sang Resolved kèm ghi chú → người gửi thấy trạng thái và ghi chú mới', async () => {
    const emp = await c.login('an.nguyen@helpdesk.local');
    const { body } = await c.createTicket(emp, { title: 'Chuột không nhận', category: 'Phần cứng', priority: 'Medium' });
    const agent = await c.login('agent.cuong@helpdesk.local');
    await c.call(agent, `/api/tickets/${body.ticket.id}/take`, { method: 'POST' });
    const res = await c.call(agent, `/api/tickets/${body.ticket.id}/status`, {
      method: 'PATCH', json: { status: 'Resolved', comment: 'Đã thay chuột mới tại bàn.' },
    });
    assert.equal(res.status, 200);
    const view = await c.call(emp, `/api/tickets/${body.ticket.id}`);
    assert.equal(view.body.ticket.status, 'Resolved');
    assert.ok(view.body.comments.some((m) => m.body === 'Đã thay chuột mới tại bàn.'));
    assert.ok(view.body.events.some((e) => e.type === 'status' && e.toValue === 'Resolved'));
    // Người gửi xác nhận xong → Closed
    const close = await c.call(emp, `/api/tickets/${body.ticket.id}/status`, { method: 'PATCH', json: { status: 'Closed' } });
    assert.equal(close.body.ticket.status, 'Closed');
  });

  it('TC-13 Agent không được giao ticket thì không đổi được trạng thái', async () => {
    const emp = await c.login('an.nguyen@helpdesk.local');
    const { body } = await c.createTicket(emp, { title: 'Không in được 2 mặt', category: 'Phần cứng', priority: 'Low' });
    await c.call(await c.login('agent.cuong@helpdesk.local'), `/api/tickets/${body.ticket.id}/take`, { method: 'POST' });
    const other = await c.login('agent.khanh@helpdesk.local');
    const res = await c.call(other, `/api/tickets/${body.ticket.id}/status`, { method: 'PATCH', json: { status: 'Resolved', comment: 'x' } });
    assert.equal(res.status, 403);
  });

  it('TC-14 Chuyển trạng thái sai quy trình hoặc thiếu ghi chú → bị từ chối, bình luận trống bị từ chối', async () => {
    const emp = await c.login('binh.tran@helpdesk.local');
    const { body } = await c.createTicket(emp, { title: 'Loa máy tính rè', category: 'Phần cứng', priority: 'Low' });
    const agent = await c.login('agent.cuong@helpdesk.local');
    const skip = await c.call(agent, `/api/tickets/${body.ticket.id}/status`, { method: 'PATCH', json: { status: 'Resolved', comment: 'xong' } });
    assert.equal(skip.status, 400); // New → Resolved không hợp lệ
    await c.call(agent, `/api/tickets/${body.ticket.id}/take`, { method: 'POST' });
    const noNote = await c.call(agent, `/api/tickets/${body.ticket.id}/status`, { method: 'PATCH', json: { status: 'Resolved', comment: '  ' } });
    assert.equal(noNote.status, 400);
    assert.match(noNote.body.error, /ghi chú/);
    const empty = await c.call(emp, `/api/tickets/${body.ticket.id}/comments`, { method: 'POST', json: { body: '' } });
    assert.equal(empty.status, 400);
    const ok = await c.call(emp, `/api/tickets/${body.ticket.id}/comments`, { method: 'POST', json: { body: 'Loa bị rè ở cả hai tai nghe.' } });
    assert.equal(ok.status, 201);
  });
});

describe('US-07 Email thông báo khi đổi trạng thái', () => {
  it('TC-15 Agent đổi trạng thái → người gửi nhận email có mã ticket và trạng thái mới', async () => {
    const emp = await c.login('an.nguyen@helpdesk.local');
    const { body } = await c.createTicket(emp, { title: 'Màn hình nhấp nháy', category: 'Phần cứng', priority: 'High' });
    const agent = await c.login('agent.cuong@helpdesk.local');
    const take = await c.call(agent, `/api/tickets/${body.ticket.id}/take`, { method: 'POST' });
    assert.equal(take.body.email.status, 'logged');
    await c.call(agent, `/api/tickets/${body.ticket.id}/status`, { method: 'PATCH', json: { status: 'Resolved', comment: 'Đã thay cáp màn hình.' } });
    const mails = env.db.prepare('SELECT * FROM emails WHERE ticket_id = ? ORDER BY id').all(body.ticket.id);
    assert.equal(mails.length, 2);
    assert.equal(mails[1].to_email, 'an.nguyen@helpdesk.local');
    assert.match(mails[1].subject, new RegExp(`\\[${body.ticket.code}\\] Trạng thái: Đã giải quyết`));
    assert.match(mails[1].body, /Đã thay cáp màn hình/);
    const lead = await c.login('lead.dung@helpdesk.local');
    const outbox = await c.call(lead, '/api/emails');
    assert.equal(outbox.status, 200);
    assert.ok(outbox.body.emails.length >= 2);
    assert.equal((await c.call(emp, '/api/emails')).status, 403);
  });

  it('TC-16 Máy chủ email lỗi → trạng thái vẫn được cập nhật, email ghi nhận lỗi', async () => {
    const broken = await start((db) => createMailer({ db, transport: { mode: 'smtp', send: async () => { throw new Error('SMTP timeout'); } } }));
    const b = client(broken.base);
    const emp = await b.login('an.nguyen@helpdesk.local');
    const { body } = await b.createTicket(emp, { title: 'Ổ cứng kêu to', category: 'Phần cứng', priority: 'Critical' });
    const agent = await b.login('agent.cuong@helpdesk.local');
    const take = await b.call(agent, `/api/tickets/${body.ticket.id}/take`, { method: 'POST' });
    assert.equal(take.status, 200);
    assert.equal(take.body.ticket.status, 'In Progress');
    assert.equal(take.body.email.status, 'failed');
    const row = broken.db.prepare('SELECT status, error FROM emails WHERE ticket_id = ?').get(body.ticket.id);
    assert.equal(row.status, 'failed');
    assert.match(row.error, /SMTP timeout/);
  });
});
