// Lớp truy cập dữ liệu: SQLite tích hợp sẵn trong Node.js (node:sqlite, Node >= 22.13)
const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');

const ROLES = ['employee', 'agent', 'teamlead', 'manager'];
const CATEGORIES = ['Phần cứng', 'Phần mềm', 'Mạng', 'Tài khoản'];
const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
// Thứ tự trong hàng đợi: Critical trước, Low sau cùng
const PRIORITY_RANK = { Critical: 1, High: 2, Medium: 3, Low: 4 };
const STATUSES = ['New', 'In Progress', 'Resolved', 'Closed'];

// Sprint 2 (US-05): mỗi danh mục được giao cho một nhóm hỗ trợ
const DEFAULT_TEAMS = [
  { name: 'Nhóm Phần cứng', category: 'Phần cứng' },
  { name: 'Nhóm Phần mềm', category: 'Phần mềm' },
  { name: 'Nhóm Mạng', category: 'Mạng' },
  { name: 'Nhóm Tài khoản', category: 'Tài khoản' },
];

// Sprint 3 (US-08): thời hạn xử lý (SLA) tính từ lúc tạo ticket, theo mức ưu tiên
const SLA_HOURS = { Critical: 2, High: 4, Medium: 24, Low: 72 };

function dueDate(createdIso, priority) {
  return new Date(Date.parse(createdIso) + SLA_HOURS[priority] * 3600 * 1000).toISOString();
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const check = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return expected.length === check.length && crypto.timingSafeEqual(expected, check);
}

function hasColumn(db, table, column) {
  return db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column);
}

function openDb(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS teams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS category_rules (
      category TEXT PRIMARY KEY,
      team_id INTEGER NOT NULL REFERENCES teams(id)
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('employee','agent','teamlead','manager')),
      password_hash TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL,
      priority TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'New',
      requester_id INTEGER NOT NULL REFERENCES users(id),
      assignee_id INTEGER REFERENCES users(id),
      attachment_name TEXT,
      attachment_path TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      author_id INTEGER NOT NULL REFERENCES users(id),
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ticket_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      actor_id INTEGER REFERENCES users(id),
      type TEXT NOT NULL,
      from_value TEXT,
      to_value TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS emails (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER REFERENCES tickets(id) ON DELETE CASCADE,
      to_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('sent','logged','failed')),
      error TEXT,
      created_at TEXT NOT NULL
    );
  `);

  // Migration: database tạo từ Sprint 1 chưa có cột team_id
  if (!hasColumn(db, 'users', 'team_id')) db.exec('ALTER TABLE users ADD COLUMN team_id INTEGER REFERENCES teams(id)');
  if (!hasColumn(db, 'tickets', 'team_id')) db.exec('ALTER TABLE tickets ADD COLUMN team_id INTEGER REFERENCES teams(id)');

  // Nhóm và quy tắc danh mục mặc định
  const insertTeam = db.prepare('INSERT OR IGNORE INTO teams (name) VALUES (?)');
  const teamId = db.prepare('SELECT id FROM teams WHERE name = ?');
  const insertRule = db.prepare('INSERT OR IGNORE INTO category_rules (category, team_id) VALUES (?, ?)');
  for (const t of DEFAULT_TEAMS) {
    insertTeam.run(t.name);
    insertRule.run(t.category, teamId.get(t.name).id);
  }
  // Ticket cũ (Sprint 1) chưa có nhóm: gán theo danh mục
  db.exec(`UPDATE tickets SET team_id = (SELECT team_id FROM category_rules r WHERE r.category = tickets.category)
           WHERE team_id IS NULL`);

  // Migration Sprint 3: SLA (US-08), escalation (US-09), đánh giá (US-10)
  const newColumns = {
    due_at: 'TEXT', resolved_at: 'TEXT', escalated_at: 'TEXT',
    rating: 'INTEGER CHECK (rating BETWEEN 1 AND 5)', rating_comment: 'TEXT', rated_at: 'TEXT',
  };
  for (const [col, type] of Object.entries(newColumns)) {
    if (!hasColumn(db, 'tickets', col)) db.exec(`ALTER TABLE tickets ADD COLUMN ${col} ${type}`);
  }
  // Ticket cũ chưa có hạn SLA: tính theo ngày tạo và mức ưu tiên
  const setDue = db.prepare('UPDATE tickets SET due_at = ? WHERE id = ?');
  for (const t of db.prepare('SELECT id, created_at, priority FROM tickets WHERE due_at IS NULL').all()) {
    setDue.run(dueDate(t.created_at, t.priority), t.id);
  }
  // Clear stale resolution timestamps left by older team reassignments.
  db.exec("UPDATE tickets SET resolved_at = NULL WHERE resolved_at IS NOT NULL AND status IN ('New', 'In Progress')");
  // Ticket cũ đã giải quyết: lấy thời điểm giải quyết từ lịch sử trạng thái
  db.exec(`UPDATE tickets SET resolved_at = (
             SELECT MAX(e.created_at) FROM ticket_events e
             WHERE e.ticket_id = tickets.id AND e.type = 'status' AND e.to_value = 'Resolved')
           WHERE resolved_at IS NULL AND status IN ('Resolved', 'Closed')`);
  db.exec(`CREATE INDEX IF NOT EXISTS notes_by_ticket ON comments(ticket_id, id DESC);
           CREATE INDEX IF NOT EXISTS tickets_by_requester_date
             ON tickets(requester_id, created_at DESC, id DESC);
           CREATE INDEX IF NOT EXISTS tickets_by_status_team ON tickets(status, team_id)`);
  return db;
}

function teamForCategory(db, category) {
  const row = db.prepare('SELECT team_id FROM category_rules WHERE category = ?').get(category);
  return row ? row.team_id : null;
}

function createUser(db, { email, fullName, role, password, teamName = null }) {
  if (!ROLES.includes(role)) throw new Error(`Vai trò không hợp lệ: ${role}`);
  const team = teamName ? db.prepare('SELECT id FROM teams WHERE name = ?').get(teamName) : null;
  const stmt = db.prepare('INSERT INTO users (email, full_name, role, password_hash, team_id) VALUES (?, ?, ?, ?, ?)');
  const info = stmt.run(email.toLowerCase(), fullName, role, hashPassword(password), team ? team.id : null);
  return Number(info.lastInsertRowid);
}

module.exports = {
  ROLES, CATEGORIES, PRIORITIES, PRIORITY_RANK, STATUSES, DEFAULT_TEAMS, SLA_HOURS,
  openDb, createUser, teamForCategory, dueDate, hashPassword, verifyPassword,
};
