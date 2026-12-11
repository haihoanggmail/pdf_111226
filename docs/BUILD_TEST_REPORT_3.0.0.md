# HACHIHI PDF Tool V3.0.0 — Quality First

Nền: ZIP V2.9.5 Smart Merge. Giữ các engine PDF Editor, thuật toán OCR/nhận diện bảng, các CSS/navigation hiện có và cấu trúc API Google Sheets 11 cột. Không thêm license key, paywall, tài khoản hay database server. Giấy phép AGPL-3.0 giữ nguyên.

## Cải tiến đã thực hiện
- Smart Merge: kiểm tra cấu hình/tên file/trường trống; nút kiểm tra chuyên sâu PDF dùng cùng thuật toán đo kích thước chữ với engine xuất, kiểm tra lựa chọn Form, tối đa 50 lỗi chi tiết, có thể dừng. Cảnh báo không phải bảo đảm hoàn hảo về bố cục/font; lúc xuất vẫn kiểm tra từng dòng. Word DOCX xử lý dấu xuống dòng/tab thành phần tử XML Word.
- Hiệu năng: thay tra thứ tự dòng tuyến tính bằng Map; giới hạn canvas preview khoảng 6 triệu pixel (có làm tròn); giải phóng preview PDF khi đổi sang Word; chia ZIP theo số tài liệu (mặc định 100) và ngưỡng mục tiêu 48 MiB nội dung, một tài liệu lớn có thể vượt ngưỡng. ZIP STORE tránh nén lại file vốn đã nén. Các link kết quả vẫn giữ Blob trong phiên; nút × bỏ link và giải phóng URL. Không phải streaming ghi trực tiếp ổ đĩa, không bảo đảm RAM cố định.
- Lưu phiên Smart Merge: opt-in, một bản lưu IndexedDB gồm dữ liệu Excel, mẫu, mapping, vị trí, lựa chọn xuất; lưu ngay hoặc tự lưu trễ 1,2s sau thao tác. Xóa thủ công, bản lưu quá 7 ngày được xóa khi mở lại Smart Merge. Không lưu file kết quả hay tiến độ lô đang chạy; không khôi phục PDF Editor. Không tự bật lại chế độ tự lưu khi tải lại trang. Không dùng trên máy chung. Một bản lưu dùng chung cùng origin; tab khác có thể ghi đè.
- OCR: thêm nút đi tới đoạn nghi ngờ tiếp theo (qua các trang), không sửa thuật toán OCR.
- Google Sheets: mặc định chỉ ghi loại file. Nếu muốn như V2.9.5, đặt PDFTOOL_LOG_FILENAMES=1 ở Vercel và redeploy (cả build và runtime). Tôn trọng DNT/GPC và tùy chọn tắt thống kê; cập nhật thông tin quyền riêng tư. Không cần thay Code.gs.

## Đã chạy
- Node 22.16.0: `VERCEL=1 npm run build`, `npm run test:stable`, `node tests/mailmerge/engine.test.mjs` (22 kiểm tra Unified, thêm nhóm kiểm thử PDF/CSV cơ bản), `node tests/tracking.test.mjs`, `node tests/ocr-review.test.cjs`, `node tests/navigation.test.cjs` (18), `node tests/sw.test.cjs`, `node scripts/check-release.mjs`, `node scripts/eval-ocr.mjs --check` (1 mẫu lưu sẵn, CER 1.3%, WER 7.1%, F1 số 72.7%; không phải OCR mới).
- Chromium thật, DOM trong bộ nhớ (script `tests/mailmerge/chromium_quality_smoke.py`, Python Playwright + chromium): tải CSV/DOCX, preflight, xuất 2 dòng thành 2 ZIP riêng, đọc XML từ từng DOCX kết quả, phát hiện 1 dòng PDF tràn chữ trong 2 dòng, Word có xuống dòng/tab, không có pageerror trong bài test.
- Không truy cập Google Sheets thật. Node thiếu jsdom nên phần XML Node bị skip; smoke Chromium kiểm tra các trường hợp nêu trên.

## Chưa đạt / chưa xác minh
- Word → PDF vẫn dựng giản lược, chưa có engine Word WASM đầy đủ; không được coi là chuyển đổi giữ đúng bố cục. Với biểu mẫu cố định hãy dùng PDF làm mẫu; DOCX xuất giữ cấu trúc gốc trong phạm vi hỗ trợ.
- Không thay đổi thuật toán OCR; chưa đo tăng độ chính xác trên bộ chứng từ mới. Chưa cải tiến PDF → Word/Excel chuyên sâu, quản lý nhiều tab, khôi phục PDF Editor, workflow hay Full Offline.
- Chromium chặn địa chỉ HTTPS thử nghiệm (ERR_BLOCKED_BY_ADMINISTRATOR); chưa xác minh IndexedDB trên origin thật, PDF viewer/worker qua HTTP, E2E Vercel, Node 24 production, Google Sheets thật, tài liệu 1.000 dòng/trang hay iOS/Android. Hãy kiểm tra Preview trước khi thay production.

## Triển khai
Giải nén thư mục pdftool2-main, cập nhật toàn bộ GitHub. Giữ vercel.json: Other, installCommand rỗng, npm run build, dist. Giữ APPS_SCRIPT_URL, APPS_SCRIPT_KEY, PDFTOOL_TRACKING. Không cần chỉnh API hoặc Apps Script. Nếu muốn log tên file, bật PDFTOOL_LOG_FILENAMES=1. Kiểm tra menu, Smart Merge dữ liệu mẫu, Word thật, lưu/khôi phục trên trình duyệt, log và file xuất trước khi publish.
