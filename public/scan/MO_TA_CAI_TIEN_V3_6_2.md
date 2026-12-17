# HACHIHI DocScan Pro V3.6.2 — Mô tả chi tiết cải tiến

Bản nâng cấp trực tiếp từ V3.6.0 (Scan First). Gồm cải tiến chất lượng ảnh và camera (mục 2, 3) và nâng cấp kéo cạnh trong màn hình cắt (mục 3.5). Mục tiêu: **quét nhanh gọn, ưu tiên điện thoại, chất lượng trang scan tốt ngay từ nút mặc định**. Không thêm OCR, AI, chuyển Word/Excel. Không bỏ tính năng nào; giao diện không đổi.

> **Trạng thái:** Release Candidate. Các kết quả bên dưới là kiểm thử trong môi trường phát triển (ảnh tổng hợp, camera giả của Chromium). **Chưa nghiệm thu trên điện thoại thật.** Xem mục 8.

---

## 1. Tóm tắt thay đổi

| # | Hạng mục | File | Tác dụng |
|---|---|---|---|
| 1 | Chuẩn hóa nền giấy bằng phép chia | `engine.js` | Nền trắng đều, hết bóng đổ, không quầng sáng quanh đoạn chữ dày |
| 2 | Tự cân mức trắng/đen từng trang | `engine.js` | Một nút "Làm rõ" cho kết quả ổn định, chữ mờ đậm hơn, ít phải chỉnh slider |
| 3 | Kéo trắng nhẹ (white knee) | `engine.js` | Nhiễu xám nhạt trên giấy về trắng hẳn, không ảnh hưởng chữ xám |
| 4 | Lấy nét, phơi sáng, cân bằng trắng liên tục | `scan-first.js`, `index.html` | Giảm ảnh mờ/tối khi chụp gần |
| 5 | Chạm màn hình để lấy nét lại | `scan-first.js` | Có vòng lấy nét; tự bỏ qua nếu máy không hỗ trợ |
| 6 | `ImageCapture.takePhoto()` có kiểm tra | `scan-first.js`, `app-v3.js` | Ảnh nguồn nét hơn trên Chrome Android; luôn có dự phòng khung hình video |
| 7 | Toast cảnh báo ảnh mờ | `app-v3.js` | Nhắc chụp lại ngay khi quét liên tiếp |
| 8 | Xin lưu bền `storage.persist()` | `app-v3.js` | Giảm nguy cơ trình duyệt dọn tài liệu |
| 9 | Kéo cạnh dọc theo toàn bộ cạnh, hai cạnh kề giữ nguyên hướng | `index.html` | Căn thẳng tài liệu bằng cách kéo 4 cạnh như kéo 4 đường thẳng |
| 10 | Nâng version/cache 3.6.2 | `sw.js`, `image-worker.js`, `index.html`, `app-v3.js` | Buộc client tải engine mới |

Không đổi: schema IndexedDB (vẫn schema 2), định dạng backup ZIP, thuật toán phát hiện giấy, thuật toán căn nghiêng, xuất PDF/JPG/ZIP, giao diện.

---

## 2. Bộ lọc làm sạch trang (`engine.js`)

Áp dụng cho các bộ lọc dùng cùng một đường xử lý: **Làm rõ (magic), Khử bóng (deshadow), Chữ ký (signature), Hóa đơn (receipt)**. Bộ lọc `original`, `gray`, `bw`, `natural` giữ nguyên.

### 2.1. Vấn đề của V3.6.0
- Nền giấy được ước lượng bằng cách **làm mờ trung bình** kênh sáng nhất. Vùng nhiều chữ có trung bình thấp hơn thực tế, nên bị tăng sáng quá tay (quầng sáng, chữ xám mờ bị "ăn" mất), trong khi vùng bóng đậm vẫn còn xám vì gain bị chặn thấp.
- Không có bước cân mức theo từng trang, nên kết quả phụ thuộc nhiều vào độ sáng gốc.

### 2.2. Cách làm mới
1. **Ước lượng nền giấy** (`estimatePaperBackground`):
   - thu nhỏ ảnh về tối đa khoảng 360 px cạnh dài (trung bình khối của kênh sáng nhất);
   - **grey dilation** (phép giãn mức xám, tách theo hai chiều) với nhân bán kính 3 điểm ảnh nhỏ, làm nét chữ biến mất thay vì kéo thấp ước lượng nền;
   - làm mờ box rồi **nội suy song tuyến** về kích thước đầy đủ.
   Chi phí thấp vì làm trên ảnh nhỏ.
