# HACHIHI PDF Tool 2.9.5 — Smart Merge

## Triển khai

Bản nâng cấp trên ZIP 2.7.0 gốc. Sao lưu repo/nhánh production trước khi thay source. Đẩy toàn bộ nội dung thư mục `pdftool2-main` lên một nhánh GitHub thử nghiệm (không đẩy thư mục cha bao ngoài). Vercel/Cloudflare Pages: build `npm run build`, thư mục kết quả `dist`, Node 24.x trên Vercel; build tĩnh mặc định không cần cài dependencies, chỉ build Vite dự phòng cần Vite 8/jsdom 30 (Node >=24.15). Không cần backend xử lý tài liệu, D1 hay Supabase cho Mail Merge. Bản 2.9.3 tận dụng API thống kê Google Sheets hiện có trên Vercel; xem TRACKING.md. Giữ nguyên cấu hình website cũ. Sau khi deploy mở `https://pdf.hachihi.com/mailmerge/index.html` hoặc mục Mail Merge ở menu. Kiểm thử deployment preview trước khi promote. Nếu cache cũ, tải lại trang, kiểm tra service worker. Có thể chạy trang riêng bằng static HTTP server trỏ tới `public/` để kiểm thử module mà không build; không mở bằng file://.

## Dùng nhanh

1. Chọn XLSX, XLSM, CSV hoặc TSV UTF-8. Chọn sheet và dòng tiêu đề; cột thiếu/trùng tên được đặt tên lại và thông báo. Mỗi dòng tạo một tài liệu, bỏ dòng hoàn toàn rỗng. Mã có số 0 đầu nên lưu dạng text trong Excel. Công thức dùng kết quả cache từ Excel; định dạng ngày cơ bản, không thực hiện đầy đủ mọi định dạng Excel.
2. Nạp PDF hoặc DOCX. PDF thường: chọn cột, bấm “Đặt trường”, click lên trang, kéo marker hoặc sửa tọa độ/kiểu chữ. PDF AcroForm: map trường tương ứng. Trường checkbox nhận 1/0, true/false, có/không, x, yes/no. PDF gộp luôn làm phẳng; PDF riêng/ZIP có thể giữ trường chỉnh sửa. PDF trang xoay cần chuẩn hóa bằng công cụ PDF cũ trước khi đặt trường. PDF mã hóa/XFA không được hỗ trợ.
3. DOCX: dùng `{{HoTen}}` hoặc MERGEFIELD thông thường; hỗ trợ token bị Word tách thành nhiều run và các phần document/header/footer/footnote/endnote. Chọn cột tương ứng; không dùng Word field điều kiện hoặc field lồng nhau. Xuất DOCX vẫn giữ cấu trúc package gốc; kiểm tra kết quả bằng Word/LibreOffice trước khi phát hành chính thức. Preview Word chỉ là bản dựng giản lược.
4. Lọc/chọn dòng, xem trước, chọn định dạng và kiểu xuất, tạo tài liệu. Tải các liên kết kết quả; mở PDF gộp và in bằng hộp thoại PDF. Có thể chia lô, thêm trang trắng để mỗi tài liệu bắt đầu ở mặt trước. Tạm dừng/dừng có hiệu lực giữa các bản ghi; bản ghi lỗi có thể chọn lại, báo cáo JSON có số dòng và lỗi. Không tự tải xuống nhiều file để tránh trình duyệt chặn.
5. Tải cấu hình JSON nếu cần dùng lại: nạp lại chính mẫu và Excel tương ứng, rồi nạp JSON. Không chứa file mẫu hay dữ liệu Excel, nhưng có tên cột/trường; bảo quản nội bộ. Nút Xóa phiên bỏ dữ liệu đang làm; các file đã tải về không bị xóa. Dữ liệu mẫu tạo ngay trên máy, không yêu cầu tải từ server.

## Giới hạn và kiến trúc

