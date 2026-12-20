# Báo cáo kiểm thử V2.9.1

Môi trường: Linux, Node 22.16.0, npm 10.9.2, Chromium headless. Không có node_modules, npm registry không phân giải DNS; Vercel production dự kiến dùng Node 24.x.

## Đã kiểm chứng

| Kiểm thử | Kết quả |
|---|---|
| `VERCEL=1 npm run build` (build tĩnh) | PASS |
| `npm run test:build` trên source sạch không có node_modules | PASS |
| Cố tình bỏ ux.css | PASS: preflight dừng, chỉ đúng tên file thiếu |
| 9 CSS và các module JS trong dist | PASS |
| Tracking ON/OFF qua build | PASS |
| `npm run check:release` (source) | PASS |
| `npm run test:mailmerge`: CSV/XLSX, PDF Unicode, gộp duplex, AcroForm | PASS; Word Node bị skip vì thiếu jsdom |
| Word XML DOM Chromium in-memory: biến tách run, MERGEFIELD, tiếng Việt/XML escaping và Word PDF giản lược | PASS |
| `npm run test:tracking`: mock Apps Script, log offline, opt-out, lọc dữ liệu | PASS |
| `node tests/sw.test.cjs` | PASS |
| Kiểm tra đường dẫn tài nguyên HTML trong dist | 56 tham chiếu local, 0 thiếu |
| Kiểm tra cú pháp JS source tự viết | 58 file, 0 lỗi |

## Regression cũ
28/37 PASS; 8 bị chặn do thiếu dependency; 1 timeout 16 giây. Không coi những bài bị chặn là PASS.

| File | Kết quả |
|---|---|
| `tests/pdf-suite.test.mjs` | BLOCKED_DEPENDENCY |
| `tests/utils.test.cjs` | PASS |
| `tests/lazy.test.cjs` | PASS |
| `tests/i18n.test.cjs` | PASS |
| `tests/sw.test.cjs` | PASS |
| `tests/worker.test.cjs` | PASS |
| `tests/docx-fonts.test.cjs` | PASS |
| `tests/region-selection.test.cjs` | PASS |
| `tests/region-behavior.test.cjs` | BLOCKED_DEPENDENCY |
| `tests/edit-fidelity.test.cjs` | BLOCKED_DEPENDENCY |
| `tests/commit-pending.test.cjs` | PASS |
| `tests/ocr-fallback.test.cjs` | PASS |
| `tests/strip-originals.test.mjs` | BLOCKED_DEPENDENCY |
| `tests/strip-shared-resources.test.mjs` | BLOCKED_DEPENDENCY |
| `tests/strip-no-leak.test.mjs` | BLOCKED_DEPENDENCY |
| `tests/w2x-grid.test.cjs` | PASS |
| `tests/ocr-rebuild.test.cjs` | PASS |
| `tests/offline-assets.test.cjs` | PASS |
| `tests/photo-prep.test.cjs` | PASS |
| `tests/ocr-review.test.cjs` | PASS |
| `tests/ocr-metrics.test.cjs` | PASS |
| `tests/diagnostics.test.cjs` | PASS |
| `tests/table-cells.test.cjs` | PASS |
| `tests/styles-cols.test.cjs` | PASS |
| `tests/ocr-rebuild-e2e.test.cjs` | TIMEOUT |
| `tests/redact-scrub.test.mjs` | BLOCKED_DEPENDENCY |
| `tests/strip-confirm.test.mjs` | BLOCKED_DEPENDENCY |
| `tests/pdfjs-eval-guard.test.cjs` | PASS |
| `tests/margin-engine.test.cjs` | PASS |
| `tests/unsaved-warning.test.cjs` | PASS |
| `tests/unsaved-docops.test.cjs` | PASS |
| `tests/list-bar.test.cjs` | PASS |
| `tests/sig-fixes.test.cjs` | PASS |
| `tests/sig-ensure-race.test.cjs` | PASS |
| `tests/pdfjs-compat-shim.test.cjs` | PASS |
| `tests/pdfjs-vendor.test.cjs` | PASS |
| `tests/sign-mode.test.cjs` | PASS |

## Chưa xác minh
- Vite dự phòng, bộ npm test đầy đủ (thiếu pdf-lib/jsdom); OCR rebuild e2e timeout.
- Chromium chặn địa chỉ localhost và app.test bằng ERR_BLOCKED_BY_ADMINISTRATOR; chưa xác minh browser HTTP end-to-end. Kiểm thử Chromium in-memory chỉ chứng minh engine Word.
- Chưa truy cập repository/production của người dùng, chưa kiểm tra Google Sheets thật hoặc kiểm thử 1000 tài liệu, iOS/Android.
- OCR/chuyển đổi nặng cần tải tài nguyên từ CDN nếu chưa đóng gói offline. `npm run release` (offline đầy đủ) chưa được chạy.
- Word sang PDF vẫn giản lược. Không cam kết 100% không lỗi.
