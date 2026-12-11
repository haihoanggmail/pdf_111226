// OCR dựng lại trang scan (55-ocr-rebuild.js): làm thẳng trang, đường kẻ bảng, tách đoạn chữ, dựng PDF chữ thật.
// Phần cần trình duyệt/Tesseract (rebuild) không chạy được ở đây; kiểm thử các hàm thuần + dựng PDF bằng pdf-lib thật.
const { ROOT, LEG, fs, baseCtx, load, makePdf, fontBytes, ok, done } = require('./helpers.cjs');

const ctx = baseCtx({ document: undefined });
load(ctx, LEG + '55-ocr-rebuild.js');
const T = ctx.PDFOcrRebuild._t;

// ---------- ảnh nhị phân giả: các "dòng chữ" là chuỗi khối nhỏ, có thể nghiêng ----------
function textBin(w, h, slope, lines) {
    const bin = new Uint8Array(w * h);
    for (let k = 0; k < lines; k++) {
        for (let x = 60; x < w - 60; x += 28) {
            const y0 = Math.round(90 + k * 44 - x * slope);
            for (let dy = 0; dy < 9; dy++) for (let dx = 0; dx < 20; dx++) {
                const y = y0 + dy, xx = x + dx;
                if (y >= 0 && y < h && xx < w) bin[y * w + xx] = 1;
            }
        }
    }
    return bin;
}
const toGrayImg = (bin, w, h) => { const a = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) a[i] = bin[i] ? 0 : 255; return a; };

// 1) độ nghiêng
{
    const W = 800, H = 640;
    const flat = T.estimateSkew(textBin(W, H, 0, 12), W, H);
    ok(Math.abs(flat.angle) <= 0.2, 'trang thẳng: góc ~0 (' + flat.angle + ')');
    const tilt = Math.atan(0.026) * 180 / Math.PI;           // ~1,49°
    const bin = textBin(W, H, 0.026, 12);
    const est = T.estimateSkew(bin, W, H);
    ok(Math.abs(est.angle - tilt) <= 0.3, 'nhận ra độ nghiêng ~' + tilt.toFixed(2) + '° (đo ' + est.angle + '°)');
    ok(est.gain > 1.03, 'độ chênh điểm đủ để áp dụng (' + est.gain.toFixed(2) + ')');
    // xoay theo góc đo rồi đo lại -> gần 0 (đúng chiều xoay)
    const rot = T.rotateGray(toGrayImg(bin, W, H), W, H, est.angle);
    const after = T.estimateSkew(T.binarize(rot, W, H), W, H);
    ok(Math.abs(after.angle) <= 0.35, 'sau khi xoay: còn lệch ~' + after.angle + '° (chiều xoay đúng)');
    const wrong = T.rotateGray(toGrayImg(bin, W, H), W, H, -est.angle);
    const aw = T.estimateSkew(T.binarize(wrong, W, H), W, H);
    ok(Math.abs(aw.angle) > 2, 'xoay ngược chiều thì lệch gấp đôi (' + aw.angle + '°) — xác nhận quy ước góc');
    const few = T.estimateSkew(new Uint8Array(W * H), W, H);
    ok(few.angle === 0, 'trang trống: không đoán góc');
}

