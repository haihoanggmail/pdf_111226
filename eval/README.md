# Bộ chấm điểm chất lượng OCR

Mục đích: mỗi lần chỉnh thuật toán OCR/dựng bảng, chạy lại bộ này để biết chất lượng **tốt lên hay tụt đi** theo số liệu, không theo cảm tính.

## Thêm một mẫu
1. Tạo thư mục `eval/samples/<tên-mẫu>/`.
2. `truth.txt`: gõ tay **đúng** nội dung trang (thứ tự đọc; xuống dòng không quan trọng). Nên có đủ chữ có dấu và các con số quan trọng.
3. Trong app: bật "Rà soát kết quả OCR trước khi xuất", chuyển file mẫu, ở màn hình rà soát bấm **Xuất JSON TRƯỚC KHI sửa gì** → lưu thành `result.json` trong thư mục mẫu.
   (Hoặc lưu văn bản OCR thành `result.txt`.)
4. Chạy `node scripts/eval-ocr.mjs`.

## Chỉ số
- **CER / WER**: tỉ lệ lỗi ký tự / từ (thấp là tốt). **CER\*** bỏ qua dấu tiếng Việt, cho biết lỗi do mất dấu hay do đọc sai chữ.
- **F1 số**: độ chính xác của các con số (tiền, mã, ngày). Quan trọng nhất với Excel.

## Mốc chất lượng
`eval/baseline.json` chứa ngưỡng; `node scripts/eval-ocr.mjs --check` trả mã 1 nếu trung bình tụt qua ngưỡng (dùng trong CI).
Sau khi có đủ mẫu thật, đặt ngưỡng sát với kết quả hiện tại. Mẫu `mau-hoa-don` chỉ là ví dụ minh họa định dạng.
