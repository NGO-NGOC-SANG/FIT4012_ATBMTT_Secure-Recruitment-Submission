# Secure Recruitment Submission (Đề tài 8) - FIT4012 BTL

Dự án cải tiến hệ thống nộp CV trực tuyến an toàn dành cho Ứng viên và Nhà tuyển dụng. Hệ thống tích hợp mã hóa **AES-256-GCM**, xác thực bằng **Token phiên**, **Kiểm tra địa chỉ IP**, chống tấn công phát lại **Replay Attack** và ghi nhật ký kiểm toán (Audit Logging).

Dự án được xây dựng phục vụ Bài tập lớn học phần **FIT4012 - Nhập môn An toàn Bảo mật Thông tin**.

---

## 🚀 Các Tính Năng Bảo Mật Nổi Bật

1. **Mã hóa và xác thực dữ liệu (AEAD):** Sử dụng thuật toán `aes-256-gcm` mã hóa file CV dạng Buffer trước khi ghi xuống ổ đĩa. Đảm bảo tính bí mật tuyệt đối.
2. **Kiểm tra tính toàn vẹn (Integrity Check):** Sử dụng Authentication Tag (Auth Tag) 16 bytes của GCM để kiểm tra. Phát hiện và chặn đứng lập tức các trường hợp chỉnh sửa file trái phép trên server.
3. **Mã xác thực tạm thời (Token):** Tạo token ngẫu nhiên 16 bytes có độ entropy cao bằng `crypto.randomBytes` cho mỗi lượt gửi CV. Chỉ nhà tuyển dụng có Token chính xác mới tải được.
4. **Kiểm tra IP (IP Verification):** Ứng viên tự thiết lập địa chỉ IP của nhà tuyển dụng được phép tải CV khi upload. Backend sẽ so khớp IP thực tế của request tải xuống để chặn truy cập trái phép.
5. **Chống Replay Attack:** Sử dụng cơ chế đính kèm `nonce` và `timestamp`. Request tải/gửi CV sẽ bị từ chối nếu timestamp lệch quá 5 phút hoặc nonce bị trùng lặp (lưu trữ và dọn dẹp nonce trong Map bộ nhớ).
6. **Thời hạn liên kết:** Tự động hết hiệu lực tải CV sau 1 giờ kể từ lúc ứng viên tải lên.
7. **Không hard-code khóa:** Khóa bí mật `SECRET_KEY` được tách biệt hoàn toàn khỏi mã nguồn và quản lý thông qua tệp cấu hình môi trường `.env`.

---

## 📁 Cấu trúc Thư mục Dự án

Cấu trúc thư mục được thiết kế chuẩn theo yêu cầu gợi ý của học phần:

```text
secure-cv-system/
├── backend/
│   ├── controllers/
│   │   └── cv.controller.js     # Logic xử lý nghiệp vụ (mã hóa, giải mã, check IP, chống replay, logging)
│   ├── crypto/
│   │   └── aes_gcm.js           # Module mã hóa & giải mã AES-256-GCM
│   ├── logs/
│   │   └── audit.log            # File ghi nhật ký hệ thống tự động sinh ra
│   ├── uploads/                 # Thư mục lưu trữ CV đã bị mã hóa (.enc)
│   ├── .env                     # Tệp cấu hình môi trường bảo mật (đã được gitignore)
│   ├── .env.example             # Tệp ví dụ cấu hình biến môi trường
│   ├── database.json            # Cơ sở dữ liệu JSON mô phỏng lưu siêu dữ liệu (metadata)
│   └── server.js                # Điểm khởi chạy Express Server
├── docs/
│   ├── threat_model.md          # Phân tích mối đe dọa (Threat Model)
│   ├── protocol_design.md       # Thiết kế luồng xử lý và giao thức bảo mật
│   ├── test_report.md           # Báo cáo kết quả kiểm thử bảo mật tự động
│   └── benchmark.md             # Thống kê hiệu năng mã hóa & giải mã
├── frontend/
│   └── index.html               # Giao diện người dùng Web App (Sleek Dark Mode, hỗ trợ test tiện lợi)
├── tests/
│   ├── run_tests.js             # Script tự động chạy 7 kịch bản kiểm thử bảo mật
│   └── benchmark.js             # Script tự động đo đạc hiệu năng mã hóa
├── .gitignore                   # Bỏ qua node_modules, log, database và file .env
├── package.json
└── package-lock.json
```

---

## 🛠️ Hướng dẫn Cài đặt & Chạy ứng dụng

### 1. Yêu cầu hệ thống
* Đã cài đặt **Node.js** (Khuyến nghị phiên bản v18.x trở lên).

### 2. Cài đặt các thư viện
Di chuyển vào thư mục dự án và chạy lệnh cài đặt:
```bash
npm install
```

### 3. Cấu hình biến môi trường
Tạo tệp `.env` bên trong thư mục `backend/` dựa trên tệp `.env.example`:
```ini
PORT=3000
SECRET_KEY=9a1f4e92a83bd78e5d26f2178229dc1d58cf5f47285194c03b1236112cf40231
```
*Lưu ý: `SECRET_KEY` phải là một chuỗi Hex dài đúng 64 ký tự (đại diện cho khóa 32 bytes).*

### 4. Khởi chạy Server
Khởi động backend server:
```bash
node backend/server.js
```
Ứng dụng sẽ hoạt động tại địa chỉ: [http://localhost:3000](http://localhost:3000)

Truy cập địa chỉ trên bằng trình duyệt để trải nghiệm giao diện người dùng đẹp mắt, trực quan và thử các kịch bản kiểm thử bảo mật ngay trên giao diện web.

---

## 🧪 Hướng dẫn chạy Kiểm thử Bảo mật (Security Tests)

Hệ thống cung cấp sẵn các kịch bản kiểm thử tự động không cần khởi động server. Chạy lệnh sau tại thư mục gốc của dự án:

### Chạy các bài kiểm thử bảo mật tự động (7/7 Cases):
```bash
node tests/run_tests.js
```
*Kết quả sẽ chạy qua 7 test case: Upload hợp lệ, Download hợp lệ, Sai token, Sai IP truy cập, Chống tấn công replay, CV hết hạn, và Phát hiện file bị chỉnh sửa.*

### Chạy kiểm thử hiệu năng (Benchmark):
```bash
node tests/benchmark.js
```
*Kết quả đo đạc tốc độ mã hóa và giải mã đối với các kích thước file 100KB, 1MB, 5MB.*