// 2) đường kẻ bảng: lưới 4 cột x 5 hàng + chữ + khung sát mép + mảng đen đặc
{
    const W = 1200, H = 900;
    const bin = new Uint8Array(W * H);
    const hl = (y, x0, x1, t) => { for (let d = 0; d < t; d++) for (let x = x0; x <= x1; x++) bin[(y + d) * W + x] = 1; };
    const vl = (x, y0, y1, t) => { for (let d = 0; d < t; d++) for (let y = y0; y <= y1; y++) bin[y * W + x + d] = 1; };
    const ys = [200, 280, 360, 440, 520, 600], xs = [100, 300, 600, 900, 1100];
    ys.forEach(y => hl(y, 100, 1100, 3));
    xs.forEach(x => vl(x, 200, 600, 3));
    // đường đứt quãng nhỏ (scan kém) vẫn nhận
    for (let x = 400; x < 420; x++) bin[400 * W + x] = 0;
    // chữ: khối ngắn, không được nhận là đường kẻ
    for (let k = 0; k < 6; k++) for (let x = 120; x < 1000; x += 40) for (let dy = 0; dy < 9; dy++) for (let dx = 0; dx < 22; dx++) bin[(650 + k * 30 + dy) * W + x + dx] = 1;
    // khung sát mép trang (phải bị bỏ) + mảng đen đặc 40px (không phải đường kẻ)
    hl(5, 5, W - 6, 3); hl(H - 8, 5, W - 6, 3); vl(6, 5, H - 6, 3); vl(W - 9, 5, H - 6, 3);
    for (let y = 700; y < 740; y++) for (let x = 100; x < 700; x++) bin[y * W + x] = 1;
    const r = T.detectRules(bin, W, H, 200);
    ok(r.h.length === 6, 'tìm đủ 6 đường kẻ ngang (có ' + r.h.length + ')');
    ok(r.v.length === 5, 'tìm đủ 5 đường kẻ dọc (có ' + r.v.length + ')');
    ok(r.h.every(l => l.t <= 4) && Math.abs(r.h[0].pos - 201) <= 1.5, 'vị trí & độ dày đúng (y≈201, t=' + r.h[0].t + ')');
    ok(r.h[0].s <= 102 && r.h[0].e >= 1098, 'đường ngang đi hết chiều rộng bảng');
    ok(!r.h.some(l => l.pos < 30 || l.pos > H - 30) && !r.v.some(l => l.pos < 30 || l.pos > W - 30), 'khung sát mép trang bị bỏ');
    ok(!r.h.some(l => l.pos > 690 && l.pos < 760), 'mảng đen đặc / hàng chữ không bị nhận là đường kẻ');

    // xóa đường kẻ khỏi ảnh nhưng giữ chữ
    const gimg = toGrayImg(bin, W, H);
    T.eraseRules(gimg, bin, W, H, r);
    ok(gimg[201 * W + 500] === 255, 'điểm trên đường kẻ đã được xóa');
    ok(gimg[(650 + 3) * W + 125] === 0, 'điểm của chữ vẫn còn');
}

// 2b) hồi quy: scan còn lệch nhẹ để lại "bóng" 1px dài vài trăm điểm cạnh đường kẻ -> không được thành đường kẻ phụ
{
    const W = 1200, H = 800, bin = new Uint8Array(W * H);
    for (let d = 0; d < 4; d++) for (let x = 100; x <= 1100; x++) bin[(300 + d) * W + x] = 1;      // đường thật dày 4px
    for (let x = 400; x < 560; x++) bin[298 * W + x] = 1;                                           // bóng 1px phía trên
    for (let x = 800; x < 950; x++) bin[306 * W + x] = 1;                                           // bóng 1px phía dưới
    for (let y = 100; y <= 700; y++) for (let d = 0; d < 3; d++) bin[y * W + 200 + d] = 1;          // đường dọc để có bảng
    const r = T.detectRules(bin, W, H, 300);
    ok(r.h.length === 1, 'bóng sát đường kẻ được gộp, còn 1 đường ngang (có ' + r.h.length + ')');
    // đường ngắn nhưng nằm xa (một đường kẻ thật khác) thì vẫn giữ
    for (let x = 300; x < 460; x++) bin[420 * W + x] = 1;
    ok(T.detectRules(bin, W, H, 300).h.length === 2, 'đoạn ngắn nằm xa vẫn được giữ như một đường kẻ riêng');
}

// 3) làm sạch ký tự và tách đoạn
{
    ok(T.cleanToken('|') === '' && T.cleanToken(' _ ') === '' && T.cleanToken('-----') === '', 'bỏ ký tự rác từ đường kẻ');
    ok(T.cleanToken(' Nguyễn ') === 'Nguyễn' && T.cleanToken('-') === '-' && T.cleanToken('1.250.000') === '1.250.000', 'giữ chữ/số hợp lệ, kể cả dấu gạch đơn');
    const mk = (t, x0, x1) => ({ t: t, x0: x0, x1: x1, y0: 100, y1: 120 });
    const words = [mk('Họ', 10, 40), mk('và', 48, 70), mk('tên', 78, 110), mk('Ngày', 300, 350), mk('sinh', 358, 395)];
    const a = T.segmentLine(words, [], 2.2);
    ok(a.length === 2 && a[0].text === 'Họ và tên' && a[1].text === 'Ngày sinh', 'khoảng trống lớn => tách thành 2 cột');
    const b = T.segmentLine([mk('A', 10, 30), mk('B', 44, 60), mk('C', 70, 90)], [37], 2.2);
    ok(b.length === 2 && b[0].text === 'A' && b[1].text === 'B C', 'đường kẻ dọc nằm giữa 2 từ => tách ô');
    const c = T.segmentLine([mk('A', 10, 30), mk('B', 36, 60)], [200], 2.2);
    ok(c.length === 1 && c[0].text === 'A B', 'đường kẻ ở xa không làm ngắt câu');
    ok(T.segmentLine([], [], 2.2).length === 0, 'dòng rỗng');
}

