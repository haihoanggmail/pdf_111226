# HACHIHI DocScan Pro V3.6.2 — Scan First

**Đặc tả bàn giao sản phẩm, source code và tiêu chí nghiệm thu**  
**Phạm vi:** nâng cấp V3.5 Quick Scan & Tools; ưu tiên điện thoại, thao tác ít, scan rõ, chỉnh sửa không phá hủy ảnh gốc.  
**Trạng thái:** Release Candidate; cần nghiệm thu thiết bị thật trước khi cam kết thương mại.  
**Phản hồi:** https://forms.gle/Ba8PnMNAZ7yhskwt7

## 1. Mô tả yêu cầu

Ứng dụng web quét tài liệu cá nhân, hồ sơ doanh nghiệp, hóa đơn, giấy tờ hai mặt và bảng trắng. Người dùng mở web hoặc PWA, chụp từng trang, ứng dụng đề xuất mép giấy, làm phẳng, lọc ảnh, lưu từng trang và xuất tài liệu. Không yêu cầu đăng nhập, không sử dụng AI, OCR, chuyển Word/Excel hoặc máy chủ xử lý ảnh. Không mở rộng thành bộ công cụ văn phòng. Tất cả chức năng đang có được cung cấp miễn phí; không quảng cáo tích hợp trong ứng dụng, không đặt hạn mức số lượt quét. Giới hạn thực tế phụ thuộc thiết bị, trình duyệt, dung lượng và hosting.

**Ba tiêu chí sản phẩm:** (1) ít thao tác, (2) không mất nội dung hoặc dữ liệu một cách âm thầm, (3) chất lượng scan có thể tùy chỉnh và làm lại từ ảnh gốc.

## 2. Luồng hoạt động chính

1. Trang chủ → Quét từ camera (hoặc nút Scan nổi từ màn hình quản lý).
2. Mặc định Tài liệu, camera sau, quét liên tiếp bật, tự chụp tắt. Nhấn một lần để chụp một trang.
3. Ảnh gốc được chuẩn hóa JPEG, lưu trang gốc vào IndexedDB trước khi xử lý nặng. Chỉ báo đã lưu khi giao dịch thành công; nếu lỗi, thông báo và cung cấp khả năng xuất file trong phiên.
4. Nhận diện lại trên ảnh thực; chỉ tự cắt nếu tiêu chí hình dạng/độ tin cậy/biên giấy đạt. Nếu chưa chắc, giữ toàn ảnh và đánh dấu cần kiểm tra.
5. Làm phẳng phối cảnh; với tài liệu có đủ độ tin cậy, có thể tự căn nghiêng nhẹ khi bật. Dùng bộ lọc mặc định, giữ ảnh gốc. Lưu kết quả, hiện số trang và sẵn sàng chụp tiếp. Không mở màn hình sửa sau mỗi lần chụp khi quét liên tiếp bật.
6. Nhấn Hoàn tất → danh sách trang. Chạm một trang để sửa hoặc tiếp tục quét. Không bắt nhập tên file; tên tự sinh, có thể đổi.
7. Lưu PDF nhanh hoặc Chia sẻ nằm ngang hàng với Đổi tên. Mặc định PDF gộp, A4 giữ tỷ lệ, chất lượng cân bằng; thẻ đủ hai mặt ghép lên một A4. Xuất khác mở các lựa chọn chuyên sâu.
8. Mở lại từ Tài liệu sau F5 nếu kho lưu trữ còn nguyên; chỉnh sửa từng trang, quét bổ sung và xuất lại.

### Số thao tác mục tiêu

