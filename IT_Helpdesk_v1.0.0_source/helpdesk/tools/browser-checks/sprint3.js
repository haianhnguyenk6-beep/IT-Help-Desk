// Kiểm tra trên trình duyệt (Playwright) cho Sprint 3. Chạy khi server đang ở cổng 3456.
// Cách dùng: NODE_PATH=$(npm root -g) node tools/browser-checks/sprint3.js <đường-dẫn-database>
const { chromium } = require('playwright');
const { DatabaseSync } = require('node:sqlite');
const OUT = process.env.OUT_DIR || require('node:path').join(__dirname, '..', '..', 'docs', 'screenshots/sprint3');
const B = 'http://localhost:3456';
const DBF = process.argv[2];
const SLA = { Critical: 2, High: 4, Medium: 24, Low: 72 };
const log = []; const check = (n, ok, d='') => log.push(`${ok?'PASS':'FAIL'}  ${n}${d?'  ('+d+')':''}`);
async function apiLogin(email) { const r = await fetch(B+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:'Helpdesk@123'})}); return (await r.json()).token; }
async function apiCreate(token, f) { const fd = new FormData(); for (const [k,v] of Object.entries(f)) fd.append(k,v); const r = await fetch(B+'/api/tickets',{method:'POST',headers:{Authorization:'Bearer '+token},body:fd}); return (await r.json()).ticket; }
(async () => {
  // Dữ liệu demo
  const an = await apiLogin('an.nguyen@helpdesk.local'), binh = await apiLogin('binh.tran@helpdesk.local');
  const t1 = await apiCreate(an, { title: 'Máy chủ phần mềm kế toán không truy cập được', category: 'Mạng', priority: 'Critical' });
  const t2 = await apiCreate(binh, { title: 'Máy chiếu phòng họp không lên hình', category: 'Phần cứng', priority: 'High' });
  const t3 = await apiCreate(an, { title: 'Cài phần mềm Adobe Reader', category: 'Phần mềm', priority: 'Low' });
  const t4 = await apiCreate(binh, { title: 'Wi-Fi tầng 2 chập chờn', category: 'Mạng', priority: 'Medium' });
  const t5 = await apiCreate(an, { title: 'Máy in tầng 3 không in được', category: 'Phần cứng', priority: 'High' });
  // Lùi thời gian tạo để mô phỏng: t1 quá hạn 40 phút, t2 còn 45 phút, t4 tạo 1 giờ trước, t5 tạo 1 giờ trước
  const db = new DatabaseSync(DBF);
  const back = (t, minutes) => { const c = new Date(Date.now() - minutes*60000); const d = new Date(c.getTime() + SLA[t.priority]*3600000);
    db.prepare('UPDATE tickets SET created_at=?, updated_at=?, due_at=? WHERE id=?').run(c.toISOString(), c.toISOString(), d.toISOString(), t.id);
    db.prepare("UPDATE ticket_events SET created_at=? WHERE ticket_id=? AND type IN ('created','team')").run(c.toISOString(), t.id); };
  back(t1, 160); back(t2, 195); back(t4, 60); back(t5, 60); db.close();

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const jsErr = []; page.on('pageerror', e => jsErr.push(e.message));
  const loginAs = async (email) => { await page.goto(B + '/#'); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('#login-form');
    await page.fill('#login-email', email); await page.fill('#login-password', 'Helpdesk@123'); await page.click('#login-submit'); await page.waitForSelector('#app-view:visible'); await page.waitForTimeout(500); };
  const openRow = async (title) => { await page.click(`tr[data-ticket]:visible:has-text("${title}")`); await page.waitForSelector('#view-ticket:visible'); await page.waitForTimeout(500); };

  // Cường: hàng đợi có cột SLA, nhận t2 và t5
  await loginAs('agent.cuong@helpdesk.local');
  const slaCells = await page.$$eval('#queue-body tr', rows => rows.map(r => r.children[1].textContent.trim() + ' = ' + r.children[4].textContent.trim()));
  check('UI TC-17 hàng đợi hiện cột SLA (máy chiếu sắp quá hạn)', slaCells.some(c => c.startsWith('Máy chiếu') && c.includes('Sắp quá hạn')), slaCells.join(' | '));
  await page.screenshot({ path: `${OUT}/01-hang-doi-co-sla.png` });
  for (const title of ['Máy chiếu phòng họp không lên hình', 'Máy in tầng 3 không in được']) {
    await page.click(`#queue-body tr:has-text("${title}") [data-take]`); await page.waitForTimeout(500);
  }
  // Cường giải quyết máy in
  await openRow('Máy in tầng 3 không in được');
  await page.selectOption('#s-to', 'Resolved'); await page.fill('#s-comment', 'Đã gỡ giấy kẹt và thay hộp mực, in thử thành công.'); await page.click('#status-submit'); await page.waitForTimeout(700);
  const metTxt = await page.textContent('#d-sla');
  check('UI TC-19 giải quyết trước hạn → Đạt SLA', metTxt.includes('Đạt SLA'), metTxt);

  // Trưởng nhóm: trang SLA trước và sau escalation
  await loginAs('lead.dung@helpdesk.local');
  await page.click('a[href="#sla"]'); await page.waitForSelector('#view-sla:visible'); await page.waitForTimeout(500);
  const firstRow = await page.$eval('#sla-body tr:first-child', r => r.textContent);
  check('UI TC-24 ticket quá hạn xếp đầu trang SLA', firstRow.includes('Máy chủ phần mềm kế toán') && firstRow.includes('Quá hạn'), firstRow.replace(/\s+/g,' ').slice(0,120));
  await page.click('#sla-run'); await page.waitForSelector('#toast:visible'); await page.waitForTimeout(600);
  const toast = await page.textContent('#toast');
  check('UI TC-20 kiểm tra quá hạn → escalation 1 ticket', toast.includes('Đã escalation 1 ticket') && toast.includes(t1.code), toast);
  const esc = await page.$$eval('#sla-body .esc', e => e.length);
  check('UI TC-20 nhãn ESC trên ticket quá hạn', esc === 1, `${esc} nhãn`);
  await page.screenshot({ path: `${OUT}/02-theo-doi-sla-sau-escalation.png` });
  await page.click('#sla-run'); await page.waitForSelector('#toast:visible'); await page.waitForTimeout(400);
  check('UI TC-21 chạy lại không escalation trùng', (await page.textContent('#toast')).includes('Không có ticket quá hạn mới'));
  await openRow('Máy chủ phần mềm kế toán');
  const tl = await page.textContent('#d-timeline');
  check('UI TC-20 lịch sử ghi nhận escalation', tl.includes('escalation'));
  await page.screenshot({ path: `${OUT}/03-chi-tiet-ticket-qua-han.png` });
  await page.click('a[href="#emails"]'); await page.waitForSelector('#view-emails:visible'); await page.waitForTimeout(500);
  const firstMail = await page.$eval('#emails-body tr:first-child', r => r.textContent);
  check('UI TC-20 email escalation gửi trưởng nhóm', firstMail.includes('Quá hạn SLA') && firstMail.includes('lead.dung'), firstMail.replace(/\s+/g,' ').slice(0,100));
  await page.screenshot({ path: `${OUT}/04-email-escalation.png` });

  // An: đóng và đánh giá
  await loginAs('an.nguyen@helpdesk.local');
  const mineSla = await page.$$eval('#mine-body tr', rows => rows.map(r => r.children[1].textContent.trim() + ' = ' + r.children[5].textContent.trim()));
  check('UI nhân viên thấy SLA trong Ticket của tôi', mineSla.length === 3, mineSla.join(' | '));
  await openRow('Máy in tầng 3 không in được');
  await page.selectOption('#s-to', 'Closed'); await page.click('#status-submit'); await page.waitForTimeout(700);
  check('UI TC-22 sau khi đóng hiện form đánh giá', await page.isVisible('#rating-form'));
  await page.click('#rating-submit'); await page.waitForSelector('#rating-error:visible');
  check('UI TC-23 gửi đánh giá khi chưa chọn sao bị chặn', (await page.textContent('#rating-error')).includes('chọn số sao'));
  await page.click('label[for="star5"]'); await page.fill('#rating-comment', 'Anh Cường xử lý rất nhanh, máy in chạy tốt.');
  await page.screenshot({ path: `${OUT}/05-danh-gia-truoc-khi-gui.png` });
  await page.click('#rating-submit'); await page.waitForTimeout(800);
  const rv = await page.textContent('#rating-view');
  check('UI TC-22 đánh giá 5/5 hiển thị', rv.includes('5/5') && !(await page.isVisible('#rating-form')), rv.replace(/\s+/g,' '));
  await page.screenshot({ path: `${OUT}/06-da-danh-gia.png` });

  // Quản lý: trang chủ là Theo dõi SLA, có đánh giá trung bình
  await loginAs('manager.hai@helpdesk.local');
  // Sprint 4 (US-11): trang chủ của quản lý đổi sang Báo cáo; mở Theo dõi SLA qua menu
  await page.click('#nav a[href="#sla"]');
  await page.waitForSelector('#view-sla:visible'); await page.waitForTimeout(500);
  const stats = await page.textContent('#sla-stats');
  check('UI quản lý mở Theo dõi SLA, thấy đánh giá 5/5 và 1/1 đúng hạn', stats.includes('5/5') && stats.includes('(1/1)'), stats.replace(/\s+/g,' '));
  await page.screenshot({ path: `${OUT}/07-quan-ly-theo-doi-sla.png` });

  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
  const mp = await m.newPage(); await mp.goto(B + '/');
  await mp.fill('#login-email', 'lead.dung@helpdesk.local'); await mp.fill('#login-password', 'Helpdesk@123'); await mp.click('#login-submit'); await mp.waitForTimeout(600);
  await mp.goto(B + '/#sla'); await mp.waitForTimeout(700);
  const sw = await mp.evaluate(() => document.documentElement.scrollWidth);
  check('Trang Theo dõi SLA trên điện thoại không tràn ngang', sw <= 390, `scrollWidth ${sw}`);
  check('Không có lỗi JavaScript', jsErr.length === 0, jsErr.join(' | '));
  console.log(log.join('\n')); await browser.close();
})();
