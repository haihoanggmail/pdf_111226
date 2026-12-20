# HACHIHI PDF Tool 3.0.1 – Stability & Batch Reliability

Base: exact uploaded `HACHIHI_PDF_Tool_v3.0.0_Quality_First_Full_Source.zip`.

## Scope
- Smart Merge: publish ledger for individual, grouped PDF and ZIP output. Success counts only results with a generated download link (not proof of downloading or printing). Failed packaging aborts the batch, keeps earlier links and lists remaining rows for retry. Cancellation keeps successfully flushed groups. PDF append removes pages added during a failed append.
- PDF field arrangement: align left/top and duplicate selected fields via the existing toolbar; check for overlap manually.
- Source reading: lock concurrent reads, validate a sheet before replacing the prior dataset, choose the first valid sheet, preserve existing format/mode where compatible, prevent stale Word acknowledgement for a new template; improve selection restoration and browser back/forward URL retention.
- Keep engines in public/legacy, src/features, src/styles, vendor, API, Apps Script, tracking configuration and navigation unchanged. No payment, license key or new dependencies. Filename tracking remains opt-in through administrator configuration as in 3.0.0.
- Update the old diagnostics test: the privacy page has two existing local scripts for opt-out; strictly allowlist them and test the binding instead of banning all scripts. Privacy page itself unchanged.

## Tests actually run
- `npm run test:stable`: PASS (vendor/version guards, static build, 22 unified Mail Merge checks, PDF append rollback, tracking mock, quality/ledger/layout). Optional Node DOCX XML test SKIP (jsdom absent).
- `CHROMIUM_PATH=/usr/bin/chromium python tests/e2e/mailmerge-memory.py`: PASS. Native DOM in-memory, no network. Three sample PDF records -> two grouped PDFs, reloaded with page counts 2 and 1. Simulated ZIP packing failure -> 0/3 successes and 3 retriable rows; retry -> 3/3. Malformed CSV preserves previous records; no uncaught page errors. This harness removes CSP and external script URLs only in its isolated test copy, and does not test the PDF.js viewer, actual Worker, IndexedDB or HTTP deployment.
- `node tests/{navigation,sw,ocr-review,table-cells,styles-cols,photo-prep,ocr-metrics,pdfjs-vendor,sign-mode,diagnostics}.test.cjs` (each separately): PASS after updating obsolete diagnostics assertion.
- HTTP browser test attempted, blocked by environment (`ERR_BLOCKED_BY_ADMINISTRATOR`); not a product test result. Google Sheets real endpoint and full Vercel deployment not verified.

## Limitations
Word to PDF is still simplified, no claim of complete Word layout fidelity. No new OCR recognition algorithm. Full offline dependencies not bundled; no thousand-record benchmark; no complete legacy test suite or real-device test. No new PDF editor recovery. The new recovery-related changes are limited to existing draft restore lookups; actual IndexedDB recovery has not been verified. No guarantee of zero defects.

Deployment: existing Vercel settings and variables unchanged; recommend Preview first. Run `npm run build` and `npm run test:stable` from a clean extract. Use the sample in Smart Merge and confirm PDF download, then real tracking and other tools before promoting.
