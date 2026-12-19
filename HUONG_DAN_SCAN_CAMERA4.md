# HACHIHI PDF Tool 3.1.0 — Scan Camera4 Hotfix
Áp dụng cho nhánh PDF Tool 3.1.0, DocScan 3.7.1 tích hợp /scan/ (camera3), không phải engine của 3.1.1.

## Cài đặt
1. Sao lưu 5 file public/scan/index.html, app-v3.js, scan-first.js, image-worker.js, sw.js.
2. Giải nén tại thư mục gốc source, giữ nguyên đường dẫn. Ghi đè 5 file trên.
3. Nếu dùng bộ kiểm thử của source, ghi đè tests/docscan-integration.test.cjs và thêm tests/docscan-camera4.test.cjs.
4. Deploy lại theo quy trình hiện tại. Không chép nhầm public/scan/index.html vào index.html của PDF Tool.
5. Đóng toàn bộ tab /scan/ và ứng dụng PWA đang chạy; mở lại /scan/ để service worker cập nhật. Không xóa dữ liệu website hay IndexedDB vì có thể mất bản nháp.
6. Trong menu … của camera chọn Chất lượng chụp: Nhanh / Cân bằng / HD; bật Quét liên tiếp. Chọn camera khi có nhiều thiết bị.

## Thay đổi
- Hàng đợi lưu nền tối đa 2 ảnh; nhấn Hoàn tất chờ lưu xong. Ảnh lỗi lưu còn trong RAM để xuất; không đóng tab trước khi xuất.
- Không đổi engine nhận diện/lọc, chất lượng JPEG, quy trình thẻ CCCD hay lưu trữ.
- Camera mobile ưu tiên camera sau và kích thước theo hướng màn hình; desktop không bắt buộc camera sau. Thử cấu hình mặc định khi camera không hỗ trợ. Không tự xin lại quyền đã bị từ chối.
- Zoom 1×/2×/3× khi thiết bị báo hỗ trợ; hiển thị mức thật theo getSettings, không zoom giả.
- Toàn màn hình tự thử khi có thao tác trực tiếp trên thiết bị cảm ứng; giữ nút thủ công. Wake Lock tuỳ hỗ trợ, nhả khi dừng.
- Giữ nguyên root index.html, i18n, menu, cấu hình hosting và chuyển tài liệu PDF.

## Kiểm tra
- node tests/docscan-camera4.test.cjs (mô phỏng 50 ảnh, thứ tự snapshot, đầy hàng đợi, lỗi lưu, profile camera, fallback, zoom)
- npm run test:docscan
- npm run test:stable
- Chưa đo thời gian chụp thực tế, độ nét hay khả năng zoom/wake lock trên điện thoại/webcam thật. Nghiệm thu trên Android Chrome, iPhone Safari/PWA, Windows Chrome/Edge, lần đầu cấp quyền, từ chối quyền, chuyển camera, 50 trang, xuất PDF và mở lại bản nháp.
- Không thay chính sách quyền iframe; nếu nhúng Google Sites chặn camera, mở trực tiếp https://pdf.hachihi.com/scan/.