2. **Chuẩn hóa bằng phép chia:** mỗi điểm ảnh nhân với `250 / nền cục bộ` (nền tối thiểu 60). Gain tối đa: Làm rõ 2,8; Khử bóng 3,2; Hóa đơn 3,0. Độ pha trộn: Khử bóng 100%, các bộ lọc còn lại 94%.
3. **Tự cân mức theo histogram của chính trang:** điểm trắng = phân vị 97%, điểm đen = phân vị 0,5% (tối đa 70). Bỏ qua bước này nếu trang tối (trung vị dưới 110) hoặc khoảng trắng–đen dưới 60, để không phá ảnh không phải giấy.
4. **Đường cong tương phản** như cũ (pivot 168 cho Làm rõ, 178 cho các bộ lọc khác), cộng thêm **white knee**: giá trị trên 232 được kéo dốc gấp 3 lần để nhiễu giấy gần trắng thành trắng hẳn; vùng xám nhạt hơn 232 không đổi.
5. **Bảo vệ mực màu** giữ nguyên logic cũ (độ bão hòa trên 0,24, độ sáng dưới 235): con dấu đỏ, chữ ký xanh đi qua nhánh riêng, không bị chuyển xám.

Hệ quả cần biết: con dấu đỏ thường **đậm và bão hòa hơn** bản cũ (xem 4.2). Slider Sáng/Tương phản/Độ nét/Khử nhiễu/Khử bóng và công tắc Bảo vệ màu vẫn hoạt động như trước.

---

## 3. Camera

### 3.1. Lấy nét, phơi sáng, cân bằng trắng liên tục (`tuneTrack36`)
Ngay sau khi camera chạy, đọc `getCapabilities()` rồi đặt `focusMode`, `exposureMode`, `whiteBalanceMode` = `continuous` cho những chế độ thiết bị có. Mọi lệnh bọc `try/catch`, thiết bị không hỗ trợ thì bỏ qua im lặng.

### 3.2. Chạm để lấy nét
Chạm vào khung xem trước (không phải nút) hiện vòng tròn trắng khoảng 0,5 giây và gửi `focusMode: 'single-shot'` nếu có; sau 1,3 giây quay lại `continuous`.

### 3.3. `ImageCapture.takePhoto()` (Chrome Android)
Khi bấm chụp, app **vẫn lấy khung hình video trước** làm dự phòng, sau đó thử `takePhoto()` (timeout 2,5 giây). Ảnh `takePhoto` chỉ được dùng khi **đồng thời**:
- tỉ lệ khung hình lệch dưới 3% so với video (đảm bảo ảnh chụp trùng khung đã xem, đúng hướng);
- có nhiều hơn ít nhất 25% điểm ảnh so với khung hình video;
- sau khi giảm về giới hạn Nhanh/Chuẩn/HD (1.600/2.500/4.000 px) vẫn lớn hơn ảnh dự phòng.

Nếu một điều kiện không đạt, hoặc trình duyệt không hỗ trợ (iPhone Safari, Firefox), hoặc lỗi/timeout, app dùng khung hình video như V3.6.0. Trên iPhone, nút "Dùng camera điện thoại" vẫn là đường cho ảnh nét nhất.

### 3.4. Cảnh báo mờ
Engine đã tính độ nét (Laplacian) và gắn cờ "Ảnh có thể bị mờ" lên trang. Từ V3.6.2, ở chế độ quét liên tiếp còn hiện toast **"Ảnh hơi mờ · nên chụp lại trang này"** ngay sau khi lưu. Ngưỡng mờ không đổi (6,5).

### 3.5. Kéo cạnh trong màn hình "Chỉnh phạm vi cắt"
Màn hình cắt đã có kéo 4 góc từ trước. V3.6.2 nâng cấp phần kéo 4 cạnh:
- **Chạm ở bất kỳ điểm nào dọc theo cạnh** (trong khoảng 28 px) là kéo được cả cạnh, không còn phải bắt đúng chấm nhỏ ở giữa. Gần góc (trong 30 px) thì ưu tiên kéo góc.
- **Cách di chuyển mới:** cạnh được kéo **đi song song** với chính nó (không xoay), hai góc của cạnh trượt dọc theo hai cạnh kề. Nhờ đó hai cạnh kề và cạnh đối diện **giữ nguyên hướng**. Bản cũ đẩy hai góc theo phương vuông góc nên làm xoay các cạnh kề.
- Cách dùng: kéo từng cạnh vào sát mép giấy, tức là canh lại 4 đường thẳng, rồi bốn góc tự nằm đúng giao điểm.
- Chấm cạnh to hơn (khoảng 42×12 px) và xoay theo hướng cạnh (cạnh trái/phải là chấm dọc). Kính lúp hiện ở giữa cạnh khi kéo.
- Nếu kéo làm tứ giác không hợp lệ, hai cạnh kề gần song song, hoặc góc ra ngoài ảnh thì chuyển động đó bị bỏ qua, tứ giác không bị hỏng.
- Văn bản hướng dẫn: "Kéo góc, hoặc chạm dọc theo cạnh để kéo cả cạnh".

