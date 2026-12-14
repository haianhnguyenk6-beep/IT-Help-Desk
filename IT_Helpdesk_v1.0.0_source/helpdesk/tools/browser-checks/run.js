const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { openDb } = require('../../src/db');
const { seed } = require('../../src/seed');
const { createApp } = require('../../src/app');
const run = promisify(execFile);
const project = path.resolve(__dirname, '../..');
const output = path.resolve(process.env.UI_RESULTS_DIR || 'data/ui-results');

async function checkSprint(number) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'helpdesk-ui-'));
  const dbFile = path.join(work, 'test.db');
  const outDir = path.join(output, 'sprint' + number);
  fs.mkdirSync(outDir, { recursive: true });
  let db, server;
  try {
    if (number === 4) await run(process.execPath, ['scripts/demo-data.js', dbFile], { cwd: project });
    db = openDb(dbFile);
    seed(db);
    const app = createApp({ db, uploadDir: path.join(work, 'uploads') });
    server = await new Promise(resolve => {
      const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
    });
    const env = { ...process.env, BASE_URL: 'http://127.0.0.1:' + server.address().port, OUT_DIR: outDir };
    const { stdout } = await run(process.execPath, [path.join(__dirname, 'sprint' + number + '.js'), dbFile], { env, timeout: 120000 });
    fs.writeFileSync(path.join(outDir, 'results.log'), stdout);
    process.stdout.write(stdout);
  } catch (error) {
    const details = [error.stdout, error.stderr, error.message].filter(Boolean).join('\n');
    fs.writeFileSync(path.join(outDir, 'results.log'), details);
    throw error;
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    if (db) db.close();
    fs.rmSync(work, { recursive: true, force: true });
  }
}

(async () => {
  for (const number of [1, 2, 3, 4]) await checkSprint(number);
})().catch(error => { console.error(error); process.exitCode = 1; });
