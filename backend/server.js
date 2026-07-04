const fs = require('fs');
const path = require('path');

// Tự động load biến môi trường từ file .env nếu có
const envPath = path.join(__dirname, '.env');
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

const express = require('express');
const cors = require('cors');
const multer = require('multer');
const cvController = require('./controllers/cv.controller');

const app = express();
const PORT = process.env.PORT || 3000;

// Cấu hình Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '../frontend'))); // Phục vụ file tĩnh (Frontend)

// Cấu hình Multer để lưu file tạm trong bộ nhớ (Buffer) trước khi mã hoá
const storage = multer.memoryStorage();
const upload = multer({ storage: storage });

// Khai báo các API Endpoints
// 1. API Upload CV (dành cho Ứng viên)
app.post('/api/upload', upload.single('cv_file'), cvController.uploadCV);

// 2. API Download CV (dành cho Nhà tuyển dụng)
app.get('/api/download/:cv_id', cvController.downloadCV);

// Khởi động Server
app.listen(PORT, () => {
    console.log(`=================================================`);
    console.log(`🚀 Secure CV System đang chạy tại http://localhost:${PORT}`);
    console.log(`📁 Chế độ mã hoá: AES-256-GCM`);
    console.log(`=================================================`);
});
