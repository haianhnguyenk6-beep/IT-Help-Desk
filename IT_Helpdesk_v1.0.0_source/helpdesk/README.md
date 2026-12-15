# IT Helpdesk and Support Ticket System – v1.0 (MVP)

MVP gồm 11 user story (47 điểm) theo bốn increment trong tài liệu nhóm. Kế hoạch ban đầu kết thúc 20/12, báo cáo gốc ghi nhận bản MVP ngày 04/12; bản kiểm tra trước khi nộp thực hiện ngày 14/12.

| Sprint | Story | Nội dung | Points |
| --- | --- | --- | --- |
| 1 | US-01 | Đăng nhập, phân quyền 4 vai trò (employee, agent, teamlead, manager) | 3 |
| 1 | US-02 | Tạo ticket: tiêu đề, mô tả, danh mục, mức ưu tiên, file đính kèm; mã HD-xxxx | 5 |
| 1 | US-03 | Ticket của tôi: chỉ thấy ticket do mình gửi | 3 |
| 1 | US-04 | Hàng đợi agent: sắp theo ưu tiên rồi thời gian, nút Nhận xử lý | 3 |
| 2 | US-05 | Tự động chuyển ticket đến nhóm phụ trách danh mục; agent chỉ thấy hàng đợi nhóm mình; trưởng nhóm chuyển nhóm | 5 |
| 2 | US-06 | Trang chi tiết ticket: đổi trạng thái (Resolved, Closed, mở lại), bình luận, lịch sử | 3 |
| 2 | US-07 | Email thông báo cho người gửi khi ticket đổi trạng thái; hộp thư demo | 5 |
| 3 | US-08 | Đồng hồ SLA theo mức ưu tiên: hạn xử lý, thời gian còn lại, Sắp quá hạn / Quá hạn, Đạt / Trễ SLA | 5 |
| 3 | US-09 | Escalation tự động: ticket quá hạn được đánh dấu ESC, ghi lịch sử, email cho trưởng nhóm | 5 |
| 3 | US-10 | Người gửi đánh giá 1–5 sao kèm nhận xét sau khi ticket đóng | 2 |
| 4 | US-11 | Dashboard quản lý: khối lượng ticket, tỉ lệ đúng SLA, thời gian xử lý, đánh giá theo nhóm; xuất CSV | 8 |

US-12 (Knowledge base) và US-13 (AI phân loại ticket) nằm ngoài MVP.

## Yêu cầu

- Node.js **22.13 trở lên** (dùng SQLite tích hợp sẵn `node:sqlite`, không cần cài database riêng).
- Các file `.js` là mã nguồn chạy bằng Node.js, **không mở bằng cách nhấp đúp**.

## Chạy ứng dụng (Windows, macOS, Linux)

1. Giải nén, mở cửa sổ lệnh tại thư mục `helpdesk` (Windows: bấm vào thanh địa chỉ của File Explorer, gõ `cmd`, Enter).
2. Gõ:

```bash
npm install
npm start
```

3. Mở trình duyệt vào http://localhost:3000.

Lần chạy đầu tự tạo database `data/helpdesk.db` và tài khoản demo. Database tạo từ Sprint 1 hoặc 2 được tự động nâng cấp (thêm nhóm, tính hạn SLA cho ticket cũ, lấy thời điểm giải quyết từ lịch sử), không mất dữ liệu.

| Vai trò | Email demo | Nhóm |
| --- | --- | --- |
| Nhân viên | an.nguyen@helpdesk.local | |
| Nhân viên | binh.tran@helpdesk.local | |
| Agent | agent.cuong@helpdesk.local | Nhóm Phần cứng |
| Agent | agent.hoa@helpdesk.local | Nhóm Phần mềm |
| Agent | agent.khanh@helpdesk.local | Nhóm Mạng |
| Agent | agent.lan@helpdesk.local | Nhóm Tài khoản |
| Trưởng nhóm | lead.dung@helpdesk.local | Tất cả nhóm |
| Quản lý IT | manager.hai@helpdesk.local | |

Để xem thông tin đăng nhập mẫu từ mã nguồn của nhóm, chạy `node -e "console.log(require('./src/seed').DEMO_PASSWORD)"` trong thư mục `helpdesk`.

Muốn làm lại từ đầu: dừng server (Ctrl + C), xóa thư mục `data/` và `uploads/`.

## Email thông báo (US-07)

- **Mặc định (demo):** email không gửi ra ngoài mà được lưu lại; trưởng nhóm và quản lý xem ở menu **Email thông báo**.
- **Gửi thật:** đặt biến môi trường trước khi `npm start`, ví dụ với Gmail (dùng App Password):

