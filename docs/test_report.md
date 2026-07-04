# Báo cáo Kết quả Kiểm thử Bảo mật (Security Test Report) - Đề tài 8: Secure CV System

Tài liệu này báo cáo kết quả của bộ kiểm thử bảo mật tự động nhằm xác minh các yêu cầu kỹ thuật và tính năng an toàn thông tin của hệ thống.

---

## 1. Môi trường và Cách thức kiểm thử
* **Môi trường:** Localhost, Node.js v20.x+
* **Công cụ kiểm thử:** Script tự động viết bằng thư viện `assert` tích hợp của Node.js (`tests/run_tests.js`).
* **Cách thức:** Giả lập trực tiếp các request tải lên (upload) và tải xuống (download) bằng cách gọi trực tiếp controller của Express, mock đầy đủ các đối tượng `req` (bao gồm `req.ip`, `req.headers`, `req.body`, `req.query`, `req.file`) và `res` để kiểm tra mã trạng thái HTTP trả về (`res.statusCode`) và thông báo lỗi.

---

## 2. Kết quả kiểm thử chi tiết

Hệ thống đã chạy thử nghiệm thành công toàn bộ **7/7 test cases** bảo mật bắt buộc và nâng cao:

| STT | Tên Test Case | Mục tiêu kiểm thử | Đầu vào giả lập | Kết quả mong đợi | Kết quả thực tế | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | **Valid Upload** | Xác minh ứng viên hợp lệ gửi CV thành công, mã hóa AES-256-GCM hoạt động tốt. | File CV gốc, ID ứng viên, IP hợp lệ (`127.0.0.1`), Nonce và Timestamp mới. | HTTP 200, trả về `cv_id`, `access_token`, `expire_time`. File `.enc` xuất hiện trên ổ đĩa. | HTTP 200, trả về đủ token và ghi file mã hóa thành công. | **PASSED** |
| **2** | **Valid Download** | Xác minh Nhà tuyển dụng có thông tin chính xác, IP khớp được phép tải và giải mã thành công. | Đúng `cv_id`, đúng `access_token`, IP request là `127.0.0.1`, Nonce và Timestamp mới. | HTTP 200, trả về Buffer tệp tin gốc giải mã hoàn toàn chính xác. | HTTP 200, nhận đúng tệp tin ban đầu. | **PASSED** |
| **3** | **Invalid Token** | Kiểm tra chặn truy cập khi Nhà tuyển dụng dùng sai Access Token. | Đúng `cv_id`, sai token (`token_wrong_123`), IP khớp, Nonce và Timestamp mới. | HTTP 403, báo lỗi "Token không hợp lệ". | HTTP 403, từ chối giải mã, trả về lỗi token. | **PASSED** |
| **4** | **Invalid IP** | Kiểm tra cơ chế hạn chế truy cập trái phép bằng IP (IP Verification). | Đúng `cv_id`, đúng `access_token`, nhưng IP request là `192.168.1.15` (không khớp `127.0.0.1`). | HTTP 403, báo lỗi "IP không được phép". | HTTP 403, từ chối tải và ghi log `IP_MISMATCH`. | **PASSED** |
| **5** | **Replay Attack** | Kiểm tra phát hiện và ngăn chặn tấn công gửi lại gói tin cũ (Replay Attack). | Gửi 2 request download có cùng cặp `nonce` và `timestamp`. | Request 1: Thành công (HTTP 200). Request 2: Bị chặn (HTTP 400), báo lỗi replay. | Lần 1 tải thành công, lần 2 lập tức bị chặn với HTTP 400 và báo lỗi Replay. | **PASSED** |
| **6** | **Expired CV** | Kiểm tra cơ chế tự động từ chối truy cập sau khi liên kết hết hạn. | Đổi thời gian hết hạn của CV trong database về 1 giờ trước. Thực hiện request download hợp lệ. | HTTP 403, báo lỗi "Link tải CV đã hết hạn". | HTTP 403, chặn truy cập và ghi log `EXPIRED`. | **PASSED** |
| **7** | **Tamper Detection** | Kiểm tra tính toàn vẹn dữ liệu (Integrity Check) của tệp mã hóa. | Sửa đổi trái phép 1 byte dữ liệu của file `.enc` trên đĩa. Thực hiện tải xuống hợp lệ. | HTTP 403, phát hiện lỗi Auth Tag và báo lỗi "Phát hiện file CV bị sửa đổi". | Giải mã thất bại tại `decipher.final()`, trả về HTTP 403 và ghi log `TAMPERED`. | **PASSED** |

---

## 3. Nhật ký kiểm thử thực tế (Console Output)
```text
================================================================
🧪 BẮT ĐẦU CHẠY BỘ KIỂM THỬ BẢO MẬT TỰ ĐỘNG - FIT4012 ĐỀ TÀI 8
================================================================
 ✅ TEST CASE 1: Ứng viên hợp lệ tải lên & mã hóa CV thành công (Valid Upload) -> PASSED
 ✅ TEST CASE 2: Nhà tuyển dụng hợp lệ tải & giải mã thành công (Valid Download) -> PASSED
 ✅ TEST CASE 3: Từ chối truy cập khi dùng Token không hợp lệ (Invalid Token) -> PASSED
 ✅ TEST CASE 4: Từ chối truy cập khi Nhà tuyển dụng truy cập từ IP lạ (Invalid IP) -> PASSED
 ✅ TEST CASE 5: Chặn đứng tấn công Replay thành công (Replay Attack Blocked) -> PASSED
 ✅ TEST CASE 6: Từ chối truy cập khi liên kết tải đã hết hạn (Expired CV Blocked) -> PASSED
Lỗi giải mã/toàn vẹn: Unsupported state or unable to authenticate data
 ✅ TEST CASE 7: Phát hiện và từ chối giải mã CV bị sửa đổi (Integrity Check / Tamper Detection) -> PASSED
================================================================
📊 TỔNG KẾT: Đã hoàn thành 7/7 bài kiểm thử.
 🎉 KẾT QUẢ: TẤT CẢ CÁC BÀI KIỂM THỬ BẢO MẬT ĐỀU ĐẠT CHUẨN (PASSED)!
================================================================
```

---

## 4. Kết luận
Hệ thống chứng minh khả năng bảo vệ dữ liệu CV toàn diện, đạt đầy đủ các tiêu chuẩn bảo mật bắt buộc của học phần FIT4012. Việc tích hợp cơ chế chống Replay qua Nonce/Timestamp và xác thực kép (IP + Access Token) hoạt động cực kỳ ổn định.
