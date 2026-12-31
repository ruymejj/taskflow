# TaskFlow

Trang web quản lý công việc: tạo, sửa, xóa, kéo thả giữa ba trạng thái, hoàn tác/khôi phục và tự đề xuất việc nên làm trước. HTML, CSS và JavaScript thuần, không cần cài đặt.

| Kiến thức DSA | Dùng để làm gì | Độ phức tạp |
|---|---|---|
| Stack | Hai stack Undo và Redo, mỗi phần tử là một lệnh đảo ngược được | push/pop O(1) |
| Priority queue (max-heap) | Đề xuất việc nên làm trước | dựng O(n), xem gốc O(1), push/pop O(log n) |
| Danh sách liên kết đôi | Thứ tự công việc trong mỗi cột | tìm O(n), chèn/xóa tại node O(1) |
| Merge sort (ổn định) | Sắp theo hạn hoặc mức ưu tiên | O(n log n) |

- `js/dsa.js`: các cấu trúc dữ liệu và merge sort, tự cài đặt
- `js/store.js`: thao tác trên công việc, tính điểm, Undo/Redo
- `js/app.js`: giao diện và kéo thả
- `tests/`: mở trong trình duyệt để chạy kiểm thử

Dữ liệu lưu trong `localStorage` của từng trình duyệt, không gửi lên máy chủ. Lịch sử Undo giữ 50 thao tác gần nhất sau khi tải lại trang.
