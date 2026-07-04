# Báo cáo Hiệu năng Mã hóa & Giải mã (Benchmark Report) - Đề tài 8: Secure CV System

Tài liệu này đo đạc và thống kê hiệu năng (tốc độ, thời gian) khi thực hiện mã hóa và giải mã các tệp tin CV với kích thước khác nhau bằng thuật toán **AES-256-GCM** trên Node.js.

---

## 1. Môi trường đo đạc
* **CPU:** Intel / AMD Processor (Local Machine)
* **Runtime:** Node.js v20.x+
* **Thuật toán:** `aes-256-gcm` (thuộc thư viện built-in `crypto` của Node.js).
* **Kích thước file test:** 100 KB, 1 MB, 5 MB.
* **Phương pháp:** Sử dụng API `performance.now()` để tính thời gian thực thi chính xác đến từng mili-giây.

---

## 2. Kết quả đo thực tế

Bảng kết quả kiểm thử hiệu năng thực tế chạy trên máy tính cục bộ:

| Kích thước File | Thời gian Mã hóa (ms) | Thời gian Giải mã (ms) | Tổng thời gian (ms) | Tốc độ xử lý ước tính (MB/s) |
| :--- | :--- | :--- | :--- | :--- |
| **100 KB** (Kích thước CV phổ thông) | 0.51 ms | 0.17 ms | 0.68 ms | ~143.61 MB/s |
| **1 MB** (CV đính kèm nhiều ảnh) | 0.98 ms | 0.85 ms | 1.83 ms | ~546.45 MB/s |
| **5 MB** (CV dạng portfolio chất lượng cao) | 4.54 ms | 3.62 ms | 8.16 ms | ~612.75 MB/s |

---

## 3. Nhận xét & Đánh giá hiệu năng

* **Thời gian xử lý cực kỳ nhanh:** Ngay cả với file portfolio kích thước lớn (5 MB), tổng thời gian mã hóa và giải mã chỉ tốn **khoảng 8.16 ms**. Điều này cho thấy thuật toán AES-256-GCM hoạt động cực kỳ tối ưu, hầu như không gây ra độ trễ (overhead) cảm nhận được đối với người dùng cuối.
* **Tính an toàn cao kết hợp hiệu năng tốt:** Mặc dù chế độ GCM bổ sung thêm việc tạo và xác minh **Authentication Tag (Auth Tag)** nhằm bảo vệ tính toàn vẹn, nó vẫn duy trì tốc độ xử lý vượt trội nhờ được tối ưu hóa ở tầng mã máy trong thư viện `OpenSSL` tích hợp sẵn của Node.js.
* **Khuyến nghị thực tế:** Hệ thống hoạt động rất mượt mà trong việc xử lý tệp tin CV. Kích thước file khuyên dùng cho ứng viên tải lên là từ **100 KB đến 5 MB** để vừa tối ưu dung lượng lưu trữ trên server, vừa đảm bảo tốc độ truyền tải nhanh chóng.
