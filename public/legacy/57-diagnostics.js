// ===================== Chẩn đoán lỗi không cần máy chủ =====================
// Thu thập lỗi gần đây trong bộ nhớ (không gửi đi đâu) và cho người dùng SAO CHÉP / mở sẵn phiếu báo lỗi trên GitHub.
// Chỉ gồm: phiên bản, trình duyệt, cấu hình máy, các tùy chọn đang chọn, thông báo lỗi đã làm sạch.
// KHÔNG gồm: nội dung file, tên file (bị thay bằng <file>), đường dẫn máy (<path>), tham số trong URL.
(function (g) {
    'use strict';
    const MAX_ERRORS = 20;
    const errors = [];
    const OPTION_IDS = ['autoocr', 'orient', 'autoflat', 'review', 'ocr-lang', 'ocr-dpi', 'pages', 'mode'];
    const FILE_RE = /[^\s\/\\"'<>:|?*]+\.(?:pdf|jpe?g|png|webp|bmp|gif|docx?|xlsx?|pptx?|zip|txt|csv)\b/gi;
    const PATH_RE = /(?:[A-Za-z]:\\|\\\\|\/(?:Users|home)\/)[^\s'"]*/g;

    // Làm sạch một chuỗi lỗi trước khi lưu / chia sẻ
    function sanitize(s, max) {
        return String(s == null ? '' : s)
            .replace(/https?:\/\/[^\s)'"]+/gi, u => { try { const x = new URL(u); return x.origin + x.pathname; } catch (e) { return '<url>'; } })
            .replace(PATH_RE, '<path>')
            .replace(FILE_RE, '<file>')
            .replace(/\s+/g, ' ').trim().slice(0, max || 300);
    }
    const baseName = u => sanitize(String(u || '').split(/[?#]/)[0].split('/').pop(), 60);

    function record(err, where) {
        const msg = err && err.message ? err.message : err;
        errors.push({ t: new Date().toISOString(), msg: sanitize(msg), where: where ? sanitize(where, 80) : '' });
        while (errors.length > MAX_ERRORS) errors.shift();
    }

    function collect() {
        const n = g.navigator || {}, d = g.document, s = g.screen || {};
        const val = id => { const e = d && d.getElementById && d.getElementById(id); return e ? (e.type === 'checkbox' ? !!e.checked : e.value) : undefined; };
        const options = {};
        ['w2d', 'w2x'].forEach(p => OPTION_IDS.forEach(k => { const v = val(p + '-' + k); if (v !== undefined && v !== '') options[p + '-' + k] = v; }));
        const meta = d && d.querySelector && d.querySelector('meta[name="app-version"]');
        return {
            version: (meta && meta.getAttribute('content')) || 'không rõ',
            time: new Date().toISOString(),
            userAgent: sanitize(n.userAgent, 200), language: n.language, platform: n.platform,
            cores: n.hardwareConcurrency, memoryGB: n.deviceMemory, screen: (s.width || '?') + 'x' + (s.height || '?'),
            online: n.onLine, offlinePack: !!(g.PDFAssets && g.PDFAssets.isOffline && g.PDFAssets.isOffline()),
            serviceWorker: !!(n.serviceWorker && n.serviceWorker.controller),
            libs: { pdfjs: !!g.pdfjsLib, pdfLib: !!g.PDFLib, tesseract: typeof g.Tesseract !== 'undefined' },
            options: options, errors: errors.slice()
        };
    }

    function toText(info) {
        const L = ['**Phiên bản:** ' + info.version, '**Thời gian:** ' + info.time, '**Trình duyệt:** ' + info.userAgent,
            '**Ngôn ngữ / nền tảng:** ' + info.language + ' / ' + info.platform, '**Máy:** ' + info.cores + ' nhân, RAM ~' + (info.memoryGB || '?') + ' GB, màn hình ' + info.screen,
            '**Mạng / gói offline / service worker:** ' + [info.online, info.offlinePack, info.serviceWorker].map(b => b ? 'có' : 'không').join(' / '),
            '**Thư viện đã nạp:** ' + Object.keys(info.libs).filter(k => info.libs[k]).join(', ')];
        const o = Object.keys(info.options);
        if (o.length) L.push('**Tùy chọn:** ' + o.map(k => k + '=' + info.options[k]).join(', '));
        L.push('', '**Lỗi gần đây:**');
        if (!info.errors.length) L.push('(không có)');
        info.errors.forEach((e, i) => L.push((i + 1) + '. [' + e.t + '] ' + e.msg + (e.where ? ' (' + e.where + ')' : '')));
        L.push('', '_Thông tin này không chứa nội dung hay tên file của bạn._');
        return L.join('\n');
    }

    // Địa chỉ tạo phiếu báo lỗi có sẵn nội dung; null nếu chưa cấu hình kho mã nguồn. Giữ URL < 7000 ký tự để trình duyệt/GitHub chấp nhận.
    function issueUrl(sourceUrl, info, title) {
        if (!sourceUrl || /CHANGE_ME/.test(sourceUrl) || !/^https:\/\/github\.com\/[a-z0-9_.-]+\/[a-z0-9_.-]+\/?$/i.test(sourceUrl)) return null;
        const head = '**Mô tả lỗi** (bạn đã làm gì, mong đợi gì, thấy gì):\n\n\n---\n';
        let body = head + toText(info);
        const mk = b => sourceUrl.replace(/\/+$/, '') + '/issues/new?title=' + encodeURIComponent(title || 'Báo lỗi') + '&body=' + encodeURIComponent(b);
        let url = mk(body);
        while (url.length > 7000 && body.length > 400) { body = body.slice(0, Math.floor(body.length * 0.8)) + '\n…(đã rút gọn)'; url = mk(body); }
        return url;
    }

    async function copy(text) {
        const n = g.navigator, d = g.document;
        try { if (n && n.clipboard && n.clipboard.writeText) { await n.clipboard.writeText(text); return true; } } catch (e) { /* thử cách dự phòng */ }
        try {
            const ta = d.createElement('textarea');
            ta.value = text; ta.setAttribute('readonly', '');
            ta.style.position = 'fixed'; ta.style.opacity = '0';
            d.body.appendChild(ta); ta.select();
            const ok = d.execCommand && d.execCommand('copy');
            ta.remove();
            return !!ok;
        } catch (e) { return false; }
    }

    function initUi() {
        const d = g.document;
        if (!d || !d.getElementById) return;
        const status = d.getElementById('diag-status'), say = m => { if (status) status.textContent = m; };
        const copyBtn = d.getElementById('diag-copy'), issueBtn = d.getElementById('diag-issue');
        if (copyBtn) copyBtn.addEventListener('click', async () => say((await copy(toText(collect()))) ? 'Đã sao chép. Dán vào phiếu báo lỗi hoặc email.' : 'Không sao chép được: hãy chụp màn hình thông báo lỗi.'));
        if (issueBtn) issueBtn.addEventListener('click', async () => {
            const meta = d.querySelector && d.querySelector('meta[name="issue-repository"]');
            const link = d.getElementById('source-link');
            const repo = meta ? meta.getAttribute('content') : (link && link.getAttribute('href'));
            const url = issueUrl(repo, collect(), 'Báo lỗi');
            if (url) { g.open(url, '_blank', 'noopener'); say('Đã mở phiếu báo lỗi trên GitHub (có sẵn thông tin chẩn đoán).'); }
            else say((await copy(toText(collect()))) ? 'Chưa cấu hình kho mã nguồn; đã sao chép thông tin chẩn đoán. Dán vào form phản hồi bên dưới.' : 'Chưa cấu hình kho mã nguồn.');
        });
    }

    function init() {
        if (g.addEventListener) {
            g.addEventListener('error', ev => record(ev && (ev.error || ev.message), ev && ev.filename ? baseName(ev.filename) + ':' + (ev.lineno || 0) : ''));
            g.addEventListener('unhandledrejection', ev => record(ev && ev.reason, 'promise'));
        }
        const d = g.document;
        if (d && d.readyState === 'loading') d.addEventListener('DOMContentLoaded', initUi); else initUi();
    }

    g.PDFDiag = { record: record, collect: collect, toText: toText, issueUrl: issueUrl, copy: copy, init: init, _t: { sanitize, baseName, errors } };
    init();
})(typeof window !== 'undefined' ? window : globalThis);
