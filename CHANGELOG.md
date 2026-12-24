## 3.1.0 — DocScan tích hợp, nút Sáng/Tối luôn hiển thị

- Chuẩn hóa theo quyết định của chủ dự án: tab Giới thiệu **bỏ có chủ ý** dòng giấy phép / liên kết "Xem mã nguồn" và khối "Gặp lỗi? Sao chép thông tin chẩn đoán / Báo lỗi trên GitHub" (góp ý/báo lỗi qua form phản hồi). Cập nhật kiểm thử (`offline-assets`, `diagnostics`), README và hướng dẫn cho khớp; script chẩn đoán vẫn nạp sớm và chạy an toàn khi thiếu các nút.
- Trang `terms.html`: chuyển script đổi Sáng/Tối nội tuyến ra `legal-theme.js` (không còn script nội tuyến trong trang pháp lý; đã thêm vào cache offline và danh sách file nguồn).

- Hotfix Camera 3: toàn màn hình theo thao tác người dùng; PWA dự phòng, thanh nút nổi trên camera, vùng căn giấy và tự chụp tránh vùng nút che. Cache Scan 3.7.1-pdf310-camera3.

- Hotfix Camera 2: thanh trên một hàng, thanh chụp dưới gộp số trang và Hoàn tất, đưa tùy chọn vào menu …; xem trước phủ khung thích nghi hoặc toàn ảnh, lưới bám vùng ảnh, giữ khung gốc khi lưu. Hiển thị độ phân giải video thực tế và đường dẫn camera gốc. Cache Scan 3.7.1-pdf310-camera2.

- Hotfix Fast Scan 1: chế độ liên tiếp chụp khung video và lưu ảnh gốc ngay, dời chỉnh viền/lọc ảnh tới Hoàn tất. Không chờ takePhoto hoặc ổn định ảnh khi chụp nhanh; giữ chế độ kiểm tra từng ảnh và CCCD. Bản nháp đánh dấu trang chờ xử lý, có nút thử lại; cache scan đổi sang 3.7.1-pdf310-fast1.

- DocScan Pro V3.7.1 tại `/scan/`, độc lập script, cache, bản nháp.
- Chuyển PDF tạm bằng IndexedDB; nút Sáng/Tối ở thanh trên mọi màn hình chính.

## 3.0.6 — Smart OCR & Unified Workspace

- OCR PDF, ảnh, camera và clipboard trong một màn hình; lựa chọn văn bản trên ảnh, crop, xoay, TXT và PDF tìm kiếm được.
- Tinh gọn 5 nhóm menu, giữ công cụ cũ; camera chỉ mở theo yêu cầu, giới hạn pixel, khóa tác vụ, hủy và giải phóng tài nguyên.
- Cập nhật hướng dẫn, giữ Smart Merge và thuật toán Word/Excel. Chưa xác nhận camera và OCR CDN trên thiết bị thật.

## 3.0.5 — Usability & Final Polish

- Hướng dẫn theo ngữ cảnh, tìm theo nhu cầu, giữ kết quả tìm kiếm, làm nổi từ khóa.
- Bộ file mẫu Excel/DOCX/PDF và minh họa thao tác.
- Giữ nguyên engine PDF/OCR/Mail Merge và API tracking.

## 3.0.4 — Bổ sung xóa trang theo danh sách (Page Management)

- Xoay & Sắp xếp: dùng chung ô nhập trang cho xoay, lật, xóa. Chấp nhận danh sách và khoảng, kiểm tra cú pháp trước thao tác, không cho xóa toàn bộ, có xác nhận và hoàn tác.
- Preview và phân trang theo số trang còn lại; hiện số gốc nếu khác số hiện tại.
- Tùy chọn chèn số mới từ 1 ở giữa chân trang khi xuất, áp dụng cả Worker và luồng dự phòng. Không tẩy số đã in sẵn trong PDF.
- Lưu trạng thái danh sách trang đã xóa và tùy chọn số mới trong cơ chế lưu phiên hiện có; chưa kiểm tra F5 qua website thực tế.
- Giữ bản sửa phím tắt Ctrl+Shift+F8 đã gửi trước đó. Không thêm thư viện.

## 3.0.4 — Ổn định bản phát hành

