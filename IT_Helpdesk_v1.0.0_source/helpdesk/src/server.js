// Điểm khởi động: npm start  →  http://localhost:3000
const path = require('node:path');
const { openDb } = require('./db');
const { createApp } = require('./app');
const { seed } = require('./seed');

const PORT = Number(process.env.PORT ?? 3000);
// US-09: chu kỳ kiểm tra ticket quá hạn SLA (mặc định 60 giây)
const ESCALATION_INTERVAL_MS = (Number(process.env.ESCALATION_INTERVAL_SECONDS) || 60) * 1000;
const root = path.join(__dirname, '..');
const db = openDb(process.env.DB_FILE || path.join(root, 'data', 'helpdesk.db'));
seed(db); // luôn có sẵn tài khoản demo khi chạy lần đầu

const app = createApp({ db, uploadDir: process.env.UPLOAD_DIR || path.join(root, 'uploads') });

async function escalationTick() {
  try {
    const { escalated } = await app.locals.runEscalation();
    if (escalated.length) console.log(`Escalation: ${escalated.map((e) => e.code).join(', ')}`);
  } catch (err) {
    console.error('Lỗi khi kiểm tra escalation:', err.message);
  }
}

const server = app.listen(PORT, () => {
  const port = server.address().port;
  console.log(`IT Helpdesk đang chạy tại http://localhost:${port}`);
  if (process.send) process.send({ port });
  escalationTick();
  setInterval(escalationTick, ESCALATION_INTERVAL_MS);
});