- `public/mailmerge/` tách khỏi ứng dụng legacy; chỉ gọi API tracking metadata khi bật thống kê, không có backend xử lý tài liệu, không gửi nội dung hoặc tên file. Tài liệu/đầu ra giữ trong RAM của phiên, chỉ lưu ra máy khi người dùng tải. Cài đặt giao diện dùng localStorage chung với PDF Tool. Service worker cũ chỉ cache tài nguyên tĩnh; tính năng offline phụ thuộc thư viện đã tải/cached trước đó. Tracking dùng chung với PDF Tool, giữ nguyên cấu trúc log.
- Không tích hợp LibreOffice WASM. Word -> PDF trực tiếp chỉ là bộ dựng đơn giản: chữ, bảng cột đều, khổ giấy/lề, một số căn lề/cỡ chữ/đậm/ngắt trang. Không bảo đảm hình, header/footer, kiểu chữ, layout, bảng ô gộp, textbox, biểu đồ, numbering, section phức tạp. UI yêu cầu xác nhận. Nếu cần giữ nguyên layout, hãy chuyển mẫu Word thành PDF bên ngoài và dùng PDF Merge; hoặc xuất DOCX để in bằng Word. Không hỗ trợ DOCX gộp, DOC/XLS cũ, QR/barcode/chữ ký động, lưu thư viện mẫu IndexedDB ở bản này.
- Giới hạn XLSX 100.000 dòng, 512 cột và 2 triệu ô theo kích thước sheet. PDF ghép từng bản ghi trong dedicated worker, có fallback; Word chạy XML trên luồng chính. Xử lý tuần tự, mặc định chia PDF 100 tài liệu/lô; PDF gộp lớn và ZIP vẫn có thể tốn RAM. Nên chia 50–100 tài liệu/lô cho file lớn. Chưa có đo hiệu năng 1.000+ bản ghi hay kiểm thử iOS/Android. Không thể in silent tự động ra máy in bằng trình duyệt chuẩn.
- Kiểm thử engine: `node tests/mailmerge/engine.test.mjs` sau khi npm ci; chạy bằng vendored UMD, JS DOM cho Word. Test service worker: `node tests/sw.test.cjs`. Môi trường tạo bản này kiểm thử thành công CSV, XLSX, PDF overlay tiếng Việt, PDF gộp và duplex, AcroForm flatten; Word split run, MERGEFIELD đơn giản/phức hợp, XML escaping, ngắt kết nối nguồn mail merge cũ và Word PDF giản lược được kiểm thử với XML DOM adapter và Chromium native DOM (test engine in-memory). `node --check` đã chạy cho các module mới. Bản 2.9.2 đã chạy build tĩnh thành công không cần dependency. Chưa chạy được build Vite dự phòng do DNS/npm registry; không hoàn thành browser E2E vì Chromium policy ERR_BLOCKED_BY_ADMINISTRATOR. Không tuyên bố đã kiểm thử production hay toàn bộ regression suite.

## Nâng cấp Unified 2.9.3
- Ghép tên chính xác trước, sau đó tên không dấu duy nhất. Gợi ý gần đúng hoặc nhiều cột cùng khóa phải chọn tay.
- Chọn phạm vi theo STT bản ghi (bỏ dòng trống), ví dụ `1-10, 15, 20-25`, áp dụng thay thế lựa chọn hiện có. Dòng Excel vẫn hiện riêng.
- Định dạng số tiền, phần trăm, ngày giờ và số 0 đầu cơ bản; công thức dùng giá trị cache. XLSM chỉ đọc dữ liệu, không chạy macro.
- PDF Form có thể giữ trường tương tác khi xuất riêng/ZIP. PDF gộp luôn flatten. Giá trị lựa chọn không hợp lệ báo lỗi từng dòng thay vì tự bỏ qua.
- Giới hạn file dữ liệu 50 MiB, kích thước sheet như trước; không bảo đảm xử lý mọi file lớn trên thiết bị ít RAM.

## Smart Merge 2.9.5

- Nạp Excel và DOCX/PDF; vùng chọn file tự thu gọn, tiêu đề Excel tự xuất hiện ở danh sách cột. Mẫu Word không cần biến trước: chọn vị trí/bôi đen chữ, nhấn cột Excel; hỗ trợ văn bản đơn giản và bảng, đầu/chân trang đơn giản. Lưu mẫu Word để tái sử dụng.
- PDF: nhấn cột rồi đặt trên trang hoặc kéo thả cột; chọn marker và kéo di chuyển. Thanh định dạng chung: Ctrl/Shift hoặc nút Chọn nhiều, font/cỡ/màu/đậm/căn, rộng/tràn chữ/vị trí (PDF). Word căn theo đoạn văn; chọn nhiều trường rồi định dạng.
- Mapping trường có sẵn và bảng dữ liệu thu gọn. Word xuất DOCX giữ package và XML gốc ngoài các phần được chỉnh sửa; đoạn phức tạp (ví dụ hình, tab, field lồng) không hỗ trợ chèn trực quan. Xem trước HTML giản lược; PDF Word vẫn dựng giản lược, cần xác nhận trước xuất.
- Thông báo thống kê dài và checkbox không còn ở màn hình làm việc. Thông tin dữ liệu và tùy chọn nằm tại terms.html#du-lieu. Tracking và tên file PDF chính giữ nguyên; Mail Merge chỉ ghi metadata, không gửi tài liệu.
