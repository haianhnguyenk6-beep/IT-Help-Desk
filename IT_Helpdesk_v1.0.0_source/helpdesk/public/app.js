// Giao diện web (vanilla JS)
// Sprint 1: đăng nhập, tạo ticket, ticket của tôi, hàng đợi agent
// Sprint 2: hàng đợi theo nhóm, chi tiết ticket, đổi trạng thái, bình luận, chuyển nhóm, hộp thư email
// Sprint 3: SLA theo mức ưu tiên, theo dõi SLA và escalation, đánh giá sau khi đóng
// Sprint 4: dashboard quản lý (US-11)
const ROLE_LABEL = { employee: 'Nhân viên', agent: 'Agent', teamlead: 'Trưởng nhóm', manager: 'Quản lý IT' };
const STATUS_TEXT = { 'New': 'Mới', 'In Progress': 'Đang xử lý', 'Resolved': 'Đã giải quyết', 'Closed': 'Đã đóng' };
const ACTION_TEXT = { 'Resolved': 'Đánh dấu đã giải quyết', 'Closed': 'Xác nhận đã xong (đóng ticket)', 'In Progress': 'Mở lại, chưa xong' };
// Trang chính theo vai trò (US-01)
const HOME_BY_ROLE = { employee: 'mine', agent: 'queue', teamlead: 'queue', manager: 'dashboard' };
const NAV_BY_ROLE = {
  employee: [['mine', 'Ticket của tôi'], ['create', 'Tạo ticket']],
  agent: [['queue', 'Hàng đợi'], ['mine', 'Ticket của tôi'], ['create', 'Tạo ticket']],
  teamlead: [['queue', 'Hàng đợi'], ['sla', 'Theo dõi SLA'], ['dashboard', 'Báo cáo'], ['emails', 'Email thông báo'], ['mine', 'Ticket của tôi'], ['create', 'Tạo ticket']],
  manager: [['dashboard', 'Báo cáo'], ['sla', 'Theo dõi SLA'], ['emails', 'Email thông báo'], ['mine', 'Ticket của tôi'], ['create', 'Tạo ticket']],
};

const $ = (id) => document.getElementById(id);
let session = null;
let currentTicket = null;
let teams = [];
try { session = JSON.parse(localStorage.getItem('helpdesk.session') || 'null'); } catch { session = null; }

function saveSession(s) {
  session = s;
  try {
    if (s) localStorage.setItem('helpdesk.session', JSON.stringify(s));
    else localStorage.removeItem('helpdesk.session');
  } catch { /* trình duyệt chặn localStorage: vẫn chạy trong phiên hiện tại */ }
}

async function api(path, options = {}) {
  const headers = options.headers || {};
  if (session) headers.Authorization = `Bearer ${session.token}`;
  if (options.json) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(options.json);
  }
  const res = await fetch(path, { ...options, headers });
  if (res.status === 401 && session) { saveSession(null); render(); }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.error) || 'Đã có lỗi xảy ra.');
  return data;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const fmt = (iso) => new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
const statusBadge = (s) => `<span class="badge st-${esc(s.replace(' ', ''))}">${esc(STATUS_TEXT[s] || s)}</span>`;
const priorityBadge = (p) => `<span class="badge pr-${esc(p)}">${esc(p)}</span>`;

// US-08: nhãn SLA
const SLA_LABEL = { on_track: 'Đúng hạn', at_risk: 'Sắp quá hạn', overdue: 'Quá hạn', met: 'Đạt SLA', breached: 'Trễ SLA' };
function slaBadge(sla, withText = true) {
  if (!sla) return '<span class="muted">—</span>';
  const text = withText && sla.text ? ` · ${esc(sla.text.replace(/^Còn /, 'còn ').replace(/^Quá hạn /, ''))}` : '';
  const esc2 = sla.escalatedAt ? '<span class="esc" title="Đã báo trưởng nhóm">ESC</span>' : '';
  return `<span class="sla sla-${esc(sla.state)}">${esc(SLA_LABEL[sla.state] || sla.state)}${text}</span>${esc2}`;
}
const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);

function showToast(msg, warn = false) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.toggle('warn', warn);
  t.hidden = false;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => { t.hidden = true; }, 7000);
}

