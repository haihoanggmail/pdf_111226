# Kiểm thử 2.8.1
- PASS: `node tests/tracking.test.mjs` — mock trình duyệt, dùng chung ID/phiên, opt-out, DNT/GPC, build config, API chuyển tới Apps Script giả lập, xác thực secret ở request, action allowlist, lọc metadata, xử lý 202/502.
- PASS: `node tests/offline-assets.test.cjs` và `node tests/sw.test.cjs`.
- PASS: kiểm tra cú pháp JS của các file thay đổi.
- PASS: `node tests/mailmerge/engine.test.mjs` (CSV/XLSX, PDF overlay tiếng Việt, gộp PDF/in hai mặt, AcroForm); SKIP phần DOCX XML do thiếu jsdom.
- Chưa kiểm thử build đầy đủ (thiếu dependency npm), trình duyệt thực tế và Google Sheet production (không có URL/secret thực tế). Mock không phải log thực tế.
