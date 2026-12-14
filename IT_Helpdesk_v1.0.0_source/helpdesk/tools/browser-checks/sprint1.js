// Kiểm tra trên trình duyệt (Playwright) cho Sprint 1. Chạy khi server đang ở cổng 3456.
// Cách dùng: NODE_PATH=$(npm root -g) node tools/browser-checks/sprint1.js
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.env.OUT_DIR || require('node:path').join(__dirname, '..', '..', 'docs', 'screenshots');
const B = 'http://localhost:3456';
const log = [];
const check = (name, ok, detail='') => { log.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ('+detail+')' : ''}`); };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // Chỉ đếm lỗi JavaScript; lần đăng nhập sai mật khẩu có chủ đích (TC-02) luôn trả 401 nên không tính
  const loginAs = async (email, pw='Helpdesk@123') => {
    await page.goto(B + '/'); await page.waitForSelector('#login-form');
    await page.fill('#login-email', email); await page.fill('#login-password', pw);
    await page.click('#login-submit');
  };
  const logout = async () => { await page.click('#logout-btn'); await page.waitForSelector('#login-form:visible'); };

  // TC-02 UI: wrong password
  await page.goto(B + '/');
  await page.fill('#login-email', 'an.nguyen@helpdesk.local'); await page.fill('#login-password', 'sai');
  await page.click('#login-submit'); await page.waitForSelector('#login-error:visible');
  check('UI TC-02 sai mật khẩu hiện lỗi', (await page.textContent('#login-error')).includes('không đúng'));
  await page.screenshot({ path: `${OUT}/01-dang-nhap-sai-mat-khau.png` });
  await page.fill('#login-password', '');
  await page.screenshot({ path: `${OUT}/01-dang-nhap.png` });

  // Employee An: login -> mine (TC-01)
  await loginAs('an.nguyen@helpdesk.local');
  await page.waitForSelector('#view-mine:visible');
  check('UI TC-01 employee vào Ticket của tôi', true);
  // TC-04 UI: empty title
  await page.click('[data-go="create"]'); await page.waitForSelector('#view-create:visible');
  await page.selectOption('#t-category', 'Phần mềm'); await page.click('#ticket-submit');
  await page.waitForSelector('#ticket-error:visible');
  check('UI TC-04 thiếu tiêu đề hiện lỗi', (await page.textContent('#ticket-error')).includes('bắt buộc'));
  // TC-03: create with attachment
  fs.writeFileSync('/tmp/claude-0/-home-claude/725e52d4-00c6-5368-89ec-241ad56350f2/scratchpad/loi-may-in.png', Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082','hex'));
  await page.fill('#t-title', 'Máy in tầng 3 không in được');
  await page.selectOption('#t-category', 'Phần cứng'); await page.selectOption('#t-priority', 'High');
  await page.fill('#t-description', 'Máy in HP tầng 3 báo kẹt giấy từ sáng, đã thử tắt mở lại nhưng không được.');
  await page.setInputFiles('#t-attachment', '/tmp/claude-0/-home-claude/725e52d4-00c6-5368-89ec-241ad56350f2/scratchpad/loi-may-in.png');
  await page.screenshot({ path: `${OUT}/02-tao-ticket.png` });
  await page.click('#ticket-submit'); await page.waitForSelector('#toast:visible');
  const toast = await page.textContent('#toast');
  check('UI TC-03 tạo ticket có mã và New', /HD-\d{4}/.test(toast) && toast.includes('Mới'), toast);
  // second + third ticket
  for (const [t, c, p] of [['Màn hình phòng họp nhấp nháy', 'Phần cứng', 'Medium'], ['Chuột không nhận', 'Phần cứng', 'Low']]) {
    await page.click('[data-go="create"]'); await page.waitForSelector('#view-create:visible');
    await page.fill('#t-title', t); await page.selectOption('#t-category', c); await page.selectOption('#t-priority', p);
    await page.click('#ticket-submit'); await page.waitForSelector('#view-mine:visible'); await page.waitForTimeout(300);
  }
  await page.waitForTimeout(300);
  const rowsA = await page.$$eval('#mine-body tr', r => r.length);
  check('UI TC-05 An thấy đúng 3 ticket của mình', rowsA === 3, `${rowsA} dòng`);
  await page.screenshot({ path: `${OUT}/03-ticket-cua-toi.png` });
  await logout();

  // Employee Binh: TC-06 + creates Critical ticket
  await loginAs('binh.tran@helpdesk.local'); await page.waitForSelector('#view-mine:visible'); await page.waitForTimeout(300);
  check('UI TC-06 Bình không thấy ticket của An', await page.isVisible('#mine-empty'));
  await page.click('[data-go="create"]'); await page.waitForSelector('#view-create:visible');
  await page.fill('#t-title', 'Máy chủ in tầng 2 không hoạt động'); await page.selectOption('#t-category', 'Phần cứng'); await page.selectOption('#t-priority', 'Critical');
  await page.click('#ticket-submit'); await page.waitForSelector('#view-mine:visible');
  await logout();

  // Agent: queue TC-07, take TC-08
  await loginAs('agent.cuong@helpdesk.local'); await page.waitForSelector('#view-queue:visible'); await page.waitForTimeout(400);
  const pri = await page.$$eval('#queue-body tr td:nth-child(4)', tds => tds.map(t => t.textContent.trim()));
  check('UI TC-07 hàng đợi sắp xếp theo ưu tiên', JSON.stringify(pri) === JSON.stringify(['Critical','High','Medium','Low']), pri.join(' > '));
  await page.screenshot({ path: `${OUT}/04-hang-doi-agent.png` });
  await page.click('#queue-body tr:first-child [data-take]'); await page.waitForSelector('#toast:visible'); await page.waitForTimeout(400);
  const left = await page.$$eval('#queue-body tr', r => r.length);
  const assigned = await page.$$eval('#assigned-body tr td:nth-child(4)', tds => tds.map(t => t.textContent.trim()));
  check('UI TC-08 nhận xử lý → In Progress, rời hàng đợi', left === 3 && assigned[0] === 'Đang xử lý', `còn ${left} trong hàng đợi`);
  await page.screenshot({ path: `${OUT}/05-agent-nhan-xu-ly.png` });
  await logout();

  // Employee Binh sees In Progress
  await loginAs('binh.tran@helpdesk.local'); await page.waitForSelector('#view-mine:visible'); await page.waitForTimeout(400);
  const st = await page.$$eval('#mine-body tr td:nth-child(5)', tds => tds.map(t => t.textContent.trim()));
  check('UI Bình thấy ticket đã In Progress', st[0] === 'Đang xử lý', st.join(','));
  await page.screenshot({ path: `${OUT}/06-nhan-vien-thay-in-progress.png` });

  // mobile check
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
  const mp = await m.newPage(); await mp.goto(B + '/');
  const sw = await mp.evaluate(() => document.documentElement.scrollWidth);
  check('Màn hình điện thoại không bị tràn ngang (trang đăng nhập)', sw <= 390, `scrollWidth ${sw}`);
  check('Không có lỗi JavaScript', errors.length === 0, errors.join(' | '));
  console.log(log.join('\n'));
  await browser.close();
})();
