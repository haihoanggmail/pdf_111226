# HACHIHI DocScan Pro V3.7.1 — Final Scan Edition: mô tả chi tiết

Bản hoàn thiện thuật toán scan trên nền V3.6.2. V3.7.1 gồm toàn bộ V3.7.0 cộng các mục đánh dấu "(V3.7.1)". Giữ nguyên giao diện xanh dương – trắng, không thêm menu, không thêm OCR/AI/chuyển Word-Excel. Chỉ đổi: thuật toán làm sạch ảnh, nhận diện giấy, độ ổn định lúc chụp và dung lượng PDF.

> **Trạng thái: Release Candidate.** Mọi số liệu dưới đây đo bằng ảnh tổng hợp (Node) và camera giả của Chromium. **Chưa kiểm thử camera, cảm ứng, IndexedDB, PWA, Zalo trên điện thoại thật.** Ngưỡng phân loại được chỉnh trên ảnh tổng hợp nên cần xác nhận lại bằng ảnh thật (mục 9).

Gói này vẫn chứa `MO_TA_CAI_TIEN_V3_6_2.md` (lịch sử V3.6.1 và V3.6.2).

---

## 1. Đối chiếu với danh sách vấn đề đã báo

| # | Vấn đề | Mức | Cách xử lý trong V3.7.0 | Trạng thái |
|---|---|---|---|---|
| 1 | Làm trắng quá mức tài liệu nền tối | P0 | Phân loại trang từ **ảnh gốc** trước khi lọc; trang tối không chuẩn hóa nền | Đã xử lý. Riêng xám đồng nhất 140 vẫn thành trắng, xem 2.3 |
| 2 | Màu con dấu bão hòa quá mạnh | P1 (đề xuất P0) | Mực màu giữ nguyên sắc độ, chỉ tăng tương phản trên độ sáng, giới hạn bão hòa +8% | Đã xử lý |
| 3 | Chụp HD có thể chờ thêm 2,5 giây | P1 | Bỏ qua takePhoto khi khung hình đã đủ độ phân giải, timeout 1,2 giây, tự tắt cả phiên sau lỗi đầu tiên | Đã xử lý trong code; chưa đo trên máy thật |
| 4 | Chạm lấy nét chưa theo tọa độ | P1 | Quy đổi điểm chạm sang tọa độ khung hình (có tính object-fit) và gửi `pointsOfInterest` | Đã làm; hiệu lực phụ thuộc thiết bị, chưa thử máy thật |
| 5 | Ảnh nguồn HD 4.000 px, xử lý 3.200 px | P1 | HD chụp 3.200 px, PDF Rõ nét 3.200 px, cùng giới hạn xử lý | Đã đồng bộ; ảnh **nhập từ thư viện** vẫn chuẩn hóa 3.000 px (mục 6) |
| 6 | Kéo cạnh ra ngoài ảnh bị từ chối | P2 | Chia đôi tìm vị trí xa nhất còn hợp lệ, cạnh dừng ở giới hạn | Đã xử lý, có test |
| 7 | Chưa nén PDF theo dung lượng | P2 | Chọn Dưới 1/2/5/10 MB, áp dụng cả Chia sẻ nhanh | Đã xử lý, có test |
| 8 | Nhận diện giấy nền trắng chưa cải thiện | P1 | Ngưỡng thích nghi theo độ tương phản thật + ứng viên san phẳng ánh sáng | Cải thiện rõ nhưng chưa trọn vẹn (mục 4) |
| 9 | Phân biệt giấy trắng/giấy màu/ảnh thường | P0 | `analyzePageKind` | Đã xử lý (mục 2) |
| 10 | Làm mượt khung nhận diện | P1 | Làm mượt hàm mũ 0,45, nhảy lớn thì bám ngay | Đã xử lý, có test |
| 11 | Chờ ảnh ổn định trước khi chụp | P1 | Chờ tối đa 0,32 giây đến khi hai khung liên tiếp gần giống nhau | Đã xử lý trong code |
| 12 | Ảnh nhập 3.000 px so với xử lý 3.200 px (V3.7.1) | P1 | Ảnh nhập, chụp cũ và công cụ QR/nhãn thời gian đều 3.200 px | Đã đồng bộ |
| 13 | PDF ảnh xám một kênh (V3.7.1) | P2 | Đo trước: JPEG xám chỉ nhỏ hơn JPEG màu 3–4% nên không viết bộ mã hóa JPEG riêng. Thay bằng ảnh 1 bit nén Flate cho trang Trắng đen | Đã xử lý theo hướng khác, có số liệu |
| 14 | Giới hạn dung lượng cho JPG (V3.7.1) | P2 | Mỗi ảnh JPG ≤ giới hạn | Đã xử lý |

