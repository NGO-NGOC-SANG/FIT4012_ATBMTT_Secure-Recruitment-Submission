const crypto = require('crypto');

// Sử dụng thuật toán AES-256-GCM
const ALGORITHM = 'aes-256-gcm';

/**
 * Mã hoá buffer (nội dung file) bằng AES-GCM
 * @param {Buffer} buffer - Dữ liệu cần mã hoá
 * @param {Buffer|String} secretKey - Khoá bí mật (dài 32 bytes cho AES-256)
 * @returns {Object} - Trả về object chứa dữ liệu đã mã hoá (ciphertext), nonce và authTag
 */
function encryptBuffer(buffer, secretKey) {
    // Tạo Nonce (IV) ngẫu nhiên dài 12 bytes (chuẩn cho GCM)
    const nonce = crypto.randomBytes(12);

    // Đảm bảo secretKey là một Buffer có độ dài 32 bytes (256 bits)
    const key = Buffer.isBuffer(secretKey) ? secretKey : Buffer.from(secretKey, 'hex');

    if (key.length !== 32) {
        throw new Error('Key must be 32 bytes (256 bits) for AES-256-GCM');
    }

    // Khởi tạo cipher
    const cipher = crypto.createCipheriv(ALGORITHM, key, nonce);

    // Mã hoá dữ liệu
    const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);

    // Lấy Authentication Tag (16 bytes) để đảm bảo tính toàn vẹn
    const authTag = cipher.getAuthTag();

    return {
        ciphertext: encrypted,
        nonce: nonce.toString('hex'), // Lưu dạng chuỗi Hex để dễ gửi/lưu trữ
        authTag: authTag.toString('hex')
    };
}

/**
 * Giải mã và xác thực tính toàn vẹn của buffer
 * @param {Buffer} encryptedBuffer - Dữ liệu đã bị mã hoá
 * @param {Buffer|String} secretKey - Khoá bí mật
 * @param {String} nonceHex - Nonce (chuỗi Hex)
 * @param {String} authTagHex - Auth Tag (chuỗi Hex)
 * @returns {Buffer} - Dữ liệu đã được giải mã (gốc)
 */
function decryptBuffer(encryptedBuffer, secretKey, nonceHex, authTagHex) {
    const key = Buffer.isBuffer(secretKey) ? secretKey : Buffer.from(secretKey, 'hex');
    const nonce = Buffer.from(nonceHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');

    // Khởi tạo decipher
    const decipher = crypto.createDecipheriv(ALGORITHM, key, nonce);
    
    // Gắn Auth Tag vào để kiểm tra tính toàn vẹn (nếu authTag sai hoặc dữ liệu bị sửa, hàm final() sẽ throw Error)
    decipher.setAuthTag(authTag);

    // Giải mã
    const decrypted = Buffer.concat([decipher.update(encryptedBuffer), decipher.final()]);

    return decrypted;
}

module.exports = {
    encryptBuffer,
    decryptBuffer
};