- Sửa lỗi `npm run build` thất bại: tab Giới thiệu mất khối "Gặp lỗi?" (nút chẩn đoán/báo lỗi) và liên kết tới Điều khoản; đã khôi phục, không thêm lại dòng thống kê.
- Smart Merge: thanh định dạng luôn hiện khi cuộn trên màn hình đủ cao.
- PDF → Excel: số thập phân bắt đầu bằng 0 ("0,75", "0.5") thành số thật; số dài hơn 15 chữ số (số tài khoản, thẻ) giữ dạng chữ để không bị làm tròn; dấu trừ Unicode; ngày hợp lệ (dd/mm/yyyy, d-m-yy, yyyy-mm-dd) thành ngày thật của Excel, hiển thị giữ đúng định dạng gốc; chuỗi giống ngày nhưng sai (31/02...) giữ nguyên chữ.
- PDF → Word: văn bản tiếng Việt được đặt ngôn ngữ mặc định vi-VN để Word không gạch đỏ chính tả tiếng Anh; tài liệu tiếng Anh không đổi.
- Test mới: `excel-values`, `docx-lang`.

## 3.0.3 — Dark Mode, Refresh & Drag Drop

- Sửa tương phản PDF → Excel/Word, dropdown và thẻ kết quả.
- Ctrl+Alt+M chuyển sáng/tối trên trang chính và Smart Merge.
- Tự lưu phiên theo tab, khôi phục khi F5, giữ tùy chọn tắt và xóa bản lưu.
- Kéo cột Excel vào PDF hoặc vị trí văn bản Word, dùng lại Undo hiện có.

## 3.0.2 — Smart Merge UI & Undo

- Bỏ checkbox xác nhận PDF Word giản lược; giữ cảnh báo ngắn.
- Chọn tất cả và xác nhận xóa kết quả; giải phóng object URL.
- Hoàn tác thiết kế Word/PDF bằng Ctrl+Z hoặc nút Hoàn tác (30 thao tác).
- Giao diện xanh dương – trắng, Dark Mode giữ tương phản.
- Bỏ trang quyền riêng tư riêng, giữ thông tin dữ liệu và tùy chọn tắt thống kê trong Điều khoản.

## 3.0.1 — Stability & Batch Reliability

- Chỉ đếm thành công khi kết quả thực sự được đóng gói và có liên kết tải.
- Chọn lại dòng lỗi/chưa xuất khi dừng hoặc đóng gói thất bại.
- Hoàn tác các trang thêm dở nếu ghép PDF gặp lỗi.
- Căn trái, căn trên, nhân bản trường PDF trong Smart Merge.
- Giữ tùy chọn xuất khi cập nhật mapping; cải thiện khôi phục và preview.
- Kiểm tra sheet trước khi thay dữ liệu, chọn sheet đầu tiên hợp lệ, chặn thao tác chồng lúc đọc file.
- Cập nhật test quyền riêng tư cho hai script cục bộ đang phục vụ tùy chọn tắt thống kê; không thay đổi chính sách.

## 3.0.0 — Quality First

- Smart Merge: kiểm tra cấu hình, độ rộng PDF và form trước khi xuất, chia ZIP, lưu phiên chủ động.
- OCR: chuyển nhanh đến đoạn nghi ngờ tiếp theo; giữ thuật toán nhận dạng.
- Thống kê loại file mặc định; ghi tên file chỉ khi bật cấu hình riêng.
- Giữ cảnh báo Word → PDF giản lược.

# Lịch sử thay đổi

## 2.9.5 — Smart Merge trực quan & UI Polish

- Word thường: chèn trường theo con trỏ hoặc vùng chữ chọn trong đoạn văn/bảng đơn giản; giữ các phần DOCX gốc, không chuyển qua HTML khi xuất.
- Thanh định dạng chung, chọn nhiều trường bằng Ctrl/Shift; danh sách cột Excel tự sinh, bảng dữ liệu và ghép trường có sẵn thu gọn.
- Thông tin thống kê và tùy chọn tắt chuyển vào trang Quyền riêng tư; giữ Google Sheets và bản ghi tên file PDF chính.
- Làm rõ font, màu sắc và panel giao diện hiện tại; không thay đổi thuật toán PDF/OCR.

## 2.9.4 — Smart Navigation

