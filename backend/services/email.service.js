const nodemailer = require('nodemailer');
const path = require('path');
const fs = require('fs');

// Tải biến môi trường nếu chưa có
if (!process.env.EMAIL_USER) {
    const envPath = path.join(__dirname, '../.env');
    if (fs.existsSync(envPath)) {
        const envConfig = fs.readFileSync(envPath, 'utf8');
        envConfig.split(/\r?\n/).forEach(line => {
            const trimmed = line.trim();
            if (trimmed && !trimmed.startsWith('#')) {
                const parts = trimmed.split('=');
                if (parts.length >= 2) {
                    const key = parts[0].trim();
                    let value = parts.slice(1).join('=').trim();
                    if ((value.startsWith('"') && value.endsWith('"')) ||
                        (value.startsWith("'") && value.endsWith("'"))) {
                        value = value.substring(1, value.length - 1);
                    }
                    process.env[key] = value;
                }
            }
        });
    }
}

// Tạo transporter Gmail
let transporter = null;

function getTransporter() {
    if (!transporter) {
        if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
            throw new Error('EMAIL_USER hoặc EMAIL_PASS chưa được cấu hình trong .env');
        }

        // Nếu có EMAIL_HOST (Mailtrap) thì dùng Mailtrap, không thì dùng Gmail
        if (process.env.EMAIL_HOST) {
            transporter = nodemailer.createTransport({
                host: process.env.EMAIL_HOST,
                port: parseInt(process.env.EMAIL_PORT) || 587,
                auth: {
                    user: process.env.EMAIL_USER,
                    pass: process.env.EMAIL_PASS,
                },
            });
        } else {
            // Gmail SMTP (cần App Password)
            transporter = nodemailer.createTransport({
                service: 'gmail',
                auth: {
                    user: process.env.EMAIL_USER,
                    pass: process.env.EMAIL_PASS,
                },
            });
        }
    }
    return transporter;
}

/**
 * Gửi email thông báo token và link tải CV cho nhà tuyển dụng.
 * @param {string} to - Email của nhà tuyển dụng
 * @param {string} candidateId - Mã ứng viên
 * @param {string} jobId - Mã vị trí công việc
 * @param {string} cvId - UUID của CV
 * @param {string} token - Access token để tải CV
 * @param {string} expireTime - Thời điểm hết hạn ISO string
 */
