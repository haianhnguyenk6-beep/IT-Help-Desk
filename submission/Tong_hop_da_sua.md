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
- Phân công BE có ba đầu việc chính. FE làm biểu mẫu, danh sách, nút thao tác và thống kê. PO chốt tiêu chí. SM/QA theo dõi tiến độ và kiểm thử. Các số giờ và story point cũ trong hồ sơ sprint là kế hoạch lịch sử.
- Báo cáo có chín chương và phụ lục. Slide có sáu trang. Bản kiểm chứng mới đạt 8/8 kiểm tra API và 5/5 kiểm tra Chromium, gồm kiểm tra màn hình 390 px. Chạy bằng dữ liệu tổng hợp.
- Trên Jira, nhãn submission-core đánh dấu bảy story liên quan luồng hiện tại (US-01–06 và US-11). Nhãn historical-extension đánh dấu bốn story bổ sung (US-07–10). Một số story gốc còn mô tả tính năng rộng hơn bản nộp. Trạng thái và ước lượng gốc được bảo toàn.

## Các mục còn cần dữ liệu thật

Board được cung cấp chưa có sprint đã đóng. Gói có ảnh Sprint 0, dữ liệu backlog và biểu đồ ví dụ từ hai issue. Vẫn còn thiếu ảnh giao diện backlog sau cập nhật và Burndown/Velocity lịch sử từ Jira Reports. Các ô thông tin giảng viên, lớp, tên, MSSV và nghiệm thu người dùng được để trống theo yêu cầu. Nếu có hồ sơ gốc, nhóm điền vào bản Word rồi xuất lại PDF.
