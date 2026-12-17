# HACHIHI PDF Tool 3.0.6 — Smart OCR & Unified Workspace

## Phạm vi bàn giao
Nền: HACHIHI_PDF_Tool_v3.0.5_Final_Full_Source.zip. JavaScript thuần, Tesseract.js đã đóng gói, PDF.js 6.2.108, PDF-lib, Canvas, MediaDevices, Clipboard API. Không thêm dependency/runtime server, không sửa API tracking/Apps Script hoặc engine Smart Merge. Không upload tài liệu OCR. Camera policy `camera=(self)` tại Vercel và `_headers` (OCR nằm trong cùng document chính; không giới hạn riêng route, microphone/geolocation/payment vẫn tắt). Camera cần HTTPS/quyền thực tế. Không lưu ảnh/OCR vào IndexedDB mặc định. Cấu hình tự lưu Smart Merge giữ nguyên.

## Tính năng đã viết
- OCR chung bốn nguồn: PDF, ảnh JPG/PNG/WebP/BMP, camera, clipboard; drag/drop, tự nhận diện một ảnh; hàng đợi tối đa 100 mục; 50 MiB/file, 100 MiB/phiên. PDF >25 trang hỏi xác nhận. Ảnh >40 MP bị từ chối sau decode; không bảo đảm chặn mọi ảnh nén bất thường trước khi decoder cấp phát. Canvas giới hạn mục tiêu 4/8 MP và cạnh 4096 (PDF render làm tròn lên từng pixel).
- PDF có bất kỳ lớp chữ không trống sẽ trích chữ trực tiếp; có thể ép OCR để đọc lại nhưng không chèn lớp trùng. Với PDF hỗn hợp chữ và ảnh trong cùng trang, mặc định có thể bỏ sót phần ảnh: dùng ép OCR/khung vùng để lấy TXT. PDF searchable giữ các trang gốc, chèn lớp OCR cho trang không có chữ đã được xử lý toàn trang; xác nhận nếu còn trang chưa OCR. Khi PDF đã có chữ, không thay lớp cũ. Ảnh xuất PDF mới theo tỷ lệ gốc tại độ phân giải xử lý; không khẳng định giữ nguyên toàn bộ pixel ảnh gốc. Chỉ lớp OCR gốc được chèn vào PDF; chỉnh sửa textarea áp dụng cho TXT/clipboard. Crop và xoay PDF thủ công chỉ phục vụ nhận diện chữ; đưa về toàn trang trước khi xuất lớp chữ. OCR PDF nâng cao cũ vẫn truy cập được trong phần nâng cao.
- Lớp chữ HTML theo bbox, chọn/copy và zoom 50–200%, viền đánh dấu từ confidence thấp; textarea fallback. Xoay ảnh, khoanh vùng, tăng tương phản thủ công. Khoanh vùng thay kết quả của mục hiện tại (không hợp nhất kết quả vùng cũ). Không đảm bảo thứ tự đọc nhiều cột hoặc bbox trên mọi tài liệu.
- Camera trước/sau bằng facingMode, hỗ trợ fallback file capture, chụp/chụp thêm, torch nếu thiết bị hỗ trợ. Dừng track khi rời công cụ/ẩn tab/đóng camera, dừng stream trả về muộn. Không ghi audio/video. Chưa tích hợp auto capture, tự tìm góc/nắn phối cảnh trực tiếp trong workspace mới; thuật toán PhotoPrep và dựng bảng cũ giữ nguyên.
- Gate ngăn chạy đồng thời luồng OCR mới, PDF tools, Word/Excel và warm offline; worker epoch chống init trả về muộn cho OCR cũ. Hủy/race, giải phóng PDF loading task/canvas/object URL, idle worker. Khi createWorker đang tải và bị hủy, worker đến muộn được terminate; không đảm bảo mạng/WASM hủy tức thời. Chưa đo RAM thật và chưa refactor một worker dùng chung hoàn toàn.
- 5 nhóm menu, giữ 24 mục cũ; dropdown vẫn ở DOM, ẩn khi sidebar hoạt động; cập nhật Help Center và điều khoản ngắn. Không thêm lại trang chính sách riêng; bỏ khối chẩn đoán GitHub khỏi Giới thiệu, giữ liên kết Điều khoản. Light/Dark, phím Ctrl+Shift+F8 cũ, hướng dẫn theo ngữ cảnh. Các mục Help Center được giữ anchor cũ; nội dung OCR được cập nhật, chưa tái cấu trúc toàn bộ mục lục theo 5 nhóm.