| Công việc | Số lần nhấn mục tiêu | Điều kiện |
|---|---:|---|
| Mở camera | 1 | Đã cấp quyền hoặc tính thêm bước cấp quyền lần đầu |
| Chụp mỗi trang | 1 | Quét liên tiếp, chờ báo đã lưu trước khi chụp tiếp |
| Quét 10 trang | 10 lần chụp | Không phải xác nhận từng ảnh; còn thao tác mở camera/hoàn tất |
| Lưu PDF | 1 | File nhỏ đã chuẩn bị hoặc trình duyệt cho tải ngay; tài liệu lớn có thể thêm bước tải |
| Mở menu chia sẻ | 1 | File đã chuẩn bị, Web Share hỗ trợ file PDF |
| Chỉnh sửa một trang | 1 để mở | Thao tác chỉnh và lưu phụ thuộc nhu cầu |

## 3. Công nghệ và kiến trúc

- HTML, CSS, JavaScript thuần, Canvas 2D; không framework, không build, không CDN bắt buộc.
- MediaDevices/getUserMedia; fallback camera hệ thống và nhập ảnh. Quyền camera chỉ dùng khi người dùng mở chức năng quét.
- ScanEngine: nhận diện tứ giác, đánh giá chất lượng, Homography + nội suy, lọc thích ứng, ước lượng nền sáng và Unsharp Mask. Không dùng OCR hoặc mô hình AI.
- Web Worker chạy nhận diện, biến đổi phối cảnh, xử lý ảnh và ước lượng góc nghiêng. Timeout 25 giây, lỗi worker được xử lý; fallback có thể giảm kích thước bản xử lý còn 2.200px cạnh dài, không giảm ảnh nguồn đã lưu. Việc xử lý fallback đồng bộ có thể chậm trên máy yếu.
- IndexedDB `hachihi-docscan-free-v3`, schema 2: lưu metadata/từng trang/Blob riêng; giữ tương thích V3.x. Service Worker cache riêng theo scope và version; localStorage lưu tùy chọn UI/quét.
- PDF tự tạo từ ảnh JPEG, ZIP dạng store có CRC32; không cần backend. Web Share API cho chia sẻ file thật, có tải xuống dự phòng.

### Sơ đồ file

| File | Trách nhiệm |
|---|---|
| `index.html` | App shell, CSS, 6 theme, camera, review/crop, thư viện, xuất file, cài đặt, hướng dẫn/điều khoản, xử lý UI nền |
| `app-v3.js` | Camera, nhận diện, quét liên tiếp, IndexedDB, worker client, sao lưu, PDF/ZIP, chia sẻ nhanh, quản lý phiên |
| `engine.js` | Thuật toán ảnh; bổ sung `filterWithTuning`, `estimateDeskew` |
| `image-worker.js` | Xử lý message `detect`, `warp`, `filter`, `deskew` |
| `tools-v35.js` | FAB Scan, menu loại quét, bảng trắng, kéo cạnh, menu tiện ích cũ; giữ tên file để dễ đối chiếu V3.5 |
| `scan-first.js` | V3.6: profile chụp, chỉnh ảnh thực, recipe, undo/redo, xem ảnh gốc, chuyển trang, lọc hàng loạt, lưu PDF nhanh |
| `sw.js`, `manifest.json`, `icons/` | PWA và tài nguyên offline |
| `_headers` | Header bảo mật bổ sung trên Cloudflare Pages; GitHub Pages không áp dụng |
| `gioi-thieu.html` | Trang giới thiệu sản phẩm, link mở ứng dụng và phản hồi |
| `README.md`, `DAC_TA_V3.6_SCAN_FIRST.md`, `NGHIEM_THU.md` | Tài liệu triển khai, đặc tả, nghiệm thu |

Script tải theo thứ tự engine → logic nền index → app-v3 → tools-v35 → scan-first → bootV3. Version asset và cache cùng `3.6.2`. Không thay tên các file lõi hoặc khóa IndexedDB nếu không có kế hoạch migration.

## 4. UI/UX Mobile First

