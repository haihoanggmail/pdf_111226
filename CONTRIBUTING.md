# Đóng góp

Cảm ơn bạn quan tâm! Dự án miễn phí, mã nguồn mở (AGPL-3.0): đóng góp của bạn cũng sẽ được phát hành theo giấy phép này.

## Cách đóng góp
- **Báo lỗi:** dùng mẫu "Báo lỗi" ở tab Issues; nút **Báo lỗi trên GitHub** trong tab Giới thiệu của app tự điền thông tin chẩn đoán (không chứa nội dung file).
- **Đề xuất tính năng:** mẫu "Đề xuất".
- **Mẫu để đo chất lượng OCR:** rất giá trị. Xem `eval/README.md`. **Chỉ gửi tài liệu không chứa thông tin cá nhân/bí mật** (làm mờ hoặc dùng tài liệu mẫu).
- **Sửa code:** fork → nhánh mới → `npm ci && npm test` phải xanh → mở Pull Request (mô tả thay đổi, thêm test cho lỗi đã sửa).

## Quy ước
- Giữ nguyên nguyên tắc: **mọi xử lý chạy trên máy người dùng**, không thêm thu thập dữ liệu hay gọi máy chủ.
- Không chắc thì không làm: với OCR/nắn phẳng, thà giữ nguyên còn hơn đoán sai (xem `HANDOVER.md`).
- Mọi chuỗi giao diện mới nên có bản dịch trong `public/legacy/94-i18n-v2.js` khi có thể.
- Mỗi thay đổi hành vi cần dòng trong `CHANGELOG.md`.