// 4) từ kết quả Tesseract giả -> đoạn chữ
{
    const w = (text, x0, x1, y0, y1, c) => ({ text: text, confidence: c, bbox: { x0: x0, x1: x1, y0: y0, y1: y1 } });
    const res = { data: { blocks: [{ paragraphs: [{ lines: [
        { baseline: { x0: 100, y0: 178, x1: 500, y1: 178, has_baseline: true }, words: [w('Tổng', 100, 160, 150, 185, 92), w('cộng', 168, 230, 150, 185, 90), w('|', 240, 244, 140, 190, 60), w('1.250.000', 520, 640, 150, 185, 88), w('rác', 300, 330, 150, 185, 5), w('mờ', 250, 290, 150, 185, 40)] },
        { words: [w('Dòng', 100, 150, 220, 250, 95)] }
    ] }] }] } };
    const ex = T.extractSegments(res, { h: [], v: [{ pos: 400 }] });
    ok(ex.segs.length === 3, 'ba đoạn: 2 ô dòng 1 (tách theo đường kẻ dọc x=400) + dòng 2 (có ' + ex.segs.length + ')');
    ok(ex.segs[0].text === 'Tổng cộng mờ', 'từ đọc kém (conf 40) vẫn được GIỮ, không bỏ im lặng');
    ok(ex.segs[1].text === '1.250.000' && ex.segs[2].text === 'Dòng', 'nội dung & thứ tự đúng, bỏ "|" và từ rác (conf 5)');
    ok(ex.dropped === 1 && ex.words === 5 && ex.shaky === 1, 'đếm từ giữ/bỏ/đọc kém (giữ ' + ex.words + ', bỏ ' + ex.dropped + ', kém ' + ex.shaky + ')');
    ok(ex.segs[0].base === 178 && ex.segs[2].base === 250 - 30 * 0.2, 'baseline lấy từ Tesseract; không có thì ước lượng từ đáy khung');
    ok(ex.conf > 80, 'độ tin cậy trung bình tính đúng (' + Math.round(ex.conf) + ')');
    const empty = T.extractSegments(null, null);
    ok(empty.segs.length === 0 && empty.words === 0, 'kết quả rỗng/lạ không ném lỗi');
}

// 4b) Tesseract nhận dạng một dòng hai lần (hai khối chồng nhau) -> chỉ giữ bản tốt hơn; dòng kề nhau không bị coi là trùng
{
    const w = (text, x0, y0, c) => ({ text: text, confidence: c, bbox: { x0: x0, x1: x0 + 60, y0: y0, y1: y0 + 30 } });
    const line = (y, c, txt) => ({ words: txt.map((t, i) => w(t, 100 + i * 80, y, c)) });
    const res = { data: { blocks: [
        { paragraphs: [{ lines: [line(300, 40, ['a1', 'a2', 'a3'])] }] },            // bản kém
        { paragraphs: [{ lines: [line(306, 85, ['Kiểm', 'tra', 'tổng'])] }] },       // bản tốt, chồng lên bản kém
        { paragraphs: [{ lines: [line(345, 85, ['Dòng', 'kề', 'dưới'])] }] }         // dòng kề, KHÔNG chồng
    ] } };
    const ex = T.extractSegments(res, null);
    ok(ex.segs.length === 2 && ex.segs[0].text === 'Kiểm tra tổng' && ex.segs[1].text === 'Dòng kề dưới', 'khử đoạn chồng: giữ bản tốt, giữ dòng kề (có ' + ex.segs.length + ' đoạn)');
}

