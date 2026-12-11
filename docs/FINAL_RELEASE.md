# HACHIHI PDF Tool 2.9.3 — Stable và bàn giao

## Triển khai Vercel (không phải sửa mã nguồn)
1. Sao lưu repository/nhánh production. Giải nén ZIP và sao chép **toàn bộ nội dung** thư mục `pdftool2-main` vào thư mục gốc repository hiện tại (nơi có package.json). Không đưa cả thư mục cha vào repo. Không chép `.git` từ nơi khác.
2. Khuyến nghị dùng GitHub Desktop: clone repository hiện tại, tạo nhánh thử nghiệm, sao chép đè toàn bộ nội dung từ ZIP, kiểm tra Changes, Commit, Push. Nếu upload bằng giao diện web, phải giữ đúng các thư mục con và upload theo lô; kiểm tra `src/styles` có đủ 9 CSS. Không chỉ upload các file ở cấp gốc.
3. `vercel.json` đã đặt `framework: null` (Other), `installCommand: ""` (bỏ qua npm install), `buildCommand: "npm run build"`, `outputDirectory: "dist"`. Root Directory là thư mục chứa package.json; Node 24.x. Không cần biến môi trường mới.
4. Giữ nguyên `APPS_SCRIPT_URL`, `APPS_SCRIPT_KEY` trên Vercel. `PDFTOOL_TRACKING=1` là tùy chọn; build Vercel mặc định bật tracking, `0` tắt. Không ghi secret vào mã nguồn. Nếu Apps Script đang hoạt động, không bắt buộc thay lại; chỉ cập nhật `Code.gs` nếu muốn thống kê action mới.
5. Commit/push phiên bản mới để Vercel build từ commit mới; không redeploy commit bị thiếu file. Test trên Preview trước khi promote. Khi build thành công, log có `Source preflight: PASS` và `Static build PASS`.
6. Kiểm tra trang chính, 9 CSS, các tab, Mail Merge bằng dữ liệu mẫu và `/api/track` theo `docs/TRACKING.md`; xác nhận dòng thực tế trên Google Sheets.

## Kiến trúc build
- Build tĩnh mặc định sử dụng Node built-ins + JSZip đã đóng gói. Kiểm tra manifest 122 file bắt buộc và chữ hoa/thường. Tạo dist từ public + src; chuyển 8 import CSS thành link HTML, giữ link legacy.css (tổng 9). Mã nguồn gốc không mất import, cho phép Vite dự phòng.
- Native ES modules chạy trực tiếp trên trình duyệt hiện đại. Không cần npm install để build/deploy tĩnh. `npm run build:vite` vẫn dùng Vite nếu đã npm ci; chưa xác minh build Vite trong môi trường này.
- Tự tạo dist/source.zip, LICENSE, build stamp cho SW, precache module/CSS; kích hoạt tracking same-origin trên Vercel. Không đưa API server vào dist; Vercel vẫn xử lý thư mục api tại root.
- Nguồn `public/offline-manifest.json` đầy đủ chỉ có khi đã tải gói offline; mặc định dist chứa `{}` để dùng fallback CDN. OCR và PDF→Word/Excel có thể cần Internet lần đầu.

## Phạm vi ứng dụng
- Giữ nguyên engine PDF/OCR cũ; XLSX/XLSM/CSV/TSV + DOCX xuất DOCX riêng/ZIP; XLSX/XLSM/CSV/TSV + PDF xuất PDF riêng/ZIP/gộp, AcroForm, overlay, duplex. PDF Merge chạy worker khi hỗ trợ. Word sử dụng DOM cục bộ.
- Word → PDF chỉ dựng chữ/bảng cơ bản, không bảo toàn bố cục Word phức tạp. Dùng PDF làm mẫu hoặc xuất DOCX nếu cần chính xác bố cục. Không có LibreOffice WASM, QR/barcode động, DOCX gộp, XLS/DOC cũ hoặc thư viện mẫu IndexedDB.
- In qua hộp thoại in PDF; không silent print. Không gửi nội dung tài liệu lên server; nếu bật thống kê, Google Sheets nhận metadata, chỉ gồm loại file theo mặc định; tên file nếu bật riêng PDFTOOL_LOG_FILENAMES=1. Mail Merge không ghi tên file. Tối đa 100 log offline trong session, chưa bảo đảm exactly-once.
- Hướng dẫn mới trong tab Giới thiệu: `huong-dan-hachihi-pdf-tool.html`.

## Kiểm thử
Xem `BUILD_TEST_REPORT_2.9.3.md`. Build tĩnh đã chạy thành công; chưa xác minh trên Vercel production, Google Sheets thật, UI HTTP end-to-end, toàn bộ OCR và mobile.

## Cải tiến giữ lại từ 2.9.2
- Chốt kiểm tra PDF.js API/worker, WASM và các tham chiếu phiên bản trước static build. Nếu nâng cấp PDF.js, script vendor đồng bộ cả Mail Merge và manifest.
- Tự nhận kho GitHub từ biến hệ thống Vercel/GitHub; nếu không có, nút chẩn đoán sao chép thông tin để gửi qua form phản hồi sẵn có. Có thể đặt `PDFTOOL_ISSUE_REPOSITORY` là URL công khai của repo nếu muốn. Không cần đặt thêm biến để dùng PDF Tool.
- Bổ sung header bảo mật Vercel, hash cache vendor, không xóa cache ứng dụng khác, precache các thư viện cần cho Mail Merge. API chỉ chấp nhận trường detail theo danh sách cho phép.
- Không thay `pdfjs-dist` trong lockfile khi chưa thể cài và kiểm thử dependency; trình duyệt vẫn dùng bản vendored 6.2.108. Không coi bộ dependency npm là đã được cập nhật hoặc audit.
- `npm run test:stable` chạy kiểm thử guard, build, Mail Merge, tracking không cần npm install (kiểm thử Word bằng jsdom chỉ chạy nếu có dependency).

## Unified 2.9.3
- Ghép trường không dấu duy nhất, gợi ý ghép gần đúng, XLSM/TSV, định dạng Excel, đổi tên cột trùng/rỗng, chọn phạm vi, form giữ chỉnh sửa và strict validation.
- Giữ khả năng ghi tên file cho công cụ PDF chính qua cấu hình riêng và chính sách quyền riêng tư; chỉ metadata cho Mail Merge.
- Không thay đổi engine PDF/OCR legacy ngoài bản vá log.
