// Giữ màu chữ + chữ đậm, căn cột, đọc số, kiểm tra tổng (55-ocr-rebuild.js) và hiển thị cảnh báo tổng (56-ocr-review.js)
const { ROOT, LEG, baseCtx, load, fontBytes, ok, done } = require('./helpers.cjs');
const vm = require('vm');
const ctx = baseCtx(); load(ctx, LEG + '53-photo-prep.js'); load(ctx, LEG + '55-ocr-rebuild.js');
const T = ctx.PDFOcrRebuild._t, PP = ctx.PDFPhotoPrep;

(async () => {
    // ---------- 1) ánh xạ toạ độ về ảnh gốc ----------
    {
        const W0 = 60, H0 = 40;
        const mk = (px, py) => { const g = new Uint8Array(W0 * H0).fill(255); g[py * W0 + px] = 0; return g; };
        const argmin = (g, w) => { let b = 0; for (let i = 1; i < g.length; i++) if (g[i] < g[b]) b = i; return [b % w, (b / w) | 0]; };
        for (const rot of [0, 90, 180, 270]) for (const skew of [0, 1.5, -2]) {
            const px = 40, py = 12;
            let r = PP.rotate90(mk(px, py), W0, H0, rot / 90), g = r.g, w = r.w, h = r.h;
            if (skew) g = T.rotateGray ? T.rotateGray(g, w, h, skew) : g;
            const p = argmin(g, w), back = T.makeToSource(W0, H0, rot, skew)(p[0], p[1]);
            ok(Math.hypot(back[0] - px, back[1] - py) <= 1.6, 'ánh xạ về ảnh gốc đúng: xoay ' + rot + '°, làm thẳng ' + skew + '° (lệch ' + Math.hypot(back[0] - px, back[1] - py).toFixed(2) + 'px)');
        }
    }
    // ---------- 2) màu chữ ----------
    {
        const W = 200, H = 60, rgba = new Uint8ClampedArray(W * H * 4).fill(255), gray = new Uint8Array(W * H).fill(255);
        const block = (x0, y0, x1, y1, c) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { if ((x + y) % 4 !== 0) continue; const o = (y * W + x) * 4; rgba[o] = c[0]; rgba[o + 1] = c[1]; rgba[o + 2] = c[2]; gray[y * W + x] = (c[0] * 299 + c[1] * 587 + c[2] * 114) / 1000 | 0; } };
        block(10, 10, 50, 22, [230, 30, 40]); block(60, 10, 100, 22, [0, 0, 0]); block(110, 10, 150, 22, [60, 68, 105]); block(10, 35, 50, 47, [110, 110, 110]); block(60, 35, 100, 47, [20, 60, 200]);
        const seg = (x0, y0, x1, y1) => ({ x0, y0, x1, y1, hmed: y1 - y0, text: 'abc' });
        const toSrc = T.makeToSource(W, H, 0, 0);
        const c = (a, b, c2, d) => T.inkColor(seg(a, b, c2, d), rgba, W, H, gray, W, H, toSrc);
        const red = c(10, 10, 50, 22);
        ok(red && red[0] > 0.85 && red[1] < 0.2 && red[2] < 0.25, 'chữ đỏ: nhận đúng màu đỏ (' + (red && red.map(v => v.toFixed(2))) + ')');
        ok(c(60, 10, 100, 22) === null, 'chữ đen: không tô màu');
        ok(c(110, 10, 150, 22) === null, 'chữ đen có viền màu tối (bão hòa ~0,4): không tô màu (lỗi thật gặp trên ảnh chụp màn hình)');
        ok(c(10, 35, 50, 47) === null, 'chữ xám: không tô màu');
        const blue = c(60, 35, 100, 47);
        ok(blue && blue[2] > 0.7 && blue[0] < 0.2, 'chữ xanh dương: nhận màu xanh');
        ok(c(0, 0, 3, 3) === null && c(150, 50, 200, 60) === null, 'khung quá nhỏ / không có mực: null');
        // chữ trắng trên nền đỏ (mực chiếm > 60%): bỏ qua
        const g2 = new Uint8Array(W * H).fill(255), r2 = new Uint8ClampedArray(W * H * 4).fill(255);
        for (let y = 10; y < 30; y++) for (let x = 10; x < 80; x++) { g2[y * W + x] = 60; const o = (y * W + x) * 4; r2[o] = 200; r2[o + 1] = 20; r2[o + 2] = 20; }
        ok(T.inkColor(seg(10, 10, 80, 30), r2, W, H, g2, W, H, toSrc) === null, 'chữ trắng trên nền màu (mực > 60% khung): không tô màu');
        // trang đã xoay 90°: lấy màu từ ảnh gốc qua ánh xạ
        const rg = PP.rotate90(gray, W, H, 1);
        const toSrc90 = T.makeToSource(W, H, 90, 0);
        const sx = H - 1 - 22, sy0 = 10, seg90 = { x0: H - 1 - 22, y0: 10, x1: H - 1 - 10, y1: 50, hmed: 12, text: 'abc' };      // vùng khối đỏ sau khi xoay 90° CW
        const col90 = T.inkColor(seg90, rgba, W, H, rg.g, rg.w, rg.h, toSrc90);
        ok(col90 && col90[0] > 0.85, 'trang xoay 90°: vẫn lấy đúng màu đỏ từ ảnh gốc');
    }
    // ---------- 3) chữ đậm ----------
    {
        const W = 400, H = 300, g = new Uint8Array(W * H).fill(255);
        const word = (x, y, bold) => { const sw = bold ? 5 : 2; for (let k = 0; k < 6; k++) for (let dy = 0; dy < 14; dy++) for (let d = 0; d < sw; d++) g[(y + dy) * W + x + k * 9 + d] = 0; return { text: 'abcdef', x0: x, x1: x + 54, y0: y, y1: y + 14, hmed: 14 }; };
        const segs = []; for (let i = 0; i < 8; i++) segs.push(word(10, 10 + i * 30, false)); segs.push(word(100, 10, true)); segs.push(word(100, 40, true));
        const n = T.markBold(segs, g, W, H);
        ok(n === 2 && segs.slice(8).every(s => s.bold) && !segs.slice(0, 8).some(s => s.bold), 'nhận đúng 2 đoạn nét dày gấp ~2,5 lần là chữ đậm, 8 đoạn thường không bị nhầm');
        ok(T.markBold(segs.slice(0, 4), g, W, H) === 0, 'ít hơn 6 mẫu: không kết luận gì (tránh đoán)');
        ok(T.strokeRatio({ x0: 0, x1: 10, y0: 0, y1: 3, hmed: 3, text: 'a' }, g, W, H) === null, 'chữ quá nhỏ: không đo');
    }
    // ---------- 4) đọc số ----------
    {
        const P = T.parseNum;
        const cs = [['1.250.000', 1250000], ['1,250,000', 1250000], ['1.250,5', 1250.5], ['1,250.5', 1250.5], ['(300)', -300], ['-5', -5], ['3,14', 3.14], ['12.5', 12.5], ['1.250', 1250], ['1.250.000 đ', 1250000], ['50%', 50], ['7', 7], ['2.000.000 VNĐ', 2000000]];
        cs.forEach(([a, b]) => ok(P(a) === b, 'đọc số "' + a + '" = ' + b + ' (có ' + P(a) + ')'));
        ['07/12/2026', 'abc', '', '1.2.x', 'Tổng 100'].forEach(a => ok(P(a) === null, '"' + a + '" không phải số'));
    }
    // ---------- 5) kiểm tra tổng ----------
    {
        const seg = (text, x1, y) => ({ text, x0: x1 - 8 * text.length, x1, y0: y, y1: y + 20, base: y + 17, hmed: 20, conf: 90 });
        const table = (vals, total, label) => [seg('Mặt hàng', 300, 100), ...vals.map((v, i) => seg(v, 600, 140 + i * 30)), seg(label || 'Tổng cộng', 300, 140 + vals.length * 30), seg(total, 600, 140 + vals.length * 30)];
        let segs = table(['1.250.000', '750.000', '500.000'], '2.500.000');
        ok(T.checkSums(segs) === 0, 'tổng khớp (1.250.000 + 750.000 + 500.000 = 2.500.000): không cảnh báo');
        segs = table(['1.250.000', '750.000', '500.000'], '2.600.000');
        const w = T.checkSums(segs), tot = segs.find(s => s.text === '2.600.000');
        ok(w === 1 && tot.sumWarn.expected === 2500000 && tot.sumWarn.got === 2600000 && tot.sumWarn.count === 3 && tot.low.length === 1, 'tổng lệch: cảnh báo, ghi số tính được 2.500.000 và số đọc được 2.600.000');
        ok(T.checkSums(table(['1.250.000', '750.000', '500.000'], '2.500.000', 'Tong cong')) === 0 && T.checkSums(table(['100', '200'], '999', 'Tong cong')) === 1, 'nhận dòng "Tong cong" không dấu (OCR mất dấu)');
        ok(T.checkSums(table(['100', '200'], '999', 'Ghi chú')) === 0, 'dòng không có nhãn Tổng/Cộng: không kiểm tra (tránh báo nhầm)');
        ok(T.checkSums(table(['100'], '999')) === 0, 'chỉ có 1 số hạng: không đủ để kiểm tra');
        segs = [seg('Cũ', 600, 20), seg('5.000', 600, 40), ...table(['10', '20'], '30').slice(1)];
        ok(T.checkSums(segs) === 0, 'cộng đúng, chặn ở khoảng trống lớn / không lẫn số của khối khác');
        const neg = table(['(300)', '1.000'], '700'); ok(T.checkSums(neg) === 0, 'số âm trong ngoặc được cộng đúng (1.000 − 300 = 700)');
        const two = table(['10', '20'], '30'); two.push(seg('5', 400, 140), seg('7', 400, 170)); ok(T.checkSums(two) === 0, 'số ở cột khác không bị cộng lẫn vào');
        ok(T.fmtNum(1250000) === '1.250.000' && T.fmtNum(1250.5) === '1.250,5' && T.fmtNum(7) === '7', 'định dạng số kiểu Việt');
    }
    // ---------- 6) căn thẳng cột ----------
    {
        const seg = (text, x0, y, w) => ({ text, x0, x1: x0 + (w || 60), y0: y, y1: y + 20, base: y + 17, hmed: 20 });
        const jit = [0, 3, -2, 2, -3, 1];
        const left = jit.map((d, i) => seg('Hàng ' + i, 100 + d, 100 + i * 40)), filler = [seg('a', 400, 100), seg('b', 400, 140), seg('c', 400, 180)];
        const segs = [...left, ...filler];
        const moved = T.alignColumns(segs);
        const xs = left.map(s => s.x0);
        ok(moved > 0 && Math.max(...xs) - Math.min(...xs) <= 1 && left.every(s => Math.abs((s.x1 - s.x0) - 60) < 1e-9), 'cột trái lệch ±3px được căn về một x (độ rộng đoạn giữ nguyên)');
        const nums = jit.map((d, i) => seg('1.2' + i + '0.000', 600 + d, 100 + i * 40, 70)), s2 = [...nums, ...filler, seg('x', 10, 10), seg('y', 10, 60)];
        T.alignColumns(s2);
        const x1s = nums.map(s => s.x1);
        ok(Math.max(...x1s) - Math.min(...x1s) <= 1, 'cột số liệu được căn lề PHẢI (x1 thẳng hàng)');
        const few = [seg('a', 100, 100), seg('b', 103, 140), seg('c', 98, 180), ...filler, seg('d', 10, 10), seg('e', 10, 60), seg('f', 10, 90)], before = few.map(s => s.x0);
        T.alignColumns(few);
        ok(few.slice(0, 3).every((s, i) => s.x0 === before[i]), 'chỉ 3 đoạn (< 4): không phải cột, giữ nguyên');
        const out = jit.map((d, i) => seg('r' + i, 100 + d * 1, 100 + i * 40)); out.push(seg('xa', 160, 380)); out.push(...filler);
        T.alignColumns(out);
        ok(out.find(s => s.text === 'xa').x0 === 160, 'đoạn lệch xa (> dung sai) không bị kéo về cột');
        ok(T.alignColumns([seg('a', 1, 1)]) === 0 && T.alignColumns([]) === 0, 'ít đoạn/rỗng: không làm gì');
        const same = [0, 1, 2, 3, 4].map(i => seg('p', 100, 100 + i * 5)); ok(T.alignColumns(same.concat(filler.slice(0, 3))) === 0, 'các đoạn đã thẳng: không dịch');
    }
    // ---------- 7) dựng PDF có font đậm + màu ----------
    {
        const vc = baseCtx(); load(vc, ROOT + 'public/vendor/pdf-lib.min.js'); load(vc, ROOT + 'public/vendor/fontkit.umd.min.js'); load(vc, LEG + '55-ocr-rebuild.js');
        const fix = vm.runInContext('(function fix(o){ if (o===null||typeof o!=="object") return o; if (ArrayBuffer.isView(o)) return new Uint8Array(o.buffer,o.byteOffset,o.byteLength); if (Array.isArray(o)) return Array.from(o,fix); const r={}; for (const k of Object.keys(o)) r[k]=fix(o[k]); return r; })', vc);
        const L = vc.PDFLib, pre = await L.PDFDocument.create(); pre.addPage(vm.runInContext('[300,200]', vc));
        const src = fix(new Uint8Array(await pre.save()));
        const segs = [{ text: 'Chữ đỏ', x0: 10, x1: 200, y0: 10, y1: 40, base: 36, hmed: 30, color: [0.9, 0.1, 0.2] }, { text: 'Chữ đậm', x0: 10, x1: 200, y0: 60, y1: 90, base: 86, hmed: 30, bold: true }, { text: 'Thường', x0: 10, x1: 200, y0: 110, y1: 140, base: 136, hmed: 30 }, { text: '\u2610', x0: 250, x1: 280, y0: 10, y1: 40, base: 40, hmed: 30, box: true }];
        const out = await vc.PDFOcrRebuild._t.buildPdf(L, vc.fontkit || vc.window.fontkit, src, fix(fontBytes()), fix([{ index: 0, wPt: 300, hPt: 200, scale: 1, segs, rules: { h: [], v: [] } }]), fix(fontBytes('bold')));
        const rd = await L.PDFDocument.load(fix(new Uint8Array(out)));
        const zlib = require('zlib'), pg = rd.getPage(0), c = pg.node.Contents();
        const content = (typeof c.size === 'function' ? Array.from({ length: c.size() }, (_, i) => pg.doc.context.lookup(c.get(i))) : [c]).map(s => { try { return zlib.inflateSync(Buffer.from(s.getContents())).toString('latin1'); } catch (e) { return Buffer.from(s.getContents()).toString('latin1'); } }).join('\n');
        ok(/0\.9 0\.1 0\.2 rg/.test(content), 'đoạn có màu: nội dung PDF có lệnh màu 0,9 0,1 0,2');
        ok(/0 0 0 rg/.test(content) || /\b0 g\b/.test(content), 'đoạn thường: vẫn chữ đen');
        const fonts = pg.node.Resources().lookup(L.PDFName.of('Font')); ok(fonts && fonts.keys().length >= 2, 'trang dùng 2 font (thường + đậm): ' + (fonts && fonts.keys().length));
        const noBold = await vc.PDFOcrRebuild._t.buildPdf(L, vc.fontkit || vc.window.fontkit, src, fix(fontBytes()), fix([{ index: 0, wPt: 300, hPt: 200, scale: 1, segs: segs.map(s => ({ ...s, bold: false, color: null })), rules: { h: [], v: [] } }]), null);
        ok(noBold.length > 1000 && noBold.length < out.length, 'không có chữ đậm: không nhúng font đậm (file nhỏ hơn)');
        const noFont = await vc.PDFOcrRebuild._t.buildPdf(L, vc.fontkit || vc.window.fontkit, src, fix(fontBytes()), fix([{ index: 0, wPt: 300, hPt: 200, scale: 1, segs, rules: { h: [], v: [] } }]), null);
        ok(noFont.length > 1000, 'có chữ đậm nhưng không có font đậm (tải lỗi): rơi về font thường, không lỗi');
    }
    // ---------- 8) màn hình rà soát: cảnh báo tổng ----------
    {
        const rctx = baseCtx(); load(rctx, LEG + '56-ocr-review.js'); const M = rctx.PDFOcrReview._t;
        const data = { name: 'x', pages: [{ index: 0, pxW: 100, pxH: 100, segs: [{ text: '2.600.000', x0: 1, y0: 1, x1: 50, y1: 9, conf: 95, low: [], sumWarn: { expected: 2500000, got: 2600000, count: 3 } }, { text: 'OK', x0: 1, y0: 20, x1: 20, y1: 29, conf: 95, low: [] }] }] };
        const m = M.buildModel(data);
        ok(m.pages[0].items[0].shaky && M.summary(m).sumWarn === 1, 'dòng tổng không khớp được coi là nghi ngờ và đếm riêng');
        m.pages[0].items[0].text = '2.500.000';
        ok(M.summary(m).sumWarn === 0 && M.summary(m).edited === 1, 'sửa lại số: không còn cảnh báo tổng');
    }
    done();
})().catch(e => { console.error(e); ok(false, 'ngoại lệ: ' + (e && e.stack || e)); done(); });
