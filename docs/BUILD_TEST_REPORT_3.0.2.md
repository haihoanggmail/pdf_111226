# V3.0.2 — Smart Merge UI & Undo

Base: HACHIHI_PDF_Tool_v3.0.1_Stability_Full_Source.zip.

## Changes
- Removed Word-to-PDF acknowledgement checkbox and its validation. Short format warning remains; complex Word layout fidelity is unchanged. Other preflight warnings still require confirmation.
- Results: select all, confirm bulk removal, revoke Blob URLs; files already saved on the device are not deleted. Individual removal remains.
- Undo with Ctrl+Z / Cmd+Z or toolbar button (30 design operations, not across changed template/data/configuration). Word snapshots only affected XML paragraphs; PDF snapshots field metadata. Native text input undo is preserved. No change to export engines.
- Blue/white controls with higher contrast, Segoe UI, result grid; dark mode preserved. Main theme palette adjusted without changes to PDF document typography.
- Removed public/privacy.html and its UI links. Data disclosures and opt-out retained in terms.html#du-lieu. Tracking API and configuration unchanged. Release guard, source manifest, service worker and documentation updated. Delete old public/privacy.html from GitHub when replacing source; copying alone does not remove old files.

## Verification
- `npm run test:stable`: PASS; 22 unified engine checks; optional Node Word XML test skipped (jsdom not installed).
- `node tests/navigation.test.cjs`: 18 PASS.
- `node tests/sw.test.cjs`, `node tests/diagnostics.test.cjs`, `node scripts/check-release.mjs`: PASS.
- `CHROMIUM_PATH=/usr/bin/chromium python tests/e2e/mailmerge-memory.py`: PASS: PDF insert/undo; PDF merged page counts; ZIP failure/retry; invalid data preserves records; bulk deletion cancel/confirm and URL revocation; Word insert/undo, 3 actual DOCX XML results, 3 simplified PDFs without extra acknowledgement; light/dark computed colors and 390px download panel; no uncaught page errors.
- Browser test uses in-memory DOM with bundled libraries; it does not exercise HTTP deployment, PDF.js rendering, worker transfer, IndexedDB, production Sheets or full page interactions. No claim of pixel-identical Word PDF or absence of all bugs.
- No changes to PDF editor/OCR/conversion engines, vendored libraries, tracking API or Apps Script.
