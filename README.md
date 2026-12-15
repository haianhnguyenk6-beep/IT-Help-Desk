# IT Helpdesk and Support Ticket System

Đồ án 8 của học phần ICT Project Development. Nhân viên gửi phiếu sự cố và chọn danh mục. Kỹ thuật viên nhận phiếu, ghi cách xử lý và cập nhật trạng thái. Quản lý xem số lượng phiếu và thời gian giải quyết.

## Chạy bản trình bày

Cài Node.js từ 22.13 trở lên. Mở terminal tại thư mục gốc của dự án rồi chạy ba lệnh dưới đây.

```bash
cd IT_Helpdesk_v1.0.0_source/helpdesk
npm ci
npm run demo:report
```

Mở http://127.0.0.1:3000 và đăng nhập vai trò quản lý. Mẫu dữ liệu dùng cho slide có 73 phiếu ở kỳ 30 ngày và 20 phiếu ở kỳ 7 ngày. Mỗi lần khởi động lại lệnh demo sẽ khôi phục bộ dữ liệu ban đầu. Để dùng cơ sở dữ liệu lưu trên máy, chạy `npm start` sau khi dừng bản trình bày.

## Tệp nộp

Thư mục submission chứa báo cáo Word, bản PDF và slide PowerPoint. Báo cáo hiện hành có tên Project_8_Report.pdf. Tệp có tên PageNumbers_Fixed ở thư mục gốc là bản cũ của nhóm.
