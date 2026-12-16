const fs = require('node:fs'),
  path = require('node:path');
const { chromium } = require('playwright');
const { openDb } = require('../src/db');
const { seed, DEMO_PASSWORD, DEMO_USERS } = require('../src/seed');
const { createCore } = require('../src/core');
const assert = require('node:assert/strict');
(async () => {
  const db = openDb(':memory:');
  seed(db);
  let ts = '2026-12-15T08:00:00+07:00';
  db.exec(
    "UPDATE users SET full_name=CASE role WHEN 'agent' THEN 'Kỹ thuật viên demo' WHEN 'employee' THEN 'Nhân viên demo' WHEN 'manager' THEN 'Quản lý demo' ELSE 'Trưởng nhóm demo' END",
  );
  const server = await new Promise((done) => {
    const s = createCore({ db, clock: () => new Date(ts) }).listen(0, '127.0.0.1', () => done(s));
  });
  const output = process.env.UI_RESULTS_DIR || path.join(__dirname, '..', 'data', 'ui-results');
  fs.mkdirSync(output, { recursive: true });
  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      ...(process.env.CHROMIUM_EXECUTABLE
        ? {
            executablePath: process.env.CHROMIUM_EXECUTABLE,
            args: ['--no-sandbox', '--disable-dev-shm-usage'],
          }
        : {}),
    });
    const page = await browser.newPage({ viewport: { width: 1060, height: 790 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('http://127.0.0.1:' + server.address().port);
    const sign = async (u) => {
      await page.locator('#profile').selectOption(u.email);
      await page.locator('#password').fill(DEMO_PASSWORD);
      await page.locator('#signin button').click();
      await page.locator('#work').waitFor();
    };
    const out = async () => {
      await page.locator('#logout').click();
      await page.locator('#signin').waitFor();
    };
    const img = async (s) => page.screenshot({ path: path.join(output, s + '.png') });
    await page.locator('#profile option').nth(1).waitFor({ state: 'attached' });
    await img('00-login');
    const emp = DEMO_USERS.find((x) => x.role === 'employee'),
      technician = DEMO_USERS.find((x) => x.teamName === 'Nhóm Mạng'),
      manager = DEMO_USERS.find((x) => x.role === 'manager');
    await sign(emp);
    await page.locator('#title').fill('Phòng máy mất Wi-Fi');
    await page.locator('#category').selectOption('Mạng');
    await page.locator('#priority').selectOption('High');
    await page.locator('#new button').click();
    await page.getByRole('heading', { name: /HD-0001/ }).waitFor();
    await img('01-submit');
    console.log('PASS U01 submission and routing');
    await page.locator('#title').fill('Bản nháp chưa gửi');
    await out();
    await sign(technician);
    await page.getByRole('button', { name: 'Nhận xử lý' }).click();
    await page.getByRole('button', { name: 'Đánh dấu đã giải quyết' }).waitFor();
    await img('02-assign');
    console.log('PASS U02 technician assignment');
    ts = '2026-12-15T11:00:00+07:00';
    await page.getByRole('textbox', { name: 'Cách khắc phục' }).fill('Đã khôi phục kết nối Wi-Fi');
    await page.getByRole('button', { name: 'Đánh dấu đã giải quyết' }).click();
    await page.getByText('Đã giải quyết · Mạng · High', { exact: true }).waitFor();
    await out();
    await sign(emp);
    assert.equal(await page.locator('#title').inputValue(), '');
    ts = '2026-12-15T11:20:00+07:00';
    await page.getByRole('button', { name: 'Xác nhận đóng phiếu' }).click();
    await page.getByText('Đã đóng · Mạng · High', { exact: true }).waitFor();
    await img('03-close');
    console.log('PASS U03 resolution and requester confirmation');
    await out();
    await sign(manager);
    await page.getByText('3 giờ', { exact: true }).waitFor();
    assert.deepEqual(await page.locator('#cards strong').allTextContents(), ['1', '0', '1', '3 giờ']);
    await img('04-dashboard');
    console.log('PASS U04 resolution statistics');
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    await img('05-mobile');
    console.log('PASS U05 mobile layout and browser console');
  } finally {
    if (browser) await browser.close();
    await new Promise((r) => server.close(r));
    db.close();
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
