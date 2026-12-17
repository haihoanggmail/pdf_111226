# HACHIHI PDF Tool 2.9.5 — Báo cáo bàn giao

Nguồn: ZIP 2.9.4 Smart Navigation do người dùng gửi. Giữ nguyên các file engine PDF/OCR, navigation JS, API tracking, Apps Script, thư viện vendor. Thay lớp CSS trình bày có giới hạn và module Mail Merge; không đổi framework/build/biến môi trường.

## Đã chạy trong môi trường kiểm thử

- `VERCEL=1 npm run build`: build tĩnh bằng Node 22.16; kiểm tra 127 file bắt buộc, PDF.js/worker 6.2.108, WASM, kiểm tra phát hành.
- `npm run test:stable`: guard thư viện, build sạch, thiếu CSS, các kiểm thử Mail Merge PDF/Excel, 20 kiểm thử unified và tracking/API Google Sheets giả lập. Word XML trong test Node bị skip do thiếu jsdom; được kiểm tra bằng Chromium DOM trong bài bên dưới.
- `node tests/navigation.test.cjs`: 18 kiểm thử đạt.
- `python tests/mailmerge/browser-memory.py`: chạy module thực tế và DOM Chromium, không phải DOM giả. Nạp XLSX hai dòng, Word chưa có biến, chọn vùng chữ, chèn theo con trỏ, chèn vào ô bảng trống, chọn hai trường, đổi cỡ/đậm, xem kết quả, xuất ZIP hai DOCX và kiểm tra XML thực sự chứa dữ liệu cùng cỡ chữ. PDF mẫu: ba marker, chọn nhiều, định dạng và xuất gộp 3/3. Không có lỗi JavaScript ngoài tình huống PDF.js viewer không được nạp trong harness. Phụ thuộc test tùy chọn: Python playwright, bs4, python-docx, openpyxl, Chromium tại /usr/bin/chromium. Không cần những phụ thuộc này để build webapp.

## Giới hạn và việc chưa xác nhận

- Truy cập localhost và URL test qua HTTP bị chặn bởi môi trường, vì vậy kiểm thử DOM ở chế độ in-memory (asset module được nạp trực tiếp, không chạy service worker/CSP/worker PDF.js thực tế); chưa xác nhận PDF viewer, triển khai Vercel production, Google Sheets production, toàn bộ các test legacy phụ thuộc npm và mobile end-to-end. Không tuyên bố tất cả test cũ đã qua.
- Word designer là trình chèn trường vào DOCX, không phải Microsoft Word đầy đủ: xem trước gần đúng; đoạn có run phức tạp, textbox, đối tượng, hyperlink, field lồng chỉ xem hoặc giữ nguyên; mẫu có biến/MERGEFIELD sẵn vẫn dùng mapping như trước. Font không cài trên máy có thể dùng font thay thế. Word → PDF vẫn giản lược, có xác nhận trước khi xuất.
- Căn lề Word tác động cả đoạn văn. Định dạng trực quan áp dụng các trường độc lập trên mẫu; trường cũ không tách run hoặc field phức tạp có thể chỉ ghép bằng mapping.
- Thông báo và tùy chọn thống kê chuyển sang trang Quyền riêng tư. Tùy chọn cũ, DNT/GPC, API, tên file PDF chính và Google Sheets giữ nguyên; không gửi nội dung file/Excel.

## Triển khai

Giải nén, dùng toàn bộ nội dung trong pdftool2-main. Vercel: Other, installCommand rỗng, npm run build, dist, Node 24.x. Giữ nguyên APPS_SCRIPT_URL, APPS_SCRIPT_KEY, PDFTOOL_TRACKING. Thử Preview: mở PDF chính, Word thường, PDF Merge và kiểm tra log trước khi chuyển production.
