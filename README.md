# HACHIHI PDF Tool

**Công cụ PDF miễn phí, mã nguồn mở, chạy hoàn toàn trên trình duyệt** — file của bạn không rời khỏi máy.
Chuyển **PDF scan và ảnh chụp sang Word / Excel chỉnh sửa được** (OCR tiếng Việt, nhận bảng, tự làm thẳng/xoay/nắn phẳng ảnh chụp), kèm màn hình rà soát để sửa chữ nghi ngờ trước khi xuất.

- 🔒 **Riêng tư:** không máy chủ xử lý, thống kê metadata tùy cấu hình (bản tĩnh mặc định tắt). [Điều khoản và dữ liệu](public/terms.html#du-lieu)
- 📴 **Offline:** cài như ứng dụng, dùng được khi mất mạng (bản đóng gói đầy đủ).
- 🆓 **Miễn phí:** [GNU AGPL-3.0](LICENSE). [Điều khoản](public/terms.html)
- 🧪 **Có kiểm thử:** hơn 400 kiểm thử tự động + bộ chấm điểm chất lượng OCR (`eval/`).
- 🛟 **Hỗ trợ:** tab *Giới thiệu → Báo lỗi trên GitHub* tự điền thông tin chẩn đoán nếu có URL kho hợp lệ; nếu chưa cấu hình, sao chép thông tin để gửi qua form phản hồi.

Tài liệu: [Hướng dẫn sử dụng](docs/HUONG-DAN-SU-DUNG.md) · [Triển khai miễn phí](docs/TRIEN-KHAI-MIEN-PHI.md) · [Đóng góp](CONTRIBUTING.md) · [Bảo mật](SECURITY.md) · [Lịch sử thay đổi](CHANGELOG.md)

> Kết quả OCR có thể sai (chữ số, dấu tiếng Việt, bảng không viền). Hãy đối chiếu với bản gốc trước khi dùng cho việc quan trọng.

---
## V3.1.0 – DocScan tích hợp

Mở `/scan/` từ menu hoặc nút camera; camera và bản nháp độc lập, cùng origin với PDF Tool. Xem `docs/DOCSCAN-INTEGRATION.md` về phạm vi cache, chuyển file, kiểm thử và triển khai.

## Dành cho nhà phát triển

Công cụ PDF chạy hoàn toàn trên trình duyệt. Bản 2.9.3 mặc định build tĩnh bằng Node, không cần npm install; giữ Vite cho phát triển và build dự phòng.

## Chạy thử
```bash
npm run check:source # kiểm tra file bắt buộc
npm run build       # xuất dist, không cần npm install
# Tùy chọn nếu phát triển với Vite (Node 24.15+):
npm ci
npm run dev         # http://localhost:3000
npm run build:vite  # build Vite dự phòng
```

## Deploy
- **Vercel**: Import repo, các thiết lập đã có trong `vercel.json` (build `npm run build`, output `dist`).
- **Render**: New → Blueprint, chọn repo (đọc `render.yaml`, dạng Static Site). Hoặc tạo Static Site thủ công: Build `npm run build`, Publish `dist`.
- **GitHub Pages**: build rồi đẩy nội dung `dist` lên nhánh gh-pages (đã dùng `base: './'` nên chạy được ở thư mục con).

## Thống kê lượt dùng (giấu link Apps Script ở biến Vercel)
Trình duyệt chỉ gọi `/api/track` (hàm `api/track.js` chạy trên Vercel). Hàm này đọc **biến môi trường** và chuyển tiếp, nên link Apps Script không xuất hiện trong mã nguồn hay trình duyệt.
Dữ liệu gửi đi: thao tác, loại file (không tên file), số lượng tài liệu, mã trình duyệt/phiên, IP/khu vực, User-Agent, ngôn ngữ và độ phân giải. Không gửi nội dung tài liệu. Bản build Vercel tự bật `/api/track`; đặt `PDFTOOL_TRACKING=0` để tắt, hoặc `PDFTOOL_TRACKING=1` để bật rõ ràng khi build. Bản tĩnh mặc định tắt. Xem `docs/TRACKING.md`.

Cài đặt trên Vercel → Project → **Settings → Environment Variables**:
| Biến | Ý nghĩa |
|---|---|
| `APPS_SCRIPT_URL` | Link Web app Google Apps Script (mã nguồn mẫu: `apps-script/Code.gs`) |
| `APPS_SCRIPT_KEY` | (Khuyên dùng) Mật khẩu chung, trùng với Script property `SECRET` trong Apps Script |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | (Tùy chọn) Upstash Redis, tự có khi thêm từ Storage — để xem thống kê ở `/stats.html` |
| `STATS_KEY` | (Tùy chọn) Khóa xem `/stats.html` |

Sau khi thêm/sửa biến phải **Redeploy** thì mới có hiệu lực. Chưa đặt biến nào thì app vẫn chạy bình thường. Người dùng có thể tắt bằng Do Not Track hoặc `localStorage['pdftool-no-log']='1'`. Trên Render/GitHub Pages không có `/api` nên thống kê bị bỏ qua êm.

> Link Apps Script cũ từng nằm trong mã nguồn công khai → nên **tạo bản triển khai (deployment) mới** trong Apps Script để có link mới, bỏ link cũ.

## Cấu trúc
- `index.html` – khung giao diện (HTML thuần).
- `src/features/sign.js`, `src/styles/sign.css` – tab **✍️ Ký tên** (vẽ / ảnh chữ ký, kéo-thả-đổi cỡ, nhân bản mọi trang, xuất PDF).
- `src/features/form.js` (📝 Điền form), `src/features/redact.js` (⬛ Che thông tin), `src/features/ui.js` (tiện ích dùng chung).
- `api/` – hàm serverless Vercel (track, stats).
- `src/main.js`, `src/styles/ux.css` – lớp UX mới: toast (`window.toast`), tiến trình (`window.Progress`), kéo thả toàn trang, phím tắt (bấm `?`).
- `public/legacy/*.js` – logic cũ được tách theo khối, nạp theo thứ tự. `fonts-data.js` (1,4 MB font nhúng) nạp nền, không chặn trang.
- `public/vendor/` – pdf-lib, pdf.js, jszip, exceljs, tesseract.js tự host (đã đóng gói trong source; `scripts/copy-vendor.mjs` chỉ dùng khi cập nhật qua npm).
- `public/lib/` – thư viện tự host đã build sẵn, CÓ commit: `fflate.min.js` (zlib mức 9), `jsq-jpeg.mjs` + `mozjpeg_enc.wasm` (mã hóa JPEG mozjpeg, nguồn `@jsquash/jpeg`, Apache-2.0). Dùng cho bộ nén PDF.
- `public/legacy/97-viewer.js` – bộ xem trước PDF nhiều trang dùng chung (Ctrl + cuộn để zoom, vừa ngang / nhiều trang vừa khung) cho các tab Gộp, PDF Tools, Word, Excel.
- `public/sw.js` – service worker; build tự tạo mã cache app và hash vendor theo nội dung.

## Việc tiếp theo
Chuyển dần `public/legacy/*` sang module trong `src/` (từng tab một), thêm tính năng mới: ký tên, điền form, che thông tin, so sánh nâng cao.

## Lịch sử thay đổi
- **v11:** PDF → Word / Excel tự OCR trang scan (làm thẳng trang, nhận đường kẻ bảng, dựng lại chữ thật) — xem `HANDOVER.md` mục 11.
- **v10:** v9 + OCR thử lại PSM 11 (từ bản fixed) + lưới bảng dự phòng cho PDF → Excel + lớp chữ ẩn Tr 3 cho Siêu nén.
- **v9:** bản v8 + gỡ hẳn chữ / ảnh gốc khỏi file khi sửa (không chỉ che trắng) + dọn file thừa.
- **v8:** bản v7 + chọn vùng nhiều đối tượng viết lại (Pointer Events, chọn trọn khung, chữ gốc/chữ thêm/ảnh, kéo và nhích cả nhóm, Delete/Esc/Ctrl+A/menu chuột phải dùng chung vùng chọn), bỏ `70-f.js` và cơ chế chọn vùng cũ, thêm test hành vi bằng jsdom.
- **v7:** hợp nhất hai nhánh A (tải trễ, Web Worker, a11y, SEO, service worker mới) và B (phân tích trang scan, bỏ chọn công cụ bằng Esc) với v6. Chi tiết xem `MERGE_NOTES.md`.

### v6 = gộp v4 + v5
- **Nén PDF:** chế độ 🧠 Tự động, 🚀 Siêu nén (giữ lớp chữ tìm kiếm), Cực mạnh; giảm dpi theo kích thước ảnh thật trên trang; mozjpeg + tự nhận ảnh xám; thu nhỏ mặt nạ trong suốt; gộp đối tượng trùng; zlib mức 9; báo cáo "dung lượng còn nằm ở đâu".
- **Tab Chỉnh sửa:** nhóm "Công cụ nhanh" (Trang chủ), Che thông tin nhạy cảm (tự động / thủ công), bước Che và bước Nén trong Chuỗi liên hoàn, nút Nén PDF dùng chung bộ nén mới.
- **Xem trước:** bộ xem trước nhiều trang dùng chung (Ctrl + cuộn, vừa ngang, nhiều trang vừa khung) cho Gộp, PDF Tools, Word, Excel; Ctrl + cuộn cho Đối chiếu và Che thông tin.
- **PDF → Excel:** giữ hình ảnh (ảnh nhúng, logo vector, chữ ký, con dấu) đặt đúng vị trí; chế độ "Giống PDF gốc" (mỗi trang một ảnh).

> **Bàn giao / kiểm toán bản v10:** xem [`HANDOVER.md`](./HANDOVER.md) (các lỗi đã sửa, giới hạn đã biết, danh sách thử tay trước khi phát hành).


## Mail Merge 2.8.0

Từ menu **Mail Merge**, mở công cụ ghép XLSX/CSV với PDF hoặc DOCX, chạy tại trình duyệt. Xem [hướng dẫn, triển khai và giới hạn](docs/MAILMERGE.md).

## Bản bàn giao V2.9.3
Xem [hướng dẫn triển khai và kiểm thử V2.9.3](docs/FINAL_RELEASE.md), [hướng dẫn đầy đủ cho người mới](docs/HUONG_DAN_NGUOI_DUNG.md), [Mail Merge](docs/MAILMERGE.md) và [Google Sheets tracking](docs/TRACKING.md).