### Trang chủ, thư viện và cài đặt
- Nền trắng chủ đạo, xanh dương #2563EB cho hành động chính; mặc định `blue` trên cài đặt mới. Các lựa chọn theme trước đó được giữ khi nâng cấp (không ép đổi mỗi lần mở). Có nút chọn lại HACHIHI Blue, nút Sáng/Tối và theo hệ thống.
- Một nút lớn Quét từ camera. Chọn ảnh/camera máy/công cụ trong Tùy chọn khác. Danh sách tài liệu gần đây và bản nháp đang làm.
- Thanh điều hướng: Quét, Tài liệu, Cài đặt, Giới thiệu. Scan nổi góc dưới bên phải trên màn hình quản lý; trong tài liệu, FAB quét thêm vào đúng tài liệu. Ẩn FAB trong camera, crop, review và xuất file để không che nút thao tác. Nếu còn bản nháp chưa lưu, mở lại bản nháp trước thay vì tự bỏ dữ liệu.
- Menu công cụ ưu tiên Tài liệu, CCCD, bảng trắng, nhập ảnh, camera máy. QR và nhãn thời gian cũ thu gọn dưới Tiện ích khác; không phát triển thêm các tính năng ngoài scan.
- Desktop có khung mô phỏng điện thoại, thiết bị cảm ứng dùng toàn màn hình. Cần kiểm tra chiều rộng 320/390/414px, màn hình thấp, tai thỏ, bàn phím ảo và xoay ngang.

### Camera
- Phía trên: đóng/quay lại, menu Tài liệu–CCCD–Bảng trắng, tự chụp, đèn pin nếu thiết bị hỗ trợ, menu tùy chọn.
- Thanh quét liên tiếp và chất lượng Nhanh/Chuẩn/HD; trạng thái ngắn, tránh che giấy. Với CCCD, thanh liên tiếp ẩn; chất lượng vẫn chỉnh qua menu camera.
- Lưới 3×3, tứ giác bám theo mép giấy khi đủ tin cậy, hướng dẫn ánh sáng/độ mờ/đặt đủ góc.
- Phía dưới: Chọn ảnh, nút chụp lớn, số trang đã quét, Hoàn tất. Không sử dụng ảnh demo, không tạo trang giả khi camera lỗi.
- Đổi loại quét sau khi có trang phải xác nhận tạo bộ mới; tài liệu cũ vẫn giữ. CCCD giới hạn hai mặt, hướng dẫn trước/sau.

### Kiểm tra/chỉnh sửa
- Vùng xem ảnh chiếm phần lớn diện tích còn lại; tác vụ chỉnh ảnh hiện đúng ngữ cảnh.
- Chỉnh góc, Xoay, Làm rõ, Tùy chỉnh, Căn nghiêng, Khử bóng, Chụp lại, Thêm. Kéo 4 góc/4 cạnh, kính lúp, chọn toàn ảnh; không cho tứ giác tự cắt chéo hoặc suy biến.
- Xem ảnh gốc / Xem bản scan để đối chiếu (không thay đổi file). Xoay 90° luôn dựng từ ảnh nguồn chuẩn hóa; không xoay lại JPEG của lần xoay trước.
- Hoàn tác/làm lại tối đa 12 trạng thái chỉnh sửa trong phiên chỉnh trang; gồm crop, xoay, lọc, chỉnh tay, căn nghiêng và khôi phục ảnh gốc. Lịch sử undo/redo không lưu lâu dài và không thay thế sao lưu. Khi chuyển trang hoặc thay ảnh, bắt đầu lịch sử mới.
- Lưu & trước / Lưu & sau lưu trang hiện tại rồi mở trang kế cận; giữ riêng từng trang. Nếu lỗi lưu không tự chuyển tiếp. Nút Lưu thay đổi rõ ràng.
- Các slider nằm trong bottom sheet, có preview thực ở tối đa 520px, debounce khoảng 110ms. Nhấn Áp dụng mới dựng bản kết quả và lưu; đóng sheet không áp dụng slider chưa xác nhận.

