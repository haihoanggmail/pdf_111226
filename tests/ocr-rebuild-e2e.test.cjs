// Chạy toàn bộ PDFOcrRebuild.rebuild() với pdf.js / canvas / Tesseract giả (pdf-lib + fontkit + font là thật).
// Mục đích: bắt lỗi nối dây giữa các bước (vẽ trang -> làm thẳng -> đường kẻ -> OCR -> dựng PDF), thử lại PSM 11,
// hủy giữa chừng, và hẹn giờ giải phóng bộ OCR không được giết bộ OCR đang dùng.
const { ROOT, LEG, baseCtx, load, fontBytes, ok, done } = require('./helpers.cjs');

const W = 1653, H = 2339;                       // A4 ở 200 dpi
const SKEW = 1.2;
const inVm2 = (ctx, o) => require('vm').runInContext('(' + JSON.stringify(o) + ')', ctx);

function syntheticPage() {                      // ảnh xám: 40 dòng chữ + bảng 7x5 đường kẻ, lệch SKEW độ
    const s = Math.tan(SKEW * Math.PI / 180), g = new Uint8Array(W * H).fill(255);
    const dark = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H) g[y * W + x] = 30; };
    for (let k = 0; k < 40; k++) for (let x = 150; x < W - 150; x += 38) for (let dy = 0; dy < 16; dy++) for (let dx = 0; dx < 24; dx++) dark(x + dx, Math.round(200 + k * 34 - x * s) + dy);
    [1500, 1590, 1680, 1770, 1860, 1950, 2040].forEach(y => { for (let x = 200; x <= 1450; x++) for (let d = 0; d < 3; d++) dark(x, Math.round(y + d - x * s)); });
    [200, 520, 900, 1200, 1450].forEach(x => { for (let y = 1500; y <= 2040; y++) for (let d = 0; d < 3; d++) dark(Math.round(x + d + y * s), y); });
    return g;
}
const SRC = syntheticPage();
const countDark = (get, n) => { let c = 0; for (let i = 0; i < n; i++) if (get(i) < 100) c++; return c; };