function emailNote(email) {
  if (!email) return '';
  if (email.status === 'failed') return ' Lưu ý: gửi email thông báo thất bại, trạng thái vẫn được cập nhật.';
  // BUG-03: ở chế độ demo email chỉ được lưu vào hộp thư, không nói là "đã gửi"
  if (email.status === 'logged') return ' Đã tạo email thông báo cho người gửi (lưu ở hộp thư demo).';
  return ' Đã gửi email thông báo cho người gửi.';
}

// ---------- Điều hướng ----------
function parseHash() {
  const [view, id] = location.hash.replace('#', '').split('/');
  return { view, id: Number(id) || null };
}

function currentView() {
  const { view } = parseHash();
  if (view === 'ticket') return 'ticket';
  const allowed = NAV_BY_ROLE[session.user.role].map(([key]) => key);
  return allowed.includes(view) ? view : HOME_BY_ROLE[session.user.role];
}

function render() {
  if (!session) {
    $('app-view').hidden = true;
    $('login-view').hidden = false;
    return;
  }
  $('login-view').hidden = true;
  $('app-view').hidden = false;
  $('who-name').textContent = session.user.name;
  $('who-role').textContent = ROLE_LABEL[session.user.role] + (session.user.team ? ` · ${session.user.team.name}` : '');
  const view = currentView();
  $('nav').innerHTML = NAV_BY_ROLE[session.user.role]
    .map(([key, label]) => `<a href="#${key}" class="${key === view ? 'active' : ''}">${label}</a>`).join('');
  document.querySelectorAll('.view').forEach((el) => { el.hidden = el.id !== `view-${view}`; });
  if (view === 'mine') loadMine();
  if (view === 'queue') loadQueue();
  if (view === 'ticket') loadTicket(parseHash().id);
  if (view === 'emails') loadEmails();
  if (view === 'sla') loadSla();
  if (view === 'dashboard') loadDashboard();
  if (view === 'create') $('ticket-error').hidden = true;
}

window.addEventListener('hashchange', render);
document.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]');
  if (go) location.hash = go.dataset.go;
  const row = e.target.closest('tr[data-ticket]');
  if (row && !e.target.closest('button')) location.hash = `ticket/${row.dataset.ticket}`;
});

// ---------- US-01: đăng nhập / đăng xuất ----------
$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('login-error');
  err.hidden = true;
  $('login-submit').disabled = true;
  try {
    const data = await api('/api/auth/login', { method: 'POST', json: { email: $('login-email').value, password: $('login-password').value } });
    saveSession(data);
    $('login-form').reset();
    await loadTeams();
    location.hash = HOME_BY_ROLE[data.user.role];
    render();
  } catch (ex) {
    err.textContent = ex.message;
    err.hidden = false;
  } finally {
    $('login-submit').disabled = false;
  }
});

$('logout-btn').addEventListener('click', async () => {
  try { await api('/api/auth/logout', { method: 'POST' }); } catch { /* bỏ qua */ }
  saveSession(null);
  location.hash = '';
  render();
});

// ---------- US-02: tạo ticket ----------
async function loadMeta() {
  const meta = await api('/api/meta');
  $('t-category').innerHTML = '<option value="">-- Chọn danh mục --</option>' + meta.categories.map((c) => `<option>${esc(c)}</option>`).join('');
  $('t-priority').innerHTML = meta.priorities.map((p) => `<option ${p === 'Medium' ? 'selected' : ''}>${esc(p)}</option>`).join('');
}

async function loadTeams() {
  if (!session) return;
  try { ({ teams } = await api('/api/teams')); } catch { teams = []; }
}

$('ticket-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('ticket-error');
  err.hidden = true;
  if (!$('t-title').value.trim()) {
    err.textContent = 'Tiêu đề là bắt buộc.';
    err.hidden = false;
    $('t-title').focus();
    return;
  }
  $('ticket-submit').disabled = true;
  try {
    const data = await api('/api/tickets', { method: 'POST', body: new FormData($('ticket-form')) });
    $('ticket-form').reset();
    await loadMeta();
    location.hash = 'mine';
    const team = data.ticket.team ? ` – đã chuyển đến ${data.ticket.team.name}` : '';
    showToast(`Đã tạo ticket ${data.ticket.code}, trạng thái ${STATUS_TEXT[data.ticket.status]}${team}.`);
  } catch (ex) {
    err.textContent = ex.message;
    err.hidden = false;
  } finally {
    $('ticket-submit').disabled = false;
  }
});

