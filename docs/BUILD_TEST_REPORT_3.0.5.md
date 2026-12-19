# HACHIHI PDF Tool 3.0.5 — Usability & Final Polish

## Phạm vi bàn giao
- Nền: V3.0.4 Help Center (229 file). Chỉ cải tiến lớp giao diện, trợ giúp và tài liệu mẫu; không thay engine PDF/OCR/chuyển đổi/Smart Merge hoặc API tracking.
- 24 mục công cụ có liên kết hướng dẫn đúng ngữ cảnh, mở tab mới. Sidebar và thanh trên mobile có đường dẫn đến công cụ đang dùng. Với khung có tiêu đề panel, thêm đường dẫn nhỏ; PDF Editor dùng thanh trang.
- Help Center giữ cấu trúc 9 nhóm/19 chương/54 mục tra cứu; tìm theo nhu cầu với từ khóa tiếng Việt không dấu, ưu tiên kết quả, giữ truy vấn khi mở mục, tô sáng từ khóa, quay về mục lục, các minh họa HTML và 3 mẫu không chứa dữ liệu thật.
- Sửa nội dung hướng dẫn Word không bắt buộc biến, tăng tương phản chữ ở trạng thái editor chưa mở tài liệu; giữ phím Ctrl+Shift+F8 hiện có. Mẫu và trang hướng dẫn được đưa vào danh sách cache và preflight. Version package/HTML 3.0.5.
- Không viết lại engine, không thêm AI, dependency npm, database, API hoặc đăng nhập. Không thay đổi hành vi lưu phiên Smart Merge, chính sách thống kê hoặc các phím tắt nghiệp vụ.

## Kiểm thử đã chạy
- Node v22.16.0: static build, `npm run test:stable`, `npm run check:release` đạt (có trường hợp Word XML bỏ qua do thiếu jsdom).
- Navigation 18/18, page-delete (cú pháp, undo, thứ tự, xuất PDF thật), SW cache suite: đạt.
- Chromium in-memory: Help Center 1440px và 390px, 54 anchor và 24 mapping, 10 truy vấn mỗi viewport, giữ truy vấn/highlight, Ctrl+K và Ctrl+Shift+F8, mục lục, không tràn chiều ngang: đạt. Điều hướng thử 23 mục trang chính với HTML thật + adapter switchTab/toolsSelect, không chạy engine PDF trong bài này. Kiểm tra link tại editor, dropdown công cụ, màu chữ editor trống: đạt. Link Smart Merge đã đối chiếu anchor.
- Chromium in-memory Smart Merge: 2 DOCX thật, chèn ô bảng, định dạng nhiều trường, 3 PDF xuất thành công. Không kiểm thử PDF.js viewer qua HTTP.
- Đọc lại file mẫu: Excel 3 bản ghi, Word 5 đoạn, PDF 8 trang.
- Kiểm tra cú pháp JS ngoài thư viện, kiểm tra ZIP CRC và build từ ZIP bàn giao sạch.

## Giới hạn và bước nghiệm thu
Không cam kết 100% không lỗi. Chromium bị chính sách môi trường chặn HTTP (ERR_BLOCKED_BY_ADMINISTRATOR), vì vậy chưa chạy full E2E trên Vercel, cache offline thực tế, IndexedDB/F5 thực tế, đồng bộ theme giữa các tab hoặc phím nóng bàn phím Windows thực. Không kiểm tra toàn bộ pixel/màu của mọi màn hình; thay đổi CSS có phạm vi nhỏ. Word sang PDF vẫn giản lược, OCR/Excel cần đối chiếu dữ liệu. Các rủi ro còn lại của bản nền không được tuyên bố đã sửa. Không thay engine để hạn chế hồi quy.

## Triển khai
Sao lưu production; giải nén full source, cập nhật đúng thư mục pdftool2-main trên GitHub. Giữ nguyên env Vercel và Apps Script; Framework Other, build `npm run build`, output `dist`. Test Preview trước khi promote: mở hướng dẫn từ từng công cụ, Ctrl+Shift+F8, xóa trang, OCR, Word/PDF Merge, F5 Smart Merge và log thực tế. Nếu có cache cũ thử cửa sổ ẩn danh; không xóa dữ liệu site nếu đang có phiên cần giữ. Dùng bản cũ để rollback nếu phát hiện lỗi.
