# Bàn giao bổ sung quản lý trang — V3.0.4

## Sử dụng
1. Vào Xoay & Sắp xếp, nạp PDF.
2. Nhập `1,2,5`, `3-5`, hoặc `1,3-5,8`, theo số trang hiện tại. Nhấn Xóa trang đã nhập, xác nhận.
3. Hoàn tác thao tác trang nếu cần. File gốc không bị ghi đè.
4. Nếu cần, tích Đánh số trang mới (1, 2, 3…) và Lưu file mới. Số mới ở giữa chân trang; không tẩy số đã in sẵn trong PDF. Mặc định không chèn số mới. Số thứ tự trong trình xem luôn liên tục.

## Kết quả kiểm thử
- `node tests/page-delete.test.cjs`: PASS 4 nhóm, gồm parser, xóa/undo, preview với DOM/PDF.js giả lập, xuất PDF bằng thư viện đóng gói ở Worker và main fallback.
- Đọc lại PDF xuất bằng PyMuPDF: thứ tự số 1–4, căn giữa chân trang khi xoay 0/90/180/270, không có chữ số mới khi tắt tùy chọn. Test PDF mẫu, không bao quát mọi tài liệu.
- `npm run test:stable`: PASS, Word XML test bị skip do thiếu jsdom.
- `node tests/worker.test.cjs`: PASS 11 kiểm tra; `node tests/navigation.test.cjs`: PASS 18.
- `npm run build`: PASS.
- Trình duyệt Chromium bị chính sách môi trường chặn HTTP localhost (`ERR_BLOCKED_BY_ADMINISTRATOR`), chưa kiểm chứng thao tác UI thật/khôi phục IndexedDB sau F5 trên website, cần nghiệm thu Vercel Preview.

## Phạm vi
Bốn file chức năng mới thay đổi: index.html, public/legacy/10-core.js, public/legacy/20-a.js, public/legacy/pdf-ops.worker.js. Bản đầy đủ lấy V3.0.4 gốc và áp dụng cả hotfix 5 file Ctrl+Shift+F8 trước khi bổ sung. Giữ nguyên version package 3.0.4; không đổi engine OCR/Smart Merge, tracking hoặc cài đặt Vercel. Bản vá 4 file dành cho repo đã áp dụng hotfix Ctrl+Shift+F8; nếu chưa áp dụng, dùng bản đầy đủ hoặc áp dụng hotfix 5 file trước.
