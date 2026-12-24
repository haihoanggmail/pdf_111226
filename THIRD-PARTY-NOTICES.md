# Thành phần bên thứ ba

> **Đây là bản nháp để rà soát, KHÔNG phải tư vấn pháp lý.** Các giấy phép dưới đây là theo hiểu biết của người soạn và
> **phải được xác minh với bản phát hành thực tế (kiểm tra file LICENSE trong từng gói) và luật sư trước khi bán/phân phối.**

| Thành phần | Dùng để | Giấy phép (cần xác minh) | Ghi chú |
|---|---|---|---|
| Tesseract OCR / tesseract.js | Nhận dạng chữ | Apache-2.0 | Dữ liệu ngôn ngữ (traineddata) cũng cần kiểm tra điều khoản |
| PDF.js | Đọc/vẽ PDF | Apache-2.0 | Có `public/vendor/LICENSE-pdfjs.txt` |
| pdf-lib, @pdf-lib/fontkit | Dựng/sửa PDF | MIT | |
| ExcelJS, fflate | Xuất Excel, nén | MIT | Có `public/lib/LICENSE-fflate.txt` |
| JSZip | Đóng gói file | MIT hoặc GPL-3.0 (song song) | Chọn MIT |
| jSquash / mozjpeg | Nén JPEG | Xem `public/lib/LICENSE-jsquash-jpeg.txt` | |
| Roboto (font nhúng) | Hiển thị/xuất chữ tiếng Việt | Apache-2.0 | Xác minh các font khác trong `00-fonts-meta.js` |
| Pyodide | Chạy Python trong trình duyệt | MPL-2.0 | |
| **PyMuPDF** (qua `@bentopdf/pymupdf-wasm`) | Đọc PDF, trích bảng (Word & Excel) | **AGPL-3.0, hoặc giấy phép thương mại của Artifex** | **Rủi ro cao khi bán — xem dưới** |
| **pdf2docx** | PDF → Word | **GPL-3.0** | **Rủi ro cao khi bán — xem dưới** |
| `@bentopdf/pymupdf-wasm` | Gói WebAssembly của PyMuPDF/pdf2docx | Chưa xác minh | Tải từ CDN jsDelivr khi chạy |

## Hướng phát hành miễn phí, mã nguồn mở (khuyến nghị)
Phát hành **không thu phí, kèm mã nguồn** theo **GNU AGPL-3.0** là cách đơn giản phù hợp với PyMuPDF (AGPL) và pdf2docx (GPL-3.0):
- Cần file `LICENSE` (văn bản AGPL-3.0 chính thức) và liên kết tới mã nguồn công khai trong ứng dụng (tab Giới thiệu tải `source.zip`, được tạo khi build).
- Các thành phần Apache-2.0 / MIT / MPL-2.0 ở bảng trên tương thích với việc phát hành theo AGPL-3.0; vẫn phải giữ nguyên thông báo bản quyền của chúng.
- Việc tự host các thành phần này cùng ứng dụng (thay vì tải từ CDN) là **phân phối lại** chúng: cần kèm thông báo giấy phép (`public/vendor/LICENSE-*.txt` và tệp này).
- `npm run check:release` từ chối phát hành nếu thiếu `LICENSE` hoặc còn `SOURCE_URL_CHANGE_ME`.
- Vẫn nên nhờ người có chuyên môn pháp lý xác nhận, đặc biệt nếu sau này có ý định thu phí hoặc đóng mã nguồn.

## Nếu sau này muốn bán / đóng mã nguồn (điểm chặn)
1. **AGPL-3.0 (PyMuPDF) và GPL-3.0 (pdf2docx)** có điều khoản copyleft: phân phối hoặc cung cấp qua mạng một sản phẩm
   dùng chúng thường kéo theo nghĩa vụ công bố mã nguồn tương ứng của toàn bộ sản phẩm cho người dùng, trừ khi có giấy phép thương mại.
   Hướng thường dùng: (a) mua giấy phép thương mại PyMuPDF của Artifex và thay/thương lượng giấy phép cho pdf2docx;
   (b) thay bằng thư viện có giấy phép cho phép bán; (c) phát hành mã nguồn theo AGPL/GPL (không bán độc quyền).
   **Cần luật sư xác nhận phương án.**
2. **Phụ thuộc CDN:** đã được giải quyết từ 2.2.0 bằng `npm run vendor:offline` (tự host PyMuPDF-wasm và dữ liệu OCR cùng ứng dụng).
