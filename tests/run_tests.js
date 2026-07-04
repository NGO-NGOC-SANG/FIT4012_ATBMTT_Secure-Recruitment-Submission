/**
 * FIT4012 - Nhập môn Bảo mật An toàn Thông tin
 * Kịch bản kiểm thử bảo mật tự động cho Đề tài 8: Secure CV System
 * 
 * Script này kiểm thử độc lập các tính năng bảo mật của hệ thống bằng cách gọi
 * trực tiếp các hàm xử lý trong cv.controller.js với mock Request và Response.
 */

// Thiết lập môi trường kiểm thử
process.env.SECRET_KEY = '9a1f4e92a83bd78e5d26f2178229dc1d58cf5f47285194c03b1236112cf40231';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const cvController = require('../backend/controllers/cv.controller');

const DB_PATH = path.join(__dirname, '../backend/database.json');
const UPLOADS_DIR = path.join(__dirname, '../backend/uploads');
const LOG_PATH = path.join(__dirname, '../backend/logs/audit.log');

// Hàm khởi tạo sạch thư mục uploads và database cho quá trình test
function setupTestEnvironment() {
    if (!fs.existsSync(UPLOADS_DIR)) {
        fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
    const logDir = path.dirname(LOG_PATH);
    if (!fs.existsSync(logDir)) {
        fs.mkdirSync(logDir, { recursive: true });
    }

    // Reset database
    fs.writeFileSync(DB_PATH, JSON.stringify({ cvs: [], logs: [] }, null, 2));
    
    // Clear old enc files in uploads
    const files = fs.readdirSync(UPLOADS_DIR);
    for (const file of files) {
        if (file.endsWith('.enc')) {
            fs.unlinkSync(path.join(UPLOADS_DIR, file));
        }
    }
}

// Tạo Mock Response Object
function createMockResponse() {
    const res = {
        statusCode: 200,
        headers: {},
        sentData: null,
        status: function(code) {
            this.statusCode = code;
            return this;
        },
        json: function(data) {
            this.sentData = data;
            return this;
        },
        setHeader: function(name, value) {
            this.headers[name] = value;
            return this;
        },
        send: function(data) {
            this.sentData = data;
            return this;
        }
    };
    return res;
}

// Chạy các Test Cases
async function runTests() {
    console.log('\n================================================================');
    console.log('🧪 BẮT ĐẦU CHẠY BỘ KIỂM THỬ BẢO MẬT TỰ ĐỘNG - FIT4012 ĐỀ TÀI 8');
    console.log('================================================================');
    
    setupTestEnvironment();
    
    let testCount = 0;
    let passedCount = 0;

    function logTestResult(name, isPassed, details = '') {
        testCount++;
        if (isPassed) {
            passedCount++;
            console.log(` ✅ TEST CASE ${testCount}: ${name} -> PASSED`);
        } else {
            console.log(` ❌ TEST CASE ${testCount}: ${name} -> FAILED`);
            if (details) console.log(`    > Chi tiết lỗi: ${details}`);
        }
    }

    // Dữ liệu CV thử nghiệm
    const mockFileContent = Buffer.from('Noi dung CV tuyen dung cua Nguyen Van A - Dev Node.js');
    const mockFileName = 'cv_nguyen_van_a.pdf';
    let activeCvId = '';
    let activeToken = '';

    // ==========================================
    // TEST CASE 1: Đăng ký & Tải lên CV Hợp lệ (Valid Flow)
    // ==========================================
    try {
        const req = {
            ip: '127.0.0.1',
            connection: { remoteAddress: '127.0.0.1' },
            file: {
                buffer: mockFileContent,
                originalname: mockFileName
            },
            body: {
                candidate_id: 'CAND-001',
                job_id: 'JOB-2026',
                allowed_ip: '127.0.0.1', // Chỉ cho IP localhost tải xuống
                nonce: 'nonce_upload_123',
                timestamp: Date.now().toString()
            }
        };
        const res = createMockResponse();

        cvController.uploadCV(req, res);

        assert.strictEqual(res.statusCode, 200, 'Upload phải thành công với status 200');
        assert.ok(res.sentData.cv_id, 'Phải trả về cv_id');
        assert.ok(res.sentData.access_token, 'Phải trả về access_token');
        
        // Kiểm tra file mã hóa đã được lưu trên đĩa cứng chưa
        const encFilePath = path.join(UPLOADS_DIR, `${res.sentData.cv_id}.enc`);
        assert.ok(fs.existsSync(encFilePath), 'Tệp mã hóa .enc phải tồn tại');
        
        activeCvId = res.sentData.cv_id;
        activeToken = res.sentData.access_token;

        logTestResult('Ứng viên hợp lệ tải lên & mã hóa CV thành công (Valid Upload)', true);
    } catch (err) {
        logTestResult('Ứng viên hợp lệ tải lên & mã hóa CV thành công (Valid Upload)', false, err.message);
    }

    // ==========================================
    // TEST CASE 2: Giải mã & Tải xuống CV Hợp lệ (Valid Download)
    // ==========================================
    try {
        const req = {
            ip: '127.0.0.1',
            connection: { remoteAddress: '127.0.0.1' },
            params: { cv_id: activeCvId },
            query: {
                token: activeToken,
                nonce: 'nonce_download_001',
                timestamp: Date.now().toString()
            }
        };
        const res = createMockResponse();

        cvController.downloadCV(req, res);

        assert.strictEqual(res.statusCode, 200, 'Tải xuống phải thành công với status 200');
        assert.ok(Buffer.isBuffer(res.sentData), 'Dữ liệu trả về phải là Buffer tệp tin gốc');
        assert.strictEqual(res.sentData.toString(), mockFileContent.toString(), 'Nội dung giải mã phải trùng khớp nội dung gốc');
        
        logTestResult('Nhà tuyển dụng hợp lệ tải & giải mã thành công (Valid Download)', true);
    } catch (err) {
        logTestResult('Nhà tuyển dụng hợp lệ tải & giải mã thành công (Valid Download)', false, err.message);
    }

    // ==========================================
    // TEST CASE 3: Tải xuống với Access Token Sai (Invalid Token)
    // ==========================================
    try {
        const req = {
            ip: '127.0.0.1',
            connection: { remoteAddress: '127.0.0.1' },
            params: { cv_id: activeCvId },
            query: {
                token: 'token_wrong_123',
                nonce: 'nonce_download_002',
                timestamp: Date.now().toString()
            }
        };
        const res = createMockResponse();

        cvController.downloadCV(req, res);

        assert.strictEqual(res.statusCode, 403, 'Phải chặn tải xuống với mã lỗi 403');
        assert.ok(res.sentData.error.includes('Token không hợp lệ'), 'Phải thông báo lỗi sai token');
        
        logTestResult('Từ chối truy cập khi dùng Token không hợp lệ (Invalid Token)', true);
    } catch (err) {
        logTestResult('Từ chối truy cập khi dùng Token không hợp lệ (Invalid Token)', false, err.message);
    }

    // ==========================================
    // TEST CASE 4: Tải xuống từ IP không hợp lệ (IP Verification Block)
    // ==========================================
    try {
        const req = {
            ip: '192.168.1.15', // IP lạ không khớp allowed_ip = 127.0.0.1
            connection: { remoteAddress: '192.168.1.15' },
            params: { cv_id: activeCvId },
            query: {
                token: activeToken,
                nonce: 'nonce_download_003',
                timestamp: Date.now().toString()
            }
        };
        const res = createMockResponse();

        cvController.downloadCV(req, res);

        assert.strictEqual(res.statusCode, 403, 'Phải chặn tải xuống từ IP lạ với mã lỗi 403');
        assert.ok(res.sentData.error.includes('IP không được phép'), 'Phải thông báo lỗi IP mismatch');
        
        logTestResult('Từ chối truy cập khi Nhà tuyển dụng truy cập từ IP lạ (Invalid IP)', true);
    } catch (err) {
        logTestResult('Từ chối truy cập khi Nhà tuyển dụng truy cập từ IP lạ (Invalid IP)', false, err.message);
    }

    // ==========================================
    // TEST CASE 5: Tấn công Replay (Replay Attack Prevention)
    // ==========================================
    try {
        const timestamp = Date.now().toString();
        const nonce = 'replay_nonce_attack_999';

        // Lần 1: Thành công
        const req1 = {
            ip: '127.0.0.1',
            connection: { remoteAddress: '127.0.0.1' },
            params: { cv_id: activeCvId },
            query: { token: activeToken, nonce, timestamp }
        };
        const res1 = createMockResponse();
        cvController.downloadCV(req1, res1);
        assert.strictEqual(res1.statusCode, 200, 'Lần tải thứ nhất với nonce mới phải thành công');

        // Lần 2: Gửi lại đúng request đó (Tấn công replay)
        const req2 = {
            ip: '127.0.0.1',
            connection: { remoteAddress: '127.0.0.1' },
            params: { cv_id: activeCvId },
            query: { token: activeToken, nonce, timestamp }
        };
        const res2 = createMockResponse();
        cvController.downloadCV(req2, res2);

        assert.strictEqual(res2.statusCode, 400, 'Phải chặn đứng request gửi lại với status 400');
        assert.ok(res2.sentData.error.includes('Replay Attack') || res2.sentData.error.includes('tải lại'), 'Phải cảnh báo tấn công Replay');

        logTestResult('Chặn đứng tấn công Replay thành công (Replay Attack Blocked)', true);
    } catch (err) {
        logTestResult('Chặn đứng tấn công Replay thành công (Replay Attack Blocked)', false, err.message);
    }

    // ==========================================
    // TEST CASE 6: Tải xuống CV đã hết hạn (Expiration Check)
    // ==========================================
    try {
        // Mock chỉnh sửa thời gian hết hạn trong DB về quá khứ
        const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
        const cv = db.cvs.find(c => c.cv_id === activeCvId);
        cv.expire_time = new Date(Date.now() - 3600 * 1000).toISOString(); // Đặt hết hạn vào 1 tiếng trước
        fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));

        const req = {
            ip: '127.0.0.1',
            connection: { remoteAddress: '127.0.0.1' },
            params: { cv_id: activeCvId },
            query: {
                token: activeToken,
                nonce: 'nonce_download_005',
                timestamp: Date.now().toString()
            }
        };
        const res = createMockResponse();

        cvController.downloadCV(req, res);

        assert.strictEqual(res.statusCode, 403, 'Phải chặn tải xuống khi hết hạn với mã lỗi 403');
        assert.ok(res.sentData.error.includes('hết hạn'), 'Phải thông báo hết hạn tải');

        logTestResult('Từ chối truy cập khi liên kết tải đã hết hạn (Expired CV Blocked)', true);
    } catch (err) {
        logTestResult('Từ chối truy cập khi liên kết tải đã hết hạn (Expired CV Blocked)', false, err.message);
    }

    // ==========================================
    // TEST CASE 7: Phát hiện file bị chỉnh sửa trái phép (Integrity check / Tampering)
    // ==========================================
    try {
        // Tạo một CV mới để test tampering độc lập
        const uploadReq = {
            ip: '127.0.0.1',
            connection: { remoteAddress: '127.0.0.1' },
            file: { buffer: mockFileContent, originalname: 'tamper_test.pdf' },
            body: {
                candidate_id: 'CAND-002',
                job_id: 'JOB-2026',
                allowed_ip: '127.0.0.1',
                nonce: 'nonce_upload_tamper',
                timestamp: Date.now().toString()
            }
        };
        const uploadRes = createMockResponse();
        cvController.uploadCV(uploadReq, uploadRes);
        
        const tamperCvId = uploadRes.sentData.cv_id;
        const tamperToken = uploadRes.sentData.access_token;
        const tamperFilePath = path.join(UPLOADS_DIR, `${tamperCvId}.enc`);
        
        // Đọc tệp mã hóa và chỉnh sửa trái phép (sửa đổi 1 byte dữ liệu)
        const encryptedData = fs.readFileSync(tamperFilePath);
        encryptedData[0] = encryptedData[0] === 0 ? 1 : 0; // Đảo bit đầu tiên
        fs.writeFileSync(tamperFilePath, encryptedData);

        // Thử tải xuống CV bị sửa đổi
        const req = {
            ip: '127.0.0.1',
            connection: { remoteAddress: '127.0.0.1' },
            params: { cv_id: tamperCvId },
            query: {
                token: tamperToken,
                nonce: 'nonce_download_tamper',
                timestamp: Date.now().toString()
            }
        };
        const res = createMockResponse();

        cvController.downloadCV(req, res);

        assert.strictEqual(res.statusCode, 403, 'Phải chặn giải mã file bị can thiệp với mã lỗi 403');
        assert.ok(res.sentData.error.includes('bị sửa đổi'), 'Phải phát hiện và báo lỗi file bị sửa đổi');

        logTestResult('Phát hiện và từ chối giải mã CV bị sửa đổi (Integrity Check / Tamper Detection)', true);
    } catch (err) {
        logTestResult('Phát hiện và từ chối giải mã CV bị sửa đổi (Integrity Check / Tamper Detection)', false, err.message);
    }

    console.log('================================================================');
    console.log(`📊 TỔNG KẾT: Đã hoàn thành ${passedCount}/${testCount} bài kiểm thử.`);
    if (passedCount === testCount) {
        console.log(' 🎉 KẾT QUẢ: TẤT CẢ CÁC BÀI KIỂM THỬ BẢO MẬT ĐỀU ĐẠT CHUẨN (PASSED)!');
    } else {
        console.log(' ⚠️ KẾT QUẢ: CÓ BÀI KIỂM THỬ THẤT BẠI. CẦN KIỂM TRA LẠI CODE.');
    }
    console.log('================================================================\n');
}

runTests().catch(console.error);
