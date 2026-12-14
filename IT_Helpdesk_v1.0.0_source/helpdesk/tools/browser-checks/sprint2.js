// Kiểm tra trên trình duyệt (Playwright) cho Sprint 2. Chạy khi server đang ở cổng 3456.
// Cách dùng: NODE_PATH=$(npm root -g) node tools/browser-checks/sprint2.js
const { chromium } = require('playwright');
const OUT = process.env.OUT_DIR || require('node:path').join(__dirname, '..', '..', 'docs', 'screenshots/sprint2');
const B = 'http://localhost:3456';
const log = []; const check = (n, ok, d='') => log.push(`${ok?'PASS':'FAIL'}  ${n}${d?'  ('+d+')':''}`);
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const jsErr = []; page.on('pageerror', e => jsErr.push(e.message));
  const loginAs = async (email) => { await page.goto(B + '/#'); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('#login-form');
    await page.fill('#login-email', email); await page.fill('#login-password', 'Helpdesk@123'); await page.click('#login-submit'); await page.waitForSelector('#app-view:visible'); await page.waitForTimeout(400); };
  const create = async (t, c, p, d='') => { await page.click('[data-go="create"]'); await page.waitForSelector('#view-create:visible');
    await page.fill('#t-title', t); await page.selectOption('#t-category', c); await page.selectOption('#t-priority', p); if (d) await page.fill('#t-description', d);
    await page.click('#ticket-submit'); await page.waitForSelector('#toast:visible'); const txt = await page.textContent('#toast'); await page.waitForTimeout(300); return txt; };
  const openRow = async (title) => { await page.click(`tr[data-ticket]:has-text("${title}")`); await page.waitForSelector('#view-ticket:visible'); await page.waitForTimeout(400); };

  // 1. An tạo ticket Phần cứng
  await loginAs('an.nguyen@helpdesk.local');
  const t1 = await create('Máy in tầng 3 không in được', 'Phần cứng', 'High', 'Máy in HP tầng 3 báo kẹt giấy từ sáng, đã thử tắt mở lại nhưng không được.');
  check('UI TC-09 tạo ticket báo đã chuyển Nhóm Phần cứng', t1.includes('Nhóm Phần cứng'), t1);
  // 2. Bình tạo ticket chọn nhầm danh mục + ticket tài khoản
  await loginAs('binh.tran@helpdesk.local');
  await create('Wi-Fi phòng họp chập chờn', 'Phần cứng', 'Medium', 'Wi-Fi phòng họp tầng 2 mất kết nối liên tục khi họp online.');
  await create('Không đăng nhập được email công ty', 'Tài khoản', 'Low');
  // 3. Cường: hàng đợi nhóm Phần cứng
  await loginAs('agent.cuong@helpdesk.local');
  const qTitle = await page.textContent('#queue-title');
  const qRows = await page.$$eval('#queue-body tr td:nth-child(2)', tds => tds.map(t => t.textContent.trim()));
  check('UI TC-09/10 hàng đợi Cường chỉ có ticket Nhóm Phần cứng', qTitle.includes('Nhóm Phần cứng') && qRows.length === 2 && !qRows.includes('Không đăng nhập được email công ty'), qRows.join(' | '));
  await page.screenshot({ path: `${OUT}/01-hang-doi-nhom-phan-cung.png` });
  // 4. Trưởng nhóm chuyển ticket Wi-Fi sang Nhóm Mạng
  await loginAs('lead.dung@helpdesk.local');
  await openRow('Wi-Fi phòng họp chập chờn');
  const netId = await page.$eval('#r-team', s => [...s.options].find(o => o.textContent.includes('Nhóm Mạng')).value);
  await page.selectOption('#r-team', netId); await page.click('#reassign-submit'); await page.waitForTimeout(700);
  const teamNow = await page.textContent('#d-team');
  check('UI TC-11 trưởng nhóm chuyển sang Nhóm Mạng', teamNow === 'Nhóm Mạng', teamNow);
  await page.screenshot({ path: `${OUT}/02-truong-nhom-chuyen-nhom.png` });
  // 5. Cường nhận và giải quyết ticket máy in
  await loginAs('agent.cuong@helpdesk.local');
  const left = await page.$$eval('#queue-body tr', r => r.length);
  check('UI ticket Wi-Fi đã rời hàng đợi Nhóm Phần cứng', left === 1, `còn ${left}`);
  await page.click('#queue-body tr:first-child [data-take]'); await page.waitForTimeout(600);
  await openRow('Máy in tầng 3 không in được');
  await page.selectOption('#s-to', 'Resolved'); await page.fill('#s-comment', ''); await page.click('#status-submit'); await page.waitForSelector('#status-error:visible');
  check('UI TC-14 thiếu ghi chú khi Resolved bị chặn', (await page.textContent('#status-error')).includes('ghi chú'));
  await page.fill('#s-comment', 'Đã gỡ giấy kẹt và thay hộp mực, in thử 5 trang thành công.'); await page.click('#status-submit'); await page.waitForTimeout(800);
  const st = await page.textContent('#d-status'); const toast = await page.textContent('#toast');
  check('UI TC-12/15 Resolved và báo đã gửi email', st.includes('Đã giải quyết') && toast.includes('email'), toast);
  await page.screenshot({ path: `${OUT}/03-agent-cap-nhat-resolved.png` });
  // 6. An xem, bình luận, đóng ticket
  await loginAs('an.nguyen@helpdesk.local');
  const mineSt = await page.$eval('#mine-body tr:first-child td:nth-child(5)', td => td.textContent.trim());
  check('UI TC-12 người gửi thấy Đã giải quyết', mineSt === 'Đã giải quyết', mineSt);
  await openRow('Máy in tầng 3 không in được');
  const hasNote = (await page.textContent('#d-timeline')).includes('thay hộp mực');
  check('UI TC-12 người gửi thấy ghi chú của agent', hasNote);
  await page.fill('#c-body', 'Cảm ơn anh Cường, máy in đã chạy bình thường.'); await page.click('#comment-submit'); await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/04-nhan-vien-xem-ket-qua.png` });
  await page.selectOption('#s-to', 'Closed'); await page.click('#status-submit'); await page.waitForTimeout(700);
  check('UI người gửi xác nhận đóng ticket', (await page.textContent('#d-status')).includes('Đã đóng'));
  await page.screenshot({ path: `${OUT}/05-ticket-da-dong.png` });
  // 7. Khánh thấy ticket Wi-Fi
  await loginAs('agent.khanh@helpdesk.local');
  const kRows = await page.$$eval('#queue-body tr td:nth-child(2)', tds => tds.map(t => t.textContent.trim()));
  check('UI TC-11 Nhóm Mạng nhận được ticket Wi-Fi', kRows.includes('Wi-Fi phòng họp chập chờn'), kRows.join(' | '));
  // 8. Hộp thư email
  await loginAs('lead.dung@helpdesk.local');
  await page.click('a[href="#emails"]'); await page.waitForSelector('#view-emails:visible'); await page.waitForTimeout(500);
  const n = await page.$$eval('#emails-body tr', r => r.length);
  check('UI TC-15 hộp thư có email thông báo', n >= 2, `${n} email`);
  await page.screenshot({ path: `${OUT}/06-hop-thu-email.png` });
  // mobile
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
  const mp = await m.newPage(); await mp.goto(B + '/');
  await mp.fill('#login-email', 'an.nguyen@helpdesk.local'); await mp.fill('#login-password', 'Helpdesk@123'); await mp.click('#login-submit'); await mp.waitForTimeout(600);
  await mp.click('tr[data-ticket]'); await mp.waitForSelector('#view-ticket:visible'); await mp.waitForTimeout(400);
  const sw = await mp.evaluate(() => document.documentElement.scrollWidth);
  check('Trang chi tiết ticket trên điện thoại không tràn ngang', sw <= 390, `scrollWidth ${sw}`);
  check('Không có lỗi JavaScript', jsErr.length === 0, jsErr.join(' | '));
  console.log(log.join('\n')); await browser.close();
})();
