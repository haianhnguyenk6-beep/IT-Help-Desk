// Tạo dữ liệu DEMO (giả lập) cho dashboard: 30 ngày hoạt động của bộ phận IT.
// Dữ liệu đi qua đúng các API của hệ thống (tạo, nhận, giải quyết, đóng, đánh giá, escalation)
// với một đồng hồ giả lập, nên mọi con số trên dashboard được tính bởi chính code của ứng dụng.
// Cách dùng:  node scripts/demo-data.js [đường-dẫn-db]   (mặc định data/demo.db; xóa file cũ trước khi tạo)
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { openDb } = require('../src/db');
const { createApp } = require('../src/app');
const { createMailer } = require('../src/mailer');
const { seed, DEMO_PASSWORD } = require('../src/seed');

const HOUR = 3600 * 1000;
const reportMode = process.argv[2] === '--report';
const DAYS = reportMode ? 30 : Number(process.env.DEMO_DAYS) || 30;

// Bộ sinh số ngẫu nhiên có hạt giống cố định → chạy lại cho ra đúng bộ dữ liệu cũ
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20261214);
const pick = (pairs) => { let r = rnd() * pairs.reduce((s, [, w]) => s + w, 0); for (const [v, w] of pairs) { r -= w; if (r < 0) return v; } return pairs.at(-1)[0]; };

const TITLES = {
  'Phần cứng': ['Máy in tầng 3 không in được', 'Màn hình nhấp nháy', 'Chuột không nhận', 'Laptop không sạc pin', 'Máy chiếu phòng họp không lên hình'],
  'Phần mềm': ['Cài phần mềm Adobe Reader', 'Excel báo lỗi khi mở file', 'Cập nhật Windows bị treo', 'Xin cài phần mềm vẽ sơ đồ'],
  'Mạng': ['Wi-Fi tầng 2 chập chờn', 'Không vào được ổ chung', 'VPN không kết nối', 'Mạng LAN phòng kế toán mất kết nối'],
  'Tài khoản': ['Quên mật khẩu email', 'Tài khoản bị khóa', 'Xin quyền truy cập thư mục dự án'],
};
const SLA_H = { Critical: 2, High: 4, Medium: 24, Low: 72 };
const AGENT_OF = { 'Phần cứng': 'agent.cuong', 'Phần mềm': 'agent.hoa', 'Mạng': 'agent.khanh', 'Tài khoản': 'agent.lan' };