// 4c) đoạn ngắn không nối vào lưới bị bỏ (chữ in đậm dính thành vệt đen), đoạn nối hai vạch thì giữ
{
    const W = 1500, H = 750, bin = new Uint8Array(W * H);
    const hl = (y, x0, x1) => { for (let d = 0; d < 3; d++) for (let x = x0; x <= x1; x++) bin[(y + d) * W + x] = 1; };
    const vl = (x, y0, y1) => { for (let d = 0; d < 3; d++) for (let y = y0; y <= y1; y++) bin[y * W + x + d] = 1; };
    hl(100, 100, 1300); hl(400, 100, 1300); vl(100, 100, 400); vl(500, 100, 400); vl(1300, 100, 400);
    hl(250, 500, 560);          // đoạn 60px lơ lửng giữa ô (vệt chữ đậm) -> bỏ
    hl(250, 100, 500);          // đoạn 400px nhưng cũng dài -> giữ (đủ dài)
    // một ô hẹp: đoạn ngắn 60px nối hai vạch dọc cách nhau 60px -> giữ
    vl(700, 100, 400); vl(760, 100, 400); hl(300, 700, 760);
    const r = T.detectRules(bin, W, H, 150);
    ok(!r.h.some(l => Math.abs(l.pos - 251) < 3 && l.e - l.s < 100), 'vệt ngang ngắn lơ lửng trong ô bị loại');
    ok(r.h.some(l => Math.abs(l.pos - 301) < 3 && l.e - l.s < 100), 'đoạn ngắn nối hai vạch dọc (ô hẹp) vẫn được giữ');
}

// 4d) cỡ chữ thân văn bản của trang
{
    const font = { widthOfTextAtSize: (t, s) => t.length * 0.5 * s };
    const mk = (n, wpx, h) => ({ text: 'x'.repeat(n), x0: 0, x1: wpx, y0: 0, y1: h, hmed: h });
    const segs = [mk(20, 200, 40), mk(30, 300, 38), mk(25, 250, 44), mk(40, 400, 41), mk(22, 220, 39), mk(3, 90, 80)];
    const b = T.bodySize(segs, font, 4);
    ok(b && Math.abs(b.size - 5) < 0.01, 'cỡ thân văn bản = trung vị cỡ khớp độ rộng của đoạn dài (' + (b && b.size) + ')');
    ok(T.bodySize(segs.slice(0, 3), font, 4) === null, 'quá ít đoạn dài => không chuẩn hóa');
}

// 5) quy tắc thử lại giống tab OCR
{
    ok(T.needsRetry(24) && T.retryIsBetter(24, 86) && !T.needsRetry(646) && !T.retryIsBetter(65, 80), 'quy tắc thử lại PSM 11 giống tab OCR');
}


// 9) ảnh -> PDF 1 trang
{
    ok(T.isImageFile({ name: 'a.JPG', type: '' }) && T.isImageFile({ name: 'x', type: 'image/webp' }) && T.isImageFile({ name: 'scan.png' }), 'nhận diện file ảnh theo đuôi/MIME');
    ok(!T.isImageFile({ name: 'a.pdf', type: 'application/pdf' }) && !T.isImageFile({ name: 'a.docx', type: '' }) && !T.isImageFile(null), 'không nhận PDF/Word là ảnh');
    const a = T.imagePageSize(1511, 748);
    ok(Math.abs(a.wPt - 842) < 0.01 && Math.abs(a.hPt - 748 * 842 / 1511) < 0.01, 'ảnh ngang: cạnh dài = 842pt, giữ tỉ lệ (' + a.wPt.toFixed(0) + '×' + a.hPt.toFixed(0) + ')');
    const b = T.imagePageSize(3000, 4000);
    ok(Math.abs(b.hPt - 842) < 0.01 && Math.abs(b.wPt - 631.5) < 0.1 && b.dpi === 343, 'ảnh dọc 12MP: DPI vẽ lại = 343 (không thấp hơn độ phân giải gốc) (' + b.dpi + ')');
    ok(T.imagePageSize(6000, 8000).dpi === 400 && T.imagePageSize(100, 100).dpi === 72, 'DPI bị chặn trong [72, 400]');
}

