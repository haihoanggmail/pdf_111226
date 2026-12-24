# DocScan Pro 3.9.2 Hybrid – Camera6
Ngày 23/12/2026. Bản vá dành cho PDF Tool 3.1.0 Camera5, giữ nguyên lõi CamScan 3.9.2, cơ chế Camera4/5, theme, PWA và chuyển file sang PDF Tool.

## Hai lỗi được khắc phục
1. SVG viền xanh ban đầu có thuộc tính HTML `hidden`. Gán `.hidden=false` lên SVG không gỡ thuộc tính này như với HTMLElement. Camera6 gỡ/đặt thuộc tính trực tiếp, thêm CSS cho trạng thái ẩn, dùng tọa độ hình học của vùng camera với contain/cover và chỉ vẽ viền xanh khi đủ bốn góc trong vùng xem trước. Không dùng khung hướng dẫn để quyết định cắt. Khi mất nhận diện, viền được giữ tối đa 350 ms để tránh nhấp nháy, sau đó khung trắng trở lại. Tự chụp không dựa vào viền giữ tạm.
2. Camera5 dùng chung khung dẫn hướng cho mọi loại và chưa có lựa chọn Hóa đơn độc lập. Camera6 tính tỷ lệ khung nằm vừa trong vùng camera thực tế, tránh vùng thanh công cụ, có bốn chế độ:
   - Tài liệu: A4 dọc, 210:297, bộ lọc tùy chọn đang dùng.
   - CCCD/thẻ: tỷ lệ 85.6:53.98, ảnh màu tự nhiên, ghép hai mặt trên A4 như trước.
   - Hóa đơn: khung dọc hẹp, tỷ lệ 0.4; tự dùng bộ lọc hóa đơn sau chụp.
   - Bảng trắng: khung ngang 16:9, bộ lọc khử bóng.
   Tỷ lệ chỉ là hướng dẫn và không ép cắt ảnh theo khung. Người dùng vẫn có thể chọn chỉnh mép thủ công nếu nhận diện không đủ tin cậy.

## Cách dùng
- Mở camera, chạm tên loại quét ở trên cùng để chọn một trong bốn loại. Khung trắng đổi ngay.
- Di chuyển máy để đủ bốn góc tài liệu trong vùng nhìn. Viền xanh ôm theo giấy thực tế khi máy phát hiện.
- Viền xanh vẫn hoạt động khi Tự chụp tắt. Muốn tự chụp, bật trong Tùy chọn camera. Cần khung mới ổn định tối thiểu 600 ms và bốn lần phát hiện liên tiếp, không mờ/lóa/thiếu sáng hoặc bị cắt.
- Nếu khung xanh không xuất hiện vì tài liệu tràn ngoài phần xem trước, chỉnh vị trí hoặc chọn Xem trước: Toàn ảnh. Ảnh đã chụp vẫn được lưu nguồn đầy đủ. Quét liên tiếp vẫn làm rõ và căn phối cảnh sau khi nhấn Hoàn tất.
- Nếu đang có trang đã lưu, đổi loại sẽ tạo tài liệu mới sau xác nhận. Bản nháp chưa lưu sẽ được hỏi rõ khi bỏ. Các trang cũ giữ nguyên.
- Giới thiệu trong app hiển thị đúng phiên bản 3.9.2 Hybrid – Camera6.

## Triển khai
Gói Scan Hotfix chứa nguyên bộ tài nguyên chạy của `public/scan/`, gồm 5 file thay đổi (index.html, app-v3.js, scan-first.js, image-worker.js, sw.js) và engine 3.9.2 / các file phụ thuộc không đổi. Chép đè đúng vào thư mục dự án PDF Tool 3.1.0 Camera5, sau đó chạy `npm run build` và deploy output dist như cũ. Nếu chỉ thay 5 file trên thì bản đang chạy phải là Camera5 chính xác. Không thay điều hướng, Quick Search, i18n, mail merge, OCR, license, các tool khác. Full Source giữ phiên bản Camera5 + Quick Search làm nền; không tự hợp nhất phiên bản Bookmark Dashboard tùy biến khác.

Sau triển khai, đóng tất cả tab/PWA Scan đang mở (service worker cập nhật sau khi tab cũ đóng), rồi mở lại /scan/ khi online; kiểm tra Giới thiệu. Cache mới là 3.9.2-pdf310-camera6. Không xóa dữ liệu website/IndexedDB, vì có thể mất bản quét chưa xuất.

## Kiểm thử
- npm run test:stable: PASS, bao gồm kiểm thử độc lập Camera4, Camera5, Camera6; transfer PDF, OCR workspace, Mail Merge, tracking, PWA isolation và build.
- npm run build: PASS 133 files, 9 CSS, PDF.js guard 6.2.108.
- Node syntax/app scripts: PASS.
- Camera6 tests: trạng thái SVG (ẩn/hiện chuẩn), tọa độ overlay, 4 tỷ lệ khung trên 3 kích thước/cách xem, chuyển chế độ và hủy giữ tài liệu cũ, bộ lọc và backup hóa đơn, scan loop thủ công và tự chụp ổn định. PASS.
- Lõi nhận diện 3.9.2: nhận diện 4 ảnh tổng hợp theo bốn tỷ lệ, PASS. Kiểm tra 9 ca Camera5 và hàng đợi 50 ảnh tiếp tục PASS.
- Chưa thử trên camera iPhone/Android/webcam thật; không xác nhận tốc độ hoặc độ chính xác trên tất cả thiết bị. Test giao diện được mô phỏng DOM/logic, không phải ảnh chụp trực tiếp trên trình duyệt. Không thay cơ chế tự động chụp mặc định, vẫn tùy cài đặt của người dùng.

## Nghiệm thu nhanh
Mở trực tiếp https://pdf.hachihi.com/scan/ trên điện thoại sau deploy, kiểm tra phiên bản, lần lượt chọn Tài liệu → CCCD → Hóa đơn → Bảng trắng, kiểm tra khung có đổi. Đưa tài liệu vào vùng camera trên nền tương phản, xác nhận viền màu xanh bám đúng mép và khung trắng trở lại nếu di chuyển ra ngoài. Test cả khi Tự chụp bật/tắt; chụp nhanh 10 trang, Hoàn tất, kiểm tra PDF đủ mép. Thử thêm webcam PC và chế độ ngang.
