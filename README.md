# IT Helpdesk and Support Ticket System

Project 8 của học phần ICT Project Development. Ứng dụng cho phép nhân viên báo sự cố, chọn danh mục, theo dõi người phụ trách và trạng thái. Kỹ thuật viên nhận việc theo nhóm. Quản lý theo dõi kết quả xử lý, SLA và xuất dữ liệu.

## Tài liệu nộp và minh chứng

| Tài liệu | Nội dung |
| --- | --- |
| [Báo cáo Word](submission/Project_8_Report.docx) · [Bản PDF](submission/Project_8_Report.pdf) | Báo cáo tiếng Anh gồm chín chương và phụ lục. Có thể điền thông tin nhóm trên bản Word. |
| [Slide thuyết trình](submission/Project_8_Presentation.pptx) | 11 slide tiếng Anh, kèm ghi chú thuyết trình tiếng Việt cho từng slide. |
| [Đối chiếu và bàn giao](submission/Tong_hop_da_sua.md) | Các lỗi đã sửa, vị trí kiểm chứng và các mục nhóm cần bổ sung. |
| [Story và ca kiểm thử](submission/evidence/story-traceability.csv) · [Kế hoạch 69 đầu việc](submission/evidence/planned-tasks.csv) | Mối liên hệ giữa yêu cầu, mã Jira, vai trò theo kế hoạch, điểm và test. |
| [Báo cáo Playwright](submission/evidence/test-report.html) · [Kết quả API](submission/evidence/api-tests.txt) · [Kết quả tải](submission/evidence/load-50.json) | Bản HTML trên GitHub liệt kê từng ca đã chạy. Gói ZIP kèm bản Playwright ngoại tuyến. Có ảnh màn hình công cụ và log từng luồng trong thư mục minh chứng. |
| [Dữ liệu Jira](submission/evidence/jira-issues.csv) · [Sổ rủi ro](submission/evidence/risk-register.csv) · [Tổng kết retrospective](submission/Sprint_Retrospectives.md) | 6 epic, 13 story sản phẩm, 8 rủi ro, 4 issue mẫu có sẵn. |
| [Hướng dẫn chạy, tài khoản và API](IT_Helpdesk_v1.0.0_source/helpdesk/README.md) | Cài đặt, chạy thử các vai trò và tái lập kiểm thử. |

[Mở dự án Jira](https://phambaongoc250406.atlassian.net/jira/software/projects/SCRUM/summary) · [Xem các story thuộc MVP](https://phambaongoc250406.atlassian.net/issues/?jql=project%20%3D%20SCRUM%20AND%20labels%20%3D%20helpdesk-mvp%20ORDER%20BY%20key)

## Chạy demo

Cài Node.js 22.13 trở lên. Từ thư mục gốc của dự án chạy lần lượt các lệnh sau.

```bash
cd IT_Helpdesk_v1.0.0_source/helpdesk
npm ci
npm start
```

Mở <http://localhost:3000>. Lần chạy đầu sẽ tạo cơ sở dữ liệu SQLite và tài khoản demo. Để xem dashboard có nhiều phiếu, xem lệnh tạo dữ liệu mẫu trong hướng dẫn chạy. Các kết quả dùng trong báo cáo được đo trên dữ liệu thử nghiệm.

| Thứ tự | Tài khoản demo | Thao tác |
| --- | --- | --- |
| 1 | Nhân viên gửi phiếu | Tạo phiếu **Phần cứng** và ghi lại mã HD. |
| 2 | Kỹ thuật viên phần cứng | Nhận phiếu từ hàng đợi, nhập ghi chú và chuyển sang đã giải quyết. |
| 3 | Người gửi ban đầu | Kiểm tra kết quả, đóng phiếu và đánh giá. |
| 4 | Quản lý IT | Mở báo cáo, đổi khoảng thời gian và xuất CSV. |

Thông tin đăng nhập demo nằm trong hướng dẫn chạy của ứng dụng.

## Kiểm tra lại

Trong thư mục `helpdesk` chạy lần lượt các lệnh dưới đây. Bài thử tải tạo dữ liệu mẫu riêng và cần khoảng một phút cho bốn kịch bản.

```bash
npm test
npx playwright install chromium
npm run test:ui
npm run loadtest
```

Lần kiểm tra ngày 14/12/2026 cho kết quả **32/32 ca HTTP/API** và **52/52 kiểm tra trình duyệt** đạt. Số điểm 14, 13, 12, 8 là số liệu bốn đợt bàn giao trong hồ sơ nhóm. Board Jira có Sprint 0 đang hoạt động và Sprint 1 ở trạng thái Future. Các minh chứng của bản nộp nằm trong thư mục [submission](submission/). Bản báo cáo PDF có tên chứa “PageNumbers_Fixed” ở thư mục gốc là bản lưu trước khi sửa.
