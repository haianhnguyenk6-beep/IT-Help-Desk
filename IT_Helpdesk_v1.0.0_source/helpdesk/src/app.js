// Ứng dụng Express:
// Sprint 1 (US-01 đến US-04), Sprint 2 (US-05 đến US-07), Sprint 3 (US-08 đến US-10),
// Sprint 4 (US-11 dashboard quản lý) và giao diện web
const express = require('express');
const multer = require('multer');
const crypto = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');
const {
  CATEGORIES, PRIORITIES, PRIORITY_RANK, SLA_HOURS, verifyPassword, teamForCategory, dueDate,
} = require('./db');
const { createMailer } = require('./mailer');
const { buildDashboard, ticketsCsv, ALLOWED_DAYS } = require('./reports');

const STAFF_ROLES = ['agent', 'teamlead'];
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'application/pdf', 'text/plain'];
const MAX_COMMENT = 2000;
const MINE_LIMIT = 200;
// US-11 + R-6: dashboard tính lại khi dữ liệu đổi hoặc sau tối đa 1 phút (các chỉ số quá hạn phụ thuộc thời gian)
const DASHBOARD_TTL_MS = 60 * 1000;
// US-08: còn dưới 25% thời gian SLA thì coi là "sắp quá hạn"
const AT_RISK_RATIO = 0.25;

// US-06: các bước chuyển trạng thái hợp lệ và ai được làm
// (New → In Progress đi qua nút "Nhận xử lý" của US-04)
const TRANSITIONS = {
  'In Progress>Resolved': { who: ['assignee', 'teamlead'], needComment: true },
  'Resolved>Closed': { who: ['requester', 'teamlead'], needComment: false },
  'Resolved>In Progress': { who: ['requester', 'assignee', 'teamlead'], needComment: true },
};

function durationText(ms) {
  const minutes = Math.max(1, Math.round(Math.abs(ms) / 60000));
  const d = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = minutes % 60;
  if (d > 0) return `${d} ngày${h ? ` ${h} giờ` : ''}`;
  if (h > 0) return `${h} giờ${m ? ` ${m} phút` : ''}`;
  return `${m} phút`;
}

