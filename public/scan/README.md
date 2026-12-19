# HACHIHI DocScan Pro V3.7.1 — Final Scan Edition (Release Candidate)

Bản full source nâng cấp trực tiếp từ V3.5 Quick Scan & Tools. Miễn phí, không đăng nhập, không quảng cáo trong app, không OCR/AI, không chuyển đổi Word/Excel. Ưu tiên quét nhanh, chỉnh ảnh, lưu và chia sẻ.

## Triển khai bằng giao diện web
1. Giải nén ZIP, upload toàn bộ nội dung vào repository, giữ nguyên thư mục `icons/`. Không chỉ upload index.html; cần toàn bộ các file JS và SW.
2. GitHub Pages: Settings → Pages → Deploy from a branch → main → / (root). Dùng cho tiện ích miễn phí nếu phù hợp điều khoản hosting. Hosting thương mại chọn dịch vụ có điều khoản phù hợp (ví dụ Cloudflare Pages). Không cần build hay backend. `_headers` chỉ được áp dụng trên Cloudflare Pages hoặc hosting hỗ trợ.
3. `index.html` là ứng dụng; `gioi-thieu.html` là trang giới thiệu. URL tương đối; nếu giới thiệu đặt trên domain khác, đổi URL mở ứng dụng theo địa chỉ triển khai.
4. Giữ nguyên origin (scheme + host + port) để tiếp tục đọc IndexedDB cũ. Sao lưu trước cập nhật hoặc chuyển domain. Đóng tab cũ và mở lại để Service Worker mới hoạt động. Không xóa dữ liệu trình duyệt.
5. Camera cần HTTPS hoặc localhost. Chờ cache đủ trước khi mở offline. Kiểm thử theo `NGHIEM_THU.md`.

## Mới trong V3.7.0–V3.7.1 (hoàn thiện thuật toán scan)
- Bộ lọc tự phân loại trang từ ảnh gốc (giấy trắng, giấy màu, trang tối, ảnh thường) rồi chọn mức làm rõ; trang tối và ảnh thường không bị làm trắng.
- Con dấu và chữ ký giữ màu trung thực: giữ sắc độ, không cho tăng bão hòa quá 8%.
- Nhận diện giấy trắng trên nền sáng tốt hơn: ngưỡng thích nghi theo độ tương phản thật và thêm một ứng viên đã san phẳng ánh sáng.
- Camera: chạm lấy nét theo đúng tọa độ chạm (khi thiết bị hỗ trợ), làm mượt khung nhận diện, chờ ảnh đứng yên tối đa 0,32 giây trước khi chụp tay, ảnh chụp HD không còn chờ vô ích và tự tắt takePhoto sau lần lỗi đầu tiên.
- Kéo cạnh ra ngoài ảnh tự dừng ở giới hạn thay vì bị từ chối.
- Xuất PDF: chọn giới hạn dung lượng Dưới 1/2/5/10 MB (áp dụng cả Chia sẻ nhanh và lưu từng ảnh JPG). Trang dùng bộ lọc Trắng đen được lưu dạng ảnh 1 bit nén Flate, nhỏ hơn rất nhiều so với JPEG (trang thử 21 KB so với 808 KB) và chữ sắc nét hơn.
- Ảnh nhập từ thư viện chuẩn hóa tối đa 3.200 px, cùng giới hạn với chụp HD và xử lý. Chi tiết: `MO_TA_CAI_TIEN_V3_7.md`.

## Mới trong V3.6.2 (chất lượng ảnh, kéo cạnh)
- Màn hình cắt: chạm dọc theo cạnh để kéo cả cạnh; cạnh đi song song và hai cạnh kề giữ nguyên hướng, giúp căn thẳng tài liệu bằng cách kéo 4 cạnh.
- Bộ lọc Làm rõ/Khử bóng/Chữ ký/Hóa đơn: ước lượng nền giấy bằng phép đóng hình thái trên ảnh thu nhỏ, chuẩn hóa nền bằng phép chia, tự cân mức trắng/đen theo từng trang, kéo trắng nhẹ cho nhiễu giấy. Chi tiết: `MO_TA_CAI_TIEN_V3_6_2.md`.
- Camera: lấy nét/phơi sáng/cân bằng trắng liên tục khi thiết bị hỗ trợ; chạm màn hình để lấy nét lại; dùng ImageCapture.takePhoto (Chrome Android) khi khung hình trùng bản xem trước và nhiều điểm ảnh hơn, nếu không dùng khung hình video như cũ; báo toast khi ảnh mờ.
- Lưu trữ: xin `navigator.storage.persist()` sau lần lưu thành công đầu tiên để giảm nguy cơ trình duyệt dọn dữ liệu.
- Nâng cache/version lên 3.7.0: đóng hết tab cũ và mở lại để Service Worker mới hoạt động.

