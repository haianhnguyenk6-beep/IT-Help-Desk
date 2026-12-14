// Test tự động Sprint 1: TC-01 đến TC-08 viết từ acceptance criteria của US-01 đến US-04
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const { openDb } = require('../src/db');
const { createApp } = require('../src/app');
const { seed, DEMO_PASSWORD } = require('../src/seed');

let server;
let base;
let uploadDir;

async function login(email, password = DEMO_PASSWORD) {
  const res = await fetch(`${base}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
  });
  return { status: res.status, body: await res.json() };
}

async function call(token, urlPath, options = {}) {
  const res = await fetch(`${base}${urlPath}`, { ...options, headers: { Authorization: `Bearer ${token}`, ...(options.headers || {}) } });
  return { status: res.status, body: res.status === 204 ? null : await res.json() };
}

function ticketForm(fields, file) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  if (file) fd.append('attachment', new Blob([file.content], { type: file.type }), file.name);
  return fd;
}

before(async () => {
  uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'helpdesk-test-'));
  const db = openDb(':memory:');
  seed(db);
  const app = createApp({ db, uploadDir });
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
  fs.rmSync(uploadDir, { recursive: true, force: true });
});

describe('US-01 Đăng nhập', () => {
  it('TC-01 Đăng nhập bằng tài khoản employee hợp lệ → vào trang của employee', async () => {
    const { status, body } = await login('an.nguyen@helpdesk.local');
    assert.equal(status, 200);
    assert.ok(body.token);
    assert.equal(body.user.role, 'employee');
    const me = await call(body.token, '/api/me');
    assert.equal(me.body.user.email, 'an.nguyen@helpdesk.local');
  });

  it('TC-02 Đăng nhập với mật khẩu sai → báo lỗi, không vào được hệ thống', async () => {
    const { status, body } = await login('an.nguyen@helpdesk.local', 'sai-mat-khau');
    assert.equal(status, 401);
    assert.equal(body.token, undefined);
    assert.match(body.error, /không đúng/);
  });
});

describe('US-02 Tạo ticket', () => {
  it('TC-03 Điền đủ thông tin, đính kèm ảnh, bấm Gửi → ticket có mã số, trạng thái New', async () => {
    const { body: { token } } = await login('an.nguyen@helpdesk.local');
    const res = await call(token, '/api/tickets', {
      method: 'POST',
      body: ticketForm(
        { title: 'Máy in tầng 3 không in được', description: 'Báo lỗi kẹt giấy', category: 'Phần cứng', priority: 'High' },
        { name: 'loi-may-in.png', type: 'image/png', content: Buffer.from([0x89, 0x50, 0x4e, 0x47]) },
      ),
    });
    assert.equal(res.status, 201);
    assert.match(res.body.ticket.code, /^HD-\d{4}$/);
    assert.equal(res.body.ticket.status, 'New');
    assert.equal(res.body.ticket.attachment.name, 'loi-may-in.png');
  });

  it('TC-04 Bỏ trống tiêu đề, bấm Gửi → báo thiếu thông tin, không tạo ticket', async () => {
    const { body: { token } } = await login('an.nguyen@helpdesk.local');
    const before = await call(token, '/api/tickets/mine');
    const res = await call(token, '/api/tickets', {
      method: 'POST', body: ticketForm({ title: '   ', category: 'Phần mềm', priority: 'Low' }),
    });
    assert.equal(res.status, 400);
    assert.match(res.body.error, /Tiêu đề là bắt buộc/);
    const afterList = await call(token, '/api/tickets/mine');
    assert.equal(afterList.body.tickets.length, before.body.tickets.length);
  });
});

describe('US-03 Xem trạng thái ticket', () => {
  it('TC-05 Employee A gửi 2 ticket → thấy đúng 2 ticket với mã, tiêu đề, trạng thái, ngày tạo', async () => {
    const { body: { token } } = await login('an.nguyen@helpdesk.local');
    await call(token, '/api/tickets', { method: 'POST', body: ticketForm({ title: 'Không truy cập được Wi-Fi', category: 'Mạng', priority: 'Medium' }) });
    const { body } = await call(token, '/api/tickets/mine');
    // Employee A đã có 1 ticket từ TC-03 và thêm 1 ticket ở đây
    assert.equal(body.tickets.length, 2);
    for (const t of body.tickets) {
      assert.ok(t.code && t.title && t.status && t.createdAt);
    }
  });

  it('TC-06 Employee B mở Ticket của tôi → không thấy ticket của Employee A', async () => {
    const { body: { token } } = await login('binh.tran@helpdesk.local');
    const { body } = await call(token, '/api/tickets/mine');
    assert.equal(body.tickets.length, 0);
    const other = await call(token, '/api/tickets/1');
    assert.equal(other.status, 403);
  });
});

describe('US-04 Hàng đợi ticket', () => {
  it('TC-07 Có ticket High và Low → ticket High hiển thị trước ticket Low', async () => {
    const { body: { token: emp } } = await login('binh.tran@helpdesk.local');
    // Sprint 2 (US-05): agent chỉ thấy ticket của nhóm mình, nên cả hai ticket dùng danh mục Phần cứng (nhóm của agent Cường)
    await call(emp, '/api/tickets', { method: 'POST', body: ticketForm({ title: 'Chuột không dùng được', category: 'Phần cứng', priority: 'Low' }) });
    await call(emp, '/api/tickets', { method: 'POST', body: ticketForm({ title: 'Màn hình phòng họp không lên hình', category: 'Phần cứng', priority: 'High' }) });
    const { body: { token: agent } } = await login('agent.cuong@helpdesk.local');
    const { status, body } = await call(agent, '/api/tickets/queue');
    assert.equal(status, 200);
    const order = body.tickets.map((t) => t.priority);
    assert.ok(order.indexOf('High') < order.indexOf('Low'), `Thứ tự hiện tại: ${order.join(', ')}`);
    const employeeTry = await call(emp, '/api/tickets/queue');
    assert.equal(employeeTry.status, 403);
  });

  it('TC-08 Agent bấm Nhận xử lý → ticket chuyển In Progress, gán cho agent, rời hàng đợi New', async () => {
    const { body: { token: agent, user } } = await login('agent.cuong@helpdesk.local');
    const queue = await call(agent, '/api/tickets/queue');
    const first = queue.body.tickets[0];
    const res = await call(agent, `/api/tickets/${first.id}/take`, { method: 'POST' });
    assert.equal(res.status, 200);
    assert.equal(res.body.ticket.status, 'In Progress');
    assert.equal(res.body.ticket.assignee.id, user.id);
    const after = await call(agent, '/api/tickets/queue');
    assert.ok(!after.body.tickets.some((t) => t.id === first.id));
    const again = await call(agent, `/api/tickets/${first.id}/take`, { method: 'POST' });
    assert.equal(again.status, 409);
  });
});
