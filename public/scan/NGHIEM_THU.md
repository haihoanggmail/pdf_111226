# Checklist nghiệm thu HACHIHI DocScan Pro V3.7.1

**Trạng thái: Release Candidate.** Kết quả bên dưới phản ánh đúng các ca đã chạy, không phải chứng nhận sẵn sàng thương mại.

## A. Kết quả kiểm tra trong môi trường phát triển
- [x] Source V3.5 đối chiếu byte-for-byte với ZIP đầu vào; nâng cấp trên source thật.
- [x] Kiểm tra cú pháp Node.js toàn bộ JavaScript, script inline.
- [x] Engine: dữ liệu ảnh mô phỏng nghiêng +3° ước lượng góc chỉnh -3°; ảnh trắng không tự căn nghiêng; lọc tùy chỉnh tạo kết quả khác, không sửa mảng ảnh đầu vào.
- [x] Chromium mô phỏng 320×568, 390×844 và 1440×900: Blue mặc định, Scan nổi không đè footer, không tràn ngang, QR/nhãn thời gian thu gọn, nút chất lượng chụp hiện.
- [x] Chromium mô phỏng: preview slider, áp dụng độ sáng 20 và góc 3°, undo/redo, xem ảnh gốc, lưu và sang trang thứ hai; trang thứ hai không bị áp dụng thông số trang thứ nhất.
- [x] Chromium mô phỏng: áp dụng bộ lọc trắng đen cho 2 trang; giữ góc nghiêng, đặt lại slider đúng quy định, tạo PDF `/Count 2`, nút Lưu PDF hoạt động.
- [x] Chromium mô phỏng: gọi luồng quét liên tiếp 3 ảnh, không rời camera; chỉnh trang 2, tạo ZIP, phục hồi 3 trang với góc 2,4° và sáng 12; PDF phục hồi đủ 3 trang (`/Count 3`).
- [x] Chromium mô phỏng: không phát hiện pageerror trong các ca đã nêu.