## Scan First
- Mặc định xanh dương – trắng trên thiết bị cài mới, sáu theme và Dark Mode; giữ lựa chọn đã lưu từ bản trước. Có thể chọn lại HACHIHI Blue trong Cài đặt.
- Nút Scan nổi, một nút quét lớn trên trang chủ, chọn tài liệu/CCCD/bảng trắng ở camera; quét liên tiếp mặc định, có kiểm tra từng trang hoặc tự chụp. Tự lưu ảnh trước xử lý; thiếu tin cậy giữ toàn ảnh và đánh dấu.
- Chỉnh 4 góc/4 cạnh, kính lúp, xoay 90°, căn nghiêng ±12° với padding trắng, ước lượng góc nhỏ khi đủ tin cậy. Không OCR nên không xác định được chiều đọc 90/180° chắc chắn.
- Chỉnh sáng/tương phản/độ nét/khử bóng bổ sung/khử nhiễu/bảo vệ màu với preview thật, dựng lại từ base; không thay đổi ảnh nguồn. Xem ảnh gốc, undo/redo trong phiên, Lưu & chuyển trang. Ảnh nguồn được chuẩn hóa JPEG, không phải RAW.
- Chọn Nhanh/Cân bằng/HD: ảnh nguồn camera tối đa 1600/2500/3200px (HD bằng giới hạn xử lý để ảnh nguồn, ảnh lọc và PDF Rõ nét cùng độ phân giải); phụ thuộc camera thực, ảnh lọc tối đa 3200px. Khi Worker lỗi có thể giảm ảnh lọc dự phòng còn 2200px để giảm RAM. Ảnh nhập chuẩn hóa tối đa 3200px.
- Lưu PDF nhanh, Chia sẻ và Đổi tên ngang hàng; Xuất khác cho PDF riêng, JPG, ZIP, chất lượng, khổ giấy. CCCD hai mặt A4. PDF nhanh dùng A4/cân bằng, chuẩn bị trước với tài liệu nhỏ; file lớn có thể cần nhấn thêm. Zalo phụ thuộc Web Share và app nhận file.
- Lọc hàng loạt sau xác nhận: giữ góc và độ nghiêng từng trang, đặt lại slider theo bộ lọc mới; lưu từng trang, báo kết quả nếu dừng vì lỗi. Mở lại tài liệu và sửa bất kỳ trang nào. IndexedDB schema 2 giữ tương thích V3.x; bổ sung trường tùy chọn tuning/fineAngle và backup/restore tương ứng.
- PWA, cache riêng scope và version 3.7.0, backup ZIP tối đa 250 MiB, kiểm tra định dạng ảnh/ZIP. Không gửi dữ liệu tài liệu lên máy chủ. QR và nhãn thời gian cũ thu gọn trong Tiện ích khác.
- Phản hồi: https://forms.gle/Ba8PnMNAZ7yhskwt7

## Tài liệu
- `DAC_TA_V3.6_SCAN_FIRST.md`: đặc tả đầy đủ tính năng, UI, luồng xử lý, kiến trúc, recipe, mặc định, hướng dẫn và tiêu chí bàn giao.
- `NGHIEM_THU.md`: kết quả test trong môi trường phát triển và checklist thiết bị thật.

## Giới hạn và phát hành
Release Candidate: kiểm thử cú pháp, thuật toán, UI và luồng logic mô phỏng, chưa nghiệm thu camera/IndexedDB/PWA/Share thật trên điện thoại. Chromium không cho điều hướng localhost trong môi trường phát triển, vì vậy test UI đã nội tuyến script, bỏ CSP và mô phỏng persistence/worker fallback. Không coi đó là kiểm thử end-to-end. Dữ liệu trình duyệt có thể mất do xóa dữ liệu/thu hồi quota/mất thiết bị. PDF và backup quan trọng cần lưu ra ngoài trình duyệt. Chưa có giấy phép thương mại được phê duyệt; chủ sở hữu xác nhận quyền mã nguồn, chính sách và hosting trước khi bán.

### Camera 3 — toàn màn hình
- Nhấn biểu tượng bốn góc trên thanh camera để vào/thoát toàn màn hình nếu trình duyệt cho phép. Thoát khi chuyển sang màn hình khác. Nếu không hỗ trợ, dùng menu … → Cài ra màn hình chính (PWA standalone).
- Trên điện thoại, thanh nút nổi 44 px, nút chụp 56 px; ảnh xem trước phủ toàn vùng camera khi cùng hướng ảnh và chọn Phủ khung. Ảnh lưu vẫn giữ toàn bộ khung video. Khung căn giấy và tự chụp tránh vùng bị nút che. Không thay đổi chất lượng camera hoặc thuật toán xử lý ảnh.