function createApp({ db, uploadDir, mailer = createMailer({ db }), clock = () => new Date() }) {
  fs.mkdirSync(uploadDir, { recursive: true });
  const app = express();
  app.use(express.json());
  app.use(express.static(path.join(__dirname, '..', 'public')));

  const now = () => clock().toISOString();

  // ---------- US-08: tình trạng SLA của một ticket ----------
  function slaOf(row, nowMs = clock().getTime()) {
    if (!row.due_at) return null;
    const due = Date.parse(row.due_at);
    const total = SLA_HOURS[row.priority] * 3600 * 1000;
    const base = { dueAt: row.due_at, hours: SLA_HOURS[row.priority], escalatedAt: row.escalated_at || null };
    if (row.resolved_at) {
      const met = Date.parse(row.resolved_at) <= due;
      return { ...base, state: met ? 'met' : 'breached', resolvedAt: row.resolved_at, remainingMs: null };
    }
    const remaining = due - nowMs;
    let state = 'on_track';
    if (remaining < 0) state = 'overdue';
    else if (remaining <= total * AT_RISK_RATIO) state = 'at_risk';
    return { ...base, state, remainingMs: remaining, text: remaining < 0 ? `Quá hạn ${durationText(remaining)}` : `Còn ${durationText(remaining)}` };
  }

  function publicTicket(row) {
    return {
      id: row.id,
      code: row.code,
      title: row.title,
      description: row.description,
      category: row.category,
      priority: row.priority,
      status: row.status,
      team: row.team_id ? { id: row.team_id, name: row.team_name } : null,
      requester: row.requester_name ? { id: row.requester_id, name: row.requester_name } : { id: row.requester_id },
      assignee: row.assignee_id ? { id: row.assignee_id, name: row.assignee_name } : null,
      attachment: row.attachment_name ? { name: row.attachment_name, url: `/api/tickets/${row.id}/attachment` } : null,
      sla: slaOf(row),
      rating: row.rating ? { score: row.rating, comment: row.rating_comment, ratedAt: row.rated_at } : null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  const upload = multer({
    storage: multer.diskStorage({
      destination: uploadDir,
      filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}${path.extname(file.originalname)}`),
    }),
    limits: { fileSize: MAX_FILE_BYTES },
    fileFilter: (_req, file, cb) => {
      if (ALLOWED_TYPES.includes(file.mimetype)) return cb(null, true);
      const err = new Error('Chỉ chấp nhận ảnh (PNG, JPG, GIF), PDF hoặc file văn bản.');
      err.status = 400;
      return cb(err);
    },
  });

  const selectTicket = `
    SELECT t.*, r.full_name AS requester_name, a.full_name AS assignee_name, tm.name AS team_name
    FROM tickets t
    JOIN users r ON r.id = t.requester_id
    LEFT JOIN users a ON a.id = t.assignee_id
    LEFT JOIN teams tm ON tm.id = t.team_id`;
  const getTicket = (id) => db.prepare(`${selectTicket} WHERE t.id = ?`).get(id);
  const insertEvent = db.prepare(`INSERT INTO ticket_events (ticket_id, actor_id, type, from_value, to_value, created_at)
                                  VALUES (?, ?, ?, ?, ?, ?)`);
  // Mọi thay đổi dữ liệu ticket đều ghi một sự kiện → dùng làm "phiên bản dữ liệu" để làm mới cache dashboard (US-11)
  let dataVersion = 0;
  const addEvent = { run: (...args) => { dataVersion += 1; return insertEvent.run(...args); } };
  const addComment = db.prepare('INSERT INTO comments (ticket_id, author_id, body, created_at) VALUES (?, ?, ?, ?)');

  // Đổi trạng thái + ghi lịch sử + gửi email cho người gửi (US-06, US-07); dừng/chạy lại đồng hồ SLA (US-08)
  async function changeStatus(row, toStatus, actor, comment) {
    const ts = now();
    const assignee = toStatus === 'In Progress' && row.status === 'New' ? actor.id : row.assignee_id;
    let resolvedAt = row.resolved_at || null;
    if (toStatus === 'Resolved') resolvedAt = ts;
    if (row.status === 'Resolved' && toStatus === 'In Progress') resolvedAt = null; // mở lại: SLA chạy tiếp
    db.prepare('UPDATE tickets SET status = ?, assignee_id = ?, resolved_at = ?, updated_at = ? WHERE id = ?')
      .run(toStatus, assignee, resolvedAt, ts, row.id);
    addEvent.run(row.id, actor.id, 'status', row.status, toStatus, ts);
    if (comment) addComment.run(row.id, actor.id, comment, ts);
    let email = null;
    if (actor.id !== row.requester_id) {
      const requester = db.prepare('SELECT full_name AS name, email FROM users WHERE id = ?').get(row.requester_id);
      try {
        email = await mailer.statusChanged({
          ticket: row, requester, fromStatus: row.status, toStatus, actorName: actor.name, comment,
        });
      } catch (err) {
        email = { status: 'failed', error: String(err.message || err) };
      }
    }
    return { ticket: publicTicket(getTicket(row.id)), email };
  }

  // ---------- US-09: escalation ticket quá hạn SLA ----------
  // Chạy định kỳ (server.js gọi mỗi phút) hoặc khi trưởng nhóm bấm "Kiểm tra ngay".
  // Mỗi ticket chỉ escalation một lần; ticket đã giải quyết thì không escalation.
  async function runEscalation() {
    const ts = now();
    const rows = db.prepare(`${selectTicket}
      WHERE t.status IN ('New', 'In Progress') AND t.escalated_at IS NULL AND t.due_at < ?
      ORDER BY t.due_at`).all(ts);
    const leads = db.prepare("SELECT full_name AS name, email FROM users WHERE role = 'teamlead'").all();
    const result = [];
    for (const row of rows) {
      // Đánh dấu trước khi gửi mail để lần chạy song song không escalation trùng
      const marked = db.prepare('UPDATE tickets SET escalated_at = ? WHERE id = ? AND escalated_at IS NULL').run(ts, row.id);
      if (marked.changes === 0) continue; // eslint-disable-line no-continue
      addEvent.run(row.id, null, 'escalated', row.due_at, String(leads.length), ts);
      const overdueText = durationText(Date.parse(ts) - Date.parse(row.due_at));
      const emails = [];
      for (const lead of leads) {
        try {
          // eslint-disable-next-line no-await-in-loop
          emails.push(await mailer.escalated({ ticket: row, lead, teamName: row.team_name, dueAt: row.due_at, overdueText }));
        } catch (err) {
          emails.push({ status: 'failed', error: String(err.message || err) });
        }
      }
      result.push({ code: row.code, overdue: overdueText, emails: emails.length });
    }
    return { checkedAt: ts, escalated: result };
  }
  app.locals.runEscalation = runEscalation;

  // ---------- Xác thực (US-01) ----------
  function authenticate(req, res, next) {
    const header = req.get('authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Bạn cần đăng nhập.' });
    const user = db.prepare(`
      SELECT u.id, u.email, u.full_name, u.role, u.team_id, tm.name AS team_name FROM sessions s
      JOIN users u ON u.id = s.user_id LEFT JOIN teams tm ON tm.id = u.team_id WHERE s.token = ?`).get(token);
    if (!user) return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
    req.user = {
      id: user.id, email: user.email, name: user.full_name, role: user.role,
      team: user.team_id ? { id: user.team_id, name: user.team_name } : null,
    };
    req.token = token;
    return next();
  }

  function requireRole(...roles) {
    return (req, res, next) => {
      if (!roles.includes(req.user.role)) {
        return res.status(403).json({ error: 'Bạn không có quyền thực hiện thao tác này.' });
      }
      return next();
    };
  }

  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) return res.status(400).json({ error: 'Vui lòng nhập email và mật khẩu.' });
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Email hoặc mật khẩu không đúng.' });
    }
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)').run(token, user.id, now());
    const team = user.team_id ? db.prepare('SELECT id, name FROM teams WHERE id = ?').get(user.team_id) : null;
    return res.json({
      token,
      user: { id: user.id, email: user.email, name: user.full_name, role: user.role, team },
    });
  });

  app.post('/api/auth/logout', authenticate, (req, res) => {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(req.token);
    res.status(204).end();
  });

  app.get('/api/me', authenticate, (req, res) => res.json({ user: req.user }));

  app.get('/api/meta', (_req, res) => res.json({ categories: CATEGORIES, priorities: PRIORITIES, slaHours: SLA_HOURS }));

  app.get('/api/teams', authenticate, (_req, res) => {
    const teams = db.prepare(`SELECT t.id, t.name, GROUP_CONCAT(r.category, ', ') AS categories
                              FROM teams t LEFT JOIN category_rules r ON r.team_id = t.id
                              GROUP BY t.id ORDER BY t.id`).all();
    res.json({ teams });
  });

  // ---------- Tạo ticket (US-02) + phân công theo danh mục (US-05) + hạn SLA (US-08) ----------
  app.post('/api/tickets', authenticate, (req, res, next) => {
    upload.single('attachment')(req, res, (err) => {
      if (err) {
        const message = err.code === 'LIMIT_FILE_SIZE' ? 'File đính kèm tối đa 5 MB.' : err.message;
        return res.status(err.status || 400).json({ error: message });
      }
      return next();
    });
  }, (req, res) => {
    const title = String(req.body.title || '').trim();
    const description = String(req.body.description || '').trim();
    const { category, priority } = req.body;
    const errors = [];
    if (!title) errors.push('Tiêu đề là bắt buộc.');
    if (title.length > 200) errors.push('Tiêu đề tối đa 200 ký tự.');
    if (!CATEGORIES.includes(category)) errors.push('Vui lòng chọn danh mục.');
    if (!PRIORITIES.includes(priority)) errors.push('Vui lòng chọn mức ưu tiên.');
    if (errors.length) {
      if (req.file) fs.rmSync(req.file.path, { force: true });
      return res.status(400).json({ error: errors.join(' '), errors });
    }
    const ts = now();
    const teamId = teamForCategory(db, category);
    const info = db.prepare(`
      INSERT INTO tickets (title, description, category, priority, status, requester_id, team_id,
        attachment_name, attachment_path, due_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'New', ?, ?, ?, ?, ?, ?, ?)`).run(
      title, description, category, priority, req.user.id, teamId,
      req.file ? req.file.originalname : null, req.file ? req.file.filename : null,
      dueDate(ts, priority), ts, ts,
    );
    const id = Number(info.lastInsertRowid);
    const code = `HD-${String(id).padStart(4, '0')}`;
    db.prepare('UPDATE tickets SET code = ? WHERE id = ?').run(code, id);
    addEvent.run(id, req.user.id, 'created', null, 'New', ts);
    if (teamId) addEvent.run(id, null, 'team', null, String(teamId), ts);
    return res.status(201).json({ ticket: publicTicket(getTicket(id)) });
  });

  // ---------- Ticket của tôi (US-03) ----------
  // R-6 (thử tải Sprint 4): trả tối đa MINE_LIMIT ticket gần nhất kèm tổng số, tránh trả cả nghìn ticket mỗi lần
  app.get('/api/tickets/mine', authenticate, (req, res) => {
    const rows = db.prepare(`${selectTicket} WHERE t.requester_id = ? ORDER BY t.created_at DESC, t.id DESC LIMIT ?`).all(req.user.id, MINE_LIMIT);
    const { n } = db.prepare('SELECT COUNT(*) AS n FROM tickets WHERE requester_id = ?').get(req.user.id);
    res.json({ tickets: rows.map(publicTicket), total: n, limit: MINE_LIMIT });
  });

  // ---------- Hàng đợi (US-04), chỉ ticket của nhóm mình (US-05) ----------
  app.get('/api/tickets/queue', authenticate, requireRole(...STAFF_ROLES), (req, res) => {
    let rows;
    if (req.user.role === 'agent') {
      rows = db.prepare(`${selectTicket} WHERE t.status = 'New' AND t.team_id IS ?`).all(req.user.team ? req.user.team.id : null);
    } else if (req.query.team) {
      rows = db.prepare(`${selectTicket} WHERE t.status = 'New' AND t.team_id = ?`).all(Number(req.query.team));
    } else {
      rows = db.prepare(`${selectTicket} WHERE t.status = 'New'`).all();
    }
    rows.sort((a, b) => (PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority])
      || a.created_at.localeCompare(b.created_at) || a.id - b.id);
    res.json({ team: req.user.role === 'agent' ? req.user.team : null, tickets: rows.map(publicTicket) });
  });

  app.get('/api/tickets/assigned', authenticate, requireRole(...STAFF_ROLES), (req, res) => {
    const rows = db.prepare(`${selectTicket} WHERE t.assignee_id = ? AND t.status != 'Closed'
                             ORDER BY t.updated_at DESC`).all(req.user.id);
    res.json({ tickets: rows.map(publicTicket) });
  });

  app.post('/api/tickets/:id/take', authenticate, requireRole(...STAFF_ROLES), async (req, res) => {
    const row = getTicket(Number(req.params.id));
    if (!row) return res.status(404).json({ error: 'Không tìm thấy ticket.' });
    if (req.user.role === 'agent' && (!req.user.team || row.team_id !== req.user.team.id)) {
      return res.status(403).json({ error: 'Ticket này thuộc nhóm khác.' });
    }
    if (row.status !== 'New') return res.status(409).json({ error: 'Ticket đã được người khác nhận xử lý.' });
    return res.json(await changeStatus(row, 'In Progress', req.user, null));
  });

  // ---------- US-05: trưởng nhóm chuyển ticket sang nhóm khác ----------
  app.post('/api/tickets/:id/reassign', authenticate, requireRole('teamlead'), async (req, res) => {
    const row = getTicket(Number(req.params.id));
    if (!row) return res.status(404).json({ error: 'Không tìm thấy ticket.' });
    const team = db.prepare('SELECT id, name FROM teams WHERE id = ?').get(Number(req.body?.teamId));
    if (!team) return res.status(400).json({ error: 'Vui lòng chọn nhóm hợp lệ.' });
    if (row.status === 'Closed') return res.status(400).json({ error: 'Không thể chuyển nhóm ticket đã đóng.' });
    if (row.team_id === team.id) return res.status(400).json({ error: 'Ticket đã thuộc nhóm này.' });
    const ts = now();
    db.prepare('UPDATE tickets SET team_id = ?, assignee_id = NULL, updated_at = ? WHERE id = ?').run(team.id, ts, row.id);
    addEvent.run(row.id, req.user.id, 'team', row.team_id ? String(row.team_id) : null, String(team.id), ts);
    let email = null;
    if (row.status !== 'New') {
      // Ticket đang xử lý ở nhóm cũ quay về hàng đợi New của nhóm mới
      ({ email } = await changeStatus({ ...row, team_id: team.id, assignee_id: null }, 'New', req.user, null));
    }
    return res.json({ ticket: publicTicket(getTicket(row.id)), email });
  });

  // ---------- Xem một ticket: chi tiết + bình luận + lịch sử ----------
  function loadVisibleTicket(req, res) {
    const row = getTicket(Number(req.params.id));
    if (!row) { res.status(404).json({ error: 'Không tìm thấy ticket.' }); return null; }
    const isOwner = row.requester_id === req.user.id;
    const isStaff = [...STAFF_ROLES, 'manager'].includes(req.user.role);
    if (!isOwner && !isStaff) { res.status(403).json({ error: 'Bạn không có quyền xem ticket này.' }); return null; }
    return row;
  }

  function relationOf(user, row) {
    const rel = [];
    if (row.requester_id === user.id) rel.push('requester');
    if (row.assignee_id === user.id) rel.push('assignee');
    if (user.role === 'teamlead') rel.push('teamlead');
    return rel;
  }

  app.get('/api/tickets/:id', authenticate, (req, res) => {
    const row = loadVisibleTicket(req, res);
    if (!row) return;
    const comments = db.prepare(`SELECT c.id, c.body, c.created_at AS createdAt, u.full_name AS author, u.role
                                 FROM comments c JOIN users u ON u.id = c.author_id
                                 WHERE c.ticket_id = ? ORDER BY c.created_at, c.id`).all(row.id);
    const teamNames = Object.fromEntries(db.prepare('SELECT id, name FROM teams').all().map((t) => [String(t.id), t.name]));
    const events = db.prepare(`SELECT e.type, e.from_value AS fromValue, e.to_value AS toValue, e.created_at AS createdAt,
                                      u.full_name AS actor
                               FROM ticket_events e LEFT JOIN users u ON u.id = e.actor_id
                               WHERE e.ticket_id = ? ORDER BY e.created_at, e.id`).all(row.id)
      .map((e) => (e.type === 'team'
        ? { ...e, fromValue: teamNames[e.fromValue] || null, toValue: teamNames[e.toValue] || e.toValue }
        : e));
    const rel = relationOf(req.user, row);
    const actions = Object.entries(TRANSITIONS)
      .filter(([key, rule]) => key.startsWith(`${row.status}>`) && rule.who.some((w) => rel.includes(w)))
      .map(([key, rule]) => ({ to: key.split('>')[1], needComment: rule.needComment }));
    res.json({
      ticket: publicTicket(row),
      comments,
      events,
      can: {
        comment: true,
        take: STAFF_ROLES.includes(req.user.role) && row.status === 'New'
          && (req.user.role === 'teamlead' || (req.user.team && req.user.team.id === row.team_id)),
        reassign: req.user.role === 'teamlead' && row.status !== 'Closed',
        statuses: actions,
        rate: rel.includes('requester') && row.status === 'Closed' && !row.rating,
      },
    });
  });

  // ---------- US-06: đổi trạng thái ----------
  app.patch('/api/tickets/:id/status', authenticate, async (req, res) => {
    const row = loadVisibleTicket(req, res);
    if (!row) return;
    const to = String(req.body?.status || '');
    const comment = String(req.body?.comment || '').trim();
    const rule = TRANSITIONS[`${row.status}>${to}`];
    if (!rule) {
      res.status(400).json({ error: `Không thể chuyển trạng thái từ "${row.status}" sang "${to || '(trống)'}".` });
      return;
    }
    if (!rule.who.some((w) => relationOf(req.user, row).includes(w))) {
      res.status(403).json({ error: 'Chỉ người được giao xử lý (hoặc người liên quan) mới được đổi trạng thái này.' });
      return;
    }
    if (rule.needComment && !comment) {
      res.status(400).json({ error: 'Vui lòng nhập ghi chú cho thay đổi này.' });
      return;
    }
    if (comment.length > MAX_COMMENT) {
      res.status(400).json({ error: `Ghi chú tối đa ${MAX_COMMENT} ký tự.` });
      return;
    }
    res.json(await changeStatus(row, to, req.user, comment || null));
  });

  // ---------- US-06: bình luận ----------
  app.post('/api/tickets/:id/comments', authenticate, (req, res) => {
    const row = loadVisibleTicket(req, res);
    if (!row) return;
    const body = String(req.body?.body || '').trim();
    if (!body) { res.status(400).json({ error: 'Nội dung bình luận không được để trống.' }); return; }
    if (body.length > MAX_COMMENT) { res.status(400).json({ error: `Bình luận tối đa ${MAX_COMMENT} ký tự.` }); return; }
    const ts = now();
    const info = addComment.run(row.id, req.user.id, body, ts);
    db.prepare('UPDATE tickets SET updated_at = ? WHERE id = ?').run(ts, row.id);
    res.status(201).json({ comment: { id: Number(info.lastInsertRowid), body, createdAt: ts, author: req.user.name, role: req.user.role } });
  });

  // ---------- US-10: người gửi đánh giá kết quả xử lý ----------
  app.post('/api/tickets/:id/rating', authenticate, (req, res) => {
    const row = loadVisibleTicket(req, res);
    if (!row) return;
    if (row.requester_id !== req.user.id) {
      res.status(403).json({ error: 'Chỉ người gửi ticket mới được đánh giá.' });
      return;
    }
    if (row.status !== 'Closed') {
      res.status(400).json({ error: 'Chỉ đánh giá được sau khi ticket đã đóng.' });
      return;
    }
    if (row.rating) {
      res.status(409).json({ error: 'Bạn đã đánh giá ticket này rồi.' });
      return;
    }
    const score = Number(req.body?.score);
    const comment = String(req.body?.comment || '').trim();
    if (!Number.isInteger(score) || score < 1 || score > 5) {
      res.status(400).json({ error: 'Vui lòng chọn từ 1 đến 5 sao.' });
      return;
    }
    if (comment.length > 500) {
      res.status(400).json({ error: 'Nhận xét tối đa 500 ký tự.' });
      return;
    }
    const ts = now();
    db.prepare('UPDATE tickets SET rating = ?, rating_comment = ?, rated_at = ?, updated_at = ? WHERE id = ?')
      .run(score, comment || null, ts, ts, row.id);
    addEvent.run(row.id, req.user.id, 'rated', null, String(score), ts);
    res.status(201).json({ ticket: publicTicket(getTicket(row.id)) });
  });

  app.get('/api/tickets/:id/attachment', authenticate, (req, res) => {
    const row = loadVisibleTicket(req, res);
    if (!row) return;
    if (!row.attachment_path) { res.status(404).json({ error: 'Ticket không có file đính kèm.' }); return; }
    res.download(path.join(uploadDir, row.attachment_path), row.attachment_name);
  });

  // ---------- US-08, US-09: theo dõi SLA cho trưởng nhóm và quản lý ----------
  app.get('/api/sla', authenticate, requireRole('teamlead', 'manager'), (_req, res) => {
    const nowMs = clock().getTime();
    const open = db.prepare(`${selectTicket} WHERE t.status IN ('New', 'In Progress')`).all()
      .map((row) => ({ row, sla: slaOf(row, nowMs) }));
    const order = { overdue: 0, at_risk: 1, on_track: 2 };
    open.sort((a, b) => (order[a.sla.state] - order[b.sla.state]) || (a.sla.remainingMs - b.sla.remainingMs));
    const resolved = db.prepare(`SELECT due_at, resolved_at FROM tickets WHERE resolved_at IS NOT NULL AND due_at IS NOT NULL`).all();
    const met = resolved.filter((r) => Date.parse(r.resolved_at) <= Date.parse(r.due_at)).length;
    const ratings = db.prepare('SELECT COUNT(*) AS n, AVG(rating) AS avg FROM tickets WHERE rating IS NOT NULL').get();
    res.json({
      checkedAt: new Date(nowMs).toISOString(),
      slaHours: SLA_HOURS,
      summary: {
        open: open.length,
        onTrack: open.filter((o) => o.sla.state === 'on_track').length,
        atRisk: open.filter((o) => o.sla.state === 'at_risk').length,
        overdue: open.filter((o) => o.sla.state === 'overdue').length,
        escalated: open.filter((o) => o.row.escalated_at).length,
        resolved: resolved.length,
        resolvedWithinSla: met,
        ratingCount: ratings.n,
        ratingAvg: ratings.avg === null ? null : Math.round(ratings.avg * 10) / 10,
      },
      tickets: open.map((o) => publicTicket(o.row)),
    });
  });

  app.post('/api/sla/escalate', authenticate, requireRole('teamlead', 'manager'), async (_req, res) => {
    res.json(await runEscalation());
  });

  // ---------- US-11: dashboard quản lý (khối lượng ticket, tuân thủ SLA, đánh giá) ----------
  const dashboardCache = new Map();

  function parseDays(req, res) {
    const raw = req.query.days === undefined ? '30' : String(req.query.days);
    const days = Number(raw);
    if (!/^\d+$/.test(raw) || !ALLOWED_DAYS.includes(days)) {
      res.status(400).json({ error: 'Khoảng thời gian không hợp lệ (7, 30, 90 hoặc 0 = toàn bộ).' });
      return null;
    }
    return days;
  }

  app.get('/api/dashboard', authenticate, requireRole('teamlead', 'manager'), (req, res) => {
    const days = parseDays(req, res);
    if (days === null) return;
    const nowMs = clock().getTime();
    const hit = dashboardCache.get(days);
    if (hit && hit.version === dataVersion && nowMs - hit.at < DASHBOARD_TTL_MS && nowMs >= hit.at) {
      res.json(hit.data);
      return;
    }
    const data = buildDashboard(db, { nowMs, days });
    dashboardCache.set(days, { version: dataVersion, at: nowMs, data });
    res.json(data);
  });

  app.get('/api/dashboard/export.csv', authenticate, requireRole('teamlead', 'manager'), (req, res) => {
    const days = parseDays(req, res);
    if (days === null) return;
    const nowMs = clock().getTime();
    const stamp = new Date(nowMs).toISOString().slice(0, 10);
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', `attachment; filename="helpdesk-tickets-${days || 'all'}d-${stamp}.csv"`);
    res.send(ticketsCsv(db, { nowMs, days }));
  });

  // ---------- US-07: hộp thư email thông báo (xem trong môi trường demo) ----------
  app.get('/api/emails', authenticate, requireRole('teamlead', 'manager'), (_req, res) => {
    const emails = db.prepare(`SELECT e.id, e.to_email AS toEmail, e.subject, e.body, e.status, e.error,
                                      e.created_at AS createdAt, t.code AS ticketCode
                               FROM emails e LEFT JOIN tickets t ON t.id = e.ticket_id
                               ORDER BY e.id DESC LIMIT 50`).all();
    res.json({ mode: mailer.mode, emails });
  });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Không tìm thấy API.' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'Lỗi hệ thống, vui lòng thử lại.' });
  });

  return app;
}

module.exports = { createApp, durationText };