// Ẩn thông báo lỗi cũ ngay khi người dùng sửa form (lỗi BUG-02 tìm thấy ở Sprint 1)
$('ticket-form').addEventListener('input', () => { $('ticket-error').hidden = true; });

// ---------- US-03: ticket của tôi ----------
async function loadMine() {
  const { tickets, total } = await api('/api/tickets/mine');
  $('mine-empty').hidden = tickets.length > 0;
  $('mine-more').hidden = total <= tickets.length;
  $('mine-more').textContent = `Đang hiển thị ${tickets.length} ticket gần nhất trên tổng số ${total}.`;
  $('mine-body').innerHTML = tickets.map((t) => `
    <tr class="link" data-ticket="${t.id}">
      <td class="code">${esc(t.code)}</td>
      <td>${esc(t.title)}${t.attachment ? ' <span class="muted">· có đính kèm</span>' : ''}</td>
      <td>${t.team ? esc(t.team.name) : '<span class="muted">—</span>'}</td>
      <td>${priorityBadge(t.priority)}</td>
      <td>${statusBadge(t.status)}</td>
      <td>${slaBadge(t.sla)}</td>
      <td>${t.assignee ? esc(t.assignee.name) : '<span class="muted">Chưa phân công</span>'}</td>
      <td>${fmt(t.createdAt)}</td>
    </tr>`).join('');
}

// ---------- US-04 + US-05: hàng đợi theo nhóm ----------
async function loadQueue() {
  const isLead = session.user.role === 'teamlead';
  const sel = $('queue-team');
  sel.hidden = !isLead;
  if (isLead && sel.options.length === 0) {
    sel.innerHTML = '<option value="">Tất cả nhóm</option>' + teams.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join('');
  }
  const q = isLead && sel.value ? `?team=${sel.value}` : '';
  const [queue, assigned] = await Promise.all([api(`/api/tickets/queue${q}`), api('/api/tickets/assigned')]);
  const { tickets } = queue;
  $('queue-title').textContent = queue.team ? `Hàng đợi – ${queue.team.name}` : 'Hàng đợi ticket mới';
  $('queue-count').textContent = `${tickets.length} ticket đang chờ`;
  $('queue-empty').hidden = tickets.length > 0;
  $('queue-body').innerHTML = tickets.map((t) => `
    <tr class="link" data-ticket="${t.id}">
      <td class="code">${esc(t.code)}</td>
      <td>${esc(t.title)}</td>
      <td>${t.team ? esc(t.team.name) : '—'}</td>
      <td>${priorityBadge(t.priority)}</td>
      <td>${slaBadge(t.sla)}</td>
      <td>${esc(t.requester.name)}</td>
      <td>${fmt(t.createdAt)}</td>
      <td><button class="btn primary small" data-take="${t.id}">Nhận xử lý</button></td>
    </tr>`).join('');
  $('assigned-empty').hidden = assigned.tickets.length > 0;
  $('assigned-body').innerHTML = assigned.tickets.map((t) => `
    <tr class="link" data-ticket="${t.id}">
      <td class="code">${esc(t.code)}</td>
      <td>${esc(t.title)}</td>
      <td>${priorityBadge(t.priority)}</td>
      <td>${statusBadge(t.status)}</td>
      <td>${slaBadge(t.sla)}</td>
      <td>${esc(t.requester.name)}</td>
      <td>${fmt(t.updatedAt)}</td>
    </tr>`).join('');
}

$('queue-team').addEventListener('change', loadQueue);

async function takeTicket(id) {
  const { ticket, email } = await api(`/api/tickets/${id}/take`, { method: 'POST' });
  showToast(`Bạn đã nhận ${ticket.code}. Trạng thái: ${STATUS_TEXT[ticket.status]}.${emailNote(email)}`, email && email.status === 'failed');
}

$('queue-body').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-take]');
  if (!btn) return;
  btn.disabled = true;
  try { await takeTicket(btn.dataset.take); } catch (ex) { showToast(ex.message, true); }
  loadQueue();
});

// ---------- US-06: chi tiết ticket ----------
function eventText(e) {
  if (e.type === 'created') return `${esc(e.actor)} tạo ticket`;
  if (e.type === 'team' && !e.fromValue) return `Tự động chuyển đến <b>${esc(e.toValue)}</b> theo danh mục`;
  if (e.type === 'team') return `${esc(e.actor)} chuyển từ ${esc(e.fromValue)} sang <b>${esc(e.toValue)}</b>`;
  if (e.type === 'status') return `${esc(e.actor)} đổi trạng thái ${statusBadge(e.fromValue)} → ${statusBadge(e.toValue)}`;
  if (e.type === 'escalated') return `<span class="sla sla-overdue">Quá hạn SLA</span> Hệ thống tự động báo trưởng nhóm (escalation)`;
  if (e.type === 'rated') return `${esc(e.actor)} đánh giá <span class="star-view">${stars(Number(e.toValue))}</span>`;
  return esc(e.type);
}

