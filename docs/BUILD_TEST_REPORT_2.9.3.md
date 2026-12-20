# Báo cáo kiểm thử 2.9.3 Unified

## Phạm vi
Nền V2.9.2 Stable + toàn bộ 9 file bản vá log tên file + chọn lọc tính năng của bản kỹ sư trưởng 2.8.0 Mail Merge. Không thay thế các engine PDF/OCR. Đối chiếu 67 file thuộc public/legacy, public/vendor, src/features, src/styles: chỉ public/legacy/03-tracking.js (thêm loại file) và 10-core.js (bản vá tên file) khác nội dung V2.9.2.

## Kiểm thử thực hiện
Môi trường Node 22.16.0. Không cài dependency npm. Dùng chính thư viện vendored.
- `npm run test:stable`: PASS (PDF.js/worker/WASM, cache, static build sạch, thiếu CSS bị chặn, tracking bật/tắt, Mail Merge PDF, API Apps Script mock).
- `tests/mailmerge/engine.test.mjs`: PASS engine CSV/XLSX, PDF overlay tiếng Việt, PDF gộp/duplex, AcroForm flatten, 20 nhóm kiểm thử Unified mới. Kiểm thử XML Node SKIP do thiếu jsdom.
- 20 kiểm thử Unified gồm định dạng số/tiền/phần trăm/ngày giờ/leading zero, workbook thật, dữ liệu XLSX-compatible mang đuôi XLSM (chưa kiểm thử workbook có macro thật), TSV, CSV dấu phân cách/ngoặc kép, tên cột trùng/rỗng và xung đột hậu tố, mapping không dấu/không tự ghép mơ hồ, chọn phạm vi, PDF Form giữ chỉnh sửa tiếng Việt, checkbox/radio/dropdown, giá trị không hợp lệ, làm phẳng.
- Chromium native DOM engine in-memory: PASS DOCX split token, MERGEFIELD đơn, header, XML escaping, PDF giản lược. Không phải test UI qua HTTP.
- 8 nhóm kiểm thử hồi quy chạy riêng: table-cells, styles-cols, photo-prep, ocr-metrics, pdfjs-vendor, unsaved-warning, sign-mode, sw: PASS.
- `node scripts/check-release.mjs`: PASS.
- `VERCEL=1 npm run build`: PASS; 122 file bắt buộc, PDF.js 6.2.108, 100 file dist, 8 import CSS + legacy.css.

## Quyết định kỹ thuật
- Không áp dụng fuzzy auto-mapping của kỹ sư trưởng vì có thể chọn nhầm trường; chỉ gợi ý cho người dùng. Cột thiếu/trùng được đặt tên lại, thông báo.
- Không bỏ qua lỗi dropdown/checkbox: bản ghi lỗi phải được sửa rồi xuất lại. Không ghép form chỉnh sửa vào PDF gộp; luôn flatten khi gộp. Không sao chép engine batch-export cũ để tránh xung đột với worker, resume và log của V2.9.2.
- Giữ log tên file của công cụ PDF chính, tối đa 200 ký tự và chống formula injection; Mail Merge chỉ ghi metadata, không ghi tên/nội dung file. Giữ cấu trúc Google Sheets và biến môi trường.

## Giới hạn chưa xác minh
- UI HTTP end-to-end: Chromium từ chối localhost (ERR_BLOCKED_BY_ADMINISTRATOR). Chưa xác nhận worker end-to-end sau khi chuyển tùy chọn form, mobile hoặc hiệu năng 1.000 tài liệu.
- Google Sheets production, Vercel Node 24 và build Vite dự phòng chưa kiểm thử; API chỉ giả lập.
- Chưa chạy đầy đủ toàn bộ regression suite phụ thuộc npm. Word sang PDF vẫn giản lược; không có engine Word layout đầy đủ. XLSM đọc dữ liệu, không chạy macro. Không đóng gói toàn bộ OCR offline nặng.
