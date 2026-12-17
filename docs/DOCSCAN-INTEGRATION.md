# HACHIHI PDF Tool V3.1.0 — DocScan Pro V3.7.1

## Phạm vi
- Một website, các module riêng: `/`, `/scan/`, `/mailmerge/`. DocScan giữ `engine.js`, `scan-first.js`, `tools-v35.js` nguyên byte từ ZIP V3.7.1; script tích hợp, giao diện, quản lý cache và snapshot xuất nhanh được điều chỉnh. Không nhập code scan vào DOM PDF chính.
- Nút Sáng/Tối bên phải thanh trên trong PDF Tool (desktop/rail/mobile/home/focus), Smart Merge và 12 màn hình DocScan. Thiết lập chung `pdftool-theme`, phím Ctrl+Shift+F8; DocScan vẫn giữ các theme tùy chọn riêng, đồng bộ sáng/tối qua sự kiện storage. Camera preview vẫn nền tối để dễ căn tài liệu.
- Menu Scan, OCR & Chuyển đổi có Scan tài liệu – DocScan Pro; nút camera trên thanh trên mở module tab mới. OCR nhanh vẫn giữ camera riêng. Không xóa công cụ cũ.

## Chuyển tài liệu
1. Quét hoặc nhập ảnh, chỉnh trang rồi lưu từng trang. Tại màn hình tài liệu, chọn **Chuyển sang PDF Tool**.
2. Module tạo một PDF theo cấu hình Chia sẻ nhanh (A4, cân bằng, giới hạn dung lượng hiện tại; CCCD 2 mặt theo chế độ thẻ). Chọn một trong 7 công cụ đích: OCR, Editor, Xoay, Gộp, Word, Excel, Nén. Một file chuyển tạm chỉ cần mở một công cụ; muốn chuyển lại công cụ khác thì tạo lại từ bản scan gốc.
3. Tab mới yêu cầu xác nhận Nhận file. Bộ nhận gọi loader hiện có. Sau khi chuyển, kiểm tra trạng thái nạp của công cụ. Tab nhận có marker `#scan-session` và không tự lưu/khôi phục phiên PDF chính; F5 sau khi đã nhận sẽ mất công việc tạm. Lưu kết quả trước khi đóng hoặc F5. Bản nháp DocScan giữ nguyên. Nếu chuyển thất bại, lưu PDF và chọn file thủ công.
4. `hachihi-document-transfer-v1` (IndexedDB riêng) chứa file PDF, ID ngẫu nhiên, tên và hạn đọc 30 phút, tối đa 3 file, 100 MiB/file. OCR giới hạn 50 MiB/file như trước. Hủy/nhận file xóa bản chuyển; dữ liệu quá hạn được dọn khi truy cập ứng dụng/kho, không phải tiến trình nền. Không truyền bytes qua mạng. Tên file được xử lý bởi công cụ đích theo cấu hình tracking hiện có; nếu bật ghi tên file thì vẫn có thể ghi metadata tên file như trước. Không có tracking nội dung từ DocScan.

## Cách ly
- Service Worker gốc `/sw.js` bỏ qua `/scan` và `/scan/*`. Scan đăng ký `./sw.js` scope `./`; manifest dùng scope/start_url tương đối. Cache có tiền tố riêng gồm origin/scope. Hai module có thể lưu cùng một mã cầu nối trong cache riêng, không xóa cache bên kia. Lần đầu mở Scan cần mạng. Các tab Scan cũ cần đóng để SW mới kích hoạt. Bản nháp trên domain DocScan cũ không tự chuyển origin: dùng tính năng Sao lưu/Khôi phục của DocScan.
- Root giữ quyền camera self; microphone/geolocation/payment bị chặn. Không dùng iframe, không nạp engine scan lên trang PDF chính. Scan tắt camera khi thoát hoặc tab bị ẩn; phải mở lại camera để tiếp tục. Trình duyệt/thiết bị quyết định quyền flash, lấy nét và camera; chưa nghiệm thu camera vật lý.
- Không sửa schema bản nháp của DocScan (`hachihi-docscan-free-v3`, schema 2). Chức năng chuyển tab không ghi vào `pdftool-session`.
- Sửa một lỗi snapshot share của DocScan: lưu `filter` cùng trang để nhánh PDF trắng đen 1 bit có thể được áp dụng cả khi chia sẻ/chuyển nhanh; thuật toán lọc và PDF encoder giữ nguyên.

## Triển khai
1. Giải nén `pdftool2-main/`; upload toàn bộ nội dung trong thư mục vào repo PDF Tool hiện tại. Không upload file ZIP như một file source duy nhất. Giữ nguyên cấu hình environment Vercel, Apps Script.
2. Vercel: Other, `npm run build`, output `dist`, install command theo `vercel.json` hiện tại. Không cần thêm database online. `npm run check:source`, `npm run check:release`, `npm run test:stable`, `npm run test:docscan`.
3. Deploy Preview trước. Mở trang PDF, đóng các tab phiên bản cũ, tải lại; mở `/scan/` online lần đầu, kiểm tra camera và scan. Kiểm tra PWA và cache thật trên Android/iOS. Có thể mở DocScan độc lập qua `/scan/`, không cần vào PDF Tool trước.
4. Nghiệm thu: Windows Chrome/Edge, Android Chrome, iPhone Safari: camera, từ chối quyền, chụp 10 trang, chỉnh 4 góc, con dấu đỏ/xanh, CCCD, xuất PDF 1/2/5/10 MB, đọc bằng PDF reader, mở bằng Zalo, bản nháp F5, cache offline, transfer 7 công cụ, kiểm tra phiên PDF cũ không ghi đè. Đóng tab chuyển tạm sau khi lưu kết quả. Quay lại bản 3.0.6 nếu không đạt; không xóa dữ liệu người dùng.

## Kiểm thử và giới hạn
`tests/docscan-integration.test.cjs` kiểm thử mock IndexedDB, scope Service Worker, cách ly phiên PDF, menu và header. `tests/docscan-browser.py` chạy Chromium bằng DOM trong bộ nhớ, dùng Pillow/BeautifulSoup/Playwright, camera stream từ canvas, dữ liệu scan tổng hợp, mô phỏng lưu record chuyển; không xác nhận HTTPS/PWA hoặc lưu trữ trình duyệt thật. Chạy sau `npm run build`, sửa đường dẫn Chromium nếu cần. Toàn bộ `npm test` cần dependencies npm; môi trường này chưa có đầy đủ. Xem báo cáo bàn giao kèm ZIP.
