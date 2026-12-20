// Đọc lại ô bảng đọc kém, nhận ô tích ☐, gợi ý sửa số lẫn chữ (55-ocr-rebuild.js, 56-ocr-review.js)
const { ROOT, LEG, baseCtx, load, ok, done } = require('./helpers.cjs');
const ctx = baseCtx(); load(ctx, LEG + '55-ocr-rebuild.js');
const T = ctx.PDFOcrRebuild._t;
const R = (pos, s, e, t = 3) => ({ pos, s, e, t });

// ---------- 1) dựng ô từ đường kẻ ----------
{
    const full = { h: [R(100, 100, 400), R(200, 100, 400), R(300, 100, 400)], v: [R(100, 100, 300), R(250, 100, 300), R(400, 100, 300)] };
    let c = T.buildCells(full, 8);
    ok(c.length === 4 && c[0].x0 === 100 && c[0].x1 === 250 && c[0].y1 === 200, 'lưới 2×2: 4 ô, thứ tự đọc, đúng toạ độ');
    const mh = { h: full.h, v: [R(100, 100, 300), R(250, 200, 300), R(400, 100, 300)] };           // vạch dọc giữa hàng 1 thiếu -> ô gộp ngang
    c = T.buildCells(mh, 8);
    ok(c.length === 3 && c[0].x0 === 100 && c[0].x1 === 400 && c[0].y1 === 200, 'thiếu vạch dọc ở hàng trên: gộp thành 1 ô rộng (3 ô)');
    const mv = { h: [R(100, 100, 400), R(200, 100, 250), R(300, 100, 400)], v: full.v };           // vạch ngang giữa cột 2 thiếu -> ô gộp dọc
    c = T.buildCells(mv, 8);
    ok(c.length === 3 && c.some(x => x.x0 === 250 && x.y0 === 100 && x.y1 === 300), 'thiếu vạch ngang ở cột phải: gộp thành 1 ô cao');
    const split = { h: full.h, v: [R(100, 100, 300), R(250, 100, 196), R(250, 203, 300), R(400, 100, 300)] };   // vạch đứt nhỏ giữa 2 đoạn (scan kém)
    ok(T.buildCells(split, 8).length === 4, 'vạch dọc đứt quãng nhỏ (7px) vẫn coi là liền: giữ 4 ô');
    const jitter = { h: [R(100, 100, 400), R(103, 100, 400), R(200, 100, 400), R(300, 100, 400)], v: full.v };
    ok(T.buildCells(jitter, 8).length === 4, 'hai đường kẻ ngang song song cách 3px được gom làm một');
    ok(T.buildCells({ h: [], v: [] }, 8).length === 0 && T.buildCells({ h: [R(100, 0, 9)], v: [R(5, 0, 9)] }, 8).length === 0, 'không đủ đường kẻ: không có ô');
}
// ---------- 1b) vạch ngăn ô NGẮN ở hàng thấp: giữ khi thẳng hàng với đường kẻ dài; loại cạnh ô tích / nét chữ (lỗi thật trên ảnh bảng) ----------
{
    const W = 1500, H = 900, bin = new Uint8Array(W * H);
    const hl = (y, x0, x1) => { for (let d = 0; d < 3; d++) for (let x = x0; x <= x1; x++) bin[(y + d) * W + x] = 1; };
    const vl = (x, y0, y1) => { for (let d = 0; d < 3; d++) for (let y = y0; y <= y1; y++) bin[y * W + x + d] = 1; };
    [100, 130, 200, 230, 400].forEach(y => hl(y, 100, 1300));                       // hàng tiêu đề chỉ cao 30px (< ngưỡng độ dài thường 45px)
    vl(100, 100, 400); vl(1300, 100, 400);
    vl(500, 200, 400);                                                              // vạch dọc DÀI bên dưới (cách đoạn tiêu đề một khoảng trống, như trên ảnh thật)
    vl(500, 100, 130);                                                              // phần NGẮN của cùng đường ở hàng tiêu đề -> phải giữ
    vl(700, 100, 130);                                                              // vạch ngắn lơ lửng, không thẳng hàng với đường dài nào -> loại
    vl(300, 200, 230); vl(324, 200, 230);                                           // hai cạnh của một ô tích trong hàng cao 30px -> loại
    const r = T.detectRules(bin, W, H, 150);
    const vs = r.v.map(x => Math.round(x.pos));
    ok(r.v.some(x => Math.abs(x.pos - 501) <= 2 && x.e - x.s < 45), 'vạch ngăn ô ở hàng tiêu đề thấp (30px) được giữ vì thẳng hàng với đường kẻ dài bên dưới');
    ok(!vs.some(p => Math.abs(p - 701) <= 3), 'vạch ngắn không thẳng hàng với đường kẻ dài nào bị loại');
    ok(!vs.some(p => Math.abs(p - 301) <= 3 || Math.abs(p - 325) <= 3), 'hai cạnh của ô tích (chạm hai đường kẻ nhưng không thẳng hàng) bị loại');
    const cells = T.buildCells(r, 8);
    ok(cells.filter(c => c.y0 < 105 && c.y1 < 135).length === 2, 'hàng tiêu đề tách đúng thành 2 ô (thay vì gộp thành 1 ô rộng)');
}
// ---------- 2) ô cần đọc lại ----------
{
    const cells = [{ x0: 0, y0: 0, x1: 200, y1: 60 }, { x0: 200, y0: 0, x1: 400, y1: 60 }, { x0: 0, y0: 60, x1: 200, y1: 120 }, { x0: 200, y0: 60, x1: 210, y1: 70 }, { x0: 0, y0: 120, x1: 1000, y1: 900 }];
    const seg = (x, y, conf, low) => ({ text: 'abc', x0: x, x1: x + 50, y0: y, y1: y + 20, conf, low: low || [] });
    const segs = [seg(10, 10, 95), seg(210, 10, 40, ['abc']), seg(10, 130, 30)];
    const ink = c => c.x0 === 0 && c.y0 === 60;
    const w = T.weakCells(cells, segs, ink, 1000 * 1000);
    ok(w.length === 2 && w[0].reason === 'empty' && w[1].reason === 'low' && w[1].cell.x0 === 200, 'chọn ô trống có mực (mất hẳn chữ, ưu tiên trước) và ô đọc kém; ô đọc tốt không được chọn');
    ok(!w.some(x => x.cell.x1 - x.cell.x0 < 24) && !w.some(x => x.cell.x1 === 1000), 'bỏ ô quá nhỏ và ô quá lớn (> 25% trang)');
    ok(T.weakCells(cells, segs, null, 0).every(x => x.reason === 'low'), 'không có hàm đo mực: không đoán ô trống');
    ok(T.segScore([{ text: 'abcd', conf: 80 }, { text: 'xy' }]) === 80 * 4 + 50 * 2, 'điểm ô = Σ độ tin cậy × số ký tự (mặc định 50)');
}
// ---------- 3) phóng ảnh, dịch toạ độ, tổng hợp ----------
{
    const g = new Uint8Array([0, 100, 200, 255]), r = T.resizeGray(g, 2, 2, 3);
    ok(r.w === 6 && r.h === 6 && r.g.length === 36 && r.g[0] === 0 && r.g[35] === 255, 'phóng 3×: đúng kích thước, giữ nguyên các góc');
    const flat = T.resizeGray(new Uint8Array(20).fill(77), 5, 4, 2);
    ok(flat.g.every(v => v === 77), 'ảnh phẳng giữ nguyên giá trị sau khi phóng');
    ok(T.resizeGray(g, 2, 2, 1).g === g, 'k=1: trả về chính ảnh gốc');
    const sh = T.shiftSegs([{ x0: 30, x1: 60, y0: 15, y1: 30, base: 27, hmed: 12, text: 't' }], 100, 200, 3);
    ok(sh[0].x0 === 110 && sh[0].x1 === 120 && sh[0].y0 === 205 && sh[0].base === 209 && sh[0].hmed === 4, 'dịch toạ độ từ ảnh cắt phóng 3× về toạ độ trang');
    const t = T.totals([{ n: 2, conf: 90, nshaky: 0 }, { n: 3, conf: 50, nshaky: 2, numFix: 'x' }, { conf: 80 }]);
    ok(t.words === 6 && Math.abs(t.conf - (180 + 150 + 80) / 6) < 1e-9 && t.shaky === 2 && t.numSuspect === 1, 'tính lại tổng từ/độ tin cậy/nghi ngờ sau khi thay đoạn');
}
// ---------- 4) ô tích ----------
{
    const W = 400, H = 200, mk = () => new Uint8Array(W * H);
    const rect = (b, x, y, s, t = 2) => { for (let i = 0; i < s; i++) for (let d = 0; d < t; d++) { b[(y + d) * W + x + i] = 1; b[(y + s - 1 - d) * W + x + i] = 1; b[(y + i) * W + x + d] = 1; b[(y + i) * W + x + s - 1 - d] = 1; } };
    const ring = (b, cx, cy, r, t = 2) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = Math.hypot(x - cx, y - cy); if (d <= r && d > r - t) b[y * W + x] = 1; } };
    const b1 = mk(); rect(b1, 50, 50, 24); rect(b1, 150, 50, 24); rect(b1, 250, 50, 24);
    let f = T.findCheckboxes(b1, W, H, 200);
    ok(f.length === 3 && f.every(x => !x.checked) && f[0].x0 === 50 && f[0].x1 === 74, 'tìm đúng 3 ô tích rỗng, chưa tích');
    const b2 = mk(); rect(b2, 50, 50, 24); rect(b2, 150, 50, 24); rect(b2, 250, 50, 24);
    for (let i = 6; i < 18; i++) { b2[(56 + i) * W + 150 + i] = 1; b2[(56 + i) * W + 151 + i] = 1; b2[(56 + i) * W + 168 - i] = 1; b2[(56 + i) * W + 169 - i] = 1; }
    f = T.findCheckboxes(b2, W, H, 200);
    ok(f.length === 3 && f.filter(x => x.checked).length === 1 && f[1].checked, 'ô có dấu chéo bên trong được đánh dấu đã tích');
    const b3 = mk(); ring(b3, 60, 60, 12); ring(b3, 120, 60, 12); ring(b3, 180, 60, 12);
    ok(T.findCheckboxes(b3, W, H, 200).length === 0, 'chữ/vòng tròn rỗng (O, 0): góc không vuông => không phải ô tích');
    const b4 = mk(); for (let y = 50; y < 74; y++) for (let x = 50; x < 74; x++) b4[y * W + x] = 1;
    ok(T.findCheckboxes(b4, W, H, 200).length === 0, 'hình vuông đặc: không phải ô tích');
    const b5 = mk(); rect(b5, 50, 50, 24); rect(b5, 150, 50, 24); rect(b5, 250, 50, 24); for (let y = 52; y < 72; y++) { b5[y * W + 78] = 1; b5[y * W + 79] = 1; b5[y * W + 80] = 1; }   // nét chữ sát cạnh phải ô đầu
    f = T.findCheckboxes(b5, W, H, 200);
    ok(f.length === 2 && f[0].x0 === 150, 'ô dính liền nét chữ bên cạnh (kiểu chữ "Đ" trong từ) bị loại, các ô đứng riêng giữ lại');
    const b6 = mk(); rect(b6, 50, 50, 24); rect(b6, 150, 50, 24); rect(b6, 250, 50, 24); rect(b6, 330, 50, 14);
    ok(T.findCheckboxes(b6, W, H, 200).length === 3, 'ô lệch cỡ quá 35% so với trung vị bị loại khi đã có ≥ 3 ô');
    const b7 = mk(); rect(b7, 100, 50, 24); rect(b7, 100, 130, 8);
    ok(T.findCheckboxes(b7, W, H, 200).length === 1, 'vật nhỏ hơn cỡ tối thiểu không bị nhận');
    const b8 = mk(); rect(b8, 20, 20, 150, 3);
    ok(T.findCheckboxes(b8, W, H, 200).length === 0, 'khung lớn (cỡ ô bảng) không phải ô tích');
    // áp dụng vào kết quả OCR
    const seg = (t, x, y) => ({ text: t, x0: x, x1: x + 20, y0: y, y1: y + 20, base: y + 18, conf: 60, low: [], n: 1 });
    const ex = { segs: [seg('oO', 55, 55), seg('Đức', 100, 50), seg('Thanh', 400, 50), seg('O', 255, 55), seg('|', 154, 50)] };
    const n = T.applyCheckboxes(ex, [{ x0: 50, y0: 50, x1: 74, y1: 74, checked: false }, { x0: 150, y0: 50, x1: 174, y1: 74, checked: true }]);
    const texts = ex.segs.map(s => s.text);
    ok(n === 2 && !texts.includes('oO') && !texts.includes('|') && texts.includes('Đức') && texts.includes('Thanh') && texts.includes('O'), 'thay rác ("oO", "|") bằng ký hiệu; GIỮ từ thật ("Đức", "Thanh") và rác ngoài ô tích');
    ok(texts.includes('\u2610') && texts.includes('\u2611'), 'ô trống → ☐, ô đã tích → ☑');
}
// ---------- 5) số lẫn chữ ----------
{
    const S = T.suspectNumber;
    const cases = [['1.25O.000', '1.250.000'], ['07/12/2O26', '07/12/2026'], ['(1O0)', '(100)'], ['1O:30', '10:30'], ['1,5O0đ', '1,500đ'], ['5l2', '512'], ['2O03', '2003'], ['9S.5', '95.5']];
    cases.forEach(([a, b]) => ok(S(a) === b, 'gợi ý ' + a + ' → ' + b + ' (có ' + S(a) + ')'));
    ['2026', 'ID2026', '3D', 'COVID19', 'Pickleball', 'A1B2', '12l', 'O5', 'S1', 'x', '', '1.250.000', '90 bóng', 'abc123def'].forEach(a => ok(S(a) === null, 'không đề xuất cho "' + a + '" (từ/mã thật hoặc số đã đúng)'));
    ok(S(null) === null && S(undefined) === null, 'null/undefined an toàn');
    const w = (t, x, c, y = 10) => ({ text: t, confidence: c, bbox: { x0: x, x1: x + 80, y0: y, y1: y + 30 } });
    const ex = T.extractSegments({ data: { blocks: [{ paragraphs: [{ lines: [{ words: [w('Tổng', 10, 95), w('1.25O.000', 100, 90), w('đồng', 200, 95)] }, { words: [w('Số', 10, 95, 80), w('2026', 100, 95, 80)] }] }] }] } }, null);
    ok(ex.segs[0].numFix === 'Tổng 1.250.000 đồng' && ex.segs[0].low.includes('1.25O.000') && ex.numSuspect === 1 && !ex.segs[1].numFix, 'extractSegments: gợi ý sửa số nằm ở numFix, từ nghi ngờ được ghi nhận, KHÔNG tự đổi chữ');
    ok(ex.segs[0].text === 'Tổng 1.25O.000 đồng', 'chữ gốc OCR giữ nguyên (chỉ gợi ý, người dùng quyết định)');
}
// ---------- 6) màn hình rà soát: gợi ý số ----------
{
    const rctx = baseCtx(); load(rctx, LEG + '56-ocr-review.js');
    const M = rctx.PDFOcrReview._t;
    const mk = () => ({ name: 'x', pages: [{ index: 0, pxW: 100, pxH: 100, thumb: '', segs: [
        { text: 'Tổng 1.25O.000', x0: 1, y0: 1, x1: 50, y1: 9, conf: 90, low: ['1.25O.000'], numFix: 'Tổng 1.250.000' },
        { text: 'Ngày 07/12/2O26', x0: 1, y0: 20, x1: 50, y1: 29, conf: 90, low: [], numFix: 'Ngày 07/12/2026' },
        { text: 'Bình thường', x0: 1, y0: 40, x1: 50, y1: 49, conf: 95, low: [] }] }] });
    const m = M.buildModel(mk());
    ok(m.pages[0].items[0].shaky && m.pages[0].items[1].shaky && !m.pages[0].items[2].shaky, 'đoạn có gợi ý sửa số được coi là nghi ngờ');
    ok(M.summary(m).numSuspect === 2, 'đếm số đoạn có số nghi ngờ');
    m.pages[0].items[1].text = 'đã tự sửa tay';
    ok(M.applyNumFixes(m) === 1 && m.pages[0].items[0].text === 'Tổng 1.250.000' && m.pages[0].items[1].text === 'đã tự sửa tay', 'áp dụng mọi gợi ý: bỏ qua đoạn người dùng đã sửa tay');
    ok(M.summary(m).numSuspect === 1 && M.summary(m).edited === 2, 'sau khi áp dụng: còn 1 số nghi ngờ, 2 đoạn tính là đã sửa');
    const data = mk(), m2 = M.buildModel(data); M.applyNumFixes(m2); M.applyModel(m2);
    ok(data.pages[0].segs[0].text === 'Tổng 1.250.000' && data.pages[0].segs[0].edited === true, 'xác nhận: số đã sửa được ghi vào dữ liệu OCR');
}
done();
