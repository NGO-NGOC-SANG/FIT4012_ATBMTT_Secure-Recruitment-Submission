const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');
const { encryptBuffer, decryptBuffer } = require('../crypto/aes_gcm');
const { sendTokenEmail } = require('../services/email.service');

const DB_PATH = path.join(__dirname, '../database.json');
const UPLOADS_DIR = path.join(__dirname, '../uploads');
const LOG_PATH = path.join(__dirname, '../logs/audit.log');

// Hàm đọc database
function readDB() {
    const data = fs.readFileSync(DB_PATH, 'utf8');
    return JSON.parse(data);
}

// Hàm ghi database
function writeDB(data) {
    fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}

// Hàm ghi log
function writeLog(action, ip, details, status) {
    const timestamp = new Date().toISOString();
    const logEntry = `[${timestamp}] [${ip}] [${action}] [${status}] - ${details}\n`;
    fs.appendFileSync(LOG_PATH, logEntry);
}

// Map chứa nonce đã dùng: nonce -> thời gian hết hạn (timestamp + 5 phút)
const usedNonces = new Map();

function validateReplay(nonce, timestampStr) {
    if (!nonce || !timestampStr) {
        throw new Error('MISSING_REPLAY_HEADERS');
    }
    const timestamp = parseInt(timestampStr, 10);
    if (isNaN(timestamp)) {
        throw new Error('INVALID_TIMESTAMP');
    }
    
    const now = Date.now();
    const WINDOW_MS = 5 * 60 * 1000; // 5 phút
    
    // 1. Kiểm tra timestamp có nằm trong cửa sổ thời gian cho phép
    if (Math.abs(now - timestamp) > WINDOW_MS) {
        throw new Error('TIMESTAMP_OUT_OF_WINDOW');
    }
    
    // Dọn dẹp các nonce đã hết hạn
    for (const [key, expireAt] of usedNonces.entries()) {
        if (now > expireAt) {
            usedNonces.delete(key);
        }
    }
    
    // 2. Kiểm tra xem nonce đã được sử dụng chưa
    if (usedNonces.has(nonce)) {
        throw new Error('NONCE_ALREADY_USED');
    }
    
    // Lưu nonce mới với thời gian hết hạn là timestamp + WINDOW_MS
    usedNonces.set(nonce, timestamp + WINDOW_MS);
    return true;
}


// Đảm bảo load biến môi trường nếu chạy độc lập (ví dụ khi chạy test)
if (!process.env.SECRET_KEY) {
    const envPath = path.join(__dirname, '../.env');
    if (fs.existsSync(envPath)) {
        const envConfig = fs.readFileSync(envPath, 'utf8');
        envConfig.split(/\r?\n/).forEach(line => {
            const trimmedLine = line.trim();
            if (trimmedLine && !trimmedLine.startsWith('#')) {
                const parts = trimmedLine.split('=');
                if (parts.length >= 2) {
                    const key = parts[0].trim();
                    let value = parts.slice(1).join('=').trim();
                    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
                        value = value.substring(1, value.length - 1);
                    }
                    process.env[key] = value;
                }
            }
        });
    }
}

if (!process.env.SECRET_KEY) {
    console.error("FATAL ERROR: SECRET_KEY is not defined in the environment or .env file!");
    process.exit(1);
}

const SECRET_KEY = Buffer.from(process.env.SECRET_KEY, 'hex');
if (SECRET_KEY.length !== 32) {
    console.error("FATAL ERROR: SECRET_KEY must be exactly 32 bytes (64 hex characters)!");
    process.exit(1);
}

