# Tài liệu Phân tích Mối đe dọa (Threat Model) - Đề tài 8: Secure CV System

Tài liệu này phân tích các tài sản cần bảo vệ, tác nhân tấn công, các nguy cơ và biện pháp giảm thiểu cho hệ thống nộp CV an toàn.

---

## 1. Tài sản cần bảo vệ (Assets)
* **Nội dung CV của Ứng viên:** Chứa các thông tin cá nhân nhạy cảm (Họ tên, số điện thoại, email, địa chỉ, lịch sử làm việc) cần bảo vệ tính bí mật tuyệt đối khỏi người ngoài và tính toàn vẹn khỏi bị chỉnh sửa.
* **Metadata của CV:** Thông tin liên quan bao gồm candidate_id, job_id, upload_time, v.v., cần được bảo mật và toàn vẹn để tránh rò rỉ dữ liệu tuyển dụng.
* **Tính sẵn sàng của dịch vụ:** Đảm bảo Nhà tuyển dụng và Ứng viên luôn có thể tải lên/tải xuống CV khi cần thiết.

---

## 2. Các tác nhân tấn công giả định (Threat Actors)
* **Kẻ nghe lén trên mạng (Network Sniffer / MitM):** Cố gắng đánh cắp dữ liệu CV khi đang truyền tải trên mạng.
* **Kẻ tấn công truy cập trái phép (Unauthorized Requester):** Cố gắng đoán mò link hoặc token tải xuống để lấy cắp thông tin ứng viên.
* **Kẻ tấn công thay đổi nội dung (Malicious Tamperer):** Có quyền truy cập vào vùng nhớ/database của server hoặc can thiệp đường truyền và sửa đổi tệp CV hoặc siêu dữ liệu để bôi nhọ hoặc giả mạo thông tin.
* **Kẻ tấn công phát lại (Replay Attacker):** Ghi lại một gói tin request tải CV hợp lệ của nhà tuyển dụng và gửi lại liên tục để vượt qua cơ chế xác thực hoặc vét cạn băng thông.

---

## 3. Các mối đe dọa bảo mật & Biện pháp khắc phục

| Mã | Mối đe dọa | Tác động | Biện pháp giảm thiểu (Mitigation) | Trạng thái |
| :--- | :--- | :--- | :--- | :--- |
| **T-01** | **Rò rỉ dữ liệu CV khi truyền tải hoặc lưu trữ trên máy chủ** | Mất tính bí mật (Confidentiality) | Sử dụng thuật toán mã hóa đối xứng mạnh **AES-256-GCM** để mã hóa file CV trước khi ghi xuống đĩa cứng. | **ĐÃ GIẢM THIỂU** |
| **T-02** | **Can thiệp, chỉnh sửa nội dung CV trái phép** | Mất tính toàn vẹn (Integrity) | Lợi dụng chế độ AEAD của **AES-GCM**, tạo và kiểm tra **Authentication Tag (Auth Tag)** khi giải mã. Nếu file bị sửa dù chỉ 1 bit, giải mã sẽ thất bại và từ chối tải. | **ĐÃ GIẢM THIỂU** |
| **T-03** | **Quét và tải CV không có quyền hoặc đoán link tải** | Truy cập trái phép | Tạo **Access Token** ngẫu nhiên dài 16 bytes (128 bits entropy) cho mỗi tệp CV. Chỉ bên nắm giữ token mới tải được. | **ĐÃ GIẢM THIỂU** |
| **T-04** | **Nhà tuyển dụng giả mạo hoặc truy cập từ vị trí không được phép** | Truy cập trái phép | Tích hợp **Kiểm tra IP (IP Verification)**. Ứng viên định nghĩa IP của nhà tuyển dụng được phép tải CV khi upload. Hệ thống sẽ so khớp client IP với cấu hình này. | **ĐÃ GIẢM THIỂU** |
| **T-05** | **Tấn công phát lại request tải CV cũ (Replay Attack)** | Truy cập trái phép | Áp dụng **Nonce + Timestamp** chống replay. Mỗi request phải kèm theo nonce ngẫu nhiên và timestamp hiện tại. Yêu cầu sẽ bị từ chối nếu timestamp lệch quá 5 phút hoặc nonce bị trùng lặp. | **ĐÃ GIẢM THIỂU** |
| **T-06** | **Rò rỉ khóa bí mật do hardcode trong code** | Thỏa hiệp toàn bộ hệ thống | Loại bỏ hoàn toàn chuỗi key mặc định. Sử dụng tệp cấu hình môi trường bảo mật **`.env`** nằm trong `.gitignore` để quản lý khóa bí mật riêng biệt. | **ĐÃ GIẢM THIỂU** |
| **T-07** | **Lộ thông tin nhạy cảm qua Nhật ký hệ thống (Logs)** | Rò rỉ thông tin | Ghi nhật ký chi tiết các sự kiện truy cập nhưng **không ghi lại** Token hoặc Khóa bí mật. | **ĐÃ GIẢM THIỂU** |

---

## 4. Các giả định và giới hạn của hệ thống
* Giả định rằng hệ thống được triển khai trên môi trường hỗ trợ HTTPS để bảo vệ các tham số (token, nonce, timestamp) không bị lộ qua kênh truyền HTTP không mã hóa.
* Giả định rằng môi trường vận hành máy chủ (Hệ điều hành, quyền quản trị) được bảo vệ an toàn để tránh kẻ tấn công đọc trực tiếp khóa `SECRET_KEY` trong biến môi trường.
