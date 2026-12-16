# Project 8 · IT Helpdesk and Support Ticket System

Bản nộp 1.1 gồm năm chức năng: gửi phiếu, phân loại, giao kỹ thuật viên, cập nhật trạng thái và thống kê xử lý. Một phiếu đi qua Mới → Đang xử lý → Đã giải quyết → Đã đóng.

## Chạy bản nộp

Cài Node.js từ 22.13. Từ thư mục gốc:

```sh
cd IT_Helpdesk_v1.0.0_source/helpdesk
npm ci
npm start
```

Mở <http://127.0.0.1:3000>. Hướng dẫn đăng nhập và thao tác từng vai trò nằm trong README của thư mục helpdesk. Chạy npm test để kiểm tra API. Chạy npx playwright install chromium rồi npm run test:ui để xem luồng thao tác trên trình duyệt.

## Tài liệu

Báo cáo Word và PDF hiện hành mang tên Project_8_Report, slide mang tên Project_8_Presentation. Cả ba ở thư mục submission. Bản PDF có chữ PageNumbers_Fixed ở thư mục gốc là báo cáo cũ.

Phần BE hiện hành nằm trong src/core.js. Giao diện nằm trong core-ui. Các tệp của đợt phát triển trước còn trong lịch sử và kho mã để đối chiếu. Gói nộp chỉ kèm mã cần để chạy bản hiện hành.
