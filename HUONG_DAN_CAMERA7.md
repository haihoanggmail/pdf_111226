# HACHIHI PDF Tool 3.1.0 — DocScan Pro 4.0 Smart Scan / Camera7
Ngày đóng gói: 24/12/2026.

## 1. Cập nhật
- Khuyến nghị dùng gói Hotfix nếu trang PDF hiện tại đã được tùy biến: sao lưu và ghi đè toàn bộ thư mục `public/scan/` trong dự án (nếu triển khai trực tiếp file tĩnh thì là `/scan/`). Không ghi đè mã nguồn công cụ PDF, thanh menu, bookmark, cài đặt hoặc hệ thống đăng nhập.
- Build/deploy theo quy trình hiện tại. Nếu vẫn thấy phiên bản cũ, đóng các tab Scan, mở lại và kiểm tra Giới thiệu: **DocScan Pro 4.0 Smart Scan · Camera7**. Cache module scan mang tên 4.0.0-pdf310-camera7. Không xóa toàn bộ dữ liệu website (có thể mất bản nháp).
- Full Source lấy nền Camera6; dành cho khôi phục toàn dự án. Các tùy biến riêng của bản đang chạy không được tự động hợp nhất. Nền dự án vẫn có cơ chế build source.zip và các điều khoản giấy phép hiện hữu; nếu quản trị muốn thay đổi cơ chế công bố, cần xem xét riêng và giữ nghĩa vụ giấy phép áp dụng. Gói hotfix không thay đổi phần này.

## 2. Nhận diện khung xanh
- Dò bốn cạnh bằng các điểm lấy mẫu dọc đường biên trên ảnh; thử điều chỉnh đường thẳng theo tương phản và bằng chứng liên tục, tìm giao điểm để xác định bốn góc. Chỉ nhận kết quả tinh chỉnh khi kiểm tra hình lồi, diện tích, độ phủ cạnh và tương phản trong/ngoài đều phù hợp; nếu không giữ kết quả nhận diện cũ hoặc yêu cầu căn thủ công. Không ép hình chữ nhật A4 lên giấy nghiêng.
- Tăng kích thước xử lý nhận diện live từ cạnh dài 360 lên 480px cho Cân bằng/HD+; Nhanh vẫn 360px. Nhận diện ảnh đã chụp tăng từ 420 lên 640px.
- Khung xanh hiển thị vùng có dư 3% mỗi phía (hệ số phóng đồng nhất 1.06 quanh tâm). Vùng crop tự động dùng cùng công thức, giới hạn bằng biên ảnh, không kéo riêng từng góc gây méo. Khi sát biên ảnh khoảng dư tự giảm. Khoảng dư có thể chứa ít nền; người dùng vẫn chỉnh bốn góc được.
- Khung chuyển nhanh hơn theo chuyển động: ngưỡng cập nhật trực tiếp từ 8% xuống 3,5% tọa độ chuẩn hóa, nội suy phản hồi nhanh hơn, giữ khung cũ tối đa 180ms khi mất nhận diện; kết quả worker quá 450ms không còn dùng để kích hoạt tự chụp. Chu kỳ đợi giữa các lần dò giảm từ 220ms xuống 180ms. Khung giữ tạm không cho phép tự chụp/cắt ảnh.
- Nếu nhìn thấy giấy không nằm hết trong camera, lùi máy để có đủ cả bốn cạnh; không thể khôi phục nội dung nằm ngoài ảnh gốc. Khung xanh là nhận diện dự kiến; cắt ảnh chạy lại trên ảnh đã chụp, có thể khác nếu camera di chuyển.
- Dùng chế độ CCCD cho thẻ, Hóa đơn cho giấy dài, Tài liệu cho A4; khung gợi ý thay đổi theo chế độ, khung xanh vẫn bám tài liệu thực.