```bash
set SMTP_HOST=smtp.gmail.com
set SMTP_PORT=587
set SMTP_USER=ten@gmail.com
set SMTP_PASS=app-password
set MAIL_FROM="IT Helpdesk <ten@gmail.com>"
npm start
```

(macOS/Linux dùng `export` thay cho `set`.) Nếu máy chủ email lỗi, trạng thái ticket vẫn được cập nhật và email được ghi nhận "Lỗi" trong hộp thư.

## SLA và escalation (US-08, US-09)

| Mức ưu tiên | Hạn xử lý (tính từ lúc tạo) |
| --- | --- |
| Critical | 2 giờ |
| High | 4 giờ |
| Medium | 24 giờ (1 ngày) |
| Low | 72 giờ (3 ngày) |

- **Đúng hạn**: còn trên 25% thời gian. **Sắp quá hạn**: còn từ 25% trở xuống. **Quá hạn**: đã qua hạn mà chưa giải quyết.
- Khi ticket chuyển sang Đã giải quyết, đồng hồ dừng: **Đạt SLA** nếu trước hạn, **Trễ SLA** nếu sau hạn. Mở lại ticket thì đồng hồ chạy tiếp.
- Server tự kiểm tra ticket quá hạn mỗi 60 giây (đổi bằng biến `ESCALATION_INTERVAL_SECONDS`). Mỗi ticket quá hạn chỉ escalation **một lần**: gắn nhãn ESC, ghi vào lịch sử và gửi email cho trưởng nhóm.
- Trưởng nhóm và quản lý xem trang **Theo dõi SLA** (ticket quá hạn xếp đầu, số liệu tổng hợp, nút "Kiểm tra quá hạn ngay"). Trang tự làm mới mỗi phút.

## Dashboard quản lý (US-11)

Quản lý IT vào thẳng trang **Báo cáo**; trưởng nhóm mở từ menu. Chọn kỳ 7, 30, 90 ngày hoặc toàn bộ (tính theo ngày tạo ticket):

- Thẻ chỉ số: số ticket, đang mở, đang quá hạn, đã giải quyết, tỉ lệ đúng SLA, thời gian xử lý trung bình, đánh giá trung bình.
- Biểu đồ ticket mới / đã giải quyết theo 7, 30 hoặc 90 ngày. Khi xem toàn bộ, bảng số liệu gồm tất cả ticket còn biểu đồ hoạt động hiển thị 30 ngày gần nhất (giờ Việt Nam, đổi bằng biến `REPORT_TZ`), số ticket theo trạng thái, danh mục, mức ưu tiên, phân bố đánh giá.
- Bảng theo nhóm hỗ trợ; nút **Tải CSV** xuất danh sách ticket trong kỳ (có chống CSV injection).
- Số liệu được lưu tạm tối đa 1 phút và tính lại ngay khi có ticket thay đổi.

Để tái hiện dashboard trong slide, dừng máy chủ đang dùng cổng 3000, chạy `npm run demo:report` rồi mở <http://127.0.0.1:3000>. Chế độ này dùng SQLite trong bộ nhớ và hộp thư demo. Mỗi lần khởi động sẽ dựng lại mẫu tại mốc kiểm tra 14/12/2026. Trước khi thêm phiếu mới, kỳ 30 ngày có 73 phiếu, 58 phiếu đúng SLA và 38 lượt đánh giá. Kỳ 7 ngày có 20 phiếu.

Nếu muốn thử dữ liệu theo ngày hiện tại, chạy `npm run demo` để tạo lại `data/demo.db`. Khởi động bằng `DB_FILE=data/demo.db npm start` trên macOS/Linux, `set DB_FILE=data/demo.db` rồi `npm start` trong Windows CMD, hoặc `$env:DB_FILE='data/demo.db'` rồi `npm start` trong PowerShell. Số phiếu ở chế độ này phụ thuộc ngày chạy.

## Thử tải (R-6)

```bash
npm run loadtest        # tạo 10.000 ticket rồi đo 4 kịch bản bằng autocannon (khoảng 1 phút)
```

Kết quả lưu ở `data/loadtest-results.json`.

## Đánh giá (US-10)

Sau khi ticket ở trạng thái Đã đóng, người gửi thấy ô **Đánh giá kết quả xử lý** ở trang chi tiết: chọn 1–5 sao, nhận xét không bắt buộc (tối đa 500 ký tự). Mỗi ticket chỉ đánh giá một lần. Điểm trung bình hiện ở trang Theo dõi SLA.

## Chạy test

```bash
npm test
```

