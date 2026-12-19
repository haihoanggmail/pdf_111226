// ===================== Nguồn tài nguyên nặng: tự host (offline) hoặc CDN dự phòng =====================
// PyMuPDF-wasm (PDF → Word/Excel), lõi + dữ liệu ngôn ngữ của Tesseract (OCR) có thể được đóng gói cùng ứng dụng bằng
// `npm run vendor:offline` (sinh public/vendor/... và public/offline-manifest.json). Khi có manifest thì dùng bản cùng nguồn,
// chạy được khi mất mạng và không phụ thuộc CDN; không có thì tự rơi về CDN như trước. Không cần máy chủ.
(function (g) {
    'use strict';
    const CDN_PYMUPDF = 'https://cdn.jsdelivr.net/npm/@bentopdf/pymupdf-wasm@0.11.16/';
    let manifest = null;

    // Worker dạng Blob không hiểu đường dẫn tương đối -> luôn trả URL tuyệt đối
    const abs = p => new URL(p, (g.document && g.document.baseURI) || (g.location && g.location.href) || 'http://localhost/').href;
    const dir = p => (p.endsWith('/') ? p : p + '/');

    const ready = (async function () {
        try {
            const r = await g.fetch('offline-manifest.json', { cache: 'no-cache' });
            if (!r.ok) return null;
            const m = await r.json();                    // máy chủ trả index.html cho file không tồn tại -> json() lỗi -> rơi về CDN
            manifest = (m && typeof m === 'object') ? m : null;
        } catch (e) { manifest = null; }
        return manifest;
    })();

    // Gốc của gói PyMuPDF-wasm (đồng bộ: manifest được nạp ngay khi mở trang, trước khi người dùng bấm chuyển đổi)
    function pymupdfBase() { return (manifest && typeof manifest.pymupdf === 'string' && manifest.pymupdf) ? abs(dir(manifest.pymupdf)) : CDN_PYMUPDF; }

    // Tùy chọn cho Tesseract.createWorker: dùng bản cùng nguồn nếu có; thiếu mục nào thì để mặc định (CDN) cho mục đó
    function tessOptions(langs) {
        const t = manifest && manifest.tesseract;
        if (!t || typeof t !== 'object') return {};
        const o = {};
        if (t.worker && t.core) { o.workerPath = abs(t.worker); o.corePath = abs(dir(t.core)); }
        const have = Array.isArray(t.langs) ? t.langs : [];
        if (t.lang && langs && langs.length && langs.every(l => have.indexOf(l) >= 0)) o.langPath = abs(dir(t.lang));
        return o;
    }

    g.PDFAssets = {
        CDN_PYMUPDF: CDN_PYMUPDF,
        ready: ready,
        pymupdfBase: pymupdfBase,
        tessOptions: tessOptions,
        isOffline: () => !!(manifest && (manifest.pymupdf || manifest.tesseract)),
        _reset: () => { manifest = null; }
    };
})(typeof window !== 'undefined' ? window : globalThis);
