# Bàn giao Project 8 · IT Helpdesk and Support Ticket System

Nhóm đã có ứng dụng chạy được qua cả năm chức năng thầy yêu cầu. Phần thiếu nhiều nhất ở lần đối chiếu ban đầu là mối liên hệ giữa báo cáo, Jira và dữ liệu kiểm thử. Bản nộp dùng bộ số liệu kiểm tra ngày 14/12/2026. Lần rà cuối ngày 15/12/2026 kiểm tra lại bố cục, số trang và trạng thái Jira.

## Những chỗ đã sửa

| Hạng mục | Trước khi sửa | Bản bàn giao và cách kiểm tra |
| --- | --- | --- |
| Ticket đã giải quyết bị chuyển nhóm | Một phiếu cùng lúc bị đếm một lần mở và một lần đã giải quyết. Đồng hồ SLA giữ trạng thái cũ. | Xóa mốc giải quyết khi phiếu trở lại trạng thái mở. Khi khởi động, ứng dụng sửa các bản ghi cũ bị ảnh hưởng. Với một phiếu, kết quả trở về tổng 1, mở 1, đã giải quyết 0. Xem TC-32 và chương 6. |
| Thử tải và truy vấn danh sách | Bài tạo phiếu dùng mức tải thấp hơn ba bài còn lại. Khi đo cùng 50 kết nối, p99 của “Ticket của tôi” là 1.892 ms. | Chuẩn hóa bốn kịch bản ở 50 kết nối, 15 giây/kịch bản, bắt đầu với 10.000 phiếu. Thêm chỉ mục theo người gửi và thứ tự thời gian, cùng chỉ mục trạng thái và nhóm. p99 cuối là 216 / 406 / 21 / 109 ms cho hàng đợi, phiếu của tôi, dashboard và tạo phiếu. Cả bốn dưới 500 ms trong lần đo. Xem hai tệp load-50*.json. |
| Khả năng chạy lại test | Bài giao diện phụ thuộc đường dẫn tạm, địa chỉ máy và dữ liệu riêng. Một số lỗi kiểm tra không được phản ánh qua mã thoát. | Bổ sung lệnh test:ui với cơ sở dữ liệu và cổng riêng, dùng tệp đính kèm mẫu trong bộ nhớ, chốt phiên bản Playwright và trả mã lỗi khi kiểm tra hỏng. Kết quả 32/32 API và 52/52 kiểm tra trình duyệt. Xem ảnh công cụ, báo cáo HTML, log và CSV trong evidence/. |
| Jira và truy vết | Bốn issue tên chung và tám rủi ro có trước đợt cập nhật. Chưa có cấu trúc Jira thể hiện đủ chức năng. | Đã thêm 6 epic và 13 story có tiêu chí nghiệm thu, câu chuyện người dùng, điểm và liên kết cha. 11 story MVP đạt 47 điểm và ở Done. Hai story mở rộng còn To Do, tổng 21 điểm. Năm epic đã hoàn tất, epic mở rộng còn To Do. Có bảng liên kết 69 đầu việc kế hoạch với story tương ứng hoặc công việc chung. |
| Sổ rủi ro | Cách ghi Avoid/Transfer ở R-3/R-6 chưa thể hiện đúng biện pháp áp dụng. R-6 còn ghi toàn bộ p99 dưới 400 ms. | Đồng bộ R-3, R-6 và R-7 trên Jira với bằng chứng hiện tại. R-3/R-6 sử dụng chiến lược giảm thiểu. R-6 thể hiện đúng giá trị lớn nhất 406 ms. Giữ riêng trạng thái xử lý trên Jira và trạng thái nghiệp vụ của rủi ro. File CSV cập nhật có khóa issue để tránh tạo trùng. |
| Báo cáo | Bản gốc có ba chương lớn. Nội dung kiểm thử, kế hoạch và tổng kết nằm rải rác. | Sắp xếp thành chín chương, bổ sung abstract, stakeholder, phạm vi MVP, story map, tiêu chí nghiệm thu, ma trận rủi ro, kết quả trước/sau và phụ lục. Có mục lục đánh số trang, hình và bảng có chú thích, liên kết GitHub/Jira. |
| Minh chứng Agile | Điểm bàn giao theo từng đợt dễ bị nhầm với số liệu lịch sử của Jira. | Tách bảng điểm 14/13/12/8 của hồ sơ nhóm với tình trạng hai sprint hiện có. Chương 4 có ví dụ burndown tính trên hai issue có lịch sử thật. CSV sự kiện và phạm vi quan sát đi kèm. Chương 7 và bản retrospective riêng giữ lại nội dung đánh giá sau từng đợt. |
| Slide và demo | Thiếu slide nộp cùng dự án và đường dẫn giúp thầy mở đúng bản. | Có PowerPoint 11 slide, ghi chú tiếng Việt, ảnh ứng dụng, một lỗi thực tế, biểu đồ hiệu năng và giới hạn kiểm chứng. README ở trang đầu GitHub có lệnh chạy, tài khoản mẫu và hướng dẫn demo. |