// 6) dựng PDF thật bằng pdf-lib + fontkit: trang scan bị thay bằng chữ thật, trang khác giữ nguyên
(async () => {
    try {
        // pdf-lib và fontkit phải cùng một vm-context (như một trang web thật), nên tự dựng ở đây
        const vc = baseCtx();
        load(vc, ROOT + 'public/vendor/pdf-lib.min.js');
        load(vc, ROOT + 'public/vendor/fontkit.umd.min.js');
        load(vc, LEG + '55-ocr-rebuild.js');          // cùng context với pdf-lib, như trên trình duyệt
        const TB = vc.PDFOcrRebuild._t;
        const PDFLib = vc.PDFLib, fontkit = vc.fontkit || vc.window.fontkit;
        const fix = require('vm').runInContext('(function fix(o){ if (o===null||typeof o!=="object") return o; if (ArrayBuffer.isView(o)) return new Uint8Array(o.buffer,o.byteOffset,o.byteLength); if (Array.isArray(o)) return Array.from(o,fix); const r={}; for (const k of Object.keys(o)) r[k]=fix(o[k]); return r; })', vc);
        ok(!!fontkit, 'nạp được fontkit');
        const pre = await PDFLib.PDFDocument.create();
        fix([[400, 300], [595, 842], [300, 500]]).forEach(sz => pre.addPage(sz));
        // trang 2 giả làm trang scan: nhúng một ảnh PNG 1x1 phủ cả trang
        const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
        const im = await pre.embedPng(fix(png));
        pre.getPage(1).drawImage(im, { x: 0, y: 0, width: 595, height: 842 });
        const f0 = await pre.embedFont(PDFLib.StandardFonts.Helvetica);
        pre.getPage(0).drawText('Trang 1 giu nguyen', { x: 20, y: 150, size: 12, font: f0 });
        const src = fix(new Uint8Array(await pre.save()));

        const pages = [{
            index: 1, wPt: 595, hPt: 842, scale: 200 / 72,
            segs: [
                { text: 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', x0: 400, y0: 150, x1: 1100, y1: 190, base: 183 },
                { text: 'Tổng cộng', x0: 300, y0: 500, x1: 480, y1: 535, base: 528 }
            ],
            rules: { h: [{ pos: 480, s: 280, e: 1300, t: 3 }, { pos: 560, s: 280, e: 1300, t: 3 }], v: [{ pos: 280, s: 480, e: 560, t: 3 }, { pos: 1300, s: 480, e: 560, t: 3 }] }
        }];
        const out = await TB.buildPdf(PDFLib, fontkit, src, fix(fontBytes()), fix(pages));
        const rd = await PDFLib.PDFDocument.load(fix(new Uint8Array(out)));
        ok(rd.getPageCount() === 3, 'giữ nguyên số trang (3)');
        const sz = i => { const p = rd.getPage(i); return Math.round(p.getWidth()) + 'x' + Math.round(p.getHeight()); };
        ok(sz(0) === '400x300' && sz(1) === '595x842' && sz(2) === '300x500', 'giữ đúng khổ từng trang & đúng thứ tự');
        const inflate = require('zlib').inflateSync;
        const contentOf = p => {
            const c = p.node.Contents(); const parts = [];
            const add = s => { try { parts.push(inflate(Buffer.from(s.getContents())).toString('latin1')); } catch (e) { parts.push(Buffer.from(s.getContents()).toString('latin1')); } };
            if (typeof c.size === 'function' && typeof c.get === 'function') for (let i = 0; i < c.size(); i++) add(p.doc.context.lookup(c.get(i))); else add(c);
            return parts.join('\n');
        };
        const c2 = contentOf(rd.getPage(1));
        ok(/\bTj\b|\bTJ\b/.test(c2) && /\bTc\b/.test(c2), 'trang scan có lệnh vẽ chữ thật + giãn ký tự (Tc)');
        ok(/ l\b/.test(c2) && / m\b/.test(c2) && /\bS\b/.test(c2), 'trang scan có đường kẻ vector (m/l/S)');
        ok(!/\bDo\b/.test(c2), 'không còn lệnh vẽ ảnh scan (Do) trên trang đã dựng lại');
        ok(!/\/Subtype\s*\/Image/.test(Buffer.from(out).toString('latin1')), 'ảnh scan không còn trong file kết quả (nhẹ hơn khi đưa vào bộ chuyển)');
        const c1 = contentOf(rd.getPage(0));
        ok(/Tj|TJ/.test(c1), 'trang không scan được sao chép nguyên vẹn (còn chữ)');

        // ảnh PNG + JPEG thật -> PDF 1 trang đúng tỉ lệ
        const mkBytes = b64 => fix(Uint8Array.from(Buffer.from(b64, 'base64')));
        const JPG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/2wBDAQUFBQcGBw4ICA4eFBEUHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh7/wAARCAAMABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDzSiiivkT+iD//2Q==';
        const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
        for (const [kind, b64, w, h] of [['png', PNG, 1, 1], ['jpg', JPG, 16, 12]]) {
            const r = await TB.pdfFromRaster(PDFLib, { kind, bytes: mkBytes(b64), w, h });
            const d = await PDFLib.PDFDocument.load(fix(new Uint8Array(r.bytes)));
            const pg = d.getPage(0);
            ok(d.getPageCount() === 1 && Math.round(Math.max(pg.getWidth(), pg.getHeight())) === 842, kind + ' -> PDF 1 trang, cạnh dài 842pt');
            ok(Math.abs(pg.getWidth() / pg.getHeight() - w / h) < 0.01, kind + ': giữ đúng tỉ lệ ảnh (' + (pg.getWidth() / pg.getHeight()).toFixed(3) + ')');
            ok(/\/Subtype\s*\/Image/.test(Buffer.from(r.bytes).toString('latin1')), kind + ': ảnh được nhúng vào PDF');
        }
        ok(out.length < src.length + 400000, 'kích thước kết quả hợp lý (' + out.length + ' byte)');
    } catch (e) { ok(false, 'dựng PDF: ' + (e && e.stack || e)); }

    // 7) nối dây trong bộ chuyển Word/Excel + giao diện
    const w2d = fs.readFileSync(LEG + '30-b.js', 'utf8'), w2x = fs.readFileSync(LEG + '40-c.js', 'utf8');
    const idx = fs.readFileSync(ROOT + 'index.html', 'utf8'), sw = fs.readFileSync(ROOT + 'public/sw.js', 'utf8');
    ok(/legacy\/55-ocr-rebuild\.js/.test(idx) && idx.indexOf('legacy/55-ocr-rebuild.js') > idx.indexOf('legacy/50-d.js') && idx.indexOf('legacy/55-ocr-rebuild.js') < idx.indexOf('legacy/60-e.js'), 'index.html nạp module sau 50-d.js, trước 60-e.js');
    ok(sw.includes('./legacy/55-ocr-rebuild.js'), 'service worker lưu sẵn module mới');
    ok(w2d.includes('PDFOcrRebuild.rebuild(') && w2d.includes("$('w2d-autoocr')"), 'PDF → Word gọi OCR tự động khi bật tùy chọn');
    ok(w2x.includes('PDFOcrRebuild.rebuild(') && w2x.includes("$('w2x-autoocr')"), 'PDF → Excel gọi OCR tự động khi bật tùy chọn');
    ok(/id="w2d-autoocr"/.test(idx) && /id="w2x-autoocr"/.test(idx), 'có ô chọn OCR tự động ở cả hai tab');
    ok(['w2d', 'w2x'].every(p => ['orient', 'autoflat', 'review'].every(k => idx.includes('id="' + p + '-' + k + '"'))) && /id="w2d-orient" checked/.test(idx) && !/id="w2d-review" checked/.test(idx), 'hai tab có ô tự xoay (bật), nắn phẳng (bật), rà soát (tắt mặc định)');
    ok([w2d, w2x].every(f => f.includes('đã được nắn phẳng') && f.includes('bị xoay ngang / lật ngược') && f.includes('Đã rà soát: sửa') && f.includes('Đã khử bóng đổ')), 'báo cáo chất lượng có dòng nắn phẳng / xoay / khử bóng / rà soát');
    ok(idx.indexOf('legacy/53-photo-prep.js') > 0 && idx.indexOf('legacy/53-photo-prep.js') < idx.indexOf('legacy/55-ocr-rebuild.js') && idx.indexOf('legacy/56-ocr-review.js') > idx.indexOf('legacy/55-ocr-rebuild.js') && sw.includes('./legacy/53-photo-prep.js') && sw.includes('./legacy/56-ocr-review.js'), 'index.html và service worker nạp 53-photo-prep (trước 55) và 56-ocr-review (sau 55)');
    ok(/id="w2d-input" accept="[^"]*image\/png/.test(idx) && /id="w2x-input" accept="[^"]*image\/png/.test(idx), 'hai tab nhận cả ảnh (accept có image/*)');
    ok(w2d.includes('OCR.imageToPdf(f,') && w2x.includes('OCR.imageToPdf(f,') && w2d.includes('imgDpi: imgDpi') && w2x.includes('imgDpi: imgDpi'), 'addFiles bọc ảnh thành PDF và truyền DPI của ảnh');
    ok(/catch \(eo\)[\s\S]{0,300}it\.ocrErr/.test(w2d) && /catch \(eo\)[\s\S]{0,300}it\.ocrErr/.test(w2x), 'OCR lỗi (mất mạng...) không làm hỏng việc chuyển đổi, chỉ cảnh báo');
    // 8) hành vi của ocrScanPages (trích nguyên văn từ 30-b.js / 40-c.js, chạy với giao diện giả)
    for (const [file, pre, nextFn] of [[w2d, 'w2d', 'function convertOne'], [w2x, 'w2x', 'function extractOne']]) {
        const a = file.indexOf('async function ocrScanPages'), b = file.indexOf('    ' + nextFn);
        const src = file.slice(a, b);
        const mkEnv = (over) => {
            const calls = [];
            const env = Object.assign({
                calls, cancelled: false, checked: true, mode: 'page',
                pages: [{ n: 1, cls: 'text' }, { n: 2, cls: 'scan' }, { n: 3, cls: 'ocrlayer' }, { n: 4, cls: 'scan' }, { n: 5, cls: 'empty' }],
                rebuild: async (bytes, idx, o) => { calls.push({ idx, o }); return { review: env.reviewResult || null, bytes: new Uint8Array([9, 9, 9]), stats: idx.map(i => ({ page: i + 1, words: 50, conf: 90, skew: 0, hRules: 0, vRules: 0, low: false })) }; }
            }, over || {});
            const f = new Function('env', `
                const $ = id => id === '${pre}-autoocr' ? { checked: env.checked } : id === '${pre}-ocr-lang' ? { value: 'vie' } : id === '${pre}-ocr-dpi' ? { value: '300' } : id === '${pre}-mode' ? { value: env.mode } : id === '${pre}-orient' ? (env.orientOff ? { checked: false } : null) : id === '${pre}-autoflat' ? (env.flatOff ? { checked: false } : null) : id === '${pre}-review' ? (env.review ? { checked: true } : null) : null;
                const window = { PDFOcrRebuild: env.noEngine ? null : { rebuild: env.rebuild }, confirm: m => { env.confirmMsg = m; return env.confirmAns !== false; }, PDFOcrReview: env.noReviewMod ? undefined : { open: env.reviewFn } };
                const PDFJob = { isCancel: e => e && e.cancel };
                const setProgress = () => {};
                const it = { file: { name: 'a.pdf' }, analysis: { pages: env.pages }, imgDpi: env.imgDpi || 0 };
                Object.defineProperty(this === undefined ? {} : {}, 'x', { value: 1 });
                let cancelled; Object.defineProperty(env, 'c', { get: () => env.cancelled });
                ${src.replace('cancelled', 'env.cancelled').replace(/isCancelled: \(\) => cancelled/, 'isCancelled: () => env.cancelled').replace(/cancelled \|\| PDFJob/, 'env.cancelled || PDFJob')}
                return { it, run: (buf, pages) => ocrScanPages(it, buf, pages) };
            `);
            return { env, h: f(env) };
        };
        const buf = new Uint8Array([1, 2, 3]).buffer;
        let t = mkEnv();
        let out = await t.h.run(buf, null);
        ok(t.env.calls.length === 1 && JSON.stringify(t.env.calls[0].idx) === '[1,2,3]', pre + ': chỉ OCR trang scan + scan-đã-OCR (trang 2,3,4), bỏ trang chữ/trống');
        ok(t.env.calls[0].o.lang === 'vie' && t.env.calls[0].o.dpi === 300, pre + ': truyền đúng ngôn ngữ & DPI từ giao diện');
        ok(new Uint8Array(out).join() === '9,9,9' && JSON.stringify(t.h.it.ocr.pages) === '[2,3,4]', pre + ': dùng PDF đã dựng lại; ghi nhận trang đã OCR (đánh số từ 1)');
        t = mkEnv(); await t.h.run(buf, [0, 1, 3]);
        ok(JSON.stringify(t.env.calls[0].idx) === '[1,3]', pre + ': chỉ OCR trang nằm trong khoảng trang người dùng chọn');
        t = mkEnv(); out = await t.h.run(buf, [0, 4]);
        ok(t.env.calls.length === 0 && out === buf && !t.h.it.ocr, pre + ': khoảng trang không có trang scan -> không OCR, giữ nguyên file');
        t = mkEnv({ checked: false }); out = await t.h.run(buf, null);
        ok(t.env.calls.length === 0 && out === buf, pre + ': tắt tùy chọn -> không OCR');
        t = mkEnv({ noEngine: true }); out = await t.h.run(buf, null);
        ok(out === buf, pre + ': không có module OCR -> vẫn chuyển được');
        t = mkEnv({ rebuild: async () => { throw new Error('Không tải được thư viện OCR (cần kết nối mạng lần đầu)'); } }); out = await t.h.run(buf, null);
        ok(out === buf && /thư viện OCR/.test(t.h.it.ocrErr) && !t.h.it.ocr, pre + ': OCR lỗi -> giữ file gốc, ghi lỗi để báo cáo');
        t = mkEnv({ rebuild: async () => { const e = new Error('cancel'); e.cancel = true; throw e; } });
        let thrown = null; try { await t.h.run(buf, null); } catch (e) { thrown = e; }
        ok(thrown && thrown.cancel && !t.h.it.ocrErr, pre + ': người dùng hủy -> ném lại lỗi hủy, không nuốt');
        t = mkEnv({ imgDpi: 350 }); await t.h.run(buf, null);
        ok(t.env.calls[0].o.dpi === 350, pre + ': ảnh cần DPI cao hơn lựa chọn -> dùng DPI của ảnh (350), không phải 300');
        const many = Array.from({ length: 30 }, (_, i) => ({ n: i + 1, cls: 'scan' }));
        t = mkEnv({ pages: many, confirmAns: false }); out = await t.h.run(buf, null);
        ok(t.env.calls.length === 0 && out === buf && /bỏ qua OCR/.test(t.h.it.ocrErr) && /30 trang/.test(t.env.confirmMsg), pre + ': 30 trang scan -> hỏi xác nhận; chọn Hủy thì không OCR, vẫn chuyển được');
        t = mkEnv({ pages: many, confirmAns: true }); await t.h.run(buf, null);
        ok(t.env.calls.length === 1 && t.env.calls[0].idx.length === 30, pre + ': 30 trang scan -> đồng ý thì OCR đủ 30 trang');
        t = mkEnv({ pages: many.slice(0, 25) }); await t.h.run(buf, null);
        ok(t.env.confirmMsg === undefined && t.env.calls.length === 1, pre + ': đúng 25 trang -> không hỏi, chạy luôn');
        t = mkEnv(); await t.h.run(buf, null);
        ok(t.env.calls[0].o.orient === true && t.env.calls[0].o.flatten === true && t.env.calls[0].o.review === null && t.env.calls[0].o.name === 'a.pdf', pre + ': mặc định bật tự xoay + khử bóng đổ, tắt rà soát, truyền tên file');
        t = mkEnv({ orientOff: true, flatOff: true }); await t.h.run(buf, null);
        ok(t.env.calls[0].o.orient === false && t.env.calls[0].o.flatten === false, pre + ': bỏ tick -> tắt tự xoay / khử bóng đổ');
        const fn = () => { };
        t = mkEnv({ review: true, reviewFn: fn, reviewResult: { action: 'ok', edited: 3, deleted: 1 } }); await t.h.run(buf, null);
        ok(t.env.calls[0].o.review === fn && t.h.it.ocr.review.edited === 3 && t.h.it.ocr.review.deleted === 1, pre + ': tick "Rà soát" -> truyền hàm mở màn hình rà soát, lưu kết quả để báo cáo');
        t = mkEnv({ review: true, noReviewMod: true }); await t.h.run(buf, null);
        ok(t.env.calls[0].o.review === null, pre + ': thiếu module rà soát -> vẫn chuyển được, không rà soát');
        if (pre === 'w2x') {
            t = mkEnv({ mode: 'image' }); out = await t.h.run(buf, null);
            ok(t.env.calls.length === 0 && out === buf, 'w2x: chế độ "Giống PDF gốc" (ảnh từng trang) không OCR');
        }
    }

    console.log('\nXong.');
    done();
})();
