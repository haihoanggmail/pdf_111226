# V3.0.4 – Trung tâm hướng dẫn (Help Center)

- Nền: V3.0.4 Page Management Full Source. Giữ phiên bản 3.0.4, cập nhật tên gói để phân biệt.
- Thay đúng 3 file: public/huong-dan-hachihi-pdf-tool.html, public/legacy/navigation.js, public/mailmerge/index.html.
- Hướng dẫn có 9 nhóm, 19 chương, 35 tiêu đề phụ. Tìm theo tên, nội dung, từ khóa không dấu; ưu tiên tên chức năng. Mở / thu gọn mục lục, link tới từng phần, Ctrl+K, đổi theme Ctrl+Shift+F8, in.
- Link mở tab mới từ sidebar và Smart Merge để giữ phiên đang làm việc. Giữ liên kết trong Giới thiệu. Guide cùng URL cũ đã có trong Service Worker và manifest, không cần sửa.
- Cập nhật hướng dẫn xóa trang, đánh số, kéo thả Word/PDF, Undo, tự lưu F5, xóa kết quả, phím tắt, và thông tin thống kê ở Điều khoản sử dụng. Không tạo trang chính sách riêng.

## Kiểm thử
- Chromium DOM thực tế nạp HTML từ bản build vào bộ nhớ ở 1440px và 390px: các truy vấn có/không dấu, tìm chính xác xóa trang, cú pháp 3-5, nén, OCR, mail merge, đánh số, không có kết quả; click kết quả, mở/thu gọn, Ctrl+K, theme bằng chuột và phím; không tràn chiều ngang, không có lỗi JS.
- 54 mục tìm kiếm, mọi link anchor nội bộ có đích, không trùng ID.
- Navigation: 18/18. npm run test:stable: PASS (Word XML SKIP do chưa cài jsdom). Build: PASS 128 file bắt buộc, 106 file build, PDF.js 6.2.108.
- Chromium chặn điều hướng file:/// do chính sách môi trường, nên chưa thử URL Vercel thực tế, lưu theme giữa tab trên origin thực tế, in vật lý hoặc cache offline trên website.
- Đối chiếu file với ZIP nền: ngoài 3 file nói trên không thay đổi code cũ.
