# IT Helpdesk · Project 8

## Chạy trên máy của nhóm

Cài Node.js 22.13 trở lên. Mở terminal tại thư mục chứa file package.json và chạy lần lượt:

```sh
npm ci
npm start
```

Mở <http://127.0.0.1:3000>. Trong combobox, chọn vai trò demo. Để xem mật khẩu mẫu ở máy của nhóm, chạy lệnh sau trong một terminal cùng thư mục:

```sh
node -e "console.log(require('./src/seed').DEMO_PASSWORD)"
```

Chọn nhân viên, gửi một phiếu **Mạng** rồi đăng xuất. Chọn kỹ thuật viên của **Nhóm Mạng**, bấm **Nhận xử lý**, ghi cách khắc phục và chọn **Đánh dấu đã giải quyết**. Đăng nhập lại bằng đúng người gửi để đóng phiếu. Vào vai trò quản lý để xem thống kê. Thời gian xử lý tính từ lúc tạo đến lúc giải quyết. Làm demo trong vài giây có thể cho trung bình 0 giờ do làm tròn một chữ số.

## Phần việc BE

1. Tạo và phân loại phiếu theo nhóm.
2. Ghi kỹ thuật viên phụ trách và cập nhật trạng thái đúng quyền.
3. Tính tổng phiếu, số mở, số đã giải quyết và thời gian xử lý trung bình.

Các API của bản 1.1 nằm trong src/core.js. Máy chủ khởi động từ src/core-server.js, dùng SQLite với src/db.js và tài khoản demo trong src/seed.js. Mã giao diện hiện hành nằm trong core-ui/. Máy chủ lưu vào data/helpdesk.db. Có thể chỉ định đường dẫn tệp SQLite bằng DB_FILE.

## Kiểm thử

```sh
npm test
npx playwright install chromium
npm run test:ui
```

Tám ca API và năm kiểm tra trình duyệt dùng cơ sở dữ liệu trong bộ nhớ. Ca thời gian mô phỏng 08:00 tạo, 11:00 giải quyết và 11:20 xác nhận, nên kết quả là 3 giờ. Lệnh kiểm tra giao diện lưu ảnh ở data/ui-results. Có thể dùng CHROMIUM_EXECUTABLE để chọn Chromium đã cài.