async function loadTicket(id) {
  const data = await api(`/api/tickets/${id}`).catch((ex) => { showToast(ex.message, true); return null; });
  if (!data) return;
  const t = data.ticket;
  currentTicket = data;
  $('d-title').textContent = `${t.code} · ${t.title}`;
  $('d-desc').textContent = t.description || 'Không có mô tả.';
  $('d-attachment').hidden = !t.attachment;
  if (t.attachment) $('d-attachment').textContent = `File đính kèm: ${t.attachment.name}`;
  $('d-code').textContent = t.code;
  $('d-status').innerHTML = statusBadge(t.status);
  $('d-priority').innerHTML = priorityBadge(t.priority);
  $('d-category').textContent = t.category;
  $('d-team').textContent = t.team ? t.team.name : '—';
  $('d-assignee').textContent = t.assignee ? t.assignee.name : 'Chưa phân công';
  $('d-requester').textContent = t.requester.name;
  $('d-created').textContent = fmt(t.createdAt);
  $('d-due').textContent = t.sla ? `${fmt(t.sla.dueAt)} (${t.sla.hours >= 24 ? `${t.sla.hours / 24} ngày` : `${t.sla.hours} giờ`})` : '—';
  $('d-sla').innerHTML = slaBadge(t.sla);

  // US-10: đánh giá
  $('rating-card').hidden = !data.can.rate && !t.rating;
  $('rating-form').hidden = !data.can.rate;
  $('rating-view').hidden = !t.rating;
  if (t.rating) {
    $('rating-view').innerHTML = `<div class="star-view" aria-label="${t.rating.score} trên 5 sao">${stars(t.rating.score)}</div>`
      + `<p class="muted" style="margin:4px 0 0">${t.rating.score}/5 · ${fmt(t.rating.ratedAt)}</p>`
      + (t.rating.comment ? `<div class="bubble" style="margin-top:8px">${esc(t.rating.comment)}</div>` : '');
  }
  $('rating-error').hidden = true;

  // Gộp lịch sử và bình luận theo thời gian
  const items = [
    ...data.events.map((e) => ({ at: e.createdAt, html: `<div class="event">${eventText(e)}</div><div class="meta">${fmt(e.createdAt)}</div>` })),
    ...data.comments.map((c) => ({ at: c.createdAt, html: `<div class="meta"><b>${esc(c.author)}</b> · ${esc(ROLE_LABEL[c.role])} · ${fmt(c.createdAt)}</div><div class="bubble">${esc(c.body)}</div>` })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  $('d-timeline').innerHTML = items.map((i) => `<li>${i.html}</li>`).join('');

  // Thao tác được phép
  $('d-take').hidden = !data.can.take;
  $('status-form').hidden = data.can.statuses.length === 0;
  $('s-to').innerHTML = data.can.statuses.map((s) => `<option value="${esc(s.to)}" data-need="${s.needComment}">${esc(ACTION_TEXT[s.to] || s.to)}</option>`).join('');
  updateStatusHint();
  $('reassign-form').hidden = !data.can.reassign;
  $('r-team').innerHTML = teams.filter((x) => !t.team || x.id !== t.team.id)
    .map((x) => `<option value="${x.id}">${esc(x.name)} (${esc(x.categories || '')})</option>`).join('');
  $('d-noaction').hidden = data.can.take || data.can.statuses.length > 0 || data.can.reassign;
  ['status-error', 'comment-error'].forEach((k) => { $(k).hidden = true; });
}

function updateStatusHint() {
  const opt = $('s-to').selectedOptions[0];
  $('s-hint').textContent = opt && opt.dataset.need === 'true' ? '(bắt buộc)' : '(không bắt buộc)';
}
$('s-to').addEventListener('change', updateStatusHint);

$('d-back').addEventListener('click', () => { history.length > 1 ? history.back() : (location.hash = HOME_BY_ROLE[session.user.role]); });

$('d-take').addEventListener('click', async () => {
  try { await takeTicket(currentTicket.ticket.id); } catch (ex) { showToast(ex.message, true); }
  loadTicket(currentTicket.ticket.id);
});

$('status-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('status-error');
  err.hidden = true;
  $('status-submit').disabled = true;
  try {
    const { ticket, email } = await api(`/api/tickets/${currentTicket.ticket.id}/status`, {
      method: 'PATCH', json: { status: $('s-to').value, comment: $('s-comment').value },
    });
    $('s-comment').value = '';
    showToast(`${ticket.code}: ${STATUS_TEXT[ticket.status]}.${emailNote(email)}`, email && email.status === 'failed');
    loadTicket(ticket.id);
  } catch (ex) {
    err.textContent = ex.message;
    err.hidden = false;
  } finally {
    $('status-submit').disabled = false;
  }
});

$('comment-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('comment-error');
  err.hidden = true;
  $('comment-submit').disabled = true;
  try {
    await api(`/api/tickets/${currentTicket.ticket.id}/comments`, { method: 'POST', json: { body: $('c-body').value } });
    $('c-body').value = '';
    loadTicket(currentTicket.ticket.id);
  } catch (ex) {
    err.textContent = ex.message;
    err.hidden = false;
  } finally {
    $('comment-submit').disabled = false;
  }
});

