# Danh sách kiểm tra trước khi phát hành (bản 2.2.0, miễn phí / mã nguồn mở)

## A. Giấy phép (chặn phát hành — `npm run check:release` kiểm tra hai mục đầu)
- [ ] File `LICENSE` = văn bản chính thức GNU AGPL-3.0.
- [ ] Đã thay `SOURCE_URL_CHANGE_ME` trong `index.html` bằng địa chỉ kho mã nguồn công khai.
- [ ] Nhờ người có chuyên môn pháp lý xác nhận hướng AGPL-3.0 (đặc biệt nếu sau này muốn thu phí/đóng mã nguồn).
- [ ] Xác minh giấy phép của gói `@bentopdf/pymupdf-wasm` và dữ liệu ngôn ngữ Tesseract.

## B. Hạ tầng
- [ ] `npm run release` thành công (tự host PyMuPDF-wasm + dữ liệu `vie`/`eng`, phiên bản được ghim trong `scripts/offline-assets.mjs`).
- [ ] Mở bản đã triển khai, tắt mạng (DevTools → Offline) rồi thử chuyển một file scan: phải chạy được.
- [ ] Kiểm tra giới hạn dung lượng của nhà cung cấp hosting với thư mục `dist/`.
- [ ] `npm install && npm test` xanh trên máy có mạng (kể cả test cần jsdom).
- [ ] `npm run build` thành công; kiểm tra Service Worker cập nhật được bản mới.

## C. Kiểm thử tay trên trình duyệt thật (Chrome, Edge, Firefox, Safari; Windows/macOS/Android/iOS)
Bộ file mẫu tối thiểu: ~10 file gồm (1) văn bản scan A4 có dấu tiếng Việt, (2) bảng kẻ ô, (3) bảng không viền, (4) hóa đơn có số,
(5) scan nghiêng ~2°, (6) ảnh chụp điện thoại (JPG), (7) ảnh chụp màn hình (PNG), (8) PDF hỗn hợp trang chữ + trang scan,
(9) file 30+ trang, (10) file đã có lớp OCR.
Với mỗi file, ghi lại:
- [ ] Word: bảng thành bảng Word, chữ sửa được, cỡ chữ đồng đều, không đè chữ.
- [ ] Excel: mỗi ô một ô Excel, số không thành chữ, giữ số 0 đầu.
- [ ] Tỷ lệ lỗi chữ và lỗi số (đếm tay trên 1–2 trang) — đặt ngưỡng chấp nhận được trước khi bán.
- [ ] Thời gian/trang và RAM đỉnh (máy cấu hình thấp 4GB).
- [ ] Tắt mạng giữa chừng: vẫn ra file kèm cảnh báo; Hủy giữa chừng dừng ngay.
- [ ] Ảnh hỏng/định dạng lạ báo lỗi rõ ràng, không treo.

## C2. Bộ chấm điểm chất lượng
- [ ] Thêm các file mẫu thật vào `eval/samples/` theo `eval/README.md` (tối thiểu 10 mẫu, gồm cả ảnh chụp điện thoại).
- [ ] Chạy `npm run eval:ocr`, ghi lại CER / WER / F1 số; đặt ngưỡng sát vào `eval/baseline.json`; chạy `node scripts/eval-ocr.mjs --check` trong CI.
- [ ] Kiểm tra tay màn hình rà soát trên trình duyệt thật (bố cục, cuộn, thao tác trên điện thoại): phần này mới được kiểm thử bằng DOM giả.

## C3. Hồ sơ sản phẩm (kiểm tra tự động: `npm run check:release`)
- [ ] Phiên bản `package.json` = `<meta name="app-version">`; CHANGELOG có mục cho bản này.
- [ ] Trang `terms.html` (gồm thông tin dữ liệu) đã được người có chuyên môn pháp lý rà soát.
- [ ] Bật **Private vulnerability reporting** (Settings → Code security) cho kho GitHub; điền `.github/FUNDING.yml` nếu muốn nhận ủng hộ.
- [ ] Ảnh chụp màn hình thật + mô tả ngắn trong README / trang cửa hàng (nếu đưa lên kho ứng dụng).

## D. Chất lượng đầu ra có thể hứa với khách
Chỉ ghi vào tài liệu bán hàng những con số đã đo ở mục C. Không hứa độ chính xác tuyệt đối; luôn nhắc đối chiếu số liệu.