## Đối chiếu sáu đầu ra bắt buộc của thầy

| Đầu ra | Tình trạng | Bằng chứng |
| --- | --- | --- |
| Báo cáo ít nhất 50 trang A4 ngoài phụ lục | Đã chuẩn bị Word và PDF. Chín chương nội dung nằm ở trang 3–63 của bản PDF. | [Word](Project_8_Report.docx) · [PDF](Project_8_Report.pdf) |
| Ảnh Jira thể hiện backlog, sprint và tiến độ | Có ảnh board Sprint 0 do nhóm cung cấp cùng dữ liệu xuất của 31 issue. Còn thiếu ảnh giao diện backlog sau cập nhật và ảnh tiến độ lịch sử của các đợt cũ. | [Ảnh board](evidence/jira-board-sprint0.webp) · [Dữ liệu issue](evidence/jira-issues.csv) · [Hai sprint](evidence/jira-sprints.json) |
| Minh chứng API/UI | Có báo cáo mở được ngoại tuyến, ảnh công cụ, log, CSV và hình minh họa trong báo cáo. Bảng dashboard đã tổng hợp theo danh mục và ưu tiên, giữ số liệu kiểm chứng và loại thông tin nhận diện ở từng phiếu. | [Kết quả Playwright](evidence/test-report.html) · [Ảnh công cụ](evidence/testing-tool.png) · [API](evidence/acceptance-results.csv) |
| Burndown và Velocity từ Jira Reports | Còn thiếu bản xuất gốc cho bốn đợt. Đã có biểu đồ minh họa Sprint 0 từ lịch sử hai issue và biểu đồ điểm theo hồ sơ nhóm ở chương 8. | [Hai issue mẫu](evidence/sprint0-issue-history.csv) · [Hình burndown mẫu](evidence/sprint0-burndown-sample.png) |
| Sprint retrospective | Có tóm tắt bốn đợt, nội dung làm được, điểm cần cải thiện và hành động ghi trong tài liệu nhóm. | [Retrospectives](Sprint_Retrospectives.md) · Chương 7 |
| Slide cuối kỳ | Đã chuẩn bị và kiểm tra bản trình chiếu 11 trang. | [PowerPoint](Project_8_Presentation.pptx) |

## Những phần cần thông tin thật của nhóm

1. Điền tên giảng viên, lớp/nhóm, họ tên, MSSV, vai trò thực tế vào Word. Thêm tên người thực hiện vào Jira nếu nhóm xác nhận được người phụ trách.
2. Nếu bốn đợt phát triển từng được theo dõi trên board khác, lấy ảnh Backlog, Sprint Report, Burndown và Velocity ở board gốc. Board SCRUM được cung cấp có Sprint 0 đang hoạt động với hai issue, Sprint 1 đang chờ với không issue và chưa có sprint đã đóng.
3. Muốn báo cáo mức hài lòng thực tế, thời gian tạo ticket dưới hai phút hay tỷ lệ hoàn thành đúng hạn, nhóm cần phiếu UAT, thời gian đo, hạn cam kết và thời điểm nghiệm thu tương ứng. Ô ghi người tham gia và kết quả UAT ở phụ lục để trống. Các điểm sao trên dashboard đến từ dữ liệu demo.
4. Nếu có biên bản họp, báo cáo tuần hoặc phản hồi của người dùng, đính kèm bản gốc. Phụ lục đã có bốn bản trích đầy đủ từ hồ sơ sprint của nhóm, còn biên bản độc lập và chữ ký xác nhận cần do nhóm cung cấp.
5. Bản Word đặt nội dung Times New Roman 13, giãn dòng 1,5, khổ A4, lề trên/dưới/phải 2 cm và trái 2,5 cm. Máy kết xuất PDF dùng Liberation Serif thay cho Times New Roman. Sau khi điền thông tin, xuất lại PDF bằng Word trên máy có Times New Roman để khớp chính xác phông mà thầy yêu cầu.
