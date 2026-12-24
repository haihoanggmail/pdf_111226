# HACHIHI PDF Tool 3.1.0 — Camera5 & Quick Search

## 1. Phạm vi
Ngày 23/12/2026. Nền mã: bản HACHIHI PDF Tool 3.1.0 Kỹ sư trưởng chuẩn hóa kiểm thử do người dùng tải lên. Nguồn thuật toán Scan: `camscan(1).zip`, bên trong là HACHIHI DocScan Pro 3.9.2 Final Full Code.

Không thay nguyên thư mục Scan bằng bản độc lập. Giữ nguyên Camera4 đã tích hợp: camera desktop/mobile, fallback khi thiết bị không hỗ trợ cấu hình đề nghị, toàn ảnh gốc dù preview phủ khung, hai ảnh chờ ghi IndexedDB tối đa, lưu nguồn trước khi xử lý, cảnh báo lỗi lưu, PWA, chuyển PDF sang 7 công cụ và theme liên kết PDF Tool. Không đổi OCR, Mail Merge, quyền camera, i18n, dữ liệu cũ hoặc định dạng DB.

## 2. Cải tiến thực tế
- Dùng engine 3.9.2: nhận diện biên giấy đa ứng viên (độ sáng, màu sắc và nền), ưu tiên mép ngoài, chống nhận nhầm lưới, làm rõ chữ và bù bóng có điều kiện. Vẫn giữ ngưỡng tin cậy nghiêm ngặt; nếu không chắc thì giữ ảnh đầy đủ, chỉnh tay sau.
- Làm mượt khung giấy, giữ viền hiển thị tối đa 350 ms khi mất nhận diện. Khung giữ lại không bao giờ cho phép tự chụp hoặc tự cắt; tự chụp cần khung thật mới, ổn định ít nhất 600 ms và bốn lần liên tiếp, không mờ, thiếu sáng, lóa, cắt cạnh hoặc lệch phối cảnh. Reset khi đổi camera, zoom, xoay màn hình, ẩn tab hoặc chụp.
- Dùng lại canvas nhận diện live, bỏ khung video không thay đổi, bỏ kết quả xử lý cũ hơn 700 ms, tái sử dụng ảnh đã giải mã khi chỉnh phối cảnh. Phần nhận diện/lọc tiếp tục chạy worker. Chụp nhanh vẫn lấy khung video tức thời; không chờ chức năng takePhoto hay làm rõ, xử lý trang sau khi Hoàn tất.
- Chất lượng 1600 / 2500 / 3200 pixel cạnh dài tối đa, không phóng pixel giả; độ phân giải thực tùy camera. Chế độ chụp từng trang có thể thử ảnh tĩnh độ phân giải cao trên trình duyệt hỗ trợ; vẫn có Camera máy để dùng phần mềm camera hệ thống.
- Thanh trên có ô nhập tìm công cụ luôn hiện từ 768 CSS px, gợi ý tối đa 7 kết quả theo danh mục thật, không phân biệt dấu, hỗ trợ từ khóa và tên bản dịch, phím lên/xuống, Enter, Esc, nhấp chuột. Nút kính lúp và Ctrl+K tiếp tục mở thư viện toàn bộ công cụ. Dưới 768 px giữ nút kính lúp; nút Sáng/Tối, Scan, ngôn ngữ không bị đẩy khỏi thanh.
- Cache Scan riêng tăng từ camera4 lên camera5. Không đổi schema local storage/IDB. Giữ nguyên menu đã có trong bản nền, không tự hợp nhất gói My Workspace độc lập.

## 3. Số liệu kiểm thử chất lượng (ảnh tổng hợp)
Chạy bộ sinh ảnh đi kèm nguồn camscan: 1654 × 2339 px, JPEG mô phỏng rung, bóng, thiếu sáng; cùng filter magic và sharpness 20, cùng ảnh nguồn. PSNR cao hơn là giống ảnh chuẩn hơn; BER thấp hơn là ít sai phân loại trắng/đen hơn.

| Ca | PSNR cũ (dB) | PSNR mới (dB) | BER cũ | BER mới |
|---|---:|---:|---:|---:|
| Mờ nhẹ | 22.73 | 23.10 | 1.10% | 1.12% |
| Mờ | 18.67 | 18.85 | 2.71% | 2.69% |
| Mờ mạnh | 16.85 | 16.92 | 3.72% | 3.66% |
| Thiếu sáng | 16.54 | 17.26 | 1.81% | 1.70% |

PSNR cải thiện cả 4 ca, nhưng BER mờ nhẹ tăng 0.02 điểm phần trăm. Không thể khôi phục chi tiết vốn không được camera ghi nhận. Không coi kết quả này là bằng chứng OCR chính xác hơn hoặc tốc độ thực tế trên điện thoại.

Bộ detector tự tạo 320 × 360 px: giấy trắng, kem, nền sáng, giấy đen, bóng, viền trong; 3 ca âm tính (lưới, nền đồng nhất, gradient). Camera4: 8/9 (bỏ sót giấy đen); Camera5: 9/9. Sáu ca dương tính mới sai số trung bình góc 0.8–1.9 pixel. Từng ca có thể tăng thời gian CPU, đặc biệt các ca khó; không cam kết tốc độ detector nhanh hơn tất cả trường hợp. Chụp nhanh không phụ thuộc chạy detector/lọc xong.