function hLinesPage() {                         // văn bản thật: dòng chữ dài liền nhau, nằm ngang
    const g = new Uint8Array(W * H).fill(255);
    for (let k = 0; k < 45; k++) for (let x = 150; x < W - 150; x += 26) for (let dy = 0; dy < 14; dy++) for (let dx = 0; dx < 22; dx++) g[(200 + k * 44 + dy) * W + x + dx] = 30;
    return g;
}
function verticalPage() {                       // trang bị xoay 90°: dòng chữ chạy theo chiều dọc
    const g = new Uint8Array(W * H).fill(255);
    for (let k = 0; k < 40; k++) for (let y = 150; y < H - 150; y += 38) for (let dx = 0; dx < 16; dx++) for (let dy = 0; dy < 24; dy++) { const x = 200 + k * 34 + dx, yy = y + dy; if (x < W && yy < H) g[yy * W + x] = 30; }
    return g;
}
function litPage() {                            // ánh sáng giảm dần từ trái sang phải (bóng đổ) + chữ
    const g = syntheticPage();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g[y * W + x] = Math.round(g[y * W + x] * (1 - 0.4 * x / W));
    return g;
}
function boxPage() {                           // 3 ô tích rỗng đứng riêng, không có bảng
    const g = new Uint8Array(W * H).fill(255);
    [300, 420, 540].forEach(y => { for (let i = 0; i < 24; i++) for (let d = 0; d < 3; d++) { g[(y + d) * W + 300 + i] = 30; g[(y + 23 - d) * W + 300 + i] = 30; g[(y + i) * W + 300 + d] = 30; g[(y + i) * W + 300 + 23 - d] = 30; } });
    return g;
}
function makeEnv(opts) {
    opts = opts || {};
    const SRCX = opts.src || SRC;
    const log = { putData: null, params: [], recog: 0, created: 0, terminated: 0, timers: [], cleared: [], status: [] };
    const fakeSetTimeout = (fn, ms) => {
        if (ms >= 60000) { const id = 'idle#' + (log.timers.length + 1); log.timers.push({ id, ms, fn }); return id; }
        return setTimeout(fn, ms);
    };
    const fakeClear = id => { if (typeof id === 'string') log.cleared.push(id); else clearTimeout(id); };
    const ctx = baseCtx({ setTimeout: fakeSetTimeout, clearTimeout: fakeClear });
    load(ctx, ROOT + 'public/vendor/pdf-lib.min.js');
    load(ctx, ROOT + 'public/vendor/fontkit.umd.min.js');
    ctx.U8 = require('vm').runInContext('Uint8Array', ctx);          // Uint8Array của chính vm
    ctx.ImageData = class { constructor(d, w, h) { this.data = d; this.width = w; this.height = h; } };
    ctx.document = { createElement: () => { const cv = { width: 1, height: 1, toDataURL: () => 'data:image/jpeg;base64,AAAA', getContext: () => ({
        fillRect() { },
        getImageData: () => { const d = new Uint8ClampedArray(cv.width * cv.height * 4); for (let i = 0; i < SRCX.length && i * 4 < d.length; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = SRCX[i]; d[i * 4 + 3] = 255; } return { data: d }; },
        putImageData: img => { log.putData = img.data; }
    }) }; return cv; } };
    ctx.pdfjsLib = { getDocument: () => ({ promise: Promise.resolve({
        getPage: async () => ({ getViewport: ({ scale }) => ({ width: 595 * scale, height: 842 * scale }), render: () => ({ promise: Promise.resolve() }), cleanup() { } }),
        destroy() { }
    }) }) };
    ctx.PDFLazy = { fontkit: async () => { } };
    ctx.getUnicodeFontBytes = async () => new ctx.U8(fontBytes());
    // Tesseract giả: lần nhận dạng 1 chỉ thấy 3 từ (kích hoạt thử lại PSM 11), lần 2 thấy 60 từ
    const word = (t, x0, y0, c) => ({ text: t, confidence: c, bbox: { x0, y0, x1: x0 + 60, y1: y0 + 30 } });
    const result = n => ({ data: { blocks: [{ paragraphs: [{ lines: Array.from({ length: Math.ceil(n / 6) }, (_, r) => ({
        baseline: { x0: 100, y0: 500 + r * 60 + 26, x1: 900, y1: 500 + r * 60 + 26, has_baseline: true },
        words: Array.from({ length: 6 }, (_, k) => word('Từ' + (r * 6 + k), 100 + k * 150, 500 + r * 60, 90))
    })) }] }] } });
    ctx.Tesseract = { createWorker: async () => { log.created++; let psm = '3'; return {
        setParameters: async p => { log.params.push(Object.assign({}, p)); if (p.tessedit_pageseg_mode) psm = p.tessedit_pageseg_mode; },
        recognize: async () => { log.recog++; if (opts.rec) return result(opts.rec(psm, log.recog)); if (opts.queue) return result(opts.queue.length ? opts.queue.shift() : 200); return result(psm === '11' ? 60 : 3); },
        terminate: async () => { log.terminated++; }
    }; } };
    if (opts.photo) load(ctx, LEG + '53-photo-prep.js');
    load(ctx, LEG + '55-ocr-rebuild.js');
    return { ctx, log };
}