---

## 2. Bộ lọc làm sạch trang (`engine.js`)

Áp dụng cho Làm rõ, Khử bóng, Giữ dấu & chữ ký, Hóa đơn. Các bộ lọc `original`, `gray`, `bw`, `natural` không đổi.

### 2.1. Phân loại trang (`analyzePageKind`)
Chạy trên ảnh gốc (sau khử nhiễu nhẹ, trước mọi chuẩn hóa), lấy mẫu khoảng 60.000 điểm:

| Chỉ số | Cách tính |
|---|---|
| `sourceMedian` | Trung vị độ sáng (kênh lớn nhất) của ảnh gốc |
| `paperLevel` | Phân vị 90% của bề mặt nền giấy ước lượng |
| `paperFraction` | Tỉ lệ điểm ảnh ≥ 78% mức nền cục bộ (giống giấy) |
| `paperFraction90` | Như trên với ngưỡng 90% |
| `paperSat` | Độ bão hòa trung bình của các điểm giống giấy |

Quy tắc, kiểm theo thứ tự:

1. `sourceMedian < 90` → **dark** (trang tối)
2. `paperFraction < 0,4` → **photo** (ảnh thường)
3. `paperLevel < 90` → **dark**
4. `paperSat ≥ 0,14` → **photo** nếu `paperSat > 0,45` hoặc `paperFraction90 < 0,8`, ngược lại **colored** (giấy màu)
5. còn lại → **white** (giấy trắng)

| Loại | Chuẩn hóa nền | Cân mức trắng/đen | White knee | Độ mạnh tương phản |
|---|---|---|---|---|
| white | đầy đủ | có | có | 100% |
| colored | đầy đủ (giữ tông) | không | không | 50% |
| photo | 35% | không | không | 40% |
| dark | không (gain = 1) | không | không | 15% |

### 2.2. Chuẩn hóa nền (đã có từ V3.6.1, điều chỉnh)
- Nền giấy ước lượng bằng phép giãn mức xám trên ảnh thu nhỏ (chữ không kéo nền xuống), làm mờ, nội suy về kích thước đầy đủ.
- Gain mỗi điểm = (mức giấy sáng nhất / nền cục bộ) × hệ số nâng tổng thể. Hệ số nâng **bị chặn theo độ sáng nền**: `1 + 0,75 × clamp((paperLevel − 60) / 90, 0, 1)`, nên nền 70 hầu như không được nâng, nền 160 trở lên được nâng đủ tới 250.
- Hệ số gain tối đa: Làm rõ 2,8, Khử bóng 3,2, Hóa đơn 3,0, nhân 1,5 cho phần nâng tổng thể.

### 2.3. Kết quả kiểm tra xám đồng nhất (bộ lọc Làm rõ)
Cùng phép thử bạn đã dùng. Số của V3.6.0 và V3.6.2 trùng khớp với bảng của bạn.

| Độ sáng gốc | V3.6.0 | V3.6.2 | V3.7.0 |
|---|---|---|---|
| 40 | 61 | 97 | **36** |
| 70 | 130 | 255 | **67** |
| 100 | 199 | 255 | **153** |
| 140 | 239 | 255 | 255 |
| 220 | 255 | 255 | 255 |

Mức 140 vẫn thành trắng. Đó là lựa chọn có chủ ý: một tờ giấy trắng chụp thiếu sáng thường có nền cỡ 140, nên mức này được coi là giấy thiếu sáng chứ không phải nền tối. Nếu muốn bảo thủ hơn, hạ `paperLevel` ngưỡng dark từ 90 lên khoảng 130 và giảm độ dốc hệ số nâng trong `liftCap`, đổi lại giấy chụp thiếu sáng sẽ kém trắng.