$('reassign-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('reassign-submit').disabled = true;
  try {
    const { ticket } = await api(`/api/tickets/${currentTicket.ticket.id}/reassign`, { method: 'POST', json: { teamId: Number($('r-team').value) } });
    showToast(`${ticket.code} đã chuyển sang ${ticket.team.name}.`);
    loadTicket(ticket.id);
  } catch (ex) {
    showToast(ex.message, true);
  } finally {
    $('reassign-submit').disabled = false;
  }
});

// ---------- US-10: gửi đánh giá ----------
$('rating-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('rating-error');
  err.hidden = true;
  const picked = document.querySelector('#rating-stars input:checked');
  if (!picked) {
    err.textContent = 'Vui lòng chọn số sao.';
    err.hidden = false;
    return;
  }
  $('rating-submit').disabled = true;
  try {
    await api(`/api/tickets/${currentTicket.ticket.id}/rating`, {
      method: 'POST', json: { score: Number(picked.value), comment: $('rating-comment').value },
    });
    $('rating-form').reset();
    showToast('Cảm ơn bạn đã đánh giá!');
    loadTicket(currentTicket.ticket.id);
  } catch (ex) {
    err.textContent = ex.message;
    err.hidden = false;
  } finally {
    $('rating-submit').disabled = false;
  }
});

// ---------- US-08, US-09: theo dõi SLA ----------
async function loadSla() {
  const data = await api('/api/sla');
  const s = data.summary;
  const metRate = s.resolved ? `${Math.round((s.resolvedWithinSla / s.resolved) * 100)}%` : '—';
  const card = (num, lbl, cls = '') => `<div class="stat ${cls}"><div class="num">${num}</div><div class="lbl">${lbl}</div></div>`;
  $('sla-stats').innerHTML = [
    card(s.open, 'Ticket đang mở'),
    card(s.onTrack, 'Đúng hạn'),
    card(s.atRisk, 'Sắp quá hạn', s.atRisk ? 'warn' : ''),
    card(s.overdue, 'Quá hạn', s.overdue ? 'bad' : ''),
    card(s.escalated, 'Đã escalation', s.escalated ? 'bad' : ''),
    card(metRate, `Giải quyết đúng hạn (${s.resolvedWithinSla}/${s.resolved})`, 'good'),
    card(s.ratingAvg === null ? '—' : `${s.ratingAvg}/5`, `Đánh giá trung bình (${s.ratingCount})`),
  ].join('');
  const h = data.slaHours;
  $('sla-rule').textContent = `Hạn xử lý: Critical ${h.Critical} giờ · High ${h.High} giờ · Medium ${h.Medium / 24} ngày · Low ${h.Low / 24} ngày, tính từ lúc tạo ticket. Sắp quá hạn = còn dưới 25% thời gian. Hệ thống tự kiểm tra quá hạn mỗi phút và báo trưởng nhóm.`;
  $('sla-checked').textContent = `Cập nhật ${fmt(data.checkedAt)}`;
  $('sla-empty').hidden = data.tickets.length > 0;
  $('sla-body').innerHTML = data.tickets.map((t) => `
    <tr class="link" data-ticket="${t.id}">
      <td class="code">${esc(t.code)}</td>
      <td>${esc(t.title)}</td>
      <td>${t.team ? esc(t.team.name) : '—'}</td>
      <td>${priorityBadge(t.priority)}</td>
      <td>${statusBadge(t.status)}</td>
      <td>${t.assignee ? esc(t.assignee.name) : '<span class="muted">Chưa phân công</span>'}</td>
      <td>${fmt(t.sla.dueAt)}</td>
      <td>${slaBadge(t.sla)}</td>
    </tr>`).join('');
}

