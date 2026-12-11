# Hướng dẫn: chuyển PDF scan / ảnh sang Word và Excel

## Dùng nhanh
1. Mở tab **PDF → Word** hoặc **PDF → Excel**.
2. Kéo thả file vào (PDF, hoặc ảnh JPG / PNG / WebP). Có thể chọn nhiều file.
3. Giữ ô **Tự động OCR trang scan** được tick (mặc định). Chọn ngôn ngữ **Tiếng Việt + Tiếng Anh**.
4. Bấm chuyển đổi. Mỗi trang scan mất khoảng 10–30 giây (tùy máy và DPI); có thể bấm **Hủy** bất cứ lúc nào.
5. Mở file kết quả và **đối chiếu với bản gốc** (xem bên dưới).

## Rà soát kết quả OCR (khuyên dùng với hóa đơn, bảng số liệu)
Tick **Rà soát kết quả OCR trước khi xuất** trước khi chuyển. Sau khi nhận dạng, app hiện trang gốc bên trái và các đoạn chữ bên phải:
- Đoạn có từ/số đọc kém được **tô vàng**; mặc định chỉ hiện các đoạn đó. Bấm một khung trên ảnh hoặc một dòng ở danh sách để xem vị trí.
- Gõ trực tiếp vào ô để sửa; **Xóa đoạn** để bỏ rác (con dấu, nhiễu), **Hoàn tác** nếu xóa nhầm.
- **Xác nhận & tiếp tục** để xuất Word/Excel với chữ đã sửa. **Bỏ qua rà soát** giữ nguyên kết quả OCR. **Hủy chuyển đổi** dừng file này.
- Phím tắt: Ctrl+Enter xác nhận; Alt+← / Alt+→ đổi trang. Phím Esc không đóng cửa sổ để tránh mất công sửa.

## Ảnh chụp bằng điện thoại
App tự (có thể tắt từng mục ở hai tab): tìm 4 góc tờ giấy rồi **nắn phẳng**, **khử bóng đổ**, và **xoay lại** trang bị chụp ngang/ngược.
Kết quả tốt nhất khi: tờ giấy nằm trọn trong khung, nền bàn tối hơn giấy, ánh sáng đủ, chụp không nghiêng quá nhiều.
Nếu app không chắc chắn (ví dụ giấy trắng đặt trên bàn trắng) thì để nguyên ảnh thay vì đoán.

## Chọn DPI
| Tài liệu | Nên chọn |
|---|---|
| Văn bản in cỡ chữ bình thường, scan rõ | 200 DPI (mặc định) |
| Chữ rất nhỏ (bảng biểu dày, hóa đơn), ảnh mờ | 300 DPI (chậm hơn, chính xác hơn) |
| Cần xem nhanh | 150 DPI |

## Mẹo để kết quả tốt
- Scan thẳng, đủ sáng, không bóng đổ; độ phân giải scan từ 200–300 DPI.
- Ảnh chụp điện thoại: chụp thẳng góc, đủ ánh sáng, tờ giấy phẳng. Trang chụp xiên/cong hay bảng méo hình thang sẽ đọc kém.
- File nhiều trang: nhập **khoảng trang** (ví dụ 1-20) để chuyển từng phần.
- Lần đầu dùng OCR cần Internet để tải dữ liệu nhận dạng tiếng Việt (vài MB); các lần sau dùng lại.

## Cần đối chiếu gì
OCR luôn có thể sai. Tool giữ lại cả những từ/số đọc kém (không bỏ im lặng) và ghi số lượng vào **báo cáo chất lượng** cuối mỗi file. Hãy kiểm tra kỹ:
- **Các con số** (tiền, số lượng, mã số, ngày tháng), nhất là chữ `O/0`, `l/1/I`, `S/5`, `B/8`.
- **Dấu tiếng Việt** và tên riêng.
- **Ô tích ☐** có thể bị đọc thành "O" hoặc "0".
- Hàng tiêu đề nền màu / chữ đậm nhỏ.

## Giới hạn
- Toàn bộ chữ OCR dùng một font; không giữ đậm, nghiêng, màu chữ gốc.
- Làm thẳng được trang lệch tối đa 6°; nắn phẳng được ảnh chụp xiên vừa phải (tờ giấy nghiêng quá ~30° hoặc cong/gấp nếp thì chưa nắn được).
- Logo, chữ ký, con dấu trên trang scan không được giữ lại trong Word/Excel.
- Bảng không có đường viền chỉ được dựng theo cột chữ nên có thể cần chỉnh tay.
- Chữ viết tay không được hỗ trợ.

## Quyền riêng tư và offline
Việc nhận dạng và chuyển đổi chạy ngay trên máy của bạn; nội dung file không được tải lên máy chủ và ứng dụng không gửi thống kê nào.
Lần mở đầu cần Internet để tải ứng dụng; sau đó có thể dùng khi mất mạng (với bản đã đóng gói đầy đủ). Phần mềm miễn phí, mã nguồn mở (AGPL-3.0).
