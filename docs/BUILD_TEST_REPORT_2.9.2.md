# Báo cáo kiểm thử V2.9.2

Môi trường: Linux, Node v22.16.0, Chromium cài sẵn. Production Vercel đặt Node 24.x nhưng chưa thử Node 24 trong môi trường này.

## Kiểm thử mới
- PASS: `npm run test:stable` (guard PDF.js, phiên bản worker sai, WASM hỏng, tham chiếu Mail Merge/manifest cũ, hash cache, cấu hình kho báo lỗi, header; static build sạch, thiếu CSS, tracking bật/tắt; XLSX, CSV, tiếng Việt, PDF overlay, duplex, AcroForm, API Apps Script giả lập).
- PASS: Chromium native DOM in-memory — ghép biến Word bị tách run, MERGEFIELD đơn/phức hợp, header, loại bỏ mailMerge settings, dựng PDF giản lược 1 trang. Không phải kiểm thử UI HTTP.
- PASS: `node tests/pdfjs-vendor.test.cjs` (13 kiểm thử, bỏ qua tái tạo vendor thật).
- PASS: `node scripts/check-release.mjs` (kiểm tra source, không phải full offline).
- PASS: `node scripts/eval-ocr.mjs --check` — mẫu kết quả có sẵn (CER 1,3%, WER 7,1%, F1 số 72,7%; còn thiếu số 1.250.000); không chạy OCR mới.
- Kiểm thử UI HTTP bị chặn `ERR_BLOCKED_BY_ADMINISTRATOR`; chưa xác minh E2E production, Vercel thật hoặc Google Sheets thật.

## Hồi quy source cũ
28/37 file đạt; 8 thiếu dependency npm; 1 OCR E2E timeout 14 giây. Không đánh đồng thiếu môi trường với PASS.

| File | Kết quả |
|---|---|
| `tests/commit-pending.test.cjs` | PASS |
| `tests/diagnostics.test.cjs` | PASS |
| `tests/docx-fonts.test.cjs` | PASS |
| `tests/edit-fidelity.test.cjs` | BLOCKED_DEPENDENCY |
| `tests/i18n.test.cjs` | PASS |
| `tests/lazy.test.cjs` | PASS |
| `tests/list-bar.test.cjs` | PASS |
| `tests/margin-engine.test.cjs` | PASS |
| `tests/ocr-fallback.test.cjs` | PASS |
| `tests/ocr-metrics.test.cjs` | PASS |
| `tests/ocr-rebuild-e2e.test.cjs` | TIMEOUT |
| `tests/ocr-rebuild.test.cjs` | PASS |
| `tests/ocr-review.test.cjs` | PASS |
| `tests/offline-assets.test.cjs` | PASS |
| `tests/pdf-suite.test.mjs` | BLOCKED_DEPENDENCY |
| `tests/pdfjs-compat-shim.test.cjs` | PASS |
| `tests/pdfjs-eval-guard.test.cjs` | PASS |
| `tests/pdfjs-vendor.test.cjs` | PASS |
| `tests/photo-prep.test.cjs` | PASS |
| `tests/redact-scrub.test.mjs` | BLOCKED_DEPENDENCY |
| `tests/region-behavior.test.cjs` | BLOCKED_DEPENDENCY |
| `tests/region-selection.test.cjs` | PASS |
| `tests/sig-ensure-race.test.cjs` | PASS |
| `tests/sig-fixes.test.cjs` | PASS |
| `tests/sign-mode.test.cjs` | PASS |
| `tests/strip-confirm.test.mjs` | BLOCKED_DEPENDENCY |
| `tests/strip-no-leak.test.mjs` | BLOCKED_DEPENDENCY |
| `tests/strip-originals.test.mjs` | BLOCKED_DEPENDENCY |
| `tests/strip-shared-resources.test.mjs` | BLOCKED_DEPENDENCY |
| `tests/styles-cols.test.cjs` | PASS |
| `tests/sw.test.cjs` | PASS |
| `tests/table-cells.test.cjs` | PASS |
| `tests/unsaved-docops.test.cjs` | PASS |
| `tests/unsaved-warning.test.cjs` | PASS |
| `tests/utils.test.cjs` | PASS |
| `tests/w2x-grid.test.cjs` | PASS |
| `tests/worker.test.cjs` | PASS |

## Giới hạn
- Chuyển Word → PDF vẫn là bố cục giản lược. Không có LibreOffice WASM đầy đủ.
- Chưa có gói Full Offline chứa toàn bộ OCR/PyMuPDF; CDN có thể cần kết nối mạng.
- `pdfjs-dist` npm trong lockfile khác phiên bản vendored; chưa audit hoặc đồng bộ dependency vì chưa cài/kiểm thử được.
- Tracking giữ 11 cột và cấu hình cũ, không bảo đảm giao nhận đúng một lần; API Apps Script thực tế chưa thử.
- Không bảo đảm mọi trình duyệt hoặc dữ liệu phức tạp đều hoạt động.