Kiểm thử mô phỏng (Chromium, thao tác chuột thật): kéo cạnh trên ở 30% chiều dài 30 px thì hai góc trên dịch đúng 30 px, hai góc dưới không đổi, góc nghiêng của cả 4 cạnh giữ nguyên (sai khác 0°); kéo cạnh trái tương tự; kéo góc vẫn đúng; kéo cực đoan 2.000 px không làm hỏng tứ giác; bấm Xác nhận góc vẫn qua được màn hình chỉnh. Chưa thử bằng cảm ứng trên điện thoại thật.

---

## 4. Kết quả thử nghiệm trong môi trường phát triển

### 4.1. So sánh bộ lọc cũ/mới (Node, ảnh tổng hợp 600×800)
Ảnh thử: giấy 244, bóng mềm (gradient ngang −40% cộng một dải chéo −25%), nhiễu ±4, 40 dòng chữ dày 2 px, 10 dòng cuối là chữ xám nhạt (150), một con dấu đỏ.

| Bộ lọc | Giấy ngoài vùng chữ ≥238 (cũ → mới) | Độ lệch chuẩn nền ngoài vùng chữ (cũ → mới) | Chữ xám nhạt, giá trị gốc 150 (cũ → mới, thấp hơn là rõ hơn) | Mực đậm (cũ → mới) |
|---|---|---|---|---|
| Làm rõ | 88,8% → 97,6% | 9,7 → 4,5 | 143,5 → 119,0 | 14,4 → 0,0 |
| Khử bóng | 90,1% → 97,5% | 7,3 → 4,3 | 152,8 → 128,2 | 36,6 → 0,0 |
| Hóa đơn | 99,0% → 99,9% | 3,3 → 0,7 | 148,3 → 122,9 | 15,7 → 0,0 |
| Giữ dấu & chữ ký | 74,6% → 96,0% | 10,9 → 5,9 | 149,5 → 127,8 | 35,1 → 0,0 |

Giấy **nằm xen giữa chữ dày** (trắng ≥238): Làm rõ 98,2% → 98,7%; Khử bóng 99,8% → 97,7%; Hóa đơn 100% → 100%; Giữ dấu & chữ ký 97,2% → 94,7%. Hai bộ lọc Khử bóng và Giữ dấu & chữ ký giảm nhẹ vì bản cũ làm trắng quá tay chính ở đó (đồng thời làm mất chữ nhạt, xem cột chữ xám).

### 4.2. Con dấu đỏ
Màu gốc khoảng (200, 40, 50) dưới bóng: bản cũ ra khoảng (210, 30, 40), bản mới ra khoảng (198, 0, 3), tức đỏ thuần đậm hơn. Cần xem trên con dấu thật để quyết định có cần giảm độ bão hòa.

### 4.3. Tốc độ (Node, ảnh 2400×3200)
Làm rõ: 470 ms → 499 ms. Bộ lọc `bw` không đổi (145 ms). Số đo trên máy phát triển, điện thoại sẽ chậm hơn nhiều lần.

### 4.4. Chromium với camera giả (qua http://localhost)
- Trang tải, không có `pageerror`.
- Camera giả mở ở 2560×1920, nút chụp bật.
- Chạm vào khung xem trước không lỗi.
- Chụp lưu thành công 1 trang, thanh trạng thái "Đã lưu trang 1 · cần kiểm tra" (camera giả bị gắn cờ mờ nên đi qua nhánh toast).
- Lời gọi `storage.persist()` được thực hiện (headless trả về `false`, đúng như mong đợi).
- Bộ lọc chạy qua đường worker của app: ảnh thử có bóng gradient cho giấy trái và phải cùng bằng 255, chữ bằng 0.
- `upgradeWithPhoto36` chạy không lỗi và giữ nguyên ảnh khi không đủ điều kiện.

**Không kiểm chứng được:** nhánh dùng ảnh `takePhoto` thật, vì camera giả không đi vào nhánh này.

---

## 5. Triển khai và cập nhật

