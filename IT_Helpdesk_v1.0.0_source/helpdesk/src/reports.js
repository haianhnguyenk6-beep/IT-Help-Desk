// Sprint 4 (US-11): số liệu cho dashboard quản lý và file CSV xuất báo cáo.
// Tách khỏi app.js để dễ kiểm thử: chỉ đọc database, không thay đổi dữ liệu.
const { CATEGORIES, PRIORITIES, STATUSES } = require('./db');

const DAY_MS = 24 * 3600 * 1000;
const OPEN_STATUSES = ['New', 'In Progress'];
const ALLOWED_DAYS = [7, 30, 90, 0]; // 0 = toàn bộ thời gian
const REPORT_TZ = process.env.REPORT_TZ || 'Asia/Ho_Chi_Minh';

// Tạo Intl.DateTimeFormat rất tốn thời gian: giữ lại một formatter cho mỗi múi giờ.
// (BUG-10: thử tải với 10.000 ticket, tạo formatter mới cho mỗi ticket làm dashboard mất ~1 giây/lần)
const formatters = new Map();
function dayKey(ms, timeZone = REPORT_TZ) {
  // 'en-CA' cho dạng YYYY-MM-DD; ngày được tính theo giờ Việt Nam, không theo UTC
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
    formatters.set(timeZone, f);
  }
  return f.format(new Date(ms));
}

const round1 = (x) => (x === null ? null : Math.round(x * 10) / 10);
const avg = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
function median(xs) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function slaOutcome(t) {
  if (!t.resolved_at || !t.due_at) return null;
  return Date.parse(t.resolved_at) <= Date.parse(t.due_at) ? 'met' : 'breached';
}

// Tổng hợp một nhóm ticket thành các chỉ số dùng chung cho toàn hệ thống và từng nhóm
function summarize(rows, nowMs) {
  const resolved = rows.filter((t) => t.resolved_at);
  const hours = resolved.map((t) => (Date.parse(t.resolved_at) - Date.parse(t.created_at)) / 3600000);
  const met = resolved.filter((t) => slaOutcome(t) === 'met').length;
  const breached = resolved.filter((t) => slaOutcome(t) === 'breached').length;
  const rated = rows.filter((t) => t.rating);
  return {
    total: rows.length,
    open: rows.filter((t) => OPEN_STATUSES.includes(t.status)).length,
    resolved: resolved.length,
    overdueOpen: rows.filter((t) => OPEN_STATUSES.includes(t.status) && t.due_at && Date.parse(t.due_at) < nowMs).length,
    slaMet: met,
    slaBreached: breached,
    slaCompliance: met + breached ? Math.round((met / (met + breached)) * 1000) / 10 : null,
    avgResolutionHours: round1(avg(hours)),
    medianResolutionHours: round1(median(hours)),
    ratingCount: rated.length,
    ratingAvg: round1(avg(rated.map((t) => t.rating))),
  };
}

function countBy(rows, field, keys) {
  return keys.map((key) => ({ key, count: rows.filter((t) => t[field] === key).length }));
}

function buildDashboard(db, { nowMs, days = 30, timeZone = REPORT_TZ }) {
  const since = days ? new Date(nowMs - days * DAY_MS).toISOString() : null;
  const all = db.prepare(`SELECT t.*, tm.name AS team_name FROM tickets t LEFT JOIN teams tm ON tm.id = t.team_id`).all();
  const rows = since ? all.filter((t) => t.created_at >= since) : all;

  // For an all-time summary, keep the chart readable with a 30-day activity window.
  const seriesDays = days || 30;
  const lastDay = Date.parse(dayKey(nowMs, timeZone) + 'T00:00:00Z');
  const daily = [];
  const index = new Map();
  for (let i = seriesDays - 1; i >= 0; i -= 1) {
    const key = new Date(lastDay - i * DAY_MS).toISOString().slice(0, 10);
    index.set(key, daily.length);
    daily.push({ date: key, created: 0, resolved: 0 });
  }
  for (const t of all) {
    const c = index.get(dayKey(Date.parse(t.created_at), timeZone));
    if (c !== undefined) daily[c].created += 1;
    if (t.resolved_at) {
      const r = index.get(dayKey(Date.parse(t.resolved_at), timeZone));
      if (r !== undefined) daily[r].resolved += 1;
    }
  }

  const teams = db.prepare('SELECT id, name FROM teams ORDER BY id').all();
  const ratingDist = [1, 2, 3, 4, 5].map((score) => ({ score, count: rows.filter((t) => t.rating === score).length }));

  return {
    generatedAt: new Date(nowMs).toISOString(),
    days,
    since,
    timeZone,
    summary: summarize(rows, nowMs),
    byStatus: countBy(rows, 'status', STATUSES),
    byPriority: countBy(rows, 'priority', PRIORITIES.slice().reverse()), // Critical → Low
    byCategory: countBy(rows, 'category', CATEGORIES),
    byTeam: teams.map((tm) => ({ id: tm.id, name: tm.name, ...summarize(rows.filter((t) => t.team_id === tm.id), nowMs) })),
    daily,
    ratingDist,
  };
}

// ---------- Xuất CSV ----------
// Ô bắt đầu bằng = + - @ bị Excel hiểu là công thức (CSV injection, OWASP): thêm dấu ' phía trước
function csvCell(value) {
  let s = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const SLA_LABEL = { met: 'Met', breached: 'Breached' };

function ticketsCsv(db, { nowMs, days = 30 }) {
  const since = days ? new Date(nowMs - days * DAY_MS).toISOString() : null;
  const rows = db.prepare(`
    SELECT t.*, tm.name AS team_name, r.full_name AS requester_name, a.full_name AS assignee_name
    FROM tickets t JOIN users r ON r.id = t.requester_id LEFT JOIN users a ON a.id = t.assignee_id
    LEFT JOIN teams tm ON tm.id = t.team_id
    ${since ? 'WHERE t.created_at >= ?' : ''} ORDER BY t.id`).all(...(since ? [since] : []));
  const header = ['Code', 'Title', 'Category', 'Priority', 'Status', 'Team', 'Requester', 'Assignee',
    'Created', 'Due', 'Resolved', 'SLA', 'Escalated', 'Rating'];
  const lines = rows.map((t) => {
    let sla = SLA_LABEL[slaOutcome(t)] || '';
    if (!sla && OPEN_STATUSES.includes(t.status)) sla = t.due_at && Date.parse(t.due_at) < nowMs ? 'Overdue' : 'Open';
    return [t.code, t.title, t.category, t.priority, t.status, t.team_name, t.requester_name, t.assignee_name,
      t.created_at, t.due_at, t.resolved_at, sla, t.escalated_at ? 'Yes' : 'No', t.rating].map(csvCell).join(',');
  });
  // BOM để Excel đọc đúng tiếng Việt
  return `﻿${[header.join(','), ...lines].join('\r\n')}\r\n`;
}

module.exports = { buildDashboard, ticketsCsv, csvCell, dayKey, ALLOWED_DAYS };