### 2.4. Phân loại trên 8 ảnh tổng hợp

| Ảnh thử | Kết quả phân loại |
|---|---|
| Giấy trắng có chữ, bóng nghiêng | white |
| Giấy trắng chữ rất dày (khoảng 30% diện tích) | white |
| Giấy vàng (250, 235, 170) | colored |
| Giấy xanh nhạt (200, 225, 250) | colored |
| Trang tối (60) chữ sáng (200) | dark |
| Ảnh màu chuyển sắc mượt | photo |
| Ảnh cảnh có kết cấu | photo |
| Bảng trắng có nét bút | white |

Kết quả lọc Làm rõ trên giấy màu và ảnh:

| Ảnh | Điểm kiểm tra | Gốc → sau lọc |
|---|---|---|
| Giấy vàng có chữ | nền | (248, 233, 169) → (255, 239, 169): tông vàng giữ nguyên |
| Giấy xanh nhạt | nền | (200, 225, 250) → (202, 230, 255) |
| Trang tối chữ sáng | nền | 60 → 57 |
| Ảnh màu chuyển sắc | thay đổi trung bình kênh lục | V3.6.2: 46,0 → V3.7.0: 14,0 |

### 2.5. Màu mực (con dấu, chữ ký)
Điểm ảnh mực màu (bão hòa > 0,24) không đi qua phép trừ điểm đen nữa. Độ sáng được chỉnh tương phản, phần sắc độ (hiệu giữa từng kênh và độ sáng) giữ nguyên, và độ bão hòa đầu ra không được vượt độ bão hòa đã chuẩn hóa quá 8%.

| Màu con dấu (thiết kế 200, 40, 50, có bóng 20%) | RGB đo được |
|---|---|
| V3.6.0 | 212, 33, 44 |
| V3.6.2 | 193, 0, 3 |
| **V3.7.0** | **199, 38, 47** |

Lưu ý: ảnh thử là điểm ảnh sạch không có răng cưa ở mép; trên con dấu thật cần xem thêm ở nét mảnh.

### 2.6. Hồi quy chất lượng trên trang có bóng, chữ dày, chữ xám nhạt
Ảnh thử 600×800, bóng mềm, 10 dòng chữ xám nhạt (giá trị gốc 150). So V3.6.0 và V3.7.0, bộ lọc Làm rõ:

| Chỉ số | V3.6.0 | V3.7.0 |
|---|---|---|
| Giấy ngoài vùng chữ đạt trắng (≥238) | 88,8% | 97,6% |
| Độ lệch chuẩn nền ngoài vùng chữ | 9,7 | 4,5 |
| Giấy xen giữa chữ dày đạt trắng | 98,2% | 98,7% |
| Chữ xám nhạt (thấp hơn là rõ hơn) | 143,5 | 119,3 |

Một lỗi hồi quy trung gian (hệ số gain tối thiểu bằng 1 làm giấy kém trắng 10 điểm phần trăm ở vùng bóng) đã được phát hiện bằng so sánh từng cột ảnh và sửa trước khi đóng gói.

### 2.7. Tốc độ (Node, máy phát triển)
Lọc ảnh 2400×3200 (đo hai lần, dao động theo tải máy): V3.6.0 khoảng 480–550 ms, V3.7.x khoảng 610–800 ms (thêm bước phân loại và cân mức, chậm hơn khoảng 25–45%). Máy điện thoại sẽ chậm hơn nhiều lần; chưa đo.

---

## 3. Camera