async function populate(db, uploadDir, endMs) {
  let now = endMs - DAYS * 24 * HOUR;
  const app = createApp({ db, uploadDir, mailer: createMailer({ db, transport: null }), clock: () => new Date(now) });
  const server = await new Promise((resolve, reject) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
    listener.once('error', reject);
  });
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const tokens = {};
    const token = async (user) => {
      if (!tokens[user]) {
        const res = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `${user}@helpdesk.local`, password: DEMO_PASSWORD }) });
        tokens[user] = (await res.json()).token;
      }
      return tokens[user];
    };
    const call = async (user, url, opts = {}) => {
      const headers = { Authorization: `Bearer ${await token(user)}` };
      let body;
      if (opts.json) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(opts.json); }
      if (opts.form) { body = new FormData(); for (const [k, v] of Object.entries(opts.form)) body.append(k, v); }
      const res = await fetch(base + url, { method: opts.method || 'GET', headers, body });
      if (!res.ok) throw new Error(`Demo API returned HTTP ${res.status} for ${url}`);
      return res.status === 204 ? null : res.json();
    };

    // Kế hoạch sự kiện: mỗi ticket có giờ tạo, giờ nhận, giờ giải quyết, giờ đóng (nếu có)
    const events = [];
    for (let d = 0; d < DAYS; d += 1) {
      const dayStart = endMs - (DAYS - d) * 24 * HOUR;
      const weekday = new Date(dayStart + 7 * HOUR).getUTCDay(); // giờ Việt Nam
      const n = weekday === 0 || weekday === 6 ? Math.floor(rnd() * 2) : 2 + Math.floor(rnd() * 4);
      for (let i = 0; i < n; i += 1) {
        const created = dayStart + (1 + rnd() * 9) * HOUR; // 08:00–17:00 giờ VN (UTC+7 → 01:00–10:00 UTC)
        if (created > endMs - HOUR) continue;
        const category = pick([['Phần cứng', 35], ['Phần mềm', 25], ['Mạng', 25], ['Tài khoản', 15]]);
        const priority = pick([['Low', 30], ['Medium', 40], ['High', 22], ['Critical', 8]]);
        const requester = rnd() < 0.5 ? 'an.nguyen' : 'binh.tran';
        // Thời gian xử lý: phần lớn trong hạn, khoảng 15% trễ hạn
        const late = rnd() < 0.15;
        const resolveAfter = SLA_H[priority] * HOUR * (late ? 1.1 + rnd() * 0.8 : 0.15 + rnd() * 0.75);
        const takeAfter = Math.min(resolveAfter * 0.3, 0.5 * HOUR + rnd() * HOUR);
        const plan = { category, priority, requester, title: TITLES[category][Math.floor(rnd() * TITLES[category].length)] };
        events.push({ at: created, kind: 'create', plan });
        if (created + takeAfter < endMs) events.push({ at: created + takeAfter, kind: 'take', plan });
        if (created + resolveAfter < endMs) events.push({ at: created + resolveAfter, kind: 'resolve', plan });
        const closeAt = created + resolveAfter + (2 + rnd() * 20) * HOUR;
        if (closeAt < endMs && rnd() < 0.8) {
          events.push({ at: closeAt, kind: 'close', plan });
          if (rnd() < 0.6) plan.score = pick([[5, 45], [4, 35], [3, 12], [2, 5], [1, 3]]);
        }
      }
    }
    events.sort((a, b) => a.at - b.at);
    let lastEscalation = now;
    for (const e of events) {
      // Escalation chạy định kỳ như server thật (mỗi 15 phút giả lập để chạy nhanh)
      while (lastEscalation + 15 * 60 * 1000 <= e.at) { lastEscalation += 15 * 60 * 1000; now = lastEscalation; await app.locals.runEscalation(); }
      now = e.at;
      const p = e.plan;
      if (e.kind === 'create') {
        p.id = (await call(p.requester, '/api/tickets', { method: 'POST', form: { title: p.title, category: p.category, priority: p.priority, description: 'Dữ liệu demo' } })).ticket.id;
      } else if (e.kind === 'take') {
        await call(AGENT_OF[p.category], `/api/tickets/${p.id}/take`, { method: 'POST' });
      } else if (e.kind === 'resolve') {
        await call(AGENT_OF[p.category], `/api/tickets/${p.id}/status`, { method: 'PATCH', json: { status: 'Resolved', comment: 'Đã xử lý xong.' } });
      } else if (e.kind === 'close') {
        await call(p.requester, `/api/tickets/${p.id}/status`, { method: 'PATCH', json: { status: 'Closed' } });
        if (p.score) await call(p.requester, `/api/tickets/${p.id}/rating`, { method: 'POST', json: { score: p.score } });
      }
    }
    now = endMs;
    await app.locals.runEscalation();
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

async function main() {
  const dbFile = reportMode ? ':memory:' : path.resolve(process.argv[2] || path.join(__dirname, '..', 'data', 'demo.db'));
  if (!reportMode) {
    for (const file of [dbFile, dbFile + '-wal', dbFile + '-shm']) fs.rmSync(file, { force: true });
  }
  const db = openDb(dbFile);
  const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'helpdesk-demo-'));
  const endMs = reportMode ? Date.parse('2026-12-14T15:22:56.259Z') : Date.now();
  try {
    seed(db);
    await populate(db, uploadDir, endMs);
    const count = db.prepare('SELECT COUNT(*) AS n FROM tickets').get().n;
    console.log(`Đã tạo ${count} ticket demo trong ${DAYS} ngày.`);
    if (!reportMode) return;
    const started = Date.now();
    const app = createApp({
      db, uploadDir, mailer: createMailer({ db, transport: null }),
      clock: () => new Date(endMs + (Date.now() - started)),
    });
    await new Promise((resolve, reject) => {
      const port = Number(process.env.PORT ?? 3000);
      const server = app.listen(port, '127.0.0.1', () => {
        console.log('Demo báo cáo: http://127.0.0.1:' + server.address().port);
      });
      const timer = setInterval(() => app.locals.runEscalation().catch(console.error), 60000);
      const stop = () => server.close();
      process.once('SIGINT', stop);
      process.once('SIGTERM', stop);
      server.once('error', reject);
      server.once('close', () => { clearInterval(timer); resolve(); });
      server.once('error', () => clearInterval(timer));
    });
  } finally {
    db.close();
    fs.rmSync(uploadDir, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
