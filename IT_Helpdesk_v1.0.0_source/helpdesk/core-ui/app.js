const id = (key) => document.getElementById(key);
const names = {
  employee: 'Nhân viên',
  agent: 'Kỹ thuật viên',
  teamlead: 'Trưởng nhóm',
  manager: 'Quản lý',
};
const states = { New: 'Mới', 'In Progress': 'Đang xử lý', Resolved: 'Đã giải quyết', Closed: 'Đã đóng' };
let session = JSON.parse(sessionStorage.getItem('helpdesk-core') || 'null');
let revision = 0;
function store(value) {
  revision++;
  id('tickets').replaceChildren();
  id('cards').replaceChildren();
  id('new').reset();
  id('priority').value = 'Medium';
  session = value;
  if (value) sessionStorage.setItem('helpdesk-core', JSON.stringify(value));
  else sessionStorage.removeItem('helpdesk-core');
}
function node(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}
async function call(url, method = 'GET', body) {
  const sender = session;
  const headers = {};
  if (session) headers.Authorization = 'Bearer ' + session.token;
  if (body) headers['Content-Type'] = 'application/json';
  const r = await fetch('/api/' + url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) {
    if (r.status === 401 && session && sender === session) {
      store(null);
      display();
    }
    const issue = await r.json();
    throw Error(issue.error || 'Không thực hiện được.');
  }
  return r.status === 204 ? null : r.json();
}
function display() {
  const role = session?.user.role;
  id('login').hidden = !!role;
  id('logout').hidden = !role;
  id('create').hidden = role !== 'employee';
  id('work').hidden = !role;
  id('stats').hidden = !['manager', 'teamlead'].includes(role);
  id('who').textContent = role ? names[role] + ' · ' + session.user.name : '';
  id('list-title').textContent =
    role === 'employee' ? 'Phiếu của tôi' : role === 'agent' ? 'Phiếu của nhóm tôi' : 'Danh sách phiếu';
}
function ticketCard(t) {
  const card = document.createElement('article');
  card.append(
    node('h3', t.code + ' · ' + t.title),
    node('p', states[t.status] + ' · ' + t.category + ' · ' + t.priority),
    node('p', (t.team || 'Chưa xếp nhóm') + ' · ' + (t.assignee || 'Chưa có người nhận')),
  );
  if (t.description) card.append(node('p', t.description));
  if (t.note) card.append(node('p', 'Cách khắc phục: ' + t.note));
  const role = session.user.role,
    staff = role === 'teamlead' || role === 'agent';
  const own = t.assignee_id === session.user.id;
  function action(label, op) {
    const b = node('button', label);
    b.onclick = async () => {
      const sender = session;
      b.disabled = true;
      try {
        await op();
        if (sender !== session) return;
        await refresh();
        if (sender !== session) return;
        id('message').textContent = t.code + ' đã cập nhật.';
      } catch (e) {
        if (sender === session) id('message').textContent = e.message;
        b.disabled = false;
      }
    };
    card.append(b);
  }
  if (staff && t.status === 'New') action('Nhận xử lý', () => call('tickets/' + t.id + '/take', 'POST'));
  if ((own || role === 'teamlead') && t.status === 'In Progress') {
    const input = document.createElement('textarea');
    input.maxLength = 2000;
    input.setAttribute('aria-label', 'Cách khắc phục');
    input.placeholder = 'Ghi cách khắc phục';
    card.append(input);
    action('Đánh dấu đã giải quyết', () =>
      call('tickets/' + t.id + '/status', 'PATCH', { status: 'Resolved', comment: input.value }),
    );
  }
  if ((t.requester_id === session.user.id || role === 'teamlead') && t.status === 'Resolved')
    action('Xác nhận đóng phiếu', () =>
      call('tickets/' + t.id + '/status', 'PATCH', { status: 'Closed' }),
    );
  return card;
}
async function refresh() {
  display();
  if (!session) return;
  const current = ++revision;
  const rows = await call('tickets');
  if (current !== revision) return;
  id('tickets').replaceChildren(...(rows.length ? rows.map(ticketCard) : [node('p', 'Chưa có phiếu.')]));
  if (!id('stats').hidden) {
    const s = await call('dashboard');
    if (current !== revision) return;
    const values = [
      ['Tổng phiếu', s.total],
      ['Đang mở', s.open],
      ['Đã giải quyết', s.resolved],
      ['Thời gian TB', s.avgHours === null ? '—' : s.avgHours + ' giờ'],
    ];
    id('cards').replaceChildren(
      ...values.map(([label, value]) => {
        const box = document.createElement('div');
        box.append(node('strong', value), node('span', label));
        return box;
      }),
    );
  }
}
function bindForm(key, fn) {
  id(key).onsubmit = async (e) => {
    e.preventDefault();
    const button = e.target.querySelector('button');
    button.disabled = true;
    id('message').textContent = '';
    try {
      await fn();
    } catch (e) {
      id('message').textContent = e.message;
    } finally {
      button.disabled = false;
    }
  };
}
bindForm('signin', async () => {
  const result = await call('auth/login', 'POST', {
    email: id('profile').value,
    password: id('password').value,
  });
  store(result);
  id('password').value = '';
  await refresh();
});
bindForm('new', async () => {
  const sender = session;
  const t = await call('tickets', 'POST', {
    title: id('title').value,
    description: id('description').value,
    category: id('category').value,
    priority: id('priority').value,
  });
  if (sender !== session) return;
  id('new').reset();
  id('priority').value = 'Medium';
  await refresh();
  if (sender !== session) return;
  id('message').textContent = 'Đã tạo ' + t.code;
});
id('logout').onclick = async () => {
  try {
    await call('auth/logout', 'POST');
    store(null);
    id('message').textContent = '';
    display();
  } catch (e) {
    id('message').textContent = e.message;
  }
};
id('reload').onclick = () => refresh().catch((e) => (id('message').textContent = e.message));
(async () => {
  const meta = await call('meta');
  meta.profiles.forEach((p) =>
    id('profile').add(
      new Option([names[p.role], p.team, p.email.split('@')[0]].filter(Boolean).join(' · '), p.email),
    ),
  );
  meta.categories.forEach((t) => id('category').add(new Option(t, t)));
  meta.priorities.forEach((t) => id('priority').add(new Option(t, t)));
  id('priority').value = 'Medium';
  await refresh();
})().catch((e) => (id('message').textContent = e.message));