1. Giải nén ZIP, upload toàn bộ nội dung (kể cả `icons/`) lên repository, ghi đè bản cũ. Giữ nguyên origin để đọc lại IndexedDB cũ.
2. Version cache là `3.6.2`. Người dùng cần **đóng hết tab cũ rồi mở lại** để Service Worker mới có hiệu lực; app sẽ nhắc "Có phiên bản mới".
3. Mỗi lần sửa file sau này, phải đổi version đồng bộ ở: `sw.js` (hằng `CACHE` và các `?v=` trong `ASSETS`), `image-worker.js`, các thẻ `<script src="...?v=">` trong `index.html`, và chuỗi tên cache trong `app-v3.js`. Nếu quên, người dùng sẽ kẹt bản cũ.
4. Không đổi schema nên không cần di chuyển dữ liệu; ảnh đã scan bằng V3.6.0 giữ nguyên, bộ lọc mới chỉ áp dụng khi lọc lại hoặc quét trang mới.
5. Quay về V3.6.0: upload lại bản cũ có version cao hơn bản đang cache (ví dụ gắn `3.6.2`), nếu không client sẽ giữ cache 3.6.2.

---

## 6. Giới hạn đã biết

- Bộ lọc mới tối ưu cho nền sáng. Trang chữ trắng trên nền đen không qua bước cân mức (đã chặn), nhưng chưa được thử trên ảnh thật.
- Giấy màu đậm hoặc có họa tiết nền lớn có thể bị ước lượng nền sai ở vùng họa tiết.
- Bóng có cạnh rất sắc (ví dụ cạnh bóng tay) vẫn có thể để lại vệt mờ, vì ước lượng nền cố ý mượt.
- `takePhoto` chỉ có trên Chrome Android. Không hỗ trợ iPhone.
- Không có OCR nên vẫn không xác định được chiều đọc 90/180°.

---

## 7. Việc chưa làm (đề xuất bản sau)

- Lưu PDF ảnh xám/trắng đen bằng JPEG một kênh để giảm dung lượng (cần bộ mã hóa JPEG riêng vì `canvas.toBlob` luôn ra JPEG ba kênh) và tùy chọn "Thu nhỏ file" khi PDF vượt 5–10 MB.
- Đợi vài khung hình đứng yên (giảm rung tay) ngay trước khi lấy ảnh khi chụp tay.
- Làm mượt khung nhận diện giấy theo thời gian trong chế độ xem trực tiếp, và tinh chỉnh ngưỡng phát hiện trên ảnh khó (giấy trắng trên bàn trắng, nền họa tiết, che mất góc).
- Gom thêm điều khiển ít dùng vào menu phụ. Giao diện hiện giữ nguyên như V3.6.0 (QR và nhãn thời gian đã nằm trong Tiện ích khác).

---

## 8. Nghiệm thu bắt buộc trên điện thoại thật

Ngoài danh sách trong `NGHIEM_THU.md`, V3.6.2 thêm các ca sau (đã ghi vào file đó):

| ID | P | Nội dung |
|---|---|---|
| IMG-08 | P0 | 20 ảnh thật: hóa đơn bóng tay, giấy nền tối, bóng đổ, chữ mờ, con dấu đỏ, chữ ký xanh. So bản V3.6.0 và V3.6.2 cạnh nhau |
| CAM-07 | P0 | Android Chrome: chụp 10 trang, so ảnh `takePhoto` với khung hình video (khớp khung, đúng hướng, độ nét) |
| CROP-01 | P1 | Kéo từng cạnh ở đầu/giữa/cuối cạnh bằng ngón tay trên 320/390 px, kéo sát góc, kéo ra ngoài ảnh | Không kéo nhầm góc, ngón tay không che mất cạnh, tứ giác không hỏng, cạnh kề giữ hướng |
| CAM-08 | P1 | Chạm lấy nét trên Android và iPhone, chụp chữ nhỏ ở gần |
| DATA-07 | P1 | Kiểm tra `storage.persisted()` trên Safari iPhone (tab thường và PWA cài vào màn hình), Chrome Android |

Cách kiểm tra IMG-08 nhanh: dùng chung một bộ ảnh gốc, tạo trang bằng cả hai bản, đặt cạnh nhau ở 100% và kiểm tra ba thứ: nền có đều trắng không, chữ nhạt có còn đọc được không, con dấu/chữ ký có đổi màu bất thường không.

---

## 9. Danh sách file trong gói

`index.html`, `app-v3.js`, `engine.js`, `image-worker.js`, `scan-first.js`, `tools-v35.js`, `sw.js`, `manifest.json`, `_headers`, `gioi-thieu.html`, thư mục `icons/` (4 ảnh), và tài liệu: `README.md`, `DAC_TA_V3.6_SCAN_FIRST.md` (có phụ lục V3.6.2), `NGHIEM_THU.md`, `MO_TA_CAI_TIEN_V3_6_2.md` (file này).