$('sla-run').addEventListener('click', async () => {
  $('sla-run').disabled = true;
  try {
    const { escalated } = await api('/api/sla/escalate', { method: 'POST' });
    showToast(escalated.length
      ? `Đã escalation ${escalated.length} ticket quá hạn: ${escalated.map((x) => x.code).join(', ')}. Email đã tạo cho trưởng nhóm.`
      : 'Không có ticket quá hạn mới cần escalation.', escalated.length > 0);
    loadSla();
  } catch (ex) {
    showToast(ex.message, true);
  } finally {
    $('sla-run').disabled = false;
  }
});

// ---------- US-11: dashboard quản lý ----------
// Luôn hiển thị bằng giờ để so sánh được giữa các nhóm (BUG-08)
const hoursText = (h) => (h === null ? '—' : `${h.toFixed(1)} giờ`);

function barsHtml(items, labelOf = (x) => x.key) {
  const max = Math.max(1, ...items.map((x) => x.count));
  return items.map((x) => `
    <span>${esc(labelOf(x))}</span>
    <div class="track"><div class="fill ${x.count ? '' : 'zero'}" style="width:${(x.count / max) * 100}%"></div></div>
    <span class="val">${x.count}</span>`).join('');
}

function dailySvg(daily) {
  const W = 760; const H = 200; const left = 28; const right = 20; const bottom = 24; const top = 8; // right: chừa chỗ cho nhãn ngày cuối (BUG-06)
  const max = Math.max(1, ...daily.map((d) => Math.max(d.created, d.resolved)));
  const step = (W - left - right) / daily.length;
  const bw = Math.max(2, Math.min(12, step / 2 - 2));
  const y = (v) => top + (H - top - bottom) * (1 - v / max);
  const ticks = [0, Math.ceil(max / 2), max].filter((v, i, a) => a.indexOf(v) === i);
  const grid = ticks.map((v) => `<line x1="${left}" x2="${W - right}" y1="${y(v)}" y2="${y(v)}" stroke="#e3e7ee"/><text x="${left - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('');
  const labelEvery = Math.ceil(daily.length / 7);
  const cols = daily.map((d, i) => {
    const x = left + i * step + step / 2;
    const label = i % labelEvery === 0 || i === daily.length - 1 ? `<text x="${x}" y="${H - 6}" text-anchor="middle">${d.date.slice(8, 10)}/${d.date.slice(5, 7)}</text>` : '';
    return `<rect x="${x - bw - 1}" y="${y(d.created)}" width="${bw}" height="${y(0) - y(d.created)}" fill="#2f5bd3"><title>${d.date}: ${d.created} ticket mới</title></rect>
      <rect x="${x + 1}" y="${y(d.resolved)}" width="${bw}" height="${y(0) - y(d.resolved)}" fill="#7cc39a"><title>${d.date}: ${d.resolved} đã giải quyết</title></rect>${label}`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Ticket mới và đã giải quyết theo ngày">${grid}${cols}</svg>`;
}

async function loadDashboard() {
  const days = $('dash-days').value;
  const d = await api(`/api/dashboard?days=${days}`);
  if ($('dash-days').value !== days) return;
  const s = d.summary;
  const card = (num, lbl, cls = '') => `<div class="stat ${cls}"><div class="num">${num}</div><div class="lbl">${lbl}</div></div>`;
  $('dash-stats').innerHTML = [
    card(s.total, 'Ticket trong kỳ'),
    card(s.open, 'Đang mở'),
    card(s.overdueOpen, 'Đang quá hạn', s.overdueOpen ? 'bad' : ''),
    card(s.resolved, 'Đã giải quyết'),
    card(s.slaCompliance === null ? '—' : `${s.slaCompliance}%`, `Đúng SLA (${s.slaMet}/${s.slaMet + s.slaBreached})`, 'good'),
    card(hoursText(s.avgResolutionHours), 'Thời gian xử lý TB'),
    card(s.ratingAvg === null ? '—' : `${s.ratingAvg}/5`, `Đánh giá TB (${s.ratingCount})`),
  ].join('');
  $('dash-daily-title').textContent = 'Ticket mới và ticket đã giải quyết • ' + d.daily.length + ' ngày gần nhất';
  $('dash-daily').innerHTML = dailySvg(d.daily);
  $('dash-status').innerHTML = barsHtml(d.byStatus, (x) => STATUS_TEXT[x.key] || x.key);
  $('dash-category').innerHTML = barsHtml(d.byCategory);
  $('dash-priority').innerHTML = barsHtml(d.byPriority);
  $('dash-rating').innerHTML = barsHtml(d.ratingDist.map((r) => ({ key: `${r.score} sao`, count: r.count })));
  $('dash-teams').innerHTML = d.byTeam.map((t) => `
    <tr>
      <td>${esc(t.name)}</td>
      <td class="num-cell">${t.total}</td>
      <td class="num-cell">${t.open}</td>
      <td class="num-cell">${t.overdueOpen ? `<span class="sla sla-overdue">${t.overdueOpen}</span>` : 0}</td>
      <td class="num-cell">${t.resolved}</td>
      <td class="num-cell">${t.slaCompliance === null ? '—' : `${t.slaCompliance}% (${t.slaMet}/${t.slaMet + t.slaBreached})`}</td>
      <td class="num-cell">${hoursText(t.avgResolutionHours)}</td>
      <td class="num-cell">${t.ratingAvg === null ? '—' : `${t.ratingAvg}/5`}</td>
    </tr>`).join('');
  const period = d.days ? `${d.days} ngày qua (tính theo ngày tạo ticket)` : 'toàn bộ thời gian';
  $('dash-note').textContent = `Số liệu ${period}, cập nhật ${fmt(d.generatedAt)}. Đúng SLA = ticket giải quyết trước hạn / ticket đã giải quyết. Biểu đồ theo ngày dùng giờ Việt Nam.`;
}

$('dash-days').addEventListener('change', () => loadDashboard().catch((ex) => showToast(ex.message, true)));

$('dash-export').addEventListener('click', async () => {
  $('dash-export').disabled = true;
  try {
    const res = await fetch(`/api/dashboard/export.csv?days=${$('dash-days').value}`, { headers: { Authorization: `Bearer ${session.token}` } });
    if (!res.ok) throw new Error('Không tải được file CSV.');
    const name = (res.headers.get('Content-Disposition') || '').match(/filename="([^"]+)"/);
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url; a.download = name ? name[1] : 'helpdesk-tickets.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (ex) {
    showToast(ex.message, true);
  } finally {
    $('dash-export').disabled = false;
  }
});

