// Tạo tài khoản demo cho 4 vai trò và 4 nhóm hỗ trợ (chạy: npm run seed)
const path = require('node:path');
const { openDb, createUser } = require('./db');

const DEMO_PASSWORD = 'Helpdesk@123';
const DEMO_USERS = [
  { email: 'an.nguyen@helpdesk.local', fullName: 'Nguyễn Văn An', role: 'employee' },
  { email: 'binh.tran@helpdesk.local', fullName: 'Trần Thị Bình', role: 'employee' },
  { email: 'agent.cuong@helpdesk.local', fullName: 'Lê Văn Cường', role: 'agent', teamName: 'Nhóm Phần cứng' },
  { email: 'agent.hoa@helpdesk.local', fullName: 'Đỗ Thị Hoa', role: 'agent', teamName: 'Nhóm Phần mềm' },
  { email: 'agent.khanh@helpdesk.local', fullName: 'Vũ Quốc Khánh', role: 'agent', teamName: 'Nhóm Mạng' },
  { email: 'agent.lan@helpdesk.local', fullName: 'Ngô Thị Lan', role: 'agent', teamName: 'Nhóm Tài khoản' },
  { email: 'lead.dung@helpdesk.local', fullName: 'Phạm Thu Dung', role: 'teamlead' },
  { email: 'manager.hai@helpdesk.local', fullName: 'Hoàng Minh Hải', role: 'manager' },
];

function seed(db) {
  const exists = db.prepare('SELECT id, team_id FROM users WHERE email = ?');
  const setTeam = db.prepare('UPDATE users SET team_id = (SELECT id FROM teams WHERE name = ?) WHERE id = ?');
  let created = 0;
  for (const u of DEMO_USERS) {
    const row = exists.get(u.email);
    if (!row) {
      createUser(db, { ...u, password: DEMO_PASSWORD });
      created += 1;
    } else if (u.teamName && !row.team_id) {
      setTeam.run(u.teamName, row.id); // database từ Sprint 1: gán nhóm cho agent cũ
    }
  }
  return created;
}

if (require.main === module) {
  const file = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'helpdesk.db');
  const db = openDb(file);
  const n = seed(db);
  console.log(`Đã tạo ${n} tài khoản demo. Mật khẩu chung: ${DEMO_PASSWORD}`);
  for (const u of DEMO_USERS) console.log(`  ${u.role.padEnd(9)} ${u.email}${u.teamName ? `  (${u.teamName})` : ''}`);
}

module.exports = { seed, DEMO_USERS, DEMO_PASSWORD };
