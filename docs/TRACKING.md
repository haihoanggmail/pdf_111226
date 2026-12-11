# HACHIHI PDF Tool 2.8.1 — Google Sheets log

## Cấu hình Vercel
Giữ nguyên Project và các biến môi trường hiện có. Settings → Environment Variables:
- `APPS_SCRIPT_URL`: URL web app Apps Script `/exec` (bắt buộc để ghi Google Sheets).
- `APPS_SCRIPT_KEY`: trùng Script Property `SECRET` nếu Apps Script có đặt secret.
- `PDFTOOL_TRACKING=1`: tùy chọn, bật rõ ràng khi build. Vercel tự bật mặc định; `0` tắt.
- Upstash/Redis không bắt buộc.
Redeploy để build tạo file `dist/legacy/03-tracking.js` có endpoint `/api/track`.

## Apps Script
Bản Apps Script cũ có `doPost` chấp nhận action dạng chữ/số/gạch dưới nên có thể ghi log mới mà không sửa. Muốn hiện action mới trên `tong_hop`, dùng file `apps-script/Code.gs` (bản giống `Code.gs` ở gốc), giữ nguyên Script Properties và spreadsheet cũ. Sao lưu `tong_hop` nếu có báo cáo tự chỉnh; `thietLap` tạo lại sheet tổng hợp nhưng không xóa lịch sử `log` đúng cấu trúc 11 cột. Chạy `thietLap` rồi Deploy → Manage deployments → Edit → New version → Deploy; giữ URL `/exec` nếu cập nhật deployment hiện tại.

## Kiểm tra
Mở URL Apps Script `/exec` phải trả `{ "ok": true, "service": "hachihi-pdf-tool-stats" }`.
Sau redeploy mở web, F12 → Network, lọc `track`. Mở Mail Merge, dùng mẫu, tạo PDF. POST `/api/track` cần HTTP 200, `sinks.googleSheets=true` trong JSON. 202 `stored:false` nghĩa là chưa cấu hình nơi ghi; 502 có thể do GAS/Redis lỗi, xem Vercel Logs và `sinks`. Không retry mù vì có thể đã ghi một phần.

Có thể kiểm tra API bằng PowerShell hoặc CMD (CMD Windows):
```
curl.exe -i -X POST "https://pdf.hachihi.com/api/track" -H "Content-Type: application/json" -d "{\"action\":\"view\",\"detail\":\"mailmerge\",\"uid\":\"test-tracking\",\"sid\":\"test-session\"}"
```
Kiểm tra tab `log` Google Sheets: Time | IP | Country | City | VisitorId | SessionId | Action | Detail | UserAgent | Lang | Screen.
Nếu không có request từ UI, kiểm tra Do Not Track/GPC, checkbox “Tắt thống kê sử dụng (trong trang Quyền riêng tư)”, cập nhật cache (Ctrl+F5; Service Worker nếu cần), và cấu hình build. Nếu 502: kiểm tra URL `/exec`, quyền truy cập Anyone, và secret khớp. Thử URL bằng cửa sổ ẩn danh (doGet không xác thực khả năng ghi).

## Mail Merge events
`view` detail `mailmerge`; `mailmerge_load_data`, `mailmerge_load_template`, `mailmerge_sample`, `mailmerge_export_start`, `mailmerge_export_finish`, `mailmerge_export_cancel`, `mailmerge_export_error`. Batch chỉ ghi start và một kết quả cuối, không ghi từng dòng. Không truyền tên file/cột, giá trị ô, nội dung hay thông báo lỗi. Các công cụ PDF chính vẫn ghi action cũ; `open_file` mặc định ghi loại file, tùy chọn ghi tên file theo cấu hình riêng (tối đa 200 ký tự, vô hiệu hóa công thức bảng tính). Mail Merge vẫn không ghi tên file.
Log best-effort không chặn thao tác; offline hoặc lỗi mạng có thể mất log. Không lưu hàng đợi tài liệu trên server. Không cần tạo Google Sheet mới.

Từ 3.0.2, thông tin dữ liệu và tùy chọn opt-out nằm tại `public/terms.html#du-lieu`. Không thay đổi endpoint/API, cấu trúc Sheets hoặc tùy chọn DNT/GPC.

## V3.0 — Tên file
Mặc định chỉ gửi loại file. Để khôi phục hành vi ghi tên file của V2.9.5, đặt `PDFTOOL_LOG_FILENAMES=1` trên Vercel và redeploy; cập nhật thông báo quyền riêng tư theo chính sách tổ chức. Mail Merge không ghi tên file. Giữ `APPS_SCRIPT_URL`, `APPS_SCRIPT_KEY` và `PDFTOOL_TRACKING`.