async function sendTokenEmail(to, candidateId, jobId, cvId, token, expireTime) {
    const transport = getTransporter();

    const expireDate = new Date(expireTime).toLocaleString('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        dateStyle: 'full',
        timeStyle: 'short'
    });

    const downloadUrl = `http://localhost:${process.env.PORT || 3000}/api/download/${cvId}?token=${token}`;

    const htmlBody = `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>CV Mới Cần Xem Xét</title>
</head>
<body style="margin:0; padding:0; background-color:#0f172a; font-family:'Segoe UI', Arial, sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#0f172a; padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background:linear-gradient(135deg,#1e293b,#0f172a); border:1px solid rgba(56,189,248,0.2); border-radius:16px; overflow:hidden;">
          
          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#0369a1,#312e81); padding:32px 40px; text-align:center;">
              <div style="font-size:36px; margin-bottom:12px;">🔐</div>
              <h1 style="margin:0; color:#f8fafc; font-size:22px; font-weight:700; letter-spacing:-0.02em;">
                Secure Recruitment Submission
              </h1>
              <p style="margin:8px 0 0 0; color:#bae6fd; font-size:14px;">FIT4012 - Hệ thống nộp CV bảo mật</p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:32px 40px;">
              <p style="color:#cbd5e1; font-size:15px; line-height:1.6; margin:0 0 24px 0;">
                Xin chào! Một ứng viên vừa gửi CV ứng tuyển qua hệ thống bảo mật. 
                Thông tin tải xuống được mã hóa và chỉ dành riêng cho bạn.
              </p>

              <!-- Info Grid -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
                <tr>
                  <td style="padding:10px 0; border-bottom:1px solid rgba(255,255,255,0.07);">
                    <span style="color:#64748b; font-size:13px; display:block; margin-bottom:4px;">Mã Ứng viên</span>
                    <span style="color:#e2e8f0; font-size:15px; font-weight:600;">${candidateId}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding:10px 0; border-bottom:1px solid rgba(255,255,255,0.07);">
                    <span style="color:#64748b; font-size:13px; display:block; margin-bottom:4px;">Vị trí ứng tuyển</span>
                    <span style="color:#e2e8f0; font-size:15px; font-weight:600;">${jobId}</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding:10px 0; border-bottom:1px solid rgba(255,255,255,0.07);">
                    <span style="color:#64748b; font-size:13px; display:block; margin-bottom:4px;">Mã CV (CV ID)</span>
                    <code style="color:#38bdf8; font-size:13px; background:rgba(56,189,248,0.08); padding:4px 10px; border-radius:6px; border:1px solid rgba(56,189,248,0.2); display:inline-block; word-break:break-all;">${cvId}</code>
                  </td>
                </tr>
                <tr>
                  <td style="padding:10px 0;">
                    <span style="color:#64748b; font-size:13px; display:block; margin-bottom:4px;">Thời hạn hiệu lực</span>
                    <span style="color:#fbbf24; font-size:14px;">⏰ ${expireDate}</span>
                  </td>
                </tr>
              </table>

              <!-- Token Box -->
              <div style="background:rgba(56,189,248,0.05); border:1px solid rgba(56,189,248,0.25); border-radius:12px; padding:20px; margin-bottom:28px;">
                <p style="color:#94a3b8; font-size:13px; margin:0 0 10px 0; text-transform:uppercase; letter-spacing:0.05em; font-weight:600;">
                  🔑 Access Token (Bảo mật)
                </p>
                <code style="color:#38bdf8; font-size:14px; font-weight:600; word-break:break-all; display:block; background:rgba(0,0,0,0.3); padding:12px 16px; border-radius:8px; letter-spacing:0.05em;">
                  ${token}
                </code>
              </div>

              <!-- Download Button -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
                <tr>
                  <td align="center">
                    <a href="${downloadUrl}" 
                       style="display:inline-block; background:linear-gradient(135deg,#0284c7,#4338ca); color:#ffffff; text-decoration:none; font-size:15px; font-weight:600; padding:14px 36px; border-radius:10px; letter-spacing:0.02em;">
                      📥 Tải xuống &amp; Giải mã CV
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Warning -->
              <div style="background:rgba(251,191,36,0.06); border:1px solid rgba(251,191,36,0.2); border-radius:10px; padding:14px 18px;">
                <p style="color:#fbbf24; font-size:13px; margin:0; line-height:1.6;">
                  ⚠️ <strong>Lưu ý bảo mật:</strong> Không chia sẻ token này với bất kỳ ai. Link tải sẽ tự động hết hiệu lực sau 1 giờ. Mỗi token chỉ dùng được một lần (chống replay attack).
                </p>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:rgba(0,0,0,0.3); padding:20px 40px; border-top:1px solid rgba(255,255,255,0.06);">
              <p style="color:#475569; font-size:12px; margin:0; text-align:center; line-height:1.5;">
                Email này được gửi tự động bởi hệ thống <strong style="color:#64748b;">Secure Recruitment Submission</strong><br>
                FIT4012 - Nhập môn An toàn Bảo mật Thông tin
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;

    const mailOptions = {
        from: `"🔐 Secure CV System" <${process.env.EMAIL_USER}>`,
        to: to,
        subject: `[CV Mới] Ứng viên ${candidateId} ứng tuyển vị trí ${jobId}`,
        html: htmlBody,
        // Text fallback
        text: `
Xin chào Nhà tuyển dụng,

Ứng viên ${candidateId} vừa nộp CV ứng tuyển vị trí ${jobId} qua hệ thống bảo mật.

Thông tin tải xuống:
- CV ID: ${cvId}
- Access Token: ${token}
- Thời hạn: ${expireDate}

Truy cập link để tải CV (cần kết nối cùng mạng với server):
${downloadUrl}

Lưu ý: Link sẽ hết hiệu lực sau 1 giờ.

Hệ thống Secure Recruitment Submission - FIT4012
        `.trim()
    };

    const info = await transport.sendMail(mailOptions);
    return info;
}

module.exports = { sendTokenEmail };
