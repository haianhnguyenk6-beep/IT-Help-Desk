const path = require('node:path');
const { openDb } = require('./db');
const { seed } = require('./seed');
const { createCore } = require('./core');
const file = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'helpdesk.db');
const db = openDb(file);
seed(db);
const server = createCore({ db }).listen(Number(process.env.PORT ?? 3000), '127.0.0.1', () => {
  console.log('IT Helpdesk: http://127.0.0.1:' + server.address().port);
});