| Hạng mục | Chi tiết |
|---|---|
| HD | Giới hạn chụp 3.200 px (trước đây 4.000). Nhanh 1.600, Cân bằng 2.500 |
| takePhoto | Chỉ gọi khi khung hình video **chưa** đạt 97% giới hạn của chế độ chụp; timeout 1,2 giây; tắt trong phần còn lại của phiên camera nếu lỗi, hết giờ, lệch tỉ lệ khung (>3%), không nhiều điểm ảnh hơn ≥25%, hoặc mất hơn 1 giây. Khởi động lại camera thì bật lại |
| Chạm lấy nét | Điểm chạm quy sang tọa độ 0–1 của khung hình video (tính cả `object-fit`), gửi `pointsOfInterest` kèm `focusMode`/`exposureMode` single-shot khi có; nếu thiết bị từ chối thì thử lại không có tọa độ; sau 1,5 giây quay về lấy nét liên tục. Chạm vào vùng ngoài khung hình thật thì không gửi tọa độ |
| Chờ ổn định | Trước khi chụp tay: lấy mẫu ảnh 48 px mỗi 70 ms, thấy hai khung liên tiếp lệch trung bình dưới 2,2 mức sáng thì chụp ngay; tối đa 0,32 giây. Chế độ tự chụp bỏ qua vì đã chờ khung ổn định |
| Làm mượt khung | Góc khung hiển thị = 55% cũ + 45% mới khi dịch chuyển dưới 0,08; lớn hơn thì bám ngay; mất nhận diện thì xóa trạng thái |

Kết quả trong Chromium với camera giả: khung làm mượt đi từ 0,200 → 0,218 khi nhiễu 0,04 và bám ngay 0,5 khi nhảy 0,3; takePhoto trả về trong 0 ms khi khung hình đã đạt giới hạn; chụp tay vẫn lưu trang. Camera giả luôn chuyển động nên thời gian chờ ổn định chạm trần ~0,4 giây; trên điện thoại cầm yên, kỳ vọng 70–150 ms (chưa đo).

---

## 4. Nhận diện giấy nền trắng

- `scoreQuad` đo độ tương phản thật dọc theo viền (trong − ngoài) rồi đặt ngưỡng theo đó: ngưỡng tương phản = 50% giá trị trung bình, từ 5 đến 14; ngưỡng cạnh = 2,2 × giá trị trung bình, từ 18 đến 34. Với cảnh tương phản cao hai ngưỡng này bằng giá trị cũ (14 và 34). Dưới 6 mức chênh trung bình thì từ chối.
- Thêm ứng viên thứ ba: trừ mặt phẳng ánh sáng toàn ảnh (bình phương tối thiểu), kẹp giá trị tối/sáng bất thường (chữ, lóa) theo phân vị 25%/75%, rồi chạy lại tìm vùng sáng.
- Đã thử và bỏ cách tăng vùng từ giữa ảnh: với mép giấy nghiêng nông, giá trị biến thiên từ từ dọc mép nên vùng luôn rò ra ngoài.

Thử trên 120 cảnh tổng hợp (24 mỗi mức) cộng 60 cảnh không có giấy (bóng, dốc sáng, hoa văn bàn):

| Độ chênh sáng giấy–nền | Đáng tin cậy, V3.6.2 | Đáng tin cậy, V3.7.0 |
|---|---|---|
| 4–8 | 0/24 | 2/24 |
| 8–12 | 0/24 | 17/24 |
| 12–20 | 3/24 | 16/24 |
| 20–40 | 24/24 | 24/24 |
| 40–120 | 24/24 | 24/24 |
| Cảnh không có giấy: báo nhầm | 0/60 | 0/60 |

Mọi ca được báo "đáng tin cậy" đều đúng vị trí (sai số góc trung bình 0,3–0,4% khung hình). Thời gian nhận diện mỗi khung 360×480 (Node, đo hai lần): V3.6.x khoảng 6,5–8,3 ms, V3.7.x khoảng 11–12 ms. Phân tích các ca còn thất bại: từ độ chênh 8 trở lên, **toàn bộ** ca thất bại đều có bàn có vân dao động ±8 mức (xấp xỉ độ chênh), bàn phẳng không thất bại; dưới 8 mức, 11/13 ca bàn phẳng thất bại. Khi độ chênh dưới khoảng 8–12 mức hoặc bàn có vân đậm, app vẫn không tự cắt mà giữ toàn ảnh và báo như trước. Cảnh thử là hình tổng hợp, mép sắc, không có JPEG và vân gỗ thật.

---

## 5. Kéo cạnh và PDF

