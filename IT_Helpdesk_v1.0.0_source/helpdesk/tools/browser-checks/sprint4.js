// Kiểm tra trên trình duyệt (Playwright) cho Sprint 4. Chạy khi server đang ở cổng 3456.
// Cách dùng: NODE_PATH=$(npm root -g) node tools/browser-checks/sprint4.js
const { chromium } = require('playwright');
const fs = require('node:fs');
const OUT = process.env.OUT_DIR || require('node:path').join(__dirname, '..', '..', 'docs', 'screenshots/sprint4');
const B = 'http://localhost:3456';
const log = []; const check = (n, ok, d = '') => log.push(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  (' + d + ')' : ''}`);
async function apiLogin(email) { const r = await fetch(B + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'Helpdesk@123' }) }); return (await r.json()).token; }
(async () => {
  const mgrTok = await apiLogin('manager.hai@helpdesk.local');
  const api30 = await (await fetch(B + '/api/dashboard?days=30', { headers: { Authorization: 'Bearer ' + mgrTok } })).json();
  const api7 = await (await fetch(B + '/api/dashboard?days=7', { headers: { Authorization: 'Bearer ' + mgrTok } })).json();
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, acceptDownloads: true });
  const page = await ctx.newPage();
  const jsErr = []; page.on('pageerror', (e) => jsErr.push(e.message));
  const loginAs = async (email) => { await page.goto(B + '/#'); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector('#login-form');
    await page.fill('#login-email', email); await page.fill('#login-password', 'Helpdesk@123'); await page.click('#login-submit'); await page.waitForSelector('#app-view:visible'); await page.waitForTimeout(700); };

  await loginAs('manager.hai@helpdesk.local');
  check('Quản lý vào thẳng trang Báo cáo', page.url().endsWith('#dashboard') && await page.isVisible('#view-dashboard'), page.url());
  const cards = await page.$$eval('#dash-stats .stat', (els) => els.map((e) => e.innerText.replace(/\n/g, ' ')));
  check('7 thẻ chỉ số, tổng khớp API', cards.length === 7 && cards[0].startsWith(String(api30.summary.total)), cards.join(' | '));
  check('Tỉ lệ đúng SLA khớp API', cards[4].startsWith(`${api30.summary.slaCompliance}%`), cards[4]);
  const rects30 = await page.$$eval('#dash-daily rect', (r) => r.length);
  check('Biểu đồ 30 ngày có 60 cột', rects30 === 60, String(rects30));
  const teamRows = await page.$$eval('#dash-teams tr', (r) => r.length);
  check('Bảng 4 nhóm', teamRows === 4, String(teamRows));
  await page.screenshot({ path: `${OUT}/01-quan-ly-bao-cao-30-ngay.png`, fullPage: true });

  await page.selectOption('#dash-days', '7'); await page.waitForTimeout(600);
  const rects7 = await page.$$eval('#dash-daily rect', (r) => r.length);
  const total7 = await page.$eval('#dash-stats .stat .num', (e) => e.textContent);
  check('Đổi sang 7 ngày: 14 cột, tổng khớp API', rects7 === 14 && total7 === String(api7.summary.total), `${rects7} cột, tổng ${total7}`);
  await page.screenshot({ path: `${OUT}/02-bao-cao-7-ngay.png`, fullPage: false });

  await page.selectOption('#dash-days', '30'); await page.waitForTimeout(500);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#dash-export')]);
  const p = await dl.path(); const csv = fs.readFileSync(p, 'utf8').replace(/^﻿/, '').trim().split('\r\n');
  fs.copyFileSync(p, require('node:path').join(require('node:os').tmpdir(), dl.suggestedFilename()));
  check('Tải CSV: tên file và số dòng', /^helpdesk-tickets-30d-\d{4}-\d{2}-\d{2}\.csv$/.test(dl.suggestedFilename()) && csv.length === api30.summary.total + 1, `${dl.suggestedFilename()}, ${csv.length} dòng`);

  await loginAs('lead.dung@helpdesk.local');
  const navLead = await page.$$eval('#nav a', (a) => a.map((x) => x.textContent));
  check('Trưởng nhóm có menu Báo cáo', navLead.includes('Báo cáo'), navLead.join(', '));
  await page.click('#nav a[href="#dashboard"]'); await page.waitForTimeout(700);
  check('Trưởng nhóm mở được Báo cáo', await page.isVisible('#view-dashboard'));
  await page.screenshot({ path: `${OUT}/03-truong-nhom-bao-cao.png`, clip: { x: 0, y: 0, width: 1280, height: 640 } });

  await loginAs('an.nguyen@helpdesk.local');
  const navEmp = await page.$$eval('#nav a', (a) => a.map((x) => x.textContent));
  await page.goto(B + '/#dashboard'); await page.waitForTimeout(600);
  check('Nhân viên không có menu và không mở được Báo cáo', !navEmp.includes('Báo cáo') && !(await page.isVisible('#view-dashboard')), navEmp.join(', '));
  const agentStatus = await page.evaluate(async (b) => { const r = await fetch(b + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'agent.cuong@helpdesk.local', password: 'Helpdesk@123' }) }); const t = (await r.json()).token; return (await fetch(b + '/api/dashboard', { headers: { Authorization: 'Bearer ' + t } })).status; }, B);
  check('Agent gọi API dashboard bị từ chối 403', agentStatus === 403, String(agentStatus));

  const mob = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const mp = await mob.newPage(); mp.on('pageerror', (e) => jsErr.push(e.message));
  await mp.goto(B + '/#'); await mp.fill('#login-email', 'manager.hai@helpdesk.local'); await mp.fill('#login-password', 'Helpdesk@123'); await mp.click('#login-submit');
  await mp.waitForSelector('#view-dashboard:visible'); await mp.waitForTimeout(700);
  const sw = await mp.evaluate(() => document.documentElement.scrollWidth);
  check('Báo cáo trên điện thoại không tràn ngang', sw <= 390, `scrollWidth ${sw}`);
  await mp.screenshot({ path: `${OUT}/04-bao-cao-dien-thoai.png`, fullPage: false });
  check('Không có lỗi JavaScript', jsErr.length === 0, jsErr.join('; '));
  await browser.close();
  console.log(log.join('\n'));
})().catch((e) => { console.error(e); console.log(log.join('\n')); process.exit(1); });