## Kiểm thử đã thực hiện trong môi trường hiện tại
- Node v22.16.0 (dự án khai báo Node 24.x; cần CI/Preview đúng bản). Quét `node --check`: 123/123 file JS/CJS/MJS first-party, gồm scripts/tests; không quét thư viện vendor. Một lỗi cú pháp khi bổ sung finally đã được sửa trước đóng gói.
- `npm run build`: PASS; 134 file bắt buộc, PDF.js guard 6.2.108; 111 file dist, 9 CSS imports.
- `npm run test:stable`: PASS, gồm clean static build, guard vendor, Mail Merge unified 22 PASS, tracking mock, quality và OCR workspace test. Word XML jsdom: SKIP do thiếu jsdom.
- `npm run check:release`: PASS source check; KHÔNG phải full offline check `--dist`.
- Test rời: navigation 18/18, OCR fallback 11 checks, OCR rebuild unit, photo-prep, OCR review, OCR metrics, SW, offline-assets, PDF.js vendor 13/13 và OCR workspace logic: PASS.
- Chromium DOM: tải actual PNG, nhận kết quả OCR giả lập tiếng Việt 001, 3 bbox, zoom, xuất PDF bằng PDF-lib/fontkit thật, đọc lại PDF bằng PDF.js/worker giả lập cùng luồng, text đúng (có khoảng trắng phân cách từ). PDF mẫu có lớp chữ được trích trực tiếp, không gọi nhận diện. Giả lập camera trả stream sau khi rời module: stop track; mobile 390px không tràn ngang trong DOM kiểm thử; không pageerror trong harness. Đây không phải E2E toàn website và không phải kết quả độ chính xác Tesseract thực tế.
- `npm test`: BLOCKED do môi trường thiếu package npm pdf-lib (dừng từ pdf-suite.test.mjs). Node dependencies không được cài. Chromium điều hướng HTTPS thử nghiệm trả ERR_BLOCKED_BY_ADMINISTRATOR. Không xác minh IndexedDB F5, phím tắt thật, camera thiết bị, Google Sheets production, tải CDN Tesseract/worker/lang, offline đầy đủ hay benchmark OCR 30 ảnh/10 PDF.

## Những phần chưa triển khai/kiểm chứng so với đề xuất đầy đủ V3.0.6
- DOCX text OCR, xuất Excel bảng từ ảnh, chuyển tài liệu giữa công cụ, tự tìm 4 góc, auto capture, khử bóng/nắn phối cảnh trực tiếp trong OCR mới, lưu phiên OCR tùy chọn, bộ tài nguyên offline hoàn chỉnh, benchmark CER/WER/RAM chưa thực hiện. Word/Excel converter cũ vẫn dùng được; không cam kết Word sang PDF chuẩn tuyệt đối.
- Không có bằng chứng để bảo đảm không lỗi trên mọi trình duyệt. Bản này là ứng viên nghiệm thu, chưa phải production verified.

## Nghiệm thu bắt buộc trước production
1. Vercel Preview với Node 24.x, build `npm run build`, output dist, install command giữ như source. Kiểm tra response Permissions-Policy, HTTPS, camera grant/deny, camera thật Android/iPhone/Windows, chụp và stop track.
2. Thử ảnh thật tiếng Việt, PDF chữ/scan/hỗn hợp, crop/rotate, overlay, đọc PDF export, không lớp chữ đôi, tải Tesseract CDN lần đầu và retry khi mạng lỗi. Đo tốc độ/RAM 20 ảnh và 25 trang; kiểm tra chất lượng số liệu.
3. Kiểm tra kéo thả toàn app, theme/zoom, 5 nhóm đủ công cụ, navigation fallback, phím tắt, cache update; Smart Merge F5/Undo/xuất; PDF editor, nén, bảo mật, OCR Word/Excel. Chạy bộ npm test trong CI có dependencies, OCR E2E và regression bằng tài liệu thực tế. Kiểm tra log không gửi ảnh/text/tên OCR.
4. Giữ tag V3.0.5 để rollback. Chỉ phát hành khi các ca P0 đạt. Không đổi Apps Script hoặc environment vars hiện có.

## Đối chiếu source
- Giữ nguyên 217 file; sửa 17 file; thêm 4 file; xóa 0 file.
- Sửa: `CHANGELOG.md`, `index.html`, `package-lock.json`, `package.json`, `public/_headers`, `public/huong-dan-hachihi-pdf-tool.html`, `public/legacy/30-b.js`, `public/legacy/40-c.js`, `public/legacy/50-d.js`, `public/legacy/55-ocr-rebuild.js`, `public/legacy/navigation.js`, `public/sw.js`, `public/terms.html`, `source-manifest.json`, `src/main.js`, `tests/navigation.test.cjs`, `vercel.json`
- Thêm: `docs/BUILD_TEST_REPORT_3.0.6.md`, `public/legacy/58-ocr-workspace.js`, `src/styles/ocr-workspace.css`, `tests/ocr-workspace.test.cjs`
