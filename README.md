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

## Theo dõi Project 8 trên Jira

[28 việc của dự án](https://phambaongoc250406.atlassian.net/issues/?jql=project%20%3D%20SCRUM%20AND%20labels%20!%3D%20%22jira-sample%22%20ORDER%20BY%20key%20ASC) · [13 user story](https://phambaongoc250406.atlassian.net/issues/?jql=project%20%3D%20SCRUM%20AND%20issuetype%20%3D%20Story%20AND%20labels%20!%3D%20%22jira-sample%22%20ORDER%20BY%20key%20ASC) · [7 story của bản demo](https://phambaongoc250406.atlassian.net/issues/?jql=project%20%3D%20SCRUM%20AND%20labels%20%3D%20%22submission-core%22%20ORDER%20BY%20key%20ASC) · [8 rủi ro](https://phambaongoc250406.atlassian.net/issues/?jql=project%20%3D%20SCRUM%20AND%20labels%20%3D%20risk%20ORDER%20BY%20key%20ASC)

Cả 28 việc đều có người phụ trách tính đến 16/12/2026. Bảng này thể hiện đầu mối hiện tại của từng story. Nhóm cùng triển khai và kiểm tra theo phân công ở trang 5.

| Người phụ trách | Story liên quan bản demo | Mở rộng trước đây | Để sau |
| --- | --- | --- | --- |
| Đỗ Văn Tô Hiệu | US-01, 04, 05, 06 | US-08, 09 | — |
| Nguyễn Hải Anh | US-02, 03, 11 | US-07, 10 | — |
| Phạm Bảo Ngọc | — | — | US-12, 13 |

Trần Văn Hải phụ trách tiêu chí nghiệm thu với vai trò Product Owner. [SCRUM-32](https://phambaongoc250406.atlassian.net/browse/SCRUM-32) giao cho Phạm Bảo Ngọc điều phối việc lấy phản hồi cho mục 8.2 trong Sprint 1. Sprint này chưa bắt đầu.

[Ảnh Backlog mới](submission/evidence/Jira_Backlog_Assigned_16-12-2026.jpg) lọc theo ba người nhận việc, hiển thị sáu rủi ro đang theo dõi và hai story để sau. Bốn mục mẫu có nhãn `jira-sample` vẫn có trong [bản xuất đầy đủ](submission/evidence/jira-issues.csv). Sprint 0 chỉ gồm hai mục mẫu. Bốn đợt phát triển và 47 điểm thuộc kế hoạch và biên bản của nhóm.

Nếu không có quyền xem Jira, mở [danh sách dự án](submission/evidence/jira-project.csv), [bảng đối chiếu kiểm thử](submission/evidence/story-traceability.csv) và [sổ rủi ro](submission/evidence/risk-register.csv). Báo cáo hiện hành nằm trong [submission](submission). [Bản gốc lưu trong lịch sử Git](https://github.com/haianhnguyenk6-beep/IT-Help-Desk/blob/21c0eed9d40e937fcf9fd582f1e3235a19ac0715/IT_Helpdesk_Report_PageNumbers_Fixed%20%281%29.pdf) dùng để đối chiếu tài liệu ban đầu.

## Cách đọc số liệu

- Trang 18 tách kế hoạch I1–I4 khỏi lịch sử phiên bản. Hai phiên bản 0.2.0 và 0.3.0 cùng được ghi nhận ngày 28/11/2026. Hồ sơ hiện có chưa xác định được ngày bắt đầu và kết thúc từng sprint.
- Bảng 15, trang 34 dùng cùng tên và chiến lược cho tám rủi ro trên Jira và trong CSV. Bảng 17 đối chiếu điểm rủi ro trước và sau xử lý.
- Kết quả dùng để bảo vệ bản 1.1 là [8 kiểm thử API và 5 kiểm thử giao diện](submission/evidence/core-verification.txt). Các mã TC và số liệu của bốn đợt trước thuộc [hồ sơ phát triển](submission/Sprint_Retrospectives.md).