32 test case, trong đó TC-32 kiểm tra SLA, dashboard và CSV sau khi chuyển một ticket đã giải quyết về hàng đợi. Các ca còn lại gồm TC-01 đến TC-08 (Sprint 1), TC-09 đến TC-16 (Sprint 2), TC-17 đến TC-24 (Sprint 3) và TC-25 đến TC-31 (Sprint 4), mỗi sprint một file trong `test/`. Test SLA và dashboard dùng đồng hồ giả lập để tua thời gian. Kết quả chạy cuối nằm trong [submission/evidence](../../submission/evidence).

## Cấu trúc thư mục

```
src/
  server.js   khởi động server (cổng 3000, đổi bằng biến PORT)
  app.js      các API, phân quyền, quy tắc chuyển trạng thái
  db.js       lược đồ SQLite, migration, nhóm và quy tắc danh mục
  mailer.js   email thông báo (SMTP hoặc hộp thư demo)
  reports.js  số liệu dashboard và xuất CSV (US-11)
  seed.js     tài khoản demo
public/
  index.html  giao diện (HTML + CSS trong cùng file)
  app.js      xử lý giao diện (JavaScript thuần)
test/         test tự động (node:test)
scripts/      demo-data.js: tạo dữ liệu demo cho dashboard
tools/        loadtest/: thử tải bằng autocannon
docs/
  wireframes/            wireframe Sprint 1
  screenshots/           ảnh chụp Sprint 1
  screenshots/sprint2/   ảnh chụp Sprint 2
  screenshots/sprint3/   ảnh chụp Sprint 3
  screenshots/sprint4/   ảnh chụp Sprint 4
```

## Quy trình trạng thái ticket (US-06)

| Từ | Sang | Ai được làm | Ghi chú |
| --- | --- | --- | --- |
| Mới (New) | Đang xử lý | Agent cùng nhóm, trưởng nhóm (nút Nhận xử lý) | |
| Đang xử lý | Đã giải quyết | Người được giao, trưởng nhóm | Bắt buộc |
| Đã giải quyết | Đã đóng | Người gửi, trưởng nhóm | Không bắt buộc |
| Đã giải quyết | Đang xử lý (mở lại) | Người gửi, người được giao, trưởng nhóm | Bắt buộc |

Mỗi lần đổi trạng thái do người khác người gửi thực hiện, người gửi nhận một email thông báo.

## API

| Phương thức | Đường dẫn | Quyền | Story |
| --- | --- | --- | --- |
| POST | /api/auth/login, /api/auth/logout | Mọi người / đã đăng nhập | US-01 |
| GET | /api/me, /api/teams | Đã đăng nhập | US-01, US-05 |
| POST | /api/tickets | Đã đăng nhập (multipart, trường `attachment`) | US-02, US-05 |
| GET | /api/tickets/mine | Đã đăng nhập (200 ticket gần nhất + tổng số) | US-03 |
| GET | /api/tickets/queue | Agent (nhóm mình), trưởng nhóm (`?team=` để lọc) | US-04, US-05 |
| POST | /api/tickets/:id/take | Agent cùng nhóm, trưởng nhóm | US-04 |
| GET | /api/tickets/assigned | Agent, trưởng nhóm | US-04 |
| POST | /api/tickets/:id/reassign | Trưởng nhóm | US-05 |
| GET | /api/tickets/:id | Người gửi, agent, trưởng nhóm, quản lý | US-06 |
| PATCH | /api/tickets/:id/status | Theo bảng quy trình trạng thái | US-06, US-07 |
| POST | /api/tickets/:id/comments | Người xem được ticket | US-06 |
| GET | /api/emails | Trưởng nhóm, quản lý | US-07 |
| POST | /api/tickets/:id/rating | Người gửi, khi ticket đã đóng (`score` 1–5, `comment`) | US-10 |
| GET | /api/sla | Trưởng nhóm, quản lý | US-08, US-09 |
| POST | /api/sla/escalate | Trưởng nhóm, quản lý | US-09 |
| GET | /api/dashboard?days=7\|30\|90\|0 | Trưởng nhóm, quản lý | US-11 |
| GET | /api/dashboard/export.csv?days=… | Trưởng nhóm, quản lý | US-11 |

## Kiểm thử giao diện độc lập

Từ thư mục này chạy `npm ci`, `npx playwright install chromium`, sau đó `npm run test:ui`. Trên Linux có thể cần `npx playwright install --with-deps chromium`. Runner tạo DB và cổng riêng cho từng sprint. Log và ảnh nằm tại `data/ui-results/sprint1` đến `sprint4`. Thiếu trình duyệt hoặc check sai đều làm lệnh trả mã lỗi.
