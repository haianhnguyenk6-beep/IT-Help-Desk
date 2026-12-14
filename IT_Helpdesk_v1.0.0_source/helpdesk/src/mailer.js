// US-07: gửi email thông báo khi ticket đổi trạng thái.
// - Có cấu hình SMTP (biến môi trường SMTP_HOST...) → gửi thật qua nodemailer.
// - Không có SMTP (môi trường demo) → ghi vào hộp thư demo (bảng emails, trạng thái "logged").
// Lỗi gửi mail KHÔNG được làm hỏng thao tác đổi trạng thái (giảm rủi ro R-4).

const STATUS_TEXT = {
  'New': 'Mới tiếp nhận',
  'In Progress': 'Đang xử lý',
  'Resolved': 'Đã giải quyết',
  'Closed': 'Đã đóng',
};

function smtpTransportFromEnv() {
  if (!process.env.SMTP_HOST) return null;
  // eslint-disable-next-line global-require
  const nodemailer = require('nodemailer');
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  return {
    mode: 'smtp',
    send: (msg) => transporter.sendMail({ from: process.env.MAIL_FROM || 'IT Helpdesk <no-reply@helpdesk.local>', ...msg }),
  };
}

function createMailer({ db, transport = smtpTransportFromEnv() }) {
  const record = db.prepare(`INSERT INTO emails (ticket_id, to_email, subject, body, status, error, created_at)
                             VALUES (?, ?, ?, ?, ?, ?, ?)`);

  async function deliver(ticketId, msg) {
    const ts = new Date().toISOString();
    if (!transport) {
      record.run(ticketId, msg.to, msg.subject, msg.text, 'logged', null, ts);
      return { status: 'logged' };
    }
    try {
      await transport.send(msg);
      record.run(ticketId, msg.to, msg.subject, msg.text, 'sent', null, ts);
      return { status: 'sent' };
    } catch (err) {
      record.run(ticketId, msg.to, msg.subject, msg.text, 'failed', String(err.message || err), ts);
      return { status: 'failed', error: String(err.message || err) };
    }
  }

  function statusChanged({ ticket, requester, fromStatus, toStatus, actorName, comment }) {
    const lines = [
      `Chào ${requester.name},`,
      '',
      `Ticket ${ticket.code} "${ticket.title}" vừa chuyển từ "${STATUS_TEXT[fromStatus] || fromStatus}" sang "${STATUS_TEXT[toStatus] || toStatus}".`,
      `Người cập nhật: ${actorName}.`,
    ];
    if (comment) lines.push('', `Ghi chú: ${comment}`);
    if (toStatus === 'Resolved') lines.push('', 'Nếu sự cố đã hết, bạn hãy vào hệ thống bấm "Xác nhận đã xong". Nếu chưa, bấm "Mở lại".');
    lines.push('', 'IT Helpdesk');
    return deliver(ticket.id, {
      to: requester.email,
      subject: `[${ticket.code}] Trạng thái: ${STATUS_TEXT[toStatus] || toStatus}`,
      text: lines.join('\n'),
    });
  }

  // US-09: báo trưởng nhóm khi ticket quá hạn SLA
  function escalated({ ticket, lead, teamName, dueAt, overdueText }) {
    const lines = [
      `Chào ${lead.name},`,
      '',
      `Ticket ${ticket.code} "${ticket.title}" đã quá hạn SLA ${overdueText}.`,
      `Mức ưu tiên: ${ticket.priority}. Nhóm xử lý: ${teamName || 'chưa có'}. Trạng thái: ${STATUS_TEXT[ticket.status] || ticket.status}.`,
      `Hạn xử lý: ${new Date(dueAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}.`,
      '',
      'Vui lòng kiểm tra và phân công lại nếu cần.',
      '',
      'IT Helpdesk',
    ];
    return deliver(ticket.id, {
      to: lead.email,
      subject: `[${ticket.code}] Quá hạn SLA – cần xử lý (${ticket.priority})`,
      text: lines.join('\n'),
    });
  }

  return { mode: transport ? transport.mode || 'custom' : 'outbox', statusChanged, escalated };
}

module.exports = { createMailer, STATUS_TEXT };
