# Thiết kế Giao thức Bảo mật (Protocol Design) - Đề tài 8: Secure CV System

Tài liệu này mô tả chi tiết kiến trúc, các luồng xử lý chính và các giao thức bảo mật được áp dụng trong hệ thống nộp CV.

---

## 1. Sơ đồ Kiến trúc và Các thành phần
Hệ thống hoạt động theo mô hình Client-Server phục vụ hai đối tượng chính:
1. **Ứng viên (Candidate):** Tải lên CV gốc, định nghĩa thông tin người nhận, IP được phép truy cập.
2. **Nhà tuyển dụng (Employer):** Nhận CV ID và Access Token, gửi yêu cầu xác thực để tải và giải mã CV.

```
       Candidate                  Express Backend (Server)                 Employer
           |                                  |                                |
           |----- 1. Tải lên CV ------------->|                                |
           |      (kèm ID, Allowed IP,        |                                |
           |       Nonce, Timestamp)          |-- [Mã hóa AES-256-GCM]         |
           |                                  |-- [Ghi Metadata & Đĩa]         |
           |<---- 2. Trả về CV ID & Token ----|                                |
           |                                                                   |
           |~~~~~ 3. Gửi CV ID & Token (ngoài hệ thống: email, chat...) ~~~~~~>|
           |                                                                   |
           |                                  |<---- 4. Yêu cầu tải CV --------|
           |                                  |      (kèm Token, IP thực,      |
           |                                  |       Nonce, Timestamp)        |
           |                                  |-- [Chống Replay]               |
           |                                  |-- [Kiểm tra IP]                |
           |                                  |-- [Kiểm tra Token/Hết hạn]     |
           |                                  |-- [Giải mã & Kiểm tra toàn vẹn]|
           |                                  |=====> Đạt: Trả CV gốc          |
           |                                  |=====> Sai: Trả lỗi 400/403     |
```

---

## 2. Quy trình Mã hóa và Lưu trữ (Upload Flow)
Khi ứng viên gửi CV lên hệ thống:
1. **Chống Replay:** Client tạo `nonce` và `timestamp` đính kèm request. Server kiểm tra tính hợp lệ của request trong vòng 5 phút và lưu nonce để chặn trùng lặp.
2. **Xác thực Thông tin:** Server kiểm tra tính đầy đủ của `candidate_id`, `job_id` và `allowed_ip`.
3. **Mã hóa AES-256-GCM:**
   * Server tạo khóa Buffer 32 bytes từ môi trường (`SECRET_KEY`).
   * Tạo **Nonce (IV)** ngẫu nhiên dài 12 bytes.
   * Tiến hành mã hóa tệp tin CV thành `ciphertext`.
   * Lấy **Authentication Tag (Auth Tag)** dài 16 bytes.
4. **Lưu trữ:**
   * Ghi tệp đã mã hóa dưới dạng `${cv_id}.enc` vào thư mục `backend/uploads/`.
   * Tạo bản ghi metadata trong `database.json` bao gồm:
     * `cv_id` (UUIDv4)
     * `candidate_id` / `job_id`
     * `upload_time` / `expire_time` (Hết hạn sau 1 giờ)
     * `nonce` (IV mã hóa) / `authTag` (Tag xác thực mã hóa)
     * `access_token` (Token bảo mật 16 bytes ngẫu nhiên)
     * `allowed_ip` (IP Nhà tuyển dụng được phép tải)

---

## 3. Quy trình Xác thực và Giải mã (Download Flow)
Khi nhà tuyển dụng yêu cầu tải CV thông qua URL `GET /api/download/:cv_id?token=TOKEN&nonce=NONCE&timestamp=TIMESTAMP`:
1. **Chống Replay:** Server trích xuất `nonce` và `timestamp` của yêu cầu:
   * Nếu `Math.abs(Date.now() - timestamp) > 5 phút`, chặn request và ghi log `REPLAY_ATTEMPT`.
   * Nếu `nonce` đã tồn tại trong Map bộ nhớ, chặn request (phát hiện phát lại).
2. **Kiểm tra IP (IP Verification):**
   * Server lấy IP của client gửi request (`clientIp`).
   * So khớp với cấu hình `allowed_ip` của bản ghi CV đó.
   * Nếu IP không khớp, chặn tải xuống và ghi log `IP_MISMATCH` kèm IP thực tế và IP được cấu hình.
3. **Xác thực Token & Hết hạn:**
   * So sánh tham số `token` với `access_token` trong database.
   * Kiểm tra thời gian hiện tại so với `expire_time`. Nếu quá hạn, chặn truy cập và ghi log `EXPIRED`.
4. **Giải mã & Kiểm tra Toàn vẹn (Integrity Check):**
   * Server đọc tệp `${cv_id}.enc`.
   * Khởi tạo bộ giải mã với `SECRET_KEY`, `nonce` và `authTag` tương ứng lấy từ metadata.
   * Tiến hành giải mã. Nếu tệp tin bị thay đổi trái phép (dù chỉ 1 bit), hàm giải mã của Node.js `crypto` sẽ phát hiện lỗi Auth Tag và ném ra ngoại lệ.
   * Server bắt ngoại lệ này, từ chối trả về file, ghi log `TAMPERED`.
   * Nếu thành công, trả về tệp tin CV gốc cho nhà tuyển dụng và ghi log `SUCCESS`.

---

## 4. Giao thức chống Replay Attack chi tiết

```
Client (Employer)                                                  Server
      |                                                              |
      |-- 1. Tạo: Nonce (random), Timestamp (now)                     |
      |-- 2. Gửi request tải CV kèm Nonce & Timestamp --------------->|
      |                                                              |-- 3. Parse Timestamp.
      |                                                              |      Nếu |now - Timestamp| > 5 phút:
      |                                                              |      ==> Trả về lỗi 400 (Hết hạn request)
      |                                                              |
      |                                                              |-- 4. Check Nonce trong Map bộ nhớ.
      |                                                              |      Nếu Nonce đã tồn tại:
      |                                                              |      ==> Trả về lỗi 400 (Tấn công Replay!)
      |                                                              |
      |                                                              |-- 5. Lưu Nonce vào Map kèm Expiry.
      |                                                              |-- 6. Tiến hành xác thực IP, Token & Giải mã
      |<-- 7. Trả về tệp tin giải mã ---------------------------------|
```
Cơ chế này đảm bảo rằng kẻ tấn công dù có chụp được toàn bộ gói tin HTTP gửi đi (kèm token hợp lệ) cũng không thể sử dụng lại gói tin đó sau 5 phút, hoặc không thể gửi lại ngay lập tức vì nonce đã bị khóa.