### Tài liệu và xuất file
- Danh sách trang đánh số, cảnh báo cần kiểm tra; sửa, nhân bản, xóa có xác nhận, sắp xếp, thêm ảnh, quét thêm, đổi tên và mở lại.
- Ba nút chính ngang hàng: Đổi tên — Lưu PDF — Chia sẻ. Xuất khác ở phía trên danh sách trang hoặc menu.
- Menu tài liệu: áp dụng bộ lọc tất cả trang, sao lưu riêng, xóa. Lọc hàng loạt xử lý tuần tự, lưu từng trang, giữ góc cắt và góc nghiêng; đặt lại slider theo bộ lọc mới sau khi xác nhận. Nếu lỗi, dừng và thông báo số trang đã hoàn tất.
- PDF nhanh mặc định chất lượng cân bằng, A4, tên tài liệu. Tài liệu tối đa 12 trang được chuẩn bị trước khi mở màn hình quản lý; chỉ khi đã tạo xong file thì một lần nhấn có thể tải/chia sẻ trực tiếp. Tài liệu lớn có thể cần xác nhận lần hai sau khi tạo file để giữ thao tác kích hoạt hợp lệ.
- Xuất khác: PDF gộp, mỗi trang một PDF, JPG; gom file riêng vào ZIP, chất lượng nhỏ/cân bằng/rõ nét, khổ A4/Letter/theo ảnh. CCCD hai mặt ghép A4 giữ tỷ lệ, kích thước vật lý mục tiêu theo chuẩn thẻ; phải đo trên bản in nếu có yêu cầu chính xác.
- Chia sẻ file thật qua hệ điều hành, không phải URL. Zalo/Gmail và ứng dụng khác chỉ xuất hiện nếu hệ điều hành/trình duyệt/app nhận loại file. Hủy chia sẻ không tự tải. Nếu không hỗ trợ, có nút tải.

## 5. Chất lượng quét, recipe và thông số

### Profile chụp

| Profile | Cạnh dài ảnh nguồn từ camera (tối đa) | Camera yêu cầu lý tưởng | Ghi chú |
|---|---:|---|---|
| Nhanh | 1.600px | 1600×1200 | Cho máy yếu |
| Cân bằng (mới mặc định) | 2.500px | 2560×1920 | Dùng hằng ngày |
| HD | 4.000px | 3840×2880 | Giữ ảnh nguồn lớn nếu camera cấp được; ảnh xử lý tối đa 3.200px |

Không phóng đại ảnh để giả HD. Camera web không bảo đảm độ phân giải yêu cầu, không tuyên bố bằng camera gốc. Camera máy và nhập ảnh vẫn hỗ trợ; ảnh nhập chuẩn hóa tối đa 3.000px theo đường nhập hiện tại. JPEG/PNG/WebP kiểm tra header, không quá 35 MiB, 32 MP và 12.000px mỗi chiều; HEIC không hỗ trợ trực tiếp. Ảnh nguồn là bản JPEG chuẩn hóa, không phải file RAW hoặc bản gốc bit-for-bit của camera. Khi Worker lỗi, bản làm rõ dự phòng có thể giảm cạnh dài xuống 2.200px; luôn giữ ảnh nguồn đã lưu.

### Recipe mỗi trang

| Trường | Ý nghĩa |
|---|---|
| `pid` | ID trang độc lập |
| `original` | Ảnh nguồn chuẩn hóa, không đổi khi chỉnh |
| `source` | Ảnh nguồn sau xoay 90° |
| `points` | 4 tọa độ chuẩn hóa [0..1] theo source |
| `base` | Ảnh sau chỉnh phối cảnh, chưa lọc |
| `result` | Bản hiển thị và xuất PDF/JPG |
| `rotation` | 0/90/180/270 |
| `fineAngle` | Nghiêng nhẹ -12° đến +12° |
| `filter` | Bộ lọc |
| `tuning` | Thông số chỉnh tay đã áp dụng |
| `detection`, `needsReview`, `warning`, `pendingCorners` | Trạng thái nhận diện và cần kiểm tra |

