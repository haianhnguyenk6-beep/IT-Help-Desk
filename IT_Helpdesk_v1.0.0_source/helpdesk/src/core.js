// Five course requirements: intake, category, individual ownership, status, statistics.
const express = require('express');
const path = require('node:path');
const crypto = require('node:crypto');
const { CATEGORIES, PRIORITIES, verifyPassword, teamForCategory } = require('./db');
const { DEMO_USERS } = require('./seed');

function createCore({ db, clock = () => new Date() }) {
  const app = express();
  const now = () => clock().toISOString();
  app.use(express.json());
  app.use(express.static(path.join(__dirname, '..', 'core-ui')));

  app.get('/api/meta', (_req, res) => {
    res.json({
      categories: CATEGORIES,
      priorities: PRIORITIES,
      profiles: DEMO_USERS.map((u) => ({ email: u.email, role: u.role, team: u.teamName || '' })),
    });
  });
  app.post('/api/auth/login', (req, res) => {
    const user = db.prepare('SELECT * FROM users WHERE email=?').get(
      String(req.body?.email || '')
        .trim()
        .toLowerCase(),
    );
    if (!user || !verifyPassword(String(req.body?.password || ''), user.password_hash)) {
      return res.status(401).json({ error: 'Thông tin đăng nhập chưa đúng.' });
    }
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions(token,user_id,created_at) VALUES(?,?,?)').run(token, user.id, now());
    res.json({ token, user: { id: user.id, role: user.role, name: user.full_name } });
  });
  app.use('/api', (req, res, next) => {
    const token = (req.get('Authorization') || '').replace(/^Bearer /, '');
    const user = db
      .prepare('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?')
      .get(token);
    if (!user) return res.status(401).json({ error: 'Bạn cần đăng nhập.' });
    req.user = user;
    req.token = token;
    next();
  });
  app.post('/api/auth/logout', (req, res) => {
    db.prepare('DELETE FROM sessions WHERE token=?').run(req.token);
    res.sendStatus(204);
  });
  // Một phiếu có thể đã vào nhóm nhưng chưa có kỹ thuật viên nhận.
  const select = `SELECT t.id,t.code,t.title,t.description,t.category,t.priority,t.status,t.created_at,t.resolved_at,
    t.requester_id,t.team_id,t.assignee_id,tm.name AS team,a.full_name AS assignee,
    (SELECT body FROM comments c WHERE c.ticket_id=t.id ORDER BY c.id DESC LIMIT 1) AS note
    FROM tickets t LEFT JOIN teams tm ON tm.id=t.team_id LEFT JOIN users a ON a.id=t.assignee_id`;
  const byId = (id) => db.prepare(select + ' WHERE t.id=?').get(id);
  const event = db.prepare(
    'INSERT INTO ticket_events(ticket_id,actor_id,type,from_value,to_value,created_at) VALUES(?,?,?,?,?,?)',
  );
  // Ghi thay đổi và lịch sử cùng nhau. Lỗi ở một bước sẽ hoàn tác cả lần ghi.
  function atomic(write) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = write();
      db.exec('COMMIT');
      return result;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  // 1. Tạo phiếu và phân loại theo nhóm.
  app.post('/api/tickets', (req, res) => {
    if (req.user.role !== 'employee')
      return res.status(403).json({ error: 'Hãy dùng tài khoản nhân viên để gửi phiếu.' });
    const { category, priority = 'Medium' } = req.body || {};
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const description = req.body?.description ?? '';
    if (
      !title ||
      title.length > 200 ||
      typeof description !== 'string' ||
      description.length > 2000 ||
      !CATEGORIES.includes(category) ||
      !PRIORITIES.includes(priority)
    ) {
      return res
        .status(400)
        .json({
          error: 'Kiểm tra tiêu đề (1–200 ký tự), mô tả (tối đa 2.000 ký tự), danh mục và ưu tiên.',
        });
    }
    const ts = now(),
      team = teamForCategory(db, category);
    if (team == null) return res.status(409).json({ error: 'Danh mục chưa có nhóm phụ trách.' });
    const id = atomic(() => {
      const row = db
        .prepare(
          `INSERT INTO tickets(title,description,category,priority,status,requester_id,team_id,created_at,updated_at)
        VALUES(?,?,?,?,'New',?,?,?,?)`,
        )
        .run(title, description.trim(), category, priority, req.user.id, team, ts, ts);
      const id = Number(row.lastInsertRowid);
      db.prepare('UPDATE tickets SET code=? WHERE id=?').run('HD-' + String(id).padStart(4, '0'), id);
      event.run(id, req.user.id, 'created', null, 'New', ts);
      return id;
    });
    res.status(201).json(byId(id));
  });
  app.get('/api/tickets', (req, res) => {
    const u = req.user;
    const order = ' ORDER BY t.id DESC';
    if (u.role === 'employee')
      return res.json(db.prepare(select + ' WHERE t.requester_id=?' + order).all(u.id));
    if (u.role === 'agent')
      return res.json(
        db
          .prepare(
            select +
              ` WHERE t.team_id=? ORDER BY CASE t.status WHEN 'New' THEN 0 WHEN 'In Progress' THEN 1 ELSE 2 END,
      CASE t.priority WHEN 'Critical' THEN 0 WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END,t.created_at,t.id`,
          )
          .all(u.team_id),
      );
    res.json(db.prepare(select + order).all());
  });
  // 2. Chỉ yêu cầu đầu tiên còn thấy phiếu New mới ghi được người nhận.
  app.post('/api/tickets/:id/take', (req, res) => {
    const t = byId(req.params.id),
      u = req.user;
    if (!t) return res.status(404).json({ error: 'Không tìm thấy phiếu.' });
    if (u.role !== 'teamlead' && !(u.role === 'agent' && u.team_id === t.team_id))
      return res.status(403).json({ error: 'Phiếu thuộc nhóm khác hoặc bạn không có quyền nhận.' });
    const ts = now();
    const changed = atomic(() => {
      const r = db
        .prepare(
          "UPDATE tickets SET assignee_id=?,status='In Progress',updated_at=? WHERE id=? AND status='New'",
        )
        .run(u.id, ts, t.id);
      if (r.changes) event.run(t.id, u.id, 'status', 'New', 'In Progress', ts);
      return r.changes;
    });
    if (!changed) return res.status(409).json({ error: 'Phiếu đã được nhận.' });
    res.json(byId(t.id));
  });
  app.patch('/api/tickets/:id/status', (req, res) => {
    const t = byId(req.params.id),
      u = req.user;
    if (!t) return res.status(404).json({ error: 'Không tìm thấy phiếu.' });
    const to = req.body?.status;
    const note = typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';
    const resolve = to === 'Resolved';
    if (!(resolve && t.status === 'In Progress') && !(to === 'Closed' && t.status === 'Resolved')) {
      return res.status(400).json({ error: 'Trạng thái hiện tại chưa cho phép thao tác này.' });
    }
    if (u.role !== 'teamlead' && (resolve ? t.assignee_id !== u.id : t.requester_id !== u.id)) {
      return res.status(403).json({ error: 'Bạn không có quyền thực hiện bước này.' });
    }
    if (resolve && (!note || note.length > 2000))
      return res.status(400).json({ error: 'Nhập cách khắc phục (1–2.000 ký tự).' });
    const ts = now();
    const changed = atomic(() => {
      const r = db
        .prepare('UPDATE tickets SET status=?,resolved_at=?,updated_at=? WHERE id=? AND status=?')
        .run(to, resolve ? ts : t.resolved_at, ts, t.id, t.status);
      if (!r.changes) return false;
      event.run(t.id, u.id, 'status', t.status, to, ts);
      if (resolve)
        db.prepare('INSERT INTO comments(ticket_id,author_id,body,created_at) VALUES(?,?,?,?)').run(
          t.id,
          u.id,
          note,
          ts,
        );
      return true;
    });
    if (!changed) return res.status(409).json({ error: 'Phiếu vừa được cập nhật. Hãy tải lại.' });
    res.json(byId(t.id));
  });
  // 3. Đóng phiếu giữ mốc giải quyết. Chỉ tính trung bình trên phiếu đã xử lý.
  app.get('/api/dashboard', (req, res) => {
    if (!['teamlead', 'manager'].includes(req.user.role))
      return res.status(403).json({ error: 'Chỉ trưởng nhóm hoặc quản lý xem thống kê.' });
    const s = db
      .prepare(
        `SELECT COUNT(*) AS total,
      COUNT(CASE WHEN status IN ('New','In Progress') THEN 1 END) AS open,
      COUNT(CASE WHEN status IN ('Resolved','Closed') THEN 1 END) AS resolved,
      ROUND(AVG(CASE WHEN status IN ('Resolved','Closed') THEN 24*(julianday(resolved_at)-julianday(created_at)) END),1) AS avgHours
      FROM tickets`,
      )
      .get();
    res.json(s);
  });
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Không tìm thấy chức năng.' }));
  app.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.type === 'entity.parse.failed')
      return res.status(400).json({ error: 'Dữ liệu JSON chưa hợp lệ.' });
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Dữ liệu quá lớn.' });
    console.error('Helpdesk:', error.message);
    res.status(500).json({ error: 'Không thể hoàn tất thao tác. Hãy thử lại.' });
  });
  return app;
}
module.exports = { createCore };
