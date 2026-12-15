# Các thay đổi đã kiểm tra ngày 15/12/2026

| Phần đã sửa | Cách kiểm tra |
| --- | --- |
| Biểu đồ từng bị giới hạn ở 30 ngày khi người dùng chọn 90 ngày. Phản hồi cũ có thể ghi đè lựa chọn mới. | Chọn kỳ 90 ngày để xem đủ 90 ngày. Đổi bộ lọc nhanh để kiểm tra lựa chọn cuối được giữ. Khi xem toàn bộ, biểu đồ ghi rõ phạm vi hoạt động 30 ngày. |
| Dữ liệu sinh theo ngày làm buổi demo có số liệu khác slide. | Chạy `npm run demo:report` trong thư mục helpdesk. Ở kỳ 30 ngày, dữ liệu mô phỏng cho 73 phiếu, 58 phiếu đúng SLA và 38 lượt đánh giá. Kỳ 7 ngày có 20 phiếu. |
| Bộ thử tải từng dùng cổng cố định và thời gian đợi khởi động cố định. | Bộ thử dùng thư mục và cổng riêng cho mỗi lần chạy, chờ máy chủ báo sẵn sàng. Bốn kịch bản ngày 15/12 sử dụng 50 kết nối và 10.000 phiếu ban đầu. p99 cao nhất là 181 ms. |
| Mục lục và cách xuất bản in. | Mục lục Word tham chiếu chương; bản PDF A4 đã nhúng Times New Roman, có 61 trang nội dung chính và 65 trang tổng cộng. |

Đã chạy 32 ca API, 52 kiểm tra trình duyệt và 3 kiểm tra bổ sung cho bộ lọc. Bộ trình chiếu có 11 slide với ghi chú. Chi tiết kết quả tổng hợp nằm trong [bản kiểm tra lại](evidence/recheck-2026-12-15.json).

## Các phần cần hồ sơ của nhóm

Bản Word giữ trống tên giảng viên, lớp, họ tên, MSSV, vai trò và UAT. Báo cáo ghi riêng dữ liệu demo và kết quả người dùng thực tế. Minh chứng sprint lịch sử, biên bản và chữ ký cần được đối chiếu với hồ sơ gốc của nhóm.