## 3. Chất lượng ảnh
- HD+ nâng cạnh dài tối đa lên 4096px, 12MP (giảm về 8/5MP khi trình duyệt cung cấp gợi ý ít RAM); không nội suy để tăng số pixel. Giới hạn áp dụng ở capture, warp, làm rõ và xuất PDF/JPG HD+. Độ phân giải camera thực tế phụ thuộc phần cứng và API. Ảnh nguồn chuẩn hóa JPEG được giữ để sửa lại, không phải byte gốc của file tải lên.
- Chụp từng trang (không ở Nhanh và không tự chụp) có thể so thêm hai frame trong khoảng chờ bổ sung dự kiến 130ms; chỉ thay frame khi đủ giống tài liệu ban đầu, ánh sáng ổn định và nét hơn. Camera hỗ trợ still-photo có thể cung cấp ảnh nhiều pixel hơn; ảnh khác/mờ sẽ không được chọn.
- Quét liên tiếp vẫn lấy ngay frame camera, trì hoãn xử lý nặng đến Hoàn tất; HD+ có thể tốn thêm thời gian mã hóa và bộ nhớ do kích thước lớn.
- Bảo toàn sắc độ mực đỏ/xanh tốt hơn khi tăng sáng, tránh clip kênh màu chủ đạo. Khử bóng và tăng nét có sẵn được giữ. Bộ đệm tăng nét giảm một Float32/pixel (~48 MB ở 12 triệu pixel, không phải tổng bộ nhớ tiết kiệm của app).
- Xuất HD+ dùng nguyên JPEG kết quả nếu header chuẩn RGB, không metadata EXIF/ICC/Adobe và kích thước khớp; trường hợp khác mã hóa lại. Với mục tiêu dung lượng, hạ chất lượng JPEG trước, sau đó mới hạ độ phân giải; cảnh báo nếu không đạt mức dung lượng yêu cầu. PDF CCCD hai mặt HD+ tăng canvas bố trí đến 2480×3508, giới hạn RAM vẫn áp dụng.
- Menu tài liệu có Kiểm tra ảnh trùng: so SHA-256 của ảnh nguồn, chỉ liệt kê file byte giống hệt nhau, không tự xóa, không phải nhận diện ảnh chụp tương tự.

## 4. Kiểm thử đợt này
- npm run test:docscan: PASS; npm run test:stable: PASS; npm run build: PASS (133 file tĩnh); Node syntax toàn bộ JS scan và inline JS: PASS.
- Bộ ảnh hình học tổng hợp: 6 loại giấy trắng/kem/nền sáng/tối/bóng/khung bên trong; sai số trung bình từng trường hợp 0,8–1,6 px ở mẫu 320×360. Loại bỏ grid, blank, gradient. Kiểm tra 4 loại Tài liệu/CCCD/Hóa đơn/Bảng, sự ổn định trước khi auto capture, overlay, camera desktop và fallback; tất cả đạt bộ kiểm thử.
- Margin: kiểm tra hình nghiêng, sát rìa, đúng 3% một phía khi đủ chỗ và giữ hệ số đồng nhất cho mọi cạnh.
- Hai ảnh chụp màn hình người dùng được dùng làm replay sau khi bỏ phần UI và giảm ảnh hưởng đường viền xanh sẵn có (không phải video camera gốc): ảnh thứ nhất có nhận diện hợp lệ, đường biên dưới/phải được điều chỉnh; ảnh thứ hai có cảnh báo mờ, rìa phải quá sát nên không đạt điều kiện xanh/tự chụp. Không khẳng định chính xác tuyệt đối dựa vào hai ảnh này.
- So 4 ảnh tài liệu tổng hợp mức độ mờ/thiếu sáng với Camera6: các chỉ số PSNR/BER hiển thị đến 2 chữ số không thay đổi: nhẹ 23,10 dB/1,12%; mờ 18,85/2,69%; mờ mạnh 16,92/3,66%; thiếu sáng 17,26/1,70%. Nghĩa là không thấy tụt chất lượng trên bộ mẫu này; không chứng minh mọi ảnh nét hơn.
- PDF thực tế tạo từ JPEG RGB 400×300 mở/render thành công bằng PyMuPDF; stream JPEG trùng từng byte với đầu vào.
- Chưa kiểm thử camera vật lý Android/iOS/webcam với bản mới trên máy người dùng; chưa đo tốc độ thực tế, mức RAM thực tế hay độ chính xác trên bộ ảnh lớn ngoài đời.
- Nên nghiệm thu: 20–30 trang A4 nền tối/sáng, giấy bóng, giấy có chữ sát rìa, màn hình máy tính, CCCD, hóa đơn dài; quay nhẹ camera khi quan sát khung; thử chụp liên tiếp và HD+, mở PDF ở zoom 200%, kiểm tra mất góc/chữ, thử F5, offline và camera desktop. Không nên bật tự chụp khi đang thử căn khung.

