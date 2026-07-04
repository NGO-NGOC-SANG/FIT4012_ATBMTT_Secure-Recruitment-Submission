/**
 * FIT4012 - Nhập môn Bảo mật An toàn Thông tin
 * Đo hiệu năng mã hoá và giải mã (Benchmark) - AES-256-GCM
 */

const { performance } = require('perf_hooks');
const crypto = require('crypto');
const { encryptBuffer, decryptBuffer } = require('../backend/crypto/aes_gcm');

const SECRET_KEY = crypto.randomBytes(32);

function runBenchmark() {
    console.log('\n================================================================');
    console.log('📊 BẮT ĐẦU ĐO HIỆU NĂNG MÃ HÓA & GIẢI MÃ (BENCHMARK) - AES-256-GCM');
    console.log('================================================================');

    const sizes = [
        { label: '100 KB', bytes: 100 * 1024 },
        { label: '1 MB', bytes: 1 * 1024 * 1024 },
        { label: '5 MB', bytes: 5 * 1024 * 1024 }
    ];

    console.log('| Kích thước File | Thời gian Mã hóa (ms) | Thời gian Giải mã (ms) | Tốc độ xử lý |');
    console.log('| :--- | :--- | :--- | :--- |');

    sizes.forEach(item => {
        const dummyData = crypto.randomBytes(item.bytes);

        // 1. Đo thời gian mã hóa
        const startEncrypt = performance.now();
        const encrypted = encryptBuffer(dummyData, SECRET_KEY);
        const endEncrypt = performance.now();
        const encryptTime = (endEncrypt - startEncrypt).toFixed(2);

        // 2. Đo thời gian giải mã
        const startDecrypt = performance.now();
        const decrypted = decryptBuffer(encrypted.ciphertext, SECRET_KEY, encrypted.nonce, encrypted.authTag);
        const endDecrypt = performance.now();
        const decryptTime = (endDecrypt - startDecrypt).toFixed(2);

        const totalTimeSeconds = (parseFloat(encryptTime) + parseFloat(decryptTime)) / 1000;
        const speedMBps = ((item.bytes / (1024 * 1024)) / totalTimeSeconds).toFixed(2);

        console.log(`| ${item.label} | ${encryptTime} ms | ${decryptTime} ms | ~${speedMBps} MB/s |`);
    });
    console.log('================================================================\n');
}

runBenchmark();