- [x] V3.6.1 (Node, ảnh tổng hợp có bóng mềm, chữ dày và chữ mờ): so sánh bộ lọc cũ/mới, xem `MO_TA_CAI_TIEN_V3_6_2.md` mục 4.
- [x] V3.6.1 (Chromium + camera giả của Chromium, phục vụ qua http://localhost): mở camera 2560×1920, chạm lấy nét không lỗi, chụp và lưu 1 trang, lời gọi persist được thực hiện, không có pageerror; bộ lọc qua worker làm hai mép giấy có bóng cùng về trắng 255.
- [x] V3.6.2 (Chromium, chuột thật): kéo cạnh dọc theo cạnh giữ nguyên hướng 4 cạnh, kéo góc đúng, kéo cực đoan không hỏng tứ giác.
- [x] V3.7.0 (Node, ảnh tổng hợp): xám đồng nhất 40/70/100 không còn bị làm trắng; con dấu 200,40,50 ra 199,38,47; giấy màu giữ tông; trang tối chữ sáng giữ nguyên; nhận diện giấy trắng nền sáng độ chênh 8–20 mức tăng từ 3/48 lên 33/48 ca đáng tin cậy, 0/60 dương tính giả. Số liệu đầy đủ ở `MO_TA_CAI_TIEN_V3_7.md`.
- [x] V3.7.0 (Chromium, camera giả): chụp tay có chờ ổn định, làm mượt khung, kéo cạnh chặn ở biên ảnh, xuất PDF 3 trang nhiễu: giới hạn 1 MB ra 0,83 MB, 2 MB ra 1,68 MB; không có pageerror.
- [x] V3.7.1 (Chromium + qpdf/pypdf/pdftoppm): trang Trắng đen xuất PDF 1 bit Flate 21 KB (JPEG cùng trang 808 KB), qpdf không báo lỗi, ảnh đọc ra 1654×2339 một bit, chữ tiếng Việt có dấu render sắc nét ở 150 dpi; lưu JPG với giới hạn 1 MB cho ra 877 KB và 808 KB.
- [ ] V3.6.1–V3.7.1: nhánh takePhoto chưa được xác nhận trên camera thật (camera giả không đi vào nhánh này, nhánh dự phòng khung hình video được xác nhận).

**Phương pháp/giới hạn:** Chromium chặn điều hướng localhost (`net::ERR_BLOCKED_BY_ADMINISTRATOR`). Các ca UI dùng nội dung nội tuyến, bỏ CSP, mô phỏng `persistState` thành công và Worker không khả dụng để kiểm tra đường fallback. Ảnh được tạo bằng Canvas; không sử dụng camera thật. Ca backup kiểm tra logic ZIP và metadata, không xác nhận ghi IndexedDB. Kiểm tra số trang PDF qua header/nội dung PDF, không thay thế đọc/in bằng phần mềm độc lập. Không đo hiệu năng thực tế hoặc khẳng định mọi bộ lọc đạt chất lượng thương mại.

## B. Nghiệm thu bắt buộc trước public chính thức hoặc bán (chưa chạy)

| ID | P | Cách kiểm thử | Kết quả cần đạt |
|---|---|---|---|
| UX-01 | P0 | Mở 320/390/414px, lần cài mới, thử 6 theme, xoay ngang | Blue mặc định; mọi chữ/nút đọc được, không tràn/che thao tác |
| UX-02 | P0 | Người mới mở app, quét 10 trang, hoàn tất | Không bắt xác nhận sau mỗi ảnh; có nút quét và số trang rõ |
| UX-03 | P1 | Scan nổi từ trang chủ/thư viện/cài đặt/giới thiệu/tài liệu | Quét nhanh; tài liệu đang mở quét thêm đúng chỗ, không bỏ draft |
| UX-04 | P1 | Vào review, crop, export, camera, sheet | FAB ẩn khi xung đột; điều khiển không che giấy |
| UX-05 | P1 | Kiểm tra nút Lưu PDF, Chia sẻ, Đổi tên | Ba chức năng ngang hàng, Xuất khác dễ tìm |
| CAM-01 | P0 | Android Chrome và iPhone Safari HTTPS | Camera sau mở, xin quyền rõ, nút chụp, đèn pin tùy hỗ trợ |
| CAM-02 | P0 | Từ chối quyền, mở lại; khóa màn hình, chuyển app | Không ảnh giả, có camera máy/chọn ảnh, không treo hoặc quên dừng camera |
| CAM-03 | P0 | Quét 50 trang rồi 100 trang, mỗi trang một lần chụp | Đủ số trang, đúng thứ tự, không crash; ghi thời gian/RAM |
| CAM-04 | P0 | Tự chụp 2 trang giống bố cục, lật/thay giấy, giữ yên | Không bỏ sót âm thầm; luôn có chụp tay để tiếp tục |
| CAM-05 | P1 | Đổi Tài liệu/CCCD/Bảng trắng sau khi có trang | Hỏi xác nhận; không trộn trang hoặc bỏ tài liệu cũ |
| CAM-06 | P1 | Nhanh/Chuẩn/HD, camera cấp độ phân giải khác | Hiển thị cài đặt, giới hạn cạnh dài, không tuyên bố HD giả |
| IMG-01 | P0 | Giấy trên nền trắng/tối/họa tiết, giấy thiếu góc | Không tự cắt nếu độ tin cậy thấp; ảnh nguồn giữ nguyên |
| IMG-02 | P0 | Hợp đồng, hóa đơn bóng tay, mờ, chữ nhỏ, dấu đỏ/chữ ký xanh | Cảnh báo phù hợp; kiểm tra trực quan độ rõ và bảo toàn nội dung |
| IMG-03 | P1 | Kéo 4 góc/4 cạnh, kính lúp, kéo chéo | Điều khiển cảm ứng tốt; không lưu tứ giác sai |
| IMG-04 | P1 | Xoay 4 lần, căn nghiêng ±12°, khôi phục ảnh gốc | Không giảm chất lượng do xoay JPEG lặp; không cắt nội dung ở góc |
| IMG-05 | P1 | Ảnh trống, ảnh màu, chữ nghiêng nhẹ, ảnh 180° | Không tự xoay lớn sai; có chỉnh tay, bật/tắt căn nghiêng |
| IMG-06 | P1 | Từng slider, Đặt lại, Áp dụng, đóng sheet | Preview phản ánh thuật toán, không lưu khi chưa áp dụng |
| IMG-07 | P1 | Worker thật, lỗi worker, timeout, HD | Không treo; fallback có cảnh báo giảm kích thước khi áp dụng, giữ nguồn |
| EDIT-01 | P0 | Sửa trang 2/5, xem nguồn, undo/redo, Lưu & sau | Trang 2 đúng, trang khác không đổi; không chuyển nếu lưu lỗi |
| EDIT-02 | P1 | Đổi tên, nhân bản, xóa, sắp xếp, quét thêm | Đúng ID/thứ tự, không nhầm tài liệu |
| EDIT-03 | P1 | Lọc hàng loạt 10/50 trang, ép lỗi ở trang giữa | Giữ hình học từng trang; báo số trang thành công; dừng khi lỗi |
| DATA-01 | P0 | Nâng cấp V3.5 trên cùng origin có tài liệu cũ | Đọc được toàn bộ; field thiếu dùng mặc định, không xóa kho |
| DATA-02 | P0 | F5 sau 10 trang; F5 trong lúc lọc | Trang đã commit còn; ảnh gốc đã commit có thể phục hồi |
| DATA-03 | P0 | Tắt mạng, F5, mở lại PWA khi cache đủ | App và tài liệu đã lưu hoạt động offline |
| DATA-04 | P0 | Giả lập hết quota, lỗi DB, đóng tab | Không báo lưu thành công sai; có xuất file dự phòng |
| DATA-05 | P0 | Hai tab cùng origin sửa cùng tài liệu | Phát hiện revision xung đột, không ghi đè lặng lẽ |
| DATA-06 | P1 | F5 sau chỉnh slider/góc nghiêng, mở lại trang | Đúng recipe mới và ảnh kết quả; undo lịch sử phiên không cần tồn tại |
| PERF-01 | P0 | Thư viện có 500 trang, mở trang chủ/thư viện | Không đọc tất cả Blob nguồn lúc mở; đo RAM, tốc độ |
| PERF-02 | P1 | Chỉnh liên tục, xem preview, mở/đóng 20 lần | Không tăng RAM vô hạn, không cập nhật preview stale |
| EXP-01 | P0 | PDF 1/10/50/100 trang, đọc độc lập, kiểm thứ tự | Đủ trang, đúng tên, chữ/ảnh rõ, A4 không kéo giãn |
| EXP-02 | P0 | CCCD đủ 2 mặt, in A4, kiểm tra tỷ lệ | Đủ nội dung; đo kích thước thẻ theo nhu cầu |
| EXP-03 | P1 | PDF riêng/JPG/ZIP, khổ giấy, 3 chất lượng | File hợp lệ, đủ trang, không chặn tải hàng loạt âm thầm |
| SHARE-01 | P0 | Android/iPhone chia sẻ file thật qua Zalo/Gmail | Mở share sheet nếu tương thích; gửi được PDF thật, tên đúng |
| SHARE-02 | P0 | Hủy chia sẻ, trình duyệt không hỗ trợ, file lớn | Hủy không tự tải; có nút tải/chia sẻ lại, không mất file |
| ZIP-01 | P0 | Sao lưu và phục hồi trang mới/cũ, recipe, mode | Đủ nguồn/kết quả/góc/slider; không hỏng kho hiện có |
| ZIP-02 | P0 | ZIP lỗi CRC, schema, >250 MiB, >giới hạn | Từ chối rõ ràng; gói do app tạo không vượt giới hạn phục hồi |
| SEC-01 | P0 | Nhập JPG/PNG/WebP, file sai header, >32MP, HEIC | Cảnh báo đúng; không crash hoặc nạp không giới hạn |
| SEC-02 | P0 | Network/CSP trên hosting thật | Không gửi ảnh/tên/nội dung hồ sơ ra mạng; form chỉ mở khi nhấn |
| PWA-01 | P0 | Cài PWA, cache đủ, update từ V3.5 | Không xóa kho tài liệu; không xóa cache app khác |
| DOC-01 | P1 | Hướng dẫn, Giới thiệu, Điều khoản, Google Form | Nội dung chính xác; form Ba8PnMNAZ7yhskwt7 |
| CAM-07 | P0 | Android Chrome: chụp 10 trang, so ảnh takePhoto với khung hình video | Khung ảnh khớp bản xem trước, không lệch hướng, ảnh nét hơn hoặc bằng; nếu lệch thì tự dùng khung hình |
| CROP-01 | P1 | Kéo từng cạnh ở đầu/giữa/cuối cạnh bằng ngón tay trên 320/390 px, kéo sát góc, kéo ra ngoài ảnh | Không kéo nhầm góc, tứ giác không hỏng, cạnh kề giữ hướng |
| FILT-01 | P0 | 20 ảnh thật gồm trang tối, giấy xám, giấy màu (vàng, xanh), ảnh thường, bảng trắng thiếu sáng. Làm rõ bằng V3.6.2 và V3.7.0 | Trang tối và ảnh thường không bị trắng hóa; giấy màu giữ tông; giấy trắng vẫn sạch; ghi lại ca phân loại sai |
| FILT-02 | P0 | Hợp đồng thật có dấu đỏ, dấu tròn xanh, chữ ký bút bi xanh và đen. So màu in/màn hình | Màu đỏ/xanh gần bản gốc, không rực quá, chữ ký còn nét mảnh |
| DET-01 | P1 | Giấy trắng trên bàn trắng, bàn gỗ sáng, vải sáng; có và không có bóng | Khung đúng khi độ chênh đủ; khi không chắc thì giữ toàn ảnh và báo, không cắt sai |
| CAM-09 | P1 | Chế độ HD, quét liên tiếp 10 trang trên Android Chrome và iPhone; đo thời gian mỗi trang | Mỗi trang không chờ takePhoto vô ích; ghi thời gian |
| CAM-10 | P1 | Chạm lấy nét ở góc và giữa khung, chụp chữ nhỏ ở gần | Vòng lấy nét đúng chỗ chạm; thiết bị không hỗ trợ thì không lỗi |
| CAM-11 | P2 | Chụp tay khi đang rung nhẹ; xem khung nhận diện khi di chuyển máy | Ít ảnh mờ hơn; khung không giật |
| CROP-02 | P2 | Kéo cạnh ra ngoài ảnh bằng ngón tay | Cạnh dừng ở biên, không đứng im, không hỏng khung |
| EXP-04 | P1 | PDF 10 trang tài liệu thật với giới hạn 1/2/5/10 MB, đọc ở 100% | Dung lượng không vượt giới hạn; chữ vẫn đọc được; báo rõ khi không nén tới mức yêu cầu được |
| EXP-05 | P1 | PDF có trang Trắng đen (1 bit Flate) mở bằng Chrome, Acrobat, Xem trước trên iPhone/Mac, Zalo, Gmail xem trước, in thử | Hiển thị đủ trang, chữ rõ, nền trắng, không đảo màu; trình duyệt không có CompressionStream tự dùng JPEG |
| CAM-08 | P1 | Chạm lấy nét trên Android/iPhone, chụp chữ nhỏ ở gần | Không lỗi khi thiết bị không hỗ trợ; chữ nét hơn khi có hỗ trợ |
| IMG-08 | P0 | 20 ảnh thật: hóa đơn bóng tay, giấy nền tối, bóng đổ, chữ mờ, con dấu đỏ, chữ ký xanh | Nền trắng đều, chữ mờ vẫn đọc được, con dấu/chữ ký giữ màu, không quầng sáng quanh đoạn chữ dày |
| DATA-07 | P1 | Safari iPhone (trình duyệt và PWA đã cài), Chrome Android: kiểm tra `storage.persisted()` sau lần lưu đầu | Ghi nhận kết quả thật; không báo lưu bền nếu chưa được cấp |
| LEGAL-01 | P0 | Phê duyệt quyền source, phân phối, điều khoản, hosting | Chủ sở hữu xác nhận trước khi bán hoặc cam kết dịch vụ |

P0: chặn phát hành chính thức nếu fail. P1: cần sửa hoặc ghi nhận giới hạn chấp nhận được. Mỗi ca cần ghi: ngày, model, OS, browser, bản app, dữ liệu đầu vào, kết quả PASS/FAIL/BLOCKED, ảnh/log không chứa thông tin nhạy cảm, người kiểm thử. Chỉ đánh PASS khi thử thực tế. Không thay thế kiểm thử thực bằng kết quả mô phỏng.
