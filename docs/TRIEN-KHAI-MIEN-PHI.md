# Triển khai miễn phí, không cần máy chủ

Ứng dụng là **trang web tĩnh**: mọi xử lý (OCR, chuyển Word/Excel) chạy trong trình duyệt của người dùng. Chỉ cần nơi lưu file tĩnh
miễn phí (GitHub Pages, Cloudflare Pages, Netlify...). Khi đóng gói đầy đủ, ứng dụng **chạy được offline** sau lần mở đầu tiên.

## 1. Việc làm một lần trước khi công khai
1. **Giấy phép.** Dự án dùng PyMuPDF (AGPL-3.0) và pdf2docx (GPL-3.0). Cách đơn giản, đúng tinh thần: phát hành **miễn phí kèm mã nguồn theo GNU AGPL-3.0**.
   - Tải văn bản chính thức https://www.gnu.org/licenses/agpl-3.0.txt và lưu thành file `LICENSE` ở thư mục gốc.
   - (Đây là gợi ý kỹ thuật, không phải tư vấn pháp lý; xem `THIRD-PARTY-NOTICES.md`.)
2. **Kho mã nguồn công khai** (ví dụ GitHub). Mở `index.html`, thay `SOURCE_URL_CHANGE_ME` bằng địa chỉ kho đó
   (AGPL yêu cầu người dùng truy cập được mã nguồn của bản họ đang dùng, kể cả các chỉnh sửa của bạn).
3. Giữ nguyên thông báo bản quyền/giấy phép của các thư viện đi kèm (`public/vendor/LICENSE-*.txt`, `THIRD-PARTY-NOTICES.md`).

## 2. Dựng bản đầy đủ (chạy được offline)
```bash
npm install
npm run release
```
`npm run release` làm lần lượt: tải gói cần thiết **một lần** (PyMuPDF-wasm, dữ liệu OCR `vie` + `eng`) và chép vào `public/` → build → kiểm tra phát hành
(có `LICENSE`, có liên kết mã nguồn, thống kê tắt, `dist/` đủ file offline). Kết quả nằm trong thư mục `dist/`; tải cả thư mục này lên bất kỳ máy chủ tĩnh nào.
- Chỉ cần mạng lúc dựng (máy của bạn hoặc CI). Người dùng cuối không cần máy chủ của bạn ngoài việc tải file tĩnh.
- Nếu chỉ muốn thử nhanh, `npm run build` vẫn chạy như cũ (không cần mạng): khi đó PDF → Word/Excel và OCR tải thư viện từ CDN ở lần đầu.

## 3. Đưa lên mạng (chọn một)
**GitHub Pages (khuyên dùng, đã có sẵn workflow):**
1. Đưa mã nguồn lên GitHub; Settings → Pages → Source = **GitHub Actions**.
2. Mỗi lần đẩy lên nhánh `main`, `.github/workflows/pages.yml` tự test, dựng và công khai. Địa chỉ dạng `https://<tên>.github.io/<kho>/`.

**Cloudflare Pages / Netlify:** Build command `npm ci && npm run release`; Output directory `dist`.

> Kiểm tra giới hạn hiện hành của nhà cung cấp (dung lượng tổng, dung lượng từng file) vì gói offline vài chục MB trở lên. Chưa kiểm chứng được trong môi trường soạn tài liệu này.

## 4. Offline và quyền riêng tư
- Lần mở đầu cần mạng để tải ứng dụng; Service Worker lưu lại, các lần sau mở và dùng được khi mất mạng. Tài nguyên nặng (PyMuPDF, dữ liệu OCR) được lưu khi dùng lần đầu.
- Mặc định **không gửi dữ liệu nào về máy chủ**: thống kê tắt (`window.PDFTOOL_TRACK_URL = ''` trong `index.html`), file của người dùng không rời máy.
  Muốn bật thống kê riêng, đặt địa chỉ API của bạn vào biến này (khi đó `check:release` sẽ báo lỗi vì bản phát hành tĩnh phải tắt).

## 5. Tự kiểm tra
| Lệnh | Kiểm tra |
|---|---|
| `npm test` | Toàn bộ test tự động |
| `npm run check:release` | LICENSE, liên kết mã nguồn, thống kê tắt |
| `npm run release` | Tất cả ở trên + đóng gói offline + kiểm tra `dist/` |