Bộ 16 ảnh ground truth đề cập trong tài liệu camscan không đi kèm tệp ảnh nên không thể xác nhận riêng kết quả 16/16. Scripts chất lượng trong tests/scan-quality; Python yêu cầu numpy, Pillow, scipy và phông DejaVuSans. Chạy từ một thư mục trống:
```
python /path/to/tests/scan-quality/mk.py
node /path/to/tests/scan-quality/runq.cjs /path/to/public/scan new 20
python /path/to/tests/scan-quality/metric.py new
```
Để so cũ/mới, chạy lại runq.cjs với thư mục engine.js bản Camera4 và tag old, dùng cùng ảnh.

## 4. Kiểm thử đã chạy
- npm run build: PASS, build tĩnh không cần kéo thư viện npm, 133 tệp, 9 CSS imports; kiểm tra PDF.js 6.2.108.
- npm run test:stable: PASS, build, mailmerge, tracking, chất lượng, OCR workspace, cách ly Scan, chuyển PDF, queue, camera negotiation và ca nhận diện Camera5.
- tests/navigation.test.cjs: 19/19, DOM mô phỏng; tìm kiếm trực tiếp, Enter, click, Esc, không kết quả, menu desktop/mobile.
- tests/i18n.test.cjs: PASS 6 ngôn ngữ.
- tests/docscan-camera4.test.cjs: PASS mô phỏng 50 ảnh, tối đa hai bản ghi chờ, lưu lỗi vẫn giữ ảnh; desktop/mobile fallback; zoom, fullscreen.
- tests/docscan-camera5.test.cjs: PASS 9 mẫu detector và kiểm thử thời gian ổn định/reset/hold khung.
- Kiểm tra cú pháp JS và script HTML nội tuyến: PASS.
- npm test: nhóm PDF suite chạy đạt; phần UI dừng ở test region-behavior do thiếu dependency jsdom trong máy kiểm thử. Không tuyên bố toàn bộ npm test đã đạt.
- Chưa đo FPS, độ trễ shutter, kết quả ảnh chụp thật trên Android/iOS/Windows hoặc trong Google Sites; yêu cầu nghiệm thu ở mục 6.

## 5. Triển khai 
Đối với gói full: giải nén chạy npm run build và deploy như bản gốc (Vercel build từ nguồn, output dist; cấu hình đã giữ nguyên). Đối với gói update: chép đè đúng thư mục gốc của bản Kỹ sư trưởng 3.1.0 Camera4, rồi build lại. Không chép thư mục public đè thẳng vào dist đã build nếu đang deploy qua repo nguồn. Lưu bản dự phòng trước.

8 file runtime:
- public/scan/engine.js
- public/scan/image-worker.js
- public/scan/app-v3.js
- public/scan/scan-first.js
- public/scan/index.html
- public/scan/sw.js
- public/legacy/navigation.js
- src/styles/navigation.css

Cùng các test, package.json (chỉ đăng ký test mới), hướng dẫn. Nếu chỉ nâng cấp Scan thì chép 6 file đầu. Nếu đã sử dụng gói My Workspace/Bookmark Dashboard hoặc navigation.js chỉnh riêng, không chép đè navigation.js từ bản này: dùng diff Quick_Search.patch (hai thay đổi navigation.js và navigation.css) để ghép vào phiên bản hiện hành, kiểm tra lại giao diện. Patch được sinh so với bản Kỹ sư trưởng, không bảo đảm áp dụng tự động lên mọi bản khác.

Không đổi index.html ở thư mục gốc, i18n, giấy phép, phần build source.zip hay cấu hình Google Sites. Bản nền vẫn sinh dist/source.zip khi build; việc phân phối mã nguồn cần xử lý riêng nếu muốn thay đổi. Sau deploy, đóng các tab/PWA Scan đang mở rồi mở lại online để SW Camera5 tiếp quản. Không xóa dữ liệu trang web hoặc IndexedDB vì có thể mất bản nháp.

## 6. Nghiệm thu trên thiết bị
1. Android Chrome và iOS Safari: mở trực tiếp /scan/, camera sau, chế độ Cân bằng, chế độ HD, 30 trang liên tiếp, chụp tự động và thủ công, so sánh ảnh trước/sau.
2. Giấy trắng, giấy màu, hóa đơn mảnh, con dấu đỏ, chữ ký xanh, nền sáng, bóng nửa trang, ảnh có lóa và chữ nhỏ. Kiểm tra đủ bốn mép, không cắt mất nội dung.
3. Chọn chế độ HD (3200px tối đa); nếu muốn tối đa khả năng camera máy và ảnh video không đủ nét, tắt Quét liên tiếp để chụp từng trang hoặc dùng Camera máy từ tùy chọn nhập. Chụp càng rõ nguồn, kết quả càng tốt.
4. PC Chrome/Edge: lần đầu cấp quyền webcam, đổi thiết bị, lỗi từ chối quyền, nhúng Google Sites/mở trực tiếp. Browser/iframe policy có thể hạn chế, không thể tự vượt qua giới hạn cấp quyền.
5. Kiểm tra Hoàn tất, đóng/mở lại bản nháp, xuất PDF, chuyển qua OCR/ghép PDF, test offline sau khi tải đầy đủ, kiểm tra tiếng Việt/English và thanh menu ở độ rộng 1920/1024/390.
6. Đo P50/P95 thời gian nhấn shutter -> ảnh được thêm và thời gian hoàn tất 10/30 trang; nếu phát hiện quá chậm cần đo riêng encode JPEG, IDB, detect, warp, filter. Không gộp thời gian làm rõ vào độ trễ chụp nhanh khi so với camera gốc.