Góc nghiêng dựng với khung trắng mở rộng, không cắt góc nội dung để ép ảnh vào kích thước cũ. Bộ lọc và slider luôn dựng từ `base`; không lọc chồng nhiều lần trên `result`. Căn nghiêng tự động là phép ước lượng hướng dòng chữ dựa trên phân bố pixel, giới hạn góc nhỏ; chỉ dùng khi đủ tin cậy, bỏ qua ảnh không rõ hướng. Không nhận dạng được chiều đọc 180°/90° một cách chắc chắn nếu không OCR; người dùng xoay tay khi cần. Căn nghiêng tự động mặc định bật, có thể tắt ở cài đặt chất lượng. Không dùng cho CCCD hoặc bảng trắng khi tự xử lý.

### Bộ lọc và slider

| Bộ lọc | Mục đích |
|---|---|
| Ảnh gốc | Giữ ảnh đã cắt chưa lọc; xem ảnh gốc thực bằng nút Xem ảnh gốc |
| Tự nhiên | Sáng/màu nhẹ |
| Làm rõ | Cân bằng nền và tương phản chữ (mặc định cho cài đặt mới) |
| Trắng đen | Ngưỡng thích ứng theo vùng |
| Khử bóng | Bù sáng nền không đều |
| Giữ dấu & chữ ký | Bảo vệ màu mực |
| Hóa đơn | Làm rõ chữ in nhiệt |
| Ảnh xám | Giữ sắc độ, không giữ màu |

| Thông số | Miền giá trị | Mặc định |
|---|---:|---|
| Sáng | -50…50 | 0 |
| Tương phản | -40…80 | 0 |
| Sắc nét | 0…100 | 20 với Làm rõ; 0 với bộ lọc khác |
| Khử bóng bổ sung | 0…100 | 0 |
| Khử nhiễu | 0…100 | 0 |
| Bảo vệ màu | Boolean | Bật |
| Góc nghiêng | -12…12° | 0 hoặc góc ước lượng |

Trắng đen, ảnh xám và hóa đơn vốn loại màu: tùy chọn bảo vệ màu không thể giữ dấu màu trên các bộ lọc đó. Một số slider có tác dụng khác nhau theo preset. Hướng dẫn dùng Tự nhiên hoặc Giữ dấu & chữ ký khi cần màu. Không cam kết khử hết bóng hoặc giữ nét nếu ảnh đầu vào bị cháy sáng, mất nét, thiếu góc.

## 6. Dữ liệu, phục hồi và quyền riêng tư

- IndexedDB giữ tên và schema từ V3.5. Mỗi tài liệu, trang, Blob là record độc lập, chỉ đọc Blob theo nhu cầu. Lưu metadata và dữ liệu ảnh cần thiết trong giao dịch có revision; chống ghi đè lặng lẽ từ tab khác. Tối ưu thumbnail theo vùng nhìn thấy, giải phóng URL khi không dùng.
- `fineAngle` và `tuning` là trường tùy chọn trong metadata, không cần tăng version DB. Đọc bản cũ thiếu trường thì dùng mặc định. Sao lưu ZIP giữ các trường mới, phục hồi kiểm tra miền giá trị trước khi dùng.
- Tự lưu mỗi ảnh gốc trước xử lý. Sau F5, ảnh đã commit vẫn có thể mở nếu trình duyệt còn dữ liệu. Khi mất mạng, SW phục vụ cache nếu đã hoàn thành cache lần đầu. Cache ứng dụng khác với kho tài liệu; không xóa IndexedDB khi thay SW.
- Gói backup lưu trực tiếp JPEG + JSON có CRC; giới hạn 250 MiB, 16.000 mục, chỉ mục 16 MiB, tối đa 2.000 tài liệu/10.000 trang trong một gói. Tách sao lưu nếu vượt giới hạn; file không mã hóa.
- Không gửi ảnh hoặc dữ liệu hồ sơ lên máy chủ. Không analytics mới. Phản hồi mở Google Form do người dùng chủ động nhấn; không gửi file scan qua form. Hosting/Google có thể xử lý thông tin kết nối. Lưu cục bộ không bảo đảm vĩnh viễn; lưu PDF và backup quan trọng, không coi PWA là cloud backup.
- Cần HTTPS, quyền camera và kiểm tra CSP trên hosting thật. Không thêm tài khoản, đồng bộ, API AI. Không cấp giấy phép phân phối thương mại mặc định nếu chủ sở hữu chưa phê duyệt.