const cvController = {
    // API: Tải lên CV (Upload)
    uploadCV: async (req, res) => {
        const clientIp = req.ip || req.connection.remoteAddress;

        try {
            // 0. CHỐNG REPLAY ATTACK UPLOAD
            const uploadNonce = req.body.nonce || req.headers['x-nonce'];
            const uploadTimestamp = req.body.timestamp || req.headers['x-timestamp'];

            try {
                validateReplay(uploadNonce, uploadTimestamp);
            } catch (replayError) {
                let errorMsg = 'Lỗi bảo mật upload CV.';
                let logDetails = `Upload replay check failed: ${replayError.message}`;
                if (replayError.message === 'MISSING_REPLAY_HEADERS') {
                    errorMsg = 'Truy cập bị từ chối: Thiếu tham số chống replay (nonce/timestamp).';
                } else if (replayError.message === 'INVALID_TIMESTAMP') {
                    errorMsg = 'Truy cập bị từ chối: Định dạng timestamp không hợp lệ.';
                } else if (replayError.message === 'TIMESTAMP_OUT_OF_WINDOW') {
                    errorMsg = 'Truy cập bị từ chối: Request upload đã quá hạn hoặc lệch giờ quá 5 phút.';
                } else if (replayError.message === 'NONCE_ALREADY_USED') {
                    errorMsg = 'Truy cập bị từ chối: Phát hiện upload trùng lặp (Replay Attack).';
                }
                writeLog('REPLAY_ATTEMPT', clientIp, logDetails, 'BLOCKED');
                return res.status(400).json({ error: errorMsg });
            }

            if (!req.file) {
                return res.status(400).json({ error: 'Vui lòng chọn file CV' });
            }

            const { candidate_id, job_id, allowed_ip, employer_email } = req.body;
            if (!candidate_id || !job_id || !allowed_ip) {
                return res.status(400).json({ error: 'Thiếu candidate_id, job_id hoặc allowed_ip' });
            }

            const fileBuffer = req.file.buffer;
            const originalName = req.file.originalname;
            const cv_id = uuidv4();
            const token = crypto.randomBytes(16).toString('hex'); // Token phiên
            
            // Tính toán thời gian hết hạn (ví dụ: 1 giờ sau)
            const upload_time = new Date().toISOString();
            const expireTimeObj = new Date();
            expireTimeObj.setHours(expireTimeObj.getHours() + 1);
            const expire_time = expireTimeObj.toISOString();

            // Mã hoá file
            const encryptedData = encryptBuffer(fileBuffer, SECRET_KEY);

            // Lưu file mã hoá (Ciphertext)
            const encryptedFilePath = path.join(UPLOADS_DIR, `${cv_id}.enc`);
            fs.writeFileSync(encryptedFilePath, encryptedData.ciphertext);

            // Lưu Metadata vào database
            const db = readDB();
            const metadata = {
                cv_id,
                candidate_id,
                job_id,
                original_name: originalName,
                upload_time,
                expire_time,
                nonce: encryptedData.nonce,
                authTag: encryptedData.authTag,
                access_token: token, // Mã xác thực tạm thời cho nhà tuyển dụng
                allowed_ip: allowed_ip.trim()
            };
            db.cvs.push(metadata);
            writeDB(db);

            // Ghi log
            writeLog('UPLOAD_CV', clientIp, `Candidate: ${candidate_id}, CV: ${cv_id}`, 'SUCCESS');

            // Gửi email thông báo token cho nhà tuyển dụng (bất đồng bộ, không chặn response)
            const emailStatus = { sent: false, error: null };
            if (employer_email) {
                try {
                    await sendTokenEmail(
                        employer_email,
                        candidate_id,
                        job_id,
                        cv_id,
                        token,
                        expire_time
                    );
                    emailStatus.sent = true;
                    writeLog('EMAIL_SENT', clientIp, `Token email sent to: ${employer_email} for CV: ${cv_id}`, 'SUCCESS');
                } catch (emailError) {
                    emailStatus.error = emailError.message;
                    writeLog('EMAIL_SENT', clientIp, `Failed to send email to: ${employer_email}. Error: ${emailError.message}`, 'FAILED');
                    console.warn('⚠️  Gửi email thất bại (upload vẫn thành công):', emailError.message);
                }
            }

            // Trả về kết quả cho ứng viên (cung cấp token để đưa cho nhà tuyển dụng)
            res.status(200).json({
                message: 'Upload và mã hoá CV thành công!',
                cv_id: cv_id,
                access_token: token,
                expire_time: expire_time,
                email_sent: emailStatus.sent,
                email_error: emailStatus.error || undefined
            });

        } catch (error) {
            console.error(error);
            writeLog('UPLOAD_CV', clientIp, `Error: ${error.message}`, 'FAILED');
            res.status(500).json({ error: 'Lỗi hệ thống khi xử lý CV' });
        }
    },

    // API: Tải xuống CV (Download) dành cho nhà tuyển dụng
    downloadCV: (req, res) => {
        const clientIp = req.ip || req.connection.remoteAddress;
        
        try {
            const { cv_id } = req.params;
            const { token, nonce, timestamp } = req.query; // Nhận token, nonce, timestamp từ query string

            // 0. CHỐNG REPLAY ATTACK DOWNLOAD
            try {
                validateReplay(nonce, timestamp);
            } catch (replayError) {
                let errorMsg = 'Truy cập bị từ chối: Lỗi bảo mật request tải CV.';
                let logDetails = `Download replay check failed: ${replayError.message}`;
                if (replayError.message === 'MISSING_REPLAY_HEADERS') {
                    errorMsg = 'Truy cập bị từ chối: Thiếu tham số chống replay (nonce/timestamp).';
                } else if (replayError.message === 'INVALID_TIMESTAMP') {
                    errorMsg = 'Truy cập bị từ chối: Định dạng timestamp không hợp lệ.';
                } else if (replayError.message === 'TIMESTAMP_OUT_OF_WINDOW') {
                    errorMsg = 'Truy cập bị từ chối: Yêu cầu bị hết hạn hoặc lệch thời gian hệ thống quá 5 phút.';
                    logDetails = `Replay check failed: Timestamp out of window. Req: ${timestamp}, Server: ${Date.now()}`;
                } else if (replayError.message === 'NONCE_ALREADY_USED') {
                    errorMsg = 'Truy cập bị từ chối: Phát hiện yêu cầu tải lại (Replay Attack).';
                    logDetails = `Replay attack detected: Nonce ${nonce} already used`;
                }
                
                writeLog('REPLAY_ATTEMPT', clientIp, logDetails, 'BLOCKED');
                return res.status(400).json({ error: errorMsg });
            }

            if (!token) {
                writeLog('DOWNLOAD_CV', clientIp, `Missing token for CV: ${cv_id}`, 'DENIED');
                return res.status(401).json({ error: 'Truy cập bị từ chối: Thiếu access token.' });
            }

            const db = readDB();
            const cvData = db.cvs.find(cv => cv.cv_id === cv_id);

            if (!cvData) {
                writeLog('DOWNLOAD_CV', clientIp, `CV not found: ${cv_id}`, 'NOT_FOUND');
                return res.status(404).json({ error: 'Không tìm thấy CV.' });
            }

            // 1. KIỂM TRA IP HỢP LỆ (IP Verification)
            if (cvData.allowed_ip && cvData.allowed_ip !== '*' && cvData.allowed_ip !== '0.0.0.0') {
                const normalizeIp = (ip) => {
                    if (ip === '::1' || ip === '::ffff:127.0.0.1') return '127.0.0.1';
                    return ip;
                };
                
                const normalizedClientIp = normalizeIp(clientIp);
                const normalizedAllowedIp = normalizeIp(cvData.allowed_ip);
                
                if (normalizedClientIp !== normalizedAllowedIp) {
                    writeLog('IP_MISMATCH', clientIp, `IP mismatch for CV: ${cv_id}. Client: ${normalizedClientIp}, Allowed: ${normalizedAllowedIp}`, 'DENIED');
                    return res.status(403).json({ error: 'Truy cập bị từ chối: IP không được phép tải CV này.' });
                }
            }

            // 2. KIỂM TRA TOKEN BẢO MẬT
            if (cvData.access_token !== token) {
                writeLog('DOWNLOAD_CV', clientIp, `Invalid token for CV: ${cv_id}`, 'DENIED');
                return res.status(403).json({ error: 'Truy cập bị từ chối: Token không hợp lệ.' });
            }

            // 3. KIỂM TRA THỜI GIAN HẾT HẠN
            const currentTime = new Date();
            const expireTime = new Date(cvData.expire_time);
            if (currentTime > expireTime) {
                writeLog('DOWNLOAD_CV', clientIp, `CV Expired: ${cv_id}`, 'EXPIRED');
                return res.status(403).json({ error: 'Truy cập bị từ chối: Link tải CV đã hết hạn.' });
            }

            // 3. ĐỌC FILE MÃ HOÁ VÀ GIẢI MÃ
            const encryptedFilePath = path.join(UPLOADS_DIR, `${cv_id}.enc`);
            if (!fs.existsSync(encryptedFilePath)) {
                return res.status(404).json({ error: 'File vật lý không tồn tại trên server.' });
            }
            const encryptedBuffer = fs.readFileSync(encryptedFilePath);

            try {
                // Giải mã. Hàm decryptBuffer sẽ tự động kiểm tra tính toàn vẹn thông qua authTag.
                const decryptedBuffer = decryptBuffer(
                    encryptedBuffer, 
                    SECRET_KEY, 
                    cvData.nonce, 
                    cvData.authTag
                );

                // Ghi log thành công
                writeLog('DOWNLOAD_CV', clientIp, `Employer downloaded CV: ${cv_id}`, 'SUCCESS');

                // Trả file về cho trình duyệt
                res.setHeader('Content-Disposition', `attachment; filename="${cvData.original_name}"`);
                res.setHeader('Content-Type', 'application/octet-stream');
                res.send(decryptedBuffer);

            } catch (decryptionError) {
                // NẾU FILE BỊ SỬA TRÁI PHÉP (Tính toàn vẹn bị vi phạm), AES-GCM SẼ QUĂNG LỖI TẠI ĐÂY
                console.error("Lỗi giải mã/toàn vẹn:", decryptionError.message);
                writeLog('DOWNLOAD_CV', clientIp, `Integrity Check Failed for CV: ${cv_id}`, 'TAMPERED');
                return res.status(403).json({ error: 'BẢO MẬT: Phát hiện file CV đã bị sửa đổi trái phép. Từ chối giải mã!' });
            }

        } catch (error) {
            console.error(error);
            writeLog('DOWNLOAD_CV', clientIp, `System Error: ${error.message}`, 'FAILED');
            res.status(500).json({ error: 'Lỗi hệ thống khi tải CV' });
        }
    }
};

module.exports = cvController;