- Thay thanh tab ngang bằng thanh điều hướng bên trái theo nhóm công việc: Chỉnh sửa PDF, Chuyển đổi, OCR & Số hóa, In hàng loạt, Ký & Bảo mật, Tiện ích PDF, Tự động hóa, Cài đặt, Trợ giúp. Không bỏ chức năng nào (có test đối chiếu từng nút cũ).
- Tự đổi kiểu theo bề rộng thực của cửa sổ (tính cả zoom trình duyệt): ≥1280 px đầy đủ, 768–1279 px chỉ biểu tượng (bấm để mở rộng tạm), <768 px ngăn kéo mở bằng ☰.
- Trang chủ dạng thư viện công cụ: tìm không phân biệt dấu, phím tắt Ctrl+K, công cụ phổ biến, yêu thích (ghim), sử dụng gần đây.
- Chế độ tập trung: ẩn menu để mở rộng vùng làm việc, thoát bằng nút "Hiện menu" hoặc phím Esc.
- Nhớ kiểu thu gọn / nhóm đang mở bằng localStorage; giao diện sáng/tối đồng bộ; biểu tượng SVG thay emoji.
- Không sửa engine PDF/OCR/Mail Merge/ghi log; thanh tab cũ vẫn nằm trong DOM (ẩn) nên mọi mã cũ hoạt động như trước; tab thêm động vẫn được đưa vào menu.
- Tệp mới: `public/legacy/navigation.js`, `src/styles/navigation.css`, `tests/navigation.test.cjs`.

## 2.9.3 — Unified Mail Merge

- Kết hợp bộ định dạng Excel và ý tưởng ghép trường của kỹ sư trưởng; ghép gần đúng chỉ gợi ý, không tự chọn.
- XLSM/TSV, tiền, phần trăm, ngày giờ, số 0 đầu; đặt lại tên cột thiếu/trùng và cảnh báo.
- Chọn phạm vi dòng; PDF Form kiểm tra nghiêm ngặt, lựa chọn bỏ dấu duy nhất, tùy chọn giữ form trong PDF riêng/ZIP.
- Tách module, giữ worker, build tĩnh, bản vá ghi tên file PDF chính, và toàn bộ engine PDF/OCR cũ.
- Chuẩn hóa mã nguồn `public/mailmerge/*` (Prettier, printWidth 120): dòng dài nhất từ 2.289 xuống 172 ký tự, không đổi logic; toàn bộ test và build tĩnh vẫn đạt. Ghi chú `MERGE_NOTES.md` đánh dấu là lịch sử v9; kiến trúc Mail Merge xem `docs/MAILMERGE.md`.

## 2.9.2 — Stable: kiểm tra PDF.js, bảo mật và phát hành

- Chốt kiểm tra PDF.js API/worker, WASM, phiên bản URL của Mail Merge và manifest trước mọi static build.
- Tách kho báo lỗi khỏi file tải source; tự nhận repository từ biến môi trường GitHub/Vercel.
- Security headers trên Vercel; tránh cache immutable cho thư viện không có phiên bản trong URL.
- Cache vendor theo hash nội dung, không xóa cache của ứng dụng khác; precache thư viện Mail Merge.
- Giới hạn detail tracking theo danh sách giá trị được phép; không ghi dữ liệu tùy ý từ client cũ.
- Giữ engine OCR, PDF Editor và Mail Merge; cập nhật tài liệu và kiểm thử.

## 2.9.1 — Build tĩnh độc lập, kiểm tra file trước khi phát hành

- Build mặc định bằng Node và tài nguyên đóng gói; không cần cài npm. Giữ `npm run build:vite` nếu cần.
- Kiểm tra đường dẫn chính xác, đóng gói CSS và module trình duyệt, source ZIP, giữ logging trên Vercel.
- Bổ sung hướng dẫn người dùng ngay trong website.

## 2.9.0 — Mail Merge ổn định, phát hành tích hợp
- PDF Merge xử lý qua dedicated worker, fallback cục bộ; DOCX giữ engine XML và PDF giản lược có cảnh báo.
- Khắc phục đường dẫn nguồn, thêm LICENSE AGPL, tự tạo source.zip khi build; CI Node 24.
- Log Google Sheets giữ 11 cột, lưu hàng đợi metadata offline theo phiên, tôn trọng opt-out.
- Mặc định chia PDF 100 tài liệu; sửa tên file, tách cấu hình kết nối Mail Merge cũ trong DOCX và bảo toàn các bản tải đã tạo khi sửa mapping.

