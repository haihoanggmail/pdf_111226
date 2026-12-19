# Báo cáo build & kiểm thử — 3.0.4

Môi trường kiểm: Node 22, không có mạng, không có trình duyệt.

| Hạng mục | Kết quả |
|---|---|
| `node scripts/build-static.mjs` | Đạt (106 file, 8 CSS) |
| `node scripts/check-release.mjs` | Đạt |
| Test chạy được (42 file) | Đạt toàn bộ |
| `edit-fidelity`, `region-behavior` | Chưa chạy được: cần `jsdom` (cài bằng `npm install`) |
| `strip-originals` | Chưa chạy được: cần `pdfjs-dist` bản Node (cài bằng `npm install`) |
| Kiểm thử trình duyệt thật (`tests/mailmerge/chromium_quality_smoke.py`, `browser-memory.py`) | Chưa chạy ở môi trường này |

Cần tự kiểm tra bằng mắt: menu bên trái ở 1366×768 / zoom 125–200% / 390 px / chế độ tối; trang In hàng loạt (thanh định dạng cố định khi cuộn); Word → PDF của Smart Merge; OCR tiếng Việt với tài liệu thật.

Thay đổi so với 3.0.3: xem `CHANGELOG.md` mục 3.0.4.