## 7. Giá trị mặc định và migration

| Cài đặt | Mặc định khi cài mới | Khi nâng cấp |
|---|---|---|
| Theme | HACHIHI Blue & White | Giữ lựa chọn trước; có thể chọn lại Blue |
| Loại quét | Tài liệu | Tài liệu đang mở giữ loại cũ |
| Liên tiếp | Bật | Giữ tùy chọn đã lưu |
| Tự chụp | Tắt | Giữ tùy chọn đã lưu |
| Profile chụp | Cân bằng | Cài đặt mới; lưu localStorage |
| Tự căn nghiêng | Bật, chỉ khi đủ tin cậy | Có thể tắt |
| Bộ lọc | Làm rõ | Giữ lựa chọn đã lưu |
| PDF nhanh | Gộp, A4, cân bằng | Không thay đổi dữ liệu cũ |
| Lưu nháp | IndexedDB | Không xóa hoặc đổi origin |

## 8. Hướng dẫn sử dụng nhanh

**Quét nhiều trang:** mở camera → chụp từng tờ → chờ trạng thái Đã lưu → chụp trang tiếp theo → Hoàn tất → Lưu PDF hoặc Chia sẻ. Muốn kiểm tra ngay mỗi ảnh, tắt Liên tiếp. Muốn tự chụp, bật Tự chụp và thay từng tờ; có thể chụp tay nếu hai tờ quá giống nhau.

**Chỉnh một trang:** Tài liệu → mở bộ hồ sơ → chạm ảnh trang → Chỉnh góc/Xoay/Làm rõ/Tùy chỉnh/Căn nghiêng → Áp dụng hoặc xác nhận → Lưu thay đổi. Dùng Xem ảnh gốc để so sánh. Lưu & trước/sau giúp lưu rồi chuyển trang. Muốn áp dụng bộ lọc cho toàn bộ bộ hồ sơ: menu tài liệu → Làm rõ tất cả trang → chọn bộ lọc → xác nhận.

**Quét CCCD:** chọn CCCD trên camera, quét mặt trước và mặt sau; kiểm tra từng mặt; Lưu PDF hoặc Chia sẻ sẽ ghép hai mặt lên A4 nếu đủ. Cần kiểm tra tỷ lệ và đầy đủ thông tin.

**Khôi phục:** mở Tài liệu hoặc Tiếp tục trang đang chỉnh. Nếu chuyển tên miền/đổi máy, phải sao lưu ZIP rồi phục hồi. Không xóa dữ liệu web để cập nhật phiên bản.

## 9. Triển khai và vận hành

1. Giải nén gói, upload toàn bộ nội dung và thư mục `icons/`. Không cần npm, build command hoặc secret.
2. Hosting tĩnh qua HTTPS. GitHub Pages dùng cho tiện ích miễn phí nếu phù hợp điều khoản; Cloudflare Pages là lựa chọn cho triển khai khác tùy điều khoản. Giữ tên miền hiện tại để giữ IndexedDB.
3. `index.html` là app; `gioi-thieu.html` là trang giới thiệu. Nếu đặt trang giới thiệu ở domain riêng, đổi link mở app thành URL app thật.
4. Backup trước cập nhật; đóng tab cũ, mở lại để SW phiên bản mới hoạt động. Kiểm tra trạng thái offline. Không xóa cache toàn domain hoặc dữ liệu trình duyệt.
5. Kiểm tra camera, lưu ảnh, xuất file, chia sẻ, offline theo `NGHIEM_THU.md`. Nếu lỗi, lưu bản sao tài liệu trước rồi xử lý/rollback. Không sử dụng phiên bản trước làm rollback nếu không kiểm tra tương thích dữ liệu và recipe mới.