## 2.8.1 — Khôi phục log Google Sheets

- Bật tracking metadata trên bản build Vercel; bản tĩnh mặc định tắt.
- Dùng tracker chung cho PDF Tool và Mail Merge, dùng chung visitor/session ID.
- Thêm log nạp dữ liệu/mẫu, chạy mẫu, bắt đầu/kết thúc/lỗi/hủy export. Không ghi tên file, nội dung hoặc lỗi chứa dữ liệu.
- Giữ 11 cột Google Sheets; bổ sung action tổng hợp, tùy chọn tắt và chính sách riêng tư.

## 2.8.0 — Mail Merge (client-side, bản tích hợp thử nghiệm)

- Thêm mục Mail Merge độc lập tại `public/mailmerge/index.html`, dùng thư viện có sẵn.
- Excel XLSX/CSV, chọn sheet, tiêu đề, lọc/chọn dòng, mẫu PDF đặt trường hoặc AcroForm, DOCX biến `{{TenCot}}` và MERGEFIELD đơn giản.
- Xuất PDF gộp/chia lô, PDF/DOCX riêng hoặc ZIP; thêm trang trắng in hai mặt; báo lỗi từng dòng, dừng/tạm dừng giữa các bản ghi.
- Word sang PDF là bản dựng giản lược (chữ, bảng cơ bản), không phải engine Word/WASM; không hỗ trợ gộp DOCX.
- Không gửi tài liệu lên server, không tracking trong module, không tự lưu file. JSON cấu hình do người dùng chủ động tải/nạp.
- Xem `docs/MAILMERGE.md` về triển khai, kiểm thử và giới hạn.

## 2.7.0 — Nhận đường kẻ chính xác hơn ở ô thấp/hẹp (bản hoàn thiện)
- **Sửa lỗi nhận đường kẻ:** ô cao chỉ vài chục điểm ảnh (hàng tiêu đề) bị mất vạch ngăn vì ngưỡng độ dài tính theo cỡ trang, làm 3 ô tiêu đề bị gộp thành một ô rộng. Nay tìm cả vạch ngắn nhưng chỉ giữ khi (a) cả hai đầu chạm đường kẻ dài vuông góc và (b) thẳng hàng với một đường kẻ dài cùng chiều. Trên ảnh bảng thật: hàng tiêu đề tách đúng 9 ô; cạnh ô tích và nét chữ cao (dương tính giả khi chỉ dùng điều kiện (a)) bị loại.
- **Thử nghiệm không đổi thuật toán (kết quả âm tính, ghi lại để khỏi thử lại):** trên bộ chuẩn 22 ô có đáp án, chiến lược đọc lại ô hiện tại (PSM 6, phóng 3×) đạt CER 2,0%; tăng tương phản theo ô làm tệ hơn (16,1%), PSM 7 cho ô một dòng tệ hơn (6,2%), phóng 4× bằng nhau, chọn tốt nhất theo điểm không hơn.
- Dọn mã, rà soát toàn bộ cú pháp và dòng gỡ lỗi; kiểm thử `table-cells` thêm ca hồi quy cho vạch ngắn.

