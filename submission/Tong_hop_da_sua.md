# Bàn giao Project 8 · Bản gọn 1.1

Bản nộp dùng một ví dụ phòng máy mất Wi-Fi. Nhân viên gửi phiếu thuộc danh mục Mạng, kỹ thuật viên Mạng nhận việc, ghi kết quả và người gửi xác nhận. Quản lý mở màn hình thống kê.

| Yêu cầu thầy giao | Phần việc BE | Minh chứng bản hiện tại |
| --- | --- | --- |
| Gửi phiếu | Kiểm tra đầu vào, lưu phiếu và tạo mã HD | C02, C03, U01 |
| Phân loại | Dùng danh mục để xác định nhóm hỗ trợ | C03, C04, U01 |
| Phân công kỹ thuật viên | Kiểm tra đúng nhóm, lưu một người nhận | C04, C05, U02 |
| Cập nhật trạng thái | Lưu ghi chú khắc phục, xác nhận đóng | C06, C07, U03 |
| Thống kê giải quyết | Đếm phiếu mở, phiếu đã giải quyết và tính thời gian trung bình | C01, C08, U04 |

## Kiểm tra lại ngày 16/12/2026

- Các ca API cũ dùng chung dữ liệu nên chạy riêng C05 bị lỗi. Từng ca đã tự chuẩn bị phiếu cần dùng. Chạy chung đạt 8/8 và chạy riêng từng ca đạt 8/8.
- C05 gửi hai yêu cầu nhận từ hai kỹ thuật viên cùng nhóm. Chỉ một người nhận được phiếu, lịch sử có đúng một lần nhận. C06 kiểm tra cả kỹ thuật viên cùng nhóm nhưng chưa được giao. C08 kiểm tra thêm trường hợp có cả phiếu đã xong lẫn phiếu đang mở.
- API tạo phiếu giờ áp dụng cùng quy tắc với biểu mẫu nhân viên. Máy chủ kiểm tra kiểu dữ liệu tiêu đề, mô tả, cách sửa và báo lỗi JSON nhất quán.
- Khi đăng xuất, ứng dụng dọn bản nháp và danh sách cũ. Màn hình chỉ dùng kết quả tải mới nhất. Năm kiểm tra giao diện đều đạt. Đã kiểm tra khởi động lại ứng dụng với tệp SQLite đã có.
- Dùng core-verification.txt và thư mục core-ui cho kết quả hiện hành. Các tệp acceptance-results.csv, story-traceability.csv, planned-tasks.csv và số liệu thử tải là hồ sơ giai đoạn trước. Mã C01–C08 và U01–U05 ở bảng trên thuộc bản 1.1.

## Những gì đã thay đổi

- Ứng dụng chạy mặc định với quy trình Mới → Đang xử lý → Đã giải quyết → Đã đóng. Dashboard có bốn chỉ số. Phiếu đóng vẫn được tính một lần vào tổng đã giải quyết.
- Đã bỏ khỏi ứng dụng nộp phần tải tệp, email, bình luận tự do, chuyển nhóm thủ công, mở lại, SLA, cảnh báo, đánh giá sao, xuất CSV và bộ lọc theo kỳ. Mô tả và ghi chú khắc phục vẫn có. Các thử nghiệm lịch sử về những phần này được ghi trong hồ sơ phát triển.
- Phân công BE có ba đầu việc chính. FE làm biểu mẫu, danh sách, nút thao tác và thống kê. PO chốt tiêu chí. Scrum Master theo dõi tiến độ và điều phối kiểm thử. Các số giờ và story point cũ trong hồ sơ sprint là kế hoạch lịch sử.
- Báo cáo có chín chương và phụ lục. Slide có sáu trang. Bản kiểm chứng mới đạt 8/8 kiểm tra API và 5/5 kiểm tra Chromium, gồm kiểm tra màn hình 390 px. Chạy bằng dữ liệu tổng hợp.
- Trên Jira, nhãn submission-core đánh dấu bảy story liên quan luồng hiện tại (US-01–06 và US-11). Nhãn historical-extension đánh dấu bốn story bổ sung (US-07–10). Một số story gốc còn mô tả tính năng rộng hơn bản nộp. Trạng thái và ước lượng gốc được bảo toàn.

## Minh chứng Jira ngày 16/12/2026

- Trang 32 dùng ảnh Backlog lọc theo người nhận sau khi cập nhật. Bảng 14a đối chiếu năm chức năng với mã Jira và mã kiểm thử. Phụ lục D ghi đầu mối của đủ 13 story. Các phân công được cập nhật ngày 16/12, không dùng để suy ra ai đã thực hiện từng việc trong quá khứ.
- Dự án có 28 việc đã giao, gồm 13 story, 6 epic, 8 task rủi ro và 1 task lấy phản hồi. Bốn mục mẫu được gắn nhãn jira-sample và giữ riêng trong bản xuất đầy đủ. SCRUM-1 và SCRUM-2 đã trở về backlog. Sprint 1 chỉ có SCRUM-32 ở trạng thái To Do.
- Trang 33 và 52 giữ Burndown và Velocity gốc. Sprint 0 bắt đầu ngày 09/11 trước mốc 16/11 của kế hoạch nhóm. Hai mục mẫu không có ước lượng. Bốn đợt I1–I4 có tổng 47 điểm trong hồ sơ nhóm và không có bốn sprint đã đóng tương ứng trên Jira.
- Mục 5.3 và sổ rủi ro dùng đúng loại Task gắn nhãn risk. Slide 5 trình bày các story, phân công, cách kiểm tra rủi ro nhận trùng và việc lấy phản hồi.

## Thông tin nhóm và minh chứng đã cập nhật

Bìa, bảng phân công trang 5, slide mở đầu và README dùng cùng danh sách bốn thành viên lớp IT6071_TA.2. Đỗ Văn Tô Hiệu phụ trách BE. Bảng 29 ở trang 55 đối chiếu các bước xử lý phiếu với 13 ca kiểm thử tự động. Ảnh bảng Jira cũ được lưu riêng tại [jira-board-sprint0.webp](evidence/jira-board-sprint0.webp). Phụ lục D giải thích lịch sử của hai việc mẫu và tình trạng hiện tại.

## Đối chiếu kế hoạch và rủi ro

- Bảng 10 dùng mã phiên bản, phạm vi, điểm và giờ dự kiến. Nhật ký phát hành ghi nhận 0.2.0 và 0.3.0 cùng ngày 28/11. Các tệp increment-1-review.txt đến increment-4-review.txt dẫn về nguồn gốc và bỏ cột ngày chưa xác minh.
- Bảng 15 dùng đúng tám tên trên Jira. Cả tám áp dụng Mitigate. R-7 (SCRUM-11) và hai tệp CSV đã dùng cùng kết quả 8 API và 5 giao diện của bản 1.1. Mã TC trong hồ sơ cũ dùng cho phần hồi cứu.

## Việc cần xác nhận trước khi nộp

- Mục 8.2 cần ý kiến thật của người dùng. Nhờ một người gửi phiếu, theo dõi và xác nhận đóng sau khi kỹ thuật viên xử lý. Ghi ngày, vai trò, thời gian gửi, nhận xét và điều nhóm đã sửa. Nếu người thử là thành viên nhóm, ghi rõ vai trò đó.
- Mục 8.3 chỉ có dữ liệu Jira của Sprint 0 đã đóng. Cần lịch giao và ngày nghiệm thu thật của các đợt trước để kết luận toàn dự án có đúng hạn hay không.
- Chạy thử trên máy thuyết trình theo [hướng dẫn](../README.md) và kiểm tra quyền truy cập Jira của người chấm.