## 10. Điều kiện nghiệm thu và phạm vi không làm

- Bắt buộc: Android Chrome, iPhone Safari, camera thật, 50–100 trang, thư viện 500 trang, F5/offline, hết quota, hai tab, bản sao ZIP, PDF và Zalo thật; không đánh dấu đạt từ mô phỏng. Kiểm thử ảnh nền trắng/tối, hóa đơn dài, dấu đỏ/chữ ký xanh, giấy nghiêng, hình trắng và bóng.
- Mục tiêu trên điện thoại tầm trung (chưa đo): mở từ cache ≤2s, preview sau chụp ≤1s, xử lý/lưu một trang cân bằng ≤2–3s trong điều kiện thông thường; 50 trang không crash. Chất lượng HD và các bộ lọc chuyên sâu có thể chậm hơn; đo thực tế và ghi model/OS/trình duyệt.
- Không làm OCR, AI, dịch, Word/Excel/PPT, giải công thức, cloud sync, tài khoản, thanh toán, license online. QR và nhãn thời gian là tiện ích cũ đã thu gọn; không đưa vào mục tiêu phát triển mới.
- Bản này có source đầy đủ, không phải chứng nhận production/commercial. Checklist thật phải hoàn thành trước cam kết chất lượng hoặc bán thương mại.


---
## Phụ lục V3.6.2 – Cải tiến chất lượng ảnh và camera
Xem `MO_TA_CAI_TIEN_V3_6_2.md` cho mô tả đầy đủ. Tóm tắt: (1) chuẩn hóa nền giấy bằng phép đóng hình thái + chia + tự cân mức trắng/đen cho các bộ lọc magic/deshadow/signature/receipt; (2) lấy nét/phơi sáng liên tục, chạm để lấy nét, ImageCapture.takePhoto có kiểm tra khớp khung; (3) toast cảnh báo ảnh mờ; (4) storage.persist; (5) version/cache 3.6.2. Không đổi schema IndexedDB (vẫn schema 2) và không đổi định dạng backup ZIP.


---
## Phụ lục V3.7.0–V3.7.1 – Final Scan Edition
Xem `MO_TA_CAI_TIEN_V3_7.md`. Tóm tắt: (1) `analyzePageKind` phân loại trang từ ảnh gốc, quyết định gain/cân mức/white knee; (2) mực màu giữ sắc độ, giới hạn tăng bão hòa 8%; (3) `scoreQuad` ngưỡng thích nghi + ứng viên san phẳng ánh sáng trong `detectDocumentFromRGBA`; (4) HD capture = 3.200 px; takePhoto chỉ khi khung hình video chưa đạt giới hạn, timeout 1,2 s, tắt cả phiên sau lỗi; (5) chạm lấy nét có `pointsOfInterest`; (6) làm mượt khung nhận diện; (7) `waitSteady36`; (8) kéo cạnh chặn bằng chia đôi thay vì từ chối; (9) `encodePages36` nén PDF theo dung lượng. Không đổi schema IndexedDB (schema 2) và định dạng backup ZIP.
V3.7.1 bổ sung: trang dùng bộ lọc Trắng đen xuất PDF dạng ảnh 1 bit `/DeviceGray` `/BitsPerComponent 1` `/FlateDecode` (cần `CompressionStream`, không có thì dùng JPEG); giới hạn dung lượng áp dụng cả lưu JPG; giới hạn ảnh nhập, chụp cũ và công cụ QR/nhãn thời gian cùng 3.200 px.