## 2.6.0 — Giữ màu chữ và chữ đậm, căn thẳng cột, kiểm tra tổng
Đo trên ảnh bảng thật (Tesseract tiếng Anh): 4/4 đoạn chữ đỏ giữ đúng màu đỏ, 0 đoạn bị tô sai; chữ đậm nhận 5 tiêu đề đậm thật, 0 chữ thường bị nhầm; 16 đoạn được căn thẳng cột.
- **Giữ màu chữ:** lấy màu mực từ ảnh gốc (đã ánh xạ ngược qua xoay 90° và làm thẳng góc nhỏ). Chỉ tô khi bão hòa ≥ 0,6 — chữ đen có viền màu của ảnh chụp màn hình (~0,48) không bị tô; chữ trắng trên nền màu bị bỏ qua.
- **Chữ đậm:** đo độ dày nét so với chiều cao chữ, đậm khi ≥ 1,2× trung vị của trang; PDF dựng lại nhúng font Roboto Bold. Ảnh phân giải thấp tách kém (nét 1–2 pixel).
- **Căn thẳng cột (bảng không viền):** cột trái và cột số (căn lề phải) lệch vài điểm ảnh được dịch về một đường thẳng để bộ trích bảng nhận cột chính xác hơn.
- **Kiểm tra tổng:** dòng "Tổng cộng / Cộng / Total" so với tổng các số cùng cột phía trên (đọc số kiểu Việt và Anh, số âm trong ngoặc). Chỉ cảnh báo; màn hình rà soát hiện "Tổng tính được: X"; báo cáo nêu số dòng không khớp.
- Báo cáo thêm: số đoạn giữ màu / chữ đậm.
- Kiểm thử: `styles-cols` (63).

## 2.5.0 — Đọc lại từng ô bảng, nhận ô tích, cảnh báo số lẫn chữ
Đo trên ảnh bảng thật (Tesseract tiếng Anh): số từ đọc kém giảm 95 → 82, 15/27 ô đọc kém được cải thiện (ví dụ `stT` → `STT`), nhận đúng 6/6 ô tích; chi phí thêm ~9 giây cho trang này.
- **Đọc lại từng ô bảng:** dựng ô thật từ đường kẻ (kể cả ô gộp), chọn ô có chữ đọc kém hoặc ô trống nhưng có mực, cắt riêng + phóng to + PSM 6, chỉ nhận kết quả khi điểm cao hơn ≥ 10%. Giới hạn 120 ô và 90 giây mỗi trang (`maxCells`, `cellBudgetMs`); hủy được giữa chừng.
- **Nhận ô tích ☐/☑:** thành phần nhỏ, gần vuông, rỗng ở giữa, 3–4 góc vuông, cạnh liền nét, đứng riêng, cùng cỡ; thay các đoạn rác OCR ("O", "oO", "|"), giữ nguyên từ thật. Hiển thị `[ ]` / `[x]` khi font không có ký tự ☐.
- **Số lẫn chữ:** gợi ý `1.25O.000` → `1.250.000` (chỉ khi token bắt đầu và kết thúc bằng chữ số); KHÔNG tự đổi. Màn hình rà soát có nút "Gợi ý số" từng đoạn và "Áp dụng mọi gợi ý số"; báo cáo nêu số ô nghi ngờ.
- Báo cáo thêm: số ô đã đọc lại, số ô tích đã nhận.
- Kiểm thử: `table-cells` (55), `ocr-rebuild-e2e` (44).

## 2.4.0 — Hồ sơ sản phẩm: hỗ trợ, pháp lý, bảo mật, cộng đồng
- **Chẩn đoán lỗi không cần máy chủ:** tab Giới thiệu có nút "Sao chép thông tin chẩn đoán" và "Báo lỗi trên GitHub" (mở sẵn phiếu có thông tin). Chỉ gồm phiên bản, trình duyệt, tùy chọn, lỗi gần đây đã làm sạch — tên file, đường dẫn máy, tham số URL bị loại.
- Trang **Chính sách quyền riêng tư** và **Điều khoản sử dụng** (`privacy.html`, `terms.html`; bản mẫu, cần rà soát pháp lý).
- `SECURITY.md`, `CONTRIBUTING.md`, mẫu Issue/Pull Request, `FUNDING.yml`, Dependabot, workflow CI (test + build + chấm điểm OCR).
- `public/_headers`: tiêu đề bảo mật cho Cloudflare Pages/Netlify (nosniff, no-referrer, X-Frame-Options, Permissions-Policy, sw.js không cache).
- `npm run check:release` thêm kiểm tra hồ sơ sản phẩm: phiên bản `package.json` khớp `index.html`, CHANGELOG có mục cho bản hiện tại, có đủ trang pháp lý/bảo mật/đóng góp.
- Hiển thị phiên bản (`<meta name="app-version">`) để biết người dùng đang chạy bản nào.

