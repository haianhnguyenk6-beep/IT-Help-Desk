# Project 8 · IT Helpdesk and Support Ticket System

**ICT Project Development** · Lớp IT6071_TA.2 · Giảng viên TS. Giang Thành Trung

[Báo cáo PDF](submission/Project_8_Report.pdf) · [Bản Word](submission/Project_8_Report.docx) · [Slide](submission/Project_8_Presentation.pptx) · [Tài liệu BE](submission/Project_8_Tong_quan_va_vai_tro_BE.pdf)

| Thành viên | MSSV | Vai trò |
| --- | --- | --- |
| Phạm Bảo Ngọc | 2024601557 | Scrum Master |
| Trần Văn Hải | 2024604485 | Product Owner |
| Đỗ Văn Tô Hiệu | 2024603454 | Back-end Developer |
| Nguyễn Hải Anh | 2024604524 | Front-end Developer |

## Demo một sự cố mất Wi-Fi

Nhân viên gửi phiếu và chọn danh mục Mạng. Một kỹ thuật viên của nhóm Mạng nhận việc, ghi cách khắc phục và đánh dấu đã giải quyết. Người gửi xác nhận đóng phiếu. Quản lý xem số phiếu và thời gian xử lý trung bình.

## Chạy ứng dụng

Cài Node.js 22.13 trở lên. Mở terminal ở thư mục gốc và chạy lần lượt các lệnh sau.

```sh
cd IT_Helpdesk_v1.0.0_source/helpdesk
npm ci
npm start
```

Mở <http://127.0.0.1:3000>. Xem [tài khoản và cách demo](IT_Helpdesk_v1.0.0_source/helpdesk/README.md), [mã BE](IT_Helpdesk_v1.0.0_source/helpdesk/src/core.js) và [giao diện](IT_Helpdesk_v1.0.0_source/helpdesk/core-ui).

## Kiểm thử và minh chứng

Ngày 16/12/2026, phiên bản 1.1 đạt 8/8 kiểm tra API và 5/5 kiểm tra giao diện với dữ liệu mô phỏng. Xem [kết quả](submission/evidence/core-verification.txt), [ảnh giao diện](submission/evidence/core-ui) và Phụ lục C, trang 55. Nhóm chưa có phản hồi nghiệm thu của người dùng thực tế.

Để kiểm tra lại, mở terminal thứ hai tại thư mục helpdesk.

```sh
npm test
npx playwright install chromium
npm run test:ui
```

[Minh chứng Jira](submission/evidence/jira-issues.csv) gồm 31 công việc. Trong số đó, 7 user story mang nhãn `submission-core` liên quan đến năm chức năng của đề và 4 story mang nhãn `historical-extension` thuộc phần mở rộng trước đây. Phụ lục D giải thích vì sao Sprint 0 ghi nhận 0 điểm. Báo cáo hiện hành nằm trong [submission](submission). Bản PDF cũ có chữ PageNumbers_Fixed trên GitHub lưu lại kế hoạch và các đợt phát triển ban đầu.