// Thời gian còn lại của SLA thay đổi liên tục: tự tải lại các danh sách mỗi phút
setInterval(() => {
  if (!session || document.hidden) return;
  const view = currentView();
  if (view === 'sla') loadSla();
  if (view === 'dashboard') loadDashboard();
  if (view === 'queue') loadQueue();
  if (view === 'mine') loadMine();
}, 60000);

// ---------- US-07: hộp thư email ----------
async function loadEmails() {
  const { mode, emails } = await api('/api/emails');
  $('emails-mode').textContent = mode === 'outbox'
    ? 'Chế độ demo: email được lưu tại đây, chưa gửi ra ngoài (cấu hình SMTP để gửi thật)'
    : 'Đang gửi qua máy chủ SMTP';
  $('emails-empty').hidden = emails.length > 0;
  const label = { logged: 'Đã lưu (demo)', sent: 'Đã gửi', failed: 'Lỗi' };
  $('emails-body').innerHTML = emails.map((m) => `
    <tr>
      <td>${fmt(m.createdAt)}</td>
      <td class="code">${esc(m.ticketCode || '')}</td>
      <td>${esc(m.toEmail)}</td>
      <td><b>${esc(m.subject)}</b><p class="email-body">${esc(m.body)}</p></td>
      <td><span class="badge em-${esc(m.status)}">${esc(label[m.status] || m.status)}</span>${m.error ? `<div class="muted" style="font-size:12px">${esc(m.error)}</div>` : ''}</td>
    </tr>`).join('');
}

loadMeta().catch(() => {});
loadTeams().finally(render);