### 5.1. Kéo cạnh tự dừng
Khi vị trí mong muốn làm góc ra ngoài ảnh hoặc làm tứ giác hỏng, tìm bằng chia đôi (14 bước) vị trí xa nhất còn hợp lệ trên đường kéo. Thử: kéo cạnh trên 400 px ra ngoài ảnh → hai góc trên dừng ở y = 0,000 và 0,040, hai góc dưới không đổi.

### 5.2. Giới hạn dung lượng PDF
Mục **Giới hạn dung lượng PDF** nằm ngay dưới phần Chất lượng ở màn hình Xuất: Không giới hạn / Dưới 1 / 2 / 5 / 10 MB. Mặc định Không giới hạn.

- Mã hóa theo độ phân giải và chất lượng JPEG của mức đang chọn; nếu quá lớn thì thử mức thấp nhất (cạnh dài 700 px, chất lượng 0,4); nếu mức thấp nhất vẫn quá thì báo "Không nén được xuống X MB mà vẫn đọc được" kèm dung lượng đã nén tối đa; nếu vừa thì chia đôi giữa hai mức tối đa 4 lần để lấy mức nhẹ nhất mà vẫn vừa.
- Gộp một PDF: tổng ≤ giới hạn. Mỗi trang một PDF: mỗi file ≤ giới hạn. Lưu ảnh JPG: mỗi ảnh ≤ giới hạn (V3.7.1). PDF hai mặt CCCD **không** áp dụng.
- Chia sẻ nhanh dùng cùng giới hạn; đổi giới hạn thì file chuẩn bị sẵn được dựng lại.

Thử trên 3 trang nhiễu 2400×3200 (khó nén):

| Giới hạn | Dung lượng thật | Thời gian |
|---|---|---|
| Không giới hạn | 2,64 MB | 353 ms |
| 1 MB | 0,83 MB | 465 ms |
| 2 MB | 1,68 MB | 458 ms |
| 5 MB | 2,64 MB (không cần nén) | 166 ms |

Header PDF hợp lệ (`%PDF-1.4`).

### 5.3. Trang Trắng đen lưu dạng 1 bit (V3.7.1)
Trang dùng bộ lọc **Trắng đen** được lưu vào PDF là ảnh `DeviceGray`, 1 bit mỗi điểm, nén Flate (zlib), tách riêng với JPEG. Ngưỡng nhị phân 140 trên độ sáng; ảnh được giữ tối thiểu 2.400 px cạnh dài vì 1 bit rất nhẹ. Cần `CompressionStream` (Chrome 80+, Safari 16.4+); trình duyệt không có thì tự dùng JPEG. Chế độ lưu JPG không dùng 1 bit.

Đo trên một trang A4 tổng hợp 1654×2339 (48 dòng chữ tiếng Việt, nền có bóng):

| Cách lưu | Dung lượng |
|---|---|
| Bộ lọc Trắng đen, 1 bit Flate | **21 KB** |
| Cùng trang, bộ lọc Làm rõ, JPEG | 808 KB |

PDF được kiểm bằng `qpdf --check` (không lỗi), `pypdf` (ảnh 1654×2339, chế độ 1 bit) và `pdftoppm` (chữ có dấu sắc nét ở 150 dpi, nền trắng). Chưa mở bằng Acrobat, Xem trước của Apple, Zalo (ca EXP-05).

Đo mức tiết kiệm nếu dùng JPEG xám một kênh thay JPEG màu: 3,1–4,0% ở chất lượng 85 và 68, nên không thực hiện. Tài liệu thật có chữ nén tốt hơn ảnh nhiễu; chưa kiểm tra độ đọc được ở 1 MB trên tài liệu thật. Số lượng trang lớn nhân thời gian theo số vòng mã hóa (tối đa 6).

---

## 6. Giới hạn đã biết

- Ngưỡng phân loại trang và ngưỡng nhận diện được chỉnh trên ảnh tổng hợp. Ảnh thật có thể rơi vào: hóa đơn nhiệt nền xám, bảng trắng chụp thiếu sáng, trang có ảnh lớn xen vào, giấy kẻ ô; cần FILT-01 và DET-01.
- Trang có nền tối thật sự nhưng người dùng muốn làm sáng: dùng thanh Sáng, bộ lọc không tự làm.
- Nhận diện giấy không đáng tin dưới khoảng 8 mức chênh sáng; vẫn giữ toàn ảnh và báo.
- takePhoto chỉ có trên Chrome Android; chạm lấy nét theo tọa độ phụ thuộc trình điều khiển camera.
- PDF vẫn là ảnh, chưa chọn được chữ (không OCR theo định hướng sản phẩm).
- Không làm: PDF JPEG xám một kênh (tiết kiệm chỉ 3–4%). PDF Rõ nét 3.200 px tương đương khoảng 270 dpi trên A4; không có chế độ 300 dpi vì giới hạn xử lý là 3.200 px.