## 2.3.0 — Rà soát OCR, ảnh chụp điện thoại, bộ chấm điểm chất lượng
**Mới**
- **Màn hình rà soát OCR** (tick "Rà soát kết quả OCR trước khi xuất"): trang gốc cạnh chữ nhận dạng, đoạn nghi ngờ tô vàng,
  sửa/xóa/hoàn tác ngay tại chỗ, đếm số đoạn nghi ngờ/đã sửa/đã xóa, xuất JSON. Phím tắt: Ctrl+Enter xác nhận, Alt+←/→ đổi trang.
- **Ảnh chụp điện thoại:** tự tìm 4 góc tờ giấy và nắn phẳng hình thang; khử bóng đổ / ánh sáng không đều (chỉ khi nền thật sự không đều).
- **Tự xoay trang** bị xoay ngang / lật ngược 90° / 180° / 270° (đo hướng dòng chữ rồi nhận dạng thử chọn hướng; không đủ chứng cứ thì không xoay).
- **Bộ chấm điểm chất lượng** (`npm run eval:ocr`): CER, WER, CER bỏ dấu, F1 của các con số; `--check` so với mốc `eval/baseline.json` để dùng trong CI.
- Báo cáo chất lượng nêu: ảnh đã nắn phẳng, số trang đã xoay, số trang đã khử bóng, kết quả rà soát.

**Kiểm thử:** `photo-prep` (25), `ocr-review` (39, DOM giả), `ocr-metrics` (18), `ocr-rebuild-e2e` (34), `ocr-rebuild` (101).

## 2.2.0 — Miễn phí, không máy chủ, chạy offline
- `npm run vendor:offline`: đóng gói PyMuPDF-wasm + lõi/worker Tesseract + dữ liệu OCR `vie`/`eng` cùng ứng dụng; `public/offline-manifest.json` ghi lại những gì có thật, thiếu mục nào thì tự rơi về CDN. Chạy được offline, không phụ thuộc CDN.
- Thống kê sử dụng **tắt mặc định** (`window.PDFTOOL_TRACK_URL`); bản tĩnh không gửi dữ liệu đi đâu.
- `npm run check:release` / `npm run release`: kiểm tra LICENSE (AGPL-3.0), liên kết mã nguồn, thống kê tắt, `dist/` đủ file offline.
- Workflow `.github/workflows/pages.yml` đưa lên GitHub Pages tự động; tài liệu `docs/TRIEN-KHAI-MIEN-PHI.md`.
- Dòng giấy phép AGPL-3.0 + liên kết mã nguồn trong tab Giới thiệu.
- Kiểm thử: `offline-assets.test.cjs` (39 kiểm thử).

## 2.1.0 — PDF scan và ảnh → Word / Excel chỉnh sửa được
**Mới**
- PDF → Word và PDF → Excel tự OCR các trang scan (ô "Tự động OCR trang scan", mặc định bật; chọn ngôn ngữ và DPI).
  Trước đây trang scan chỉ ra hình trong Word/Excel.
- Làm thẳng trang scan nghiêng 0,3°–6°; nhận đường kẻ bảng và dựng lại thành ô; tách chữ theo từng ô.
- Nhận trực tiếp ảnh JPG / PNG / WebP / BMP / GIF ở hai tab (tự xoay theo EXIF, bọc thành PDF 1 trang rồi OCR).
- Báo cáo chất lượng nêu số trang đã OCR, số trang đã làm thẳng, số từ/số đọc kém cần đối chiếu.
- Hỏi xác nhận khi file có hơn 25 trang scan cần OCR.

**An toàn dữ liệu**
- Không bỏ im lặng chữ/số OCR độ tin cậy thấp (chỉ bỏ rác gần như chắc chắn); từ dưới 60% được giữ và báo trong báo cáo.
- OCR lỗi (mất mạng, thiếu dữ liệu ngôn ngữ) không làm hỏng việc chuyển đổi: dùng file gốc kèm cảnh báo.
- Hủy giữa chừng giải phóng bộ OCR ngay; hẹn giờ giải phóng không còn làm dừng bộ OCR đang dùng.

**Kiểm thử:** thêm `ocr-rebuild.test.cjs` (90 kiểm thử) và `ocr-rebuild-e2e.test.cjs` (21 kiểm thử).

**Giới hạn đã biết:** xem `HANDOVER.md` mục 11 và `docs/HUONG-DAN-SU-DUNG.md` mục "Giới hạn".