(async () => {
    try {
        const { ctx, log } = makeEnv();
        const L = ctx.PDFLib;
        const inVm = o => require('vm').runInContext('(' + JSON.stringify(o) + ')', ctx);   // mảng phải sinh trong vm
        const pre = await L.PDFDocument.create();
        pre.addPage(inVm([595, 842])).drawText('trang 1', { x: 50, y: 700, size: 12, font: await pre.embedFont(L.StandardFonts.Helvetica) });
        pre.addPage(inVm([595, 842]));
        const src = new Uint8Array(await pre.save());

        // --- chạy trọn vẹn một lượt ---
        const r = await ctx.PDFOcrRebuild.rebuild(src, [1], { lang: 'vie+eng', cellOcr: false, checkboxes: false, dpi: 200, onStatus: m => log.status.push(m) });
        const rd = await L.PDFDocument.load(new ctx.U8(r.bytes));
        ok(rd.getPageCount() === 2 && Math.round(rd.getPage(1).getWidth()) === 595 && Math.round(rd.getPage(1).getHeight()) === 842, 'PDF dựng lại đủ 2 trang, đúng khổ A4');
        const st = r.stats[0];
        ok(st.page === 2, 'thống kê ghi đúng số trang (đánh số từ 1)');
        ok(Math.abs(st.skew - SKEW) <= 0.3, 'đo đúng độ nghiêng trang giả ' + SKEW + '° (đo ' + st.skew + '°)');
        ok(st.hRules === 7 && st.vRules === 5, 'tìm đúng 7 đường ngang + 5 đường dọc của bảng (có ' + st.hRules + '/' + st.vRules + ')');
        ok(log.recog === 2, 'đọc kém (3 từ) => tự thử lại lượt 2 (PSM 11): ' + log.recog + ' lần nhận dạng');
        const modes = log.params.map(p => p.tessedit_pageseg_mode).filter(Boolean);
        ok(modes.join() === '3,11,3', 'tham số PSM đi 3 -> 11 -> trả về 3 (' + modes.join('>') + ')');
        ok(st.words === 60, 'dùng kết quả lượt 2 vì tốt hơn rõ rệt (' + st.words + ' từ)');
        ok(log.params[0].user_defined_dpi === '200' && log.params[0].preserve_interword_spaces === '1', 'truyền DPI và giữ khoảng trắng cho Tesseract');
        const darkSrc = countDark(i => SRC[i], SRC.length), darkOut = countDark(i => log.putData[i * 4], SRC.length);
        ok(log.putData && darkSrc - darkOut > 15000, 'ảnh gửi vào OCR đã xóa đường kẻ (điểm đen ' + darkSrc + ' -> ' + darkOut + ')');
        ok(log.status.some(m => /OCR trang 2/.test(m)) && log.status.some(m => /dựng lại/.test(m)), 'báo tiến độ cho giao diện');
        // trang 1 (không scan) còn nguyên chữ; trang 2 có chữ OCR được vẽ
        const zlib = require('zlib');
        const content = p => { const c = p.node.Contents(); const parts = []; const add = s => { try { parts.push(zlib.inflateSync(Buffer.from(s.getContents())).toString('latin1')); } catch (e) { parts.push(Buffer.from(s.getContents()).toString('latin1')); } };
            if (typeof c.size === 'function') for (let i = 0; i < c.size(); i++) add(p.doc.context.lookup(c.get(i))); else add(c); return parts.join('\n'); };
        ok(/Tj|TJ/.test(content(rd.getPage(0))), 'trang 1 giữ nguyên chữ gốc');
        const c2 = content(rd.getPage(1));
        ok((c2.match(/\bTj\b|\bTJ\b/g) || []).length >= 6, 'trang 2 có các đoạn chữ OCR (≥ 6 đoạn)');
        ok((c2.match(/ l\b/g) || []).length >= 12, 'trang 2 có đường kẻ vector (≥ 12 nét)');

        // --- hẹn giờ giải phóng không được giết bộ OCR của lượt sau ---
        ok(log.timers.length === 1 && log.timers[0].ms === 120000, 'sau lượt 1: hẹn giờ giải phóng 2 phút');
        const created = log.created;
        await ctx.PDFOcrRebuild.rebuild(src, [1], { cellOcr: false, checkboxes: false, dpi: 200 });
        ok(log.cleared.includes('idle#1'), 'lượt 2 bắt đầu: HỦY hẹn giờ của lượt 1 (nếu không, bộ OCR bị terminate giữa chừng)');
        ok(log.created === created && log.terminated === 0, 'tái dùng cùng bộ OCR, không bị terminate');
        // đổi ngôn ngữ => tạo bộ OCR mới và giải phóng bộ cũ
        await ctx.PDFOcrRebuild.rebuild(src, [1], { lang: 'eng', cellOcr: false, checkboxes: false, dpi: 200 });
        ok(log.created === created + 1 && log.terminated === 1, 'đổi ngôn ngữ: tạo bộ mới, giải phóng bộ cũ');


        // ===== Ảnh chụp / trang xoay: tự xoay, khử bóng đổ, rà soát =====
        const mkSrc = async () => { const e = makeEnv({ photo: true, src: verticalPage(), queue: [60] }); return e; };
        {   // trang dọc: ứng viên 90° đọc tốt ngay => xoay 90°, trang PDF đổi chiều
            const e = await mkSrc();
            const pre2 = await e.ctx.PDFLib.PDFDocument.create(); pre2.addPage(inVm2(e.ctx, [595, 842]));
            const r2 = await e.ctx.PDFOcrRebuild.rebuild(new e.ctx.U8(await pre2.save()), [0], { cellOcr: false, checkboxes: false, dpi: 200, deskew: false });
            const d2 = await e.ctx.PDFLib.PDFDocument.load(new e.ctx.U8(r2.bytes));
            ok(r2.stats[0].rot === 90, 'trang có dòng chữ dọc: tự xoay 90° (rot=' + r2.stats[0].rot + ')');
            ok(Math.round(d2.getPage(0).getWidth()) === 842 && Math.round(d2.getPage(0).getHeight()) === 595, 'trang PDF dựng lại đổi sang khổ ngang 842×595 sau khi xoay');
        }
        {   // ứng viên đầu đọc kém (3 từ), ứng viên sau đọc tốt (60 từ) => chọn 270°
            const e = makeEnv({ photo: true, src: verticalPage(), queue: [3, 60] });
            const pre2 = await e.ctx.PDFLib.PDFDocument.create(); pre2.addPage(inVm2(e.ctx, [595, 842]));
            const r2 = await e.ctx.PDFOcrRebuild.rebuild(new e.ctx.U8(await pre2.save()), [0], { cellOcr: false, checkboxes: false, dpi: 200, deskew: false });
            ok(r2.stats[0].rot === 270, 'ứng viên 90° đọc kém, 270° đọc tốt: chọn 270° (rot=' + r2.stats[0].rot + ')');
        }
        {   // không đủ chứng cứ (cả hai hướng gần như không có chữ) => KHÔNG xoay
            const e = makeEnv({ photo: true, src: verticalPage(), queue: [2, 3] });
            const pre2 = await e.ctx.PDFLib.PDFDocument.create(); pre2.addPage(inVm2(e.ctx, [595, 842]));
            const r2 = await e.ctx.PDFOcrRebuild.rebuild(new e.ctx.U8(await pre2.save()), [0], { cellOcr: false, checkboxes: false, dpi: 200, deskew: false });
            ok(r2.stats[0].rot === 0, 'không đủ chứng cứ: không xoay (rot=' + r2.stats[0].rot + ')');
        }
        {   // trang thẳng, đọc tốt ngay lần đầu: chỉ tốn đúng 1 lần nhận dạng nhỏ để kiểm tra hướng
            const e = makeEnv({ photo: true, src: hLinesPage(), queue: [60] });
            const pre2 = await e.ctx.PDFLib.PDFDocument.create(); pre2.addPage(inVm2(e.ctx, [595, 842]));
            const r2 = await e.ctx.PDFOcrRebuild.rebuild(new e.ctx.U8(await pre2.save()), [0], { cellOcr: false, checkboxes: false, dpi: 200, deskew: false });
            ok(r2.stats[0].rot === 0 && e.log.recog === 2, 'trang thẳng: rot=0 và chỉ 1 lần kiểm tra hướng + 1 lần OCR chính (' + e.log.recog + ' lần nhận dạng)');
            const e2 = makeEnv({ photo: true, src: hLinesPage(), queue: [200] });
            const pre3 = await e2.ctx.PDFLib.PDFDocument.create(); pre3.addPage(inVm2(e2.ctx, [595, 842]));
            await e2.ctx.PDFOcrRebuild.rebuild(new e2.ctx.U8(await pre3.save()), [0], { cellOcr: false, checkboxes: false, dpi: 200, deskew: false, orient: false });
            ok(e2.log.recog === 1, 'tắt tự xoay (orient:false): không tốn lần nhận dạng nào để kiểm tra hướng');
        }
        {   // ánh sáng không đều
            const e = makeEnv({ photo: true, src: litPage(), queue: [60] });
            const pre2 = await e.ctx.PDFLib.PDFDocument.create(); pre2.addPage(inVm2(e.ctx, [595, 842]));
            const r2 = await e.ctx.PDFOcrRebuild.rebuild(new e.ctx.U8(await pre2.save()), [0], { cellOcr: false, checkboxes: false, dpi: 200, deskew: false, orient: false });
            ok(r2.stats[0].flattened === true, 'ảnh có bóng đổ/ánh sáng giảm dần: được khử (flattened=true)');
            const e3 = makeEnv({ photo: true, queue: [60] });
            const pre3 = await e3.ctx.PDFLib.PDFDocument.create(); pre3.addPage(inVm2(e3.ctx, [595, 842]));
            const r3 = await e3.ctx.PDFOcrRebuild.rebuild(new e3.ctx.U8(await pre3.save()), [0], { cellOcr: false, checkboxes: false, dpi: 200, deskew: false, orient: false });
            ok(r3.stats[0].flattened === false, 'ảnh scan đều sáng: không bị đụng vào');
        }
        {   // móc rà soát
            let seen = null;
            const e = makeEnv({ photo: true, queue: [60] });
            const pre2 = await e.ctx.PDFLib.PDFDocument.create(); pre2.addPage(inVm2(e.ctx, [595, 842]));
            const base = new e.ctx.U8(await pre2.save());
            const r2 = await e.ctx.PDFOcrRebuild.rebuild(base, [0], { cellOcr: false, checkboxes: false, dpi: 200, deskew: false, orient: false, name: 'a.pdf', review: async d => { seen = d; seen.thumbWas = d.pages[0].thumb; return { action: 'ok', edited: 2, deleted: 1 }; } });
            ok(seen && seen.name === 'a.pdf' && seen.pages.length === 1 && seen.pages[0].segs.length > 0, 'hook rà soát nhận tên file + danh sách trang + đoạn chữ');
            ok(/^data:image\/jpeg/.test(seen.thumbWas) && seen.pages[0].pxW === W, 'trang gửi kèm ảnh xem trước (JPEG) và kích thước điểm ảnh');
            ok(r2.review && r2.review.edited === 2 && r2.review.deleted === 1, 'kết quả trả về ghi nhận số đoạn đã sửa/xóa');
            ok(seen.pages[0].thumb === undefined, 'ảnh xem trước được giải phóng sau khi rà soát (tiết kiệm bộ nhớ)');
            const e2 = makeEnv({ photo: true, queue: [60] });
            const pre3 = await e2.ctx.PDFLib.PDFDocument.create(); pre3.addPage(inVm2(e2.ctx, [595, 842]));
            let err = null;
            try { await e2.ctx.PDFOcrRebuild.rebuild(new e2.ctx.U8(await pre3.save()), [0], { cellOcr: false, checkboxes: false, dpi: 200, deskew: false, orient: false, review: async () => ({ action: 'cancel' }) }); } catch (x) { err = x; }
            ok(!!err, 'người dùng bấm Hủy ở màn hình rà soát: ném lỗi hủy, không dựng file');
        }


        // ===== Đọc lại ô bảng, ô tích =====
        const runOne = async (envOpts, ropts) => {
            const e = makeEnv(Object.assign({ photo: true }, envOpts));
            const pre2 = await e.ctx.PDFLib.PDFDocument.create(); pre2.addPage(inVm2(e.ctx, [595, 842]));
            const r2 = await e.ctx.PDFOcrRebuild.rebuild(new e.ctx.U8(await pre2.save()), [0], Object.assign({ dpi: 200, deskew: false, orient: false, flatten: false, checkboxes: false }, ropts));
            return { e, r2 };
        };
        {   // bảng 7×5 có mực trong các ô nhưng OCR trang không thấy chữ nào ở đó => đọc lại từng ô bằng PSM 6, rồi trả PSM về 3
            const { e, r2 } = await runOne({ rec: (psm, n) => psm === '6' ? 12 : 30 }, { cellOcr: true, deskew: true });
            const modes = e.log.params.map(p => p.tessedit_pageseg_mode).filter(Boolean);
            ok(r2.stats[0].cellsRetried >= 2 && r2.stats[0].cellsImproved > 0, 'bảng có ô trống nhưng có mực: đọc lại ô (' + r2.stats[0].cellsRetried + ' ô, cải thiện ' + r2.stats[0].cellsImproved + ')');
            ok(modes.includes('6') && modes[modes.length - 1] === '3', 'đọc ô bằng PSM 6, xong trả PSM về 3 (' + modes.join('>') + ')');
            ok(e.log.recog === 2 + r2.stats[0].cellsRetried, 'số lần nhận dạng = cả trang (PSM 3 + lượt thử lại PSM 11 vì < 150 từ) + số ô đã đọc lại (' + e.log.recog + ')');
        }
        {   // tắt cellOcr: không đọc lại ô nào
            const { e, r2 } = await runOne({ rec: () => 200 }, { cellOcr: false });
            ok(r2.stats[0].cellsRetried === 0 && e.log.recog === 1 && !e.log.params.some(p => p.tessedit_pageseg_mode === '6'), 'cellOcr:false: không đụng tới PSM 6, chỉ 1 lần nhận dạng');
        }
        {   // giới hạn số ô
            const { r2 } = await runOne({ rec: (psm) => psm === '6' ? 12 : 30 }, { cellOcr: true, deskew: true, maxCells: 2 });
            ok(r2.stats[0].cellsRetried === 2, 'maxCells=2: chỉ đọc lại đúng 2 ô (' + r2.stats[0].cellsRetried + ')');
        }
        {   // ngân sách thời gian: hết giờ thì dừng (0ms => không ô nào)
            const { r2 } = await runOne({ rec: (psm) => psm === '6' ? 12 : 30 }, { cellOcr: true, deskew: true, cellBudgetMs: 1 });
            ok(r2.stats[0].cellsRetried <= 1, 'cellBudgetMs rất nhỏ: dừng ngay (' + r2.stats[0].cellsRetried + ' ô)');
        }
        {   // kết quả đọc lại KHÔNG tốt hơn thì giữ nguyên bản cũ
            const { r2 } = await runOne({ rec: (psm) => psm === '6' ? 0 : 30 }, { cellOcr: true, deskew: true });
            ok(r2.stats[0].cellsRetried > 0 && r2.stats[0].cellsImproved === 0, 'đọc lại ra rỗng: không thay đoạn cũ (cellsImproved=0)');
        }
        {   // hủy giữa lúc đọc ô
            let flag = false;
            const e = makeEnv({ photo: true, rec: (psm) => { if (psm === '6') flag = true; return psm === '6' ? 12 : 30; } });
            const pre2 = await e.ctx.PDFLib.PDFDocument.create(); pre2.addPage(inVm2(e.ctx, [595, 842]));
            let err = null;
            try { await e.ctx.PDFOcrRebuild.rebuild(new e.ctx.U8(await pre2.save()), [0], { dpi: 200, deskew: true, orient: false, flatten: false, checkboxes: false, cellOcr: true, isCancelled: () => flag }); } catch (x) { err = x; }
            ok(!!err && e.log.terminated >= 1 && e.log.params.filter(p => p.tessedit_pageseg_mode === '6').length >= 1, 'hủy giữa lúc đọc ô: dừng, bộ OCR bị giải phóng');
        }
        {   // ô tích
            const { r2 } = await runOne({ src: boxPage(), rec: () => 200 }, { cellOcr: false, checkboxes: true });
            ok(r2.stats[0].checkboxes === 3, 'trang có 3 ô tích đứng riêng: nhận đủ 3 (' + r2.stats[0].checkboxes + ')');
            const d = await (async () => { const e = makeEnv({ photo: true, src: boxPage(), rec: () => 200 }); const pre3 = await e.ctx.PDFLib.PDFDocument.create(); pre3.addPage(inVm2(e.ctx, [595, 842])); const r = await e.ctx.PDFOcrRebuild.rebuild(new e.ctx.U8(await pre3.save()), [0], { dpi: 200, deskew: false, orient: false, flatten: false, cellOcr: false, checkboxes: false }); return r.stats[0].checkboxes; })();
            ok(d === 0, 'checkboxes:false: không nhận ô tích');
        }

        // --- hủy ---
        const before = log.recog;
        let err = null;
        try { await ctx.PDFOcrRebuild.rebuild(src, [1], { cellOcr: false, checkboxes: false, dpi: 200, isCancelled: () => true }); } catch (e) { err = e; }
        ok(!!err, 'hủy từ đầu: ném lỗi, không chạy tiếp');
        ok(log.recog === before, 'hủy: không còn gọi nhận dạng');

        // hủy giữa lúc đang nhận dạng: recognize treo, isCancelled bật sau 300ms -> phải thoát và terminate bộ OCR
        const env2 = makeEnv();
        env2.ctx.Tesseract.createWorker = async () => ({ setParameters: async () => { }, recognize: () => new Promise(() => { }), terminate: async () => { env2.log.terminated++; } });
        let flag = false; setTimeout(() => { flag = true; }, 300);
        const t0 = Date.now(); let e2 = null;
        try { await env2.ctx.PDFOcrRebuild.rebuild(src, [1], { cellOcr: false, checkboxes: false, dpi: 200, isCancelled: () => flag }); } catch (e) { e2 = e; }
        ok(!!e2 && Date.now() - t0 < 2500, 'hủy giữa lúc OCR treo: thoát trong ' + (Date.now() - t0) + ' ms');
        ok(env2.log.terminated >= 1, 'hủy: bộ OCR bị dừng hẳn (không chạy ngầm tốn CPU)');
    } catch (e) { ok(false, 'e2e: ' + (e && e.stack || e)); }
    done();
})();