---

## 7. Tệp thay đổi

| Tệp | Thay đổi |
|---|---|
| `engine.js` | `analyzePageKind`, khối chuẩn hóa nền viết lại, mực màu giữ sắc độ, `scoreQuad` thích nghi, `flattenIllumination` và ứng viên thứ ba |
| `scan-first.js` | HD 3.200, takePhoto có điều kiện, chạm lấy nét theo tọa độ, chờ ổn định, làm mượt khung |
| `app-v3.js` | gọi chờ ổn định trước khi chụp; Chia sẻ nhanh dùng `encodePages36` và giới hạn dung lượng |
| `index.html` | chọn giới hạn dung lượng PDF, `encodePages36`, `packBW36` (V3.7.1), `pdfBlob` hỗ trợ ảnh 1 bit, `exportFiles` mới (PDF Rõ nét 3.200 px, JPG có giới hạn), `canvasImage` mặc định 3.200 px, kéo cạnh chặn bằng chia đôi |
| `sw.js`, `image-worker.js` và chuỗi version | 3.7.1 |
| `tools-v35.js` | giới hạn 3.200 px |
| Tài liệu | README, đặc tả (phụ lục V3.7.0), nghiệm thu, tệp này |

Không đổi: schema IndexedDB (schema 2), định dạng backup ZIP, thuật toán căn nghiêng, giao diện.

---

## 8. Triển khai

1. Giải nén ZIP, upload toàn bộ (kể cả `icons/`) lên repository, ghi đè bản cũ, giữ nguyên origin.
2. Cache và Service Worker version `3.7.1`. Người dùng đóng hết tab cũ rồi mở lại.
3. Mỗi lần sửa file sau này phải đổi version đồng bộ ở `sw.js` (hằng `CACHE` và các `?v=`), `image-worker.js`, thẻ `<script>` trong `index.html` và chuỗi tên cache trong `app-v3.js`.
4. Quay về V3.6.2: upload bản cũ với version cao hơn 3.7.1 (ví dụ 3.7.2) để client bỏ cache.

---

## 9. Nghiệm thu bắt buộc trước khi công bố

Các ca mới đã ghi trong `NGHIEM_THU.md`:

| ID | P | Nội dung |
|---|---|---|
| FILT-01 | P0 | 20 ảnh thật gồm trang tối, giấy xám, giấy màu, ảnh thường, bảng trắng thiếu sáng. So V3.6.2 và V3.7.0 |
| FILT-02 | P0 | Hợp đồng thật có dấu đỏ, dấu xanh, chữ ký xanh và đen. So màu in và màn hình |
| DET-01 | P1 | Giấy trắng trên bàn trắng, bàn gỗ sáng, vải sáng, có và không có bóng |
| CAM-09 | P1 | HD, quét liên tiếp 10 trang trên Android Chrome và iPhone, đo thời gian mỗi trang |
| CAM-10 | P1 | Chạm lấy nét ở góc và giữa khung, chụp chữ nhỏ ở gần |
| CAM-11 | P2 | Chụp tay khi rung nhẹ; khung nhận diện khi di chuyển máy |
| CROP-02 | P2 | Kéo cạnh ra ngoài ảnh bằng ngón tay |
| EXP-04 | P1 | PDF 10 trang tài liệu thật ở 1/2/5/10 MB, đọc ở 100% |
| EXP-05 | P1 | PDF có trang Trắng đen (1 bit) mở bằng Chrome, Acrobat, Xem trước iPhone/Mac, Zalo, in thử |

Ca đã có từ trước (camera, IndexedDB, PWA, Zalo) vẫn **chưa chạy**; xem `NGHIEM_THU.md`.
