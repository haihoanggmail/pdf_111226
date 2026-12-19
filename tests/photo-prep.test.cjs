// Xử lý ảnh chụp (53-photo-prep.js): tìm tờ giấy, nắn phẳng, khử bóng đổ, hướng chữ, xoay 90°. Dùng ảnh tổng hợp.
const { LEG, baseCtx, load, ok, done } = require('./helpers.cjs');
const ctx = baseCtx(); load(ctx, LEG + '53-photo-prep.js');
const P = ctx.PDFPhotoPrep, T = P._t;

const W = 1200, H = 900;
const mkGray = rgba => { const g = new Uint8Array(rgba.length / 4); for (let i = 0; i < g.length; i++) g[i] = rgba[i * 4]; return g; };
// ảnh chụp giả: giấy sáng hình tứ giác (230) trên nền tối (60), 30 dòng chữ nằm ngang TRÊN GIẤY (qua phối cảnh), ánh sáng có thể giảm dần
function photo(quad, light, paper = 230, bg = 60) {
    const rgba = new Uint8ClampedArray(W * H * 4);
    const Hin = T.solveHomography(quad, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let v = bg;
        if (T.pointInConvex(quad, x, y)) {
            const d = Hin[6] * x + Hin[7] * y + 1, u = (Hin[0] * x + Hin[1] * y + Hin[2]) / d, vv = (Hin[3] * x + Hin[4] * y + Hin[5]) / d;
            v = paper;
            const row = Math.floor(vv * 30), col = Math.floor(u * 60), fr = vv * 30 - row;
            if (row >= 2 && row < 28 && fr > 0.2 && fr < 0.7 && col % 3 !== 2 && u > 0.06 && u < 0.94) v = 40;
            if (light) v *= (1 - 0.35 * (x / W));
        }
        const o = (y * W + x) * 4; rgba[o] = rgba[o + 1] = rgba[o + 2] = v; rgba[o + 3] = 255;
    }
    return rgba;
}
// độ "thẳng hàng" của dòng chữ: phương sai hình chiếu theo hàng của điểm tối (càng lớn càng thẳng), chuẩn hóa theo số điểm tối
const rowSharpness = (g, w, h, inQuad) => { const rows = new Float64Array(h); let n = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y * w + x] < 100 && (!inQuad || T.pointInConvex(inQuad, x, y))) { rows[y]++; n++; } let s2 = 0; for (let y = 0; y < h; y++) s2 += rows[y] * rows[y]; return n ? s2 / (n * Math.sqrt(w)) : 0; };

const quad = [[220, 110], [1010, 160], [1090, 800], [120, 760]];
const img = photo(quad, false), gray = mkGray(img);

// 1) tìm 4 góc
{
    const q = T.paperQuad(gray, W, H);
    ok(!!q && !q.identity, 'tìm được tờ giấy trong ảnh chụp xiên');
    const err = q.corners.map((c, i) => Math.hypot(c[0] - quad[i][0], c[1] - quad[i][1]));
    ok(Math.max(...err) <= 22, 'sai số 4 góc ≤ 22px trên ảnh 1200px (lớn nhất ' + Math.max(...err).toFixed(1) + 'px)');
    ok(q.corners.every(c => c[0] >= 0 && c[0] <= W && c[1] >= 0 && c[1] <= H), 'các góc nằm trong ảnh');
    ok(q.corners[0][0] < q.corners[1][0] && q.corners[3][1] > q.corners[0][1], 'thứ tự góc: TL, TR, BR, BL');
}
// 2) nắn phẳng: dòng chữ thẳng hàng hơn rõ rệt, kích thước hợp lý
{
    const r = P.rectify(img, W, H);
    ok(!!r && r.w > 700 && r.h > 550 && r.w < 1100, 'rectify: ra ảnh chữ nhật cỡ hợp lý (' + (r && r.w) + '×' + (r && r.h) + ')');
    const before = rowSharpness(gray, W, H, quad), after = rowSharpness(mkGray(r.data), r.w, r.h);
    ok(after > before * 1.6, 'dòng chữ thẳng hàng hơn: độ nhọn hình chiếu ' + before.toFixed(1) + ' -> ' + after.toFixed(1));
    const edge = mkGray(r.data); let darkBorder = 0, tot = 0;
    for (let x = 0; x < r.w; x++) for (const y of [0, r.h - 1]) { tot++; if (edge[y * r.w + x] < 100) darkBorder++; }
    ok(darkBorder / tot < 0.1, 'viền ảnh sau nắn không còn nền tối (' + (100 * darkBorder / tot).toFixed(1) + '% tối)');
}
// 3) không chắc thì không làm gì
{
    ok(P.rectify(new Uint8ClampedArray(W * H * 4).fill(200), W, H) === null, 'ảnh đồng nhất (không có ranh giới): null');
    const full = photo([[0, 0], [W - 1, 0], [W - 1, H - 1], [0, H - 1]], false);
    ok(P.rectify(full, W, H) === null, 'tờ giấy phủ kín khung (đã cắt sát / bản scan): không nắn');
    const small = photo([[500, 400], [600, 400], [600, 480], [500, 480]], false);
    ok(P.rectify(small, W, H) === null, 'vật sáng quá nhỏ (< 20% khung): bỏ qua');
    // hình chữ L: hai vật sáng dính nhau -> 4 điểm cực trị sai -> phải loại
    const L = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) { const x = i % W, y = (i / W) | 0; const v = ((x > 100 && x < 1100 && y > 100 && y < 300) || (x > 100 && x < 400 && y > 100 && y < 800)) ? 230 : 60; L[i * 4] = L[i * 4 + 1] = L[i * 4 + 2] = v; L[i * 4 + 3] = 255; }
    ok(P.rectify(L, W, H) === null, 'vùng sáng hình chữ L: không nắn (tránh nắn sai)');
    ok(P.rectify(photo(quad, false, 60, 60), W, H) === null, 'giấy và nền cùng độ sáng: null');
}
// 4) ánh sáng không đều: chỉ sửa khi thật sự không đều
{
    const g = mkGray(photo([[0, 0], [W - 1, 0], [W - 1, H - 1], [0, H - 1]], true));
    const bgStd = a => { const v = []; for (let y = 5; y < H; y += 60) for (let x = 5; x < W; x += 60) { if (a[y * W + x] > 80) v.push(a[y * W + x]); } const m = v.reduce((s, x) => s + x, 0) / v.length; return Math.sqrt(v.reduce((s, x) => s + (x - m) * (x - m), 0) / v.length) / m; };
    const before = bgStd(g);
    const changed = P.flattenIllumination(g, W, H);
    const after = bgStd(g);
    ok(changed && before > 0.08 && after < before * 0.4, 'khử bóng đổ: độ lệch nền ' + before.toFixed(3) + ' -> ' + after.toFixed(3));
    let ink = 0, inkBg = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = g[y * W + x]; if (v < 120) ink++; else inkBg++; }
    ok(ink > 20000 && ink / (ink + inkBg) < 0.5, 'chữ vẫn còn tối sau khi khử bóng (' + ink + ' điểm tối), không bị xóa theo nền');
    const flat = mkGray(photo([[0, 0], [W - 1, 0], [W - 1, H - 1], [0, H - 1]], false)), copy = flat.slice();
    ok(P.flattenIllumination(flat, W, H) === false && flat.every((v, i) => v === copy[i]), 'ảnh đã đều sáng (bản scan): không đụng vào, ảnh giữ nguyên từng điểm');
    const dark = new Uint8Array(W * H).fill(20); ok(P.flattenIllumination(dark, W, H) === false, 'ảnh quá tối: không xử lý');
}
// 5) hướng chữ và xoay 90°
{
    const ax = T.paperQuad && P.textAxis;
    const mk = vertical => { const b = new Uint8Array(W * H); for (let k = 0; k < 25; k++) for (let t = 100; t < 1000; t += 20) for (let a = 0; a < 8; a++) for (let c = 0; c < 14; c++) { const x = vertical ? 80 + k * 40 + a : t + c, y = vertical ? t + c : 60 + k * 30 + a; if (x < W && y < H) b[y * W + x] = 1; } return b; };
    ok(P.textAxis(mk(false), W, H).axis === 'h' && P.textAxis(mk(true), W, H).axis === 'v', 'nhận ra dòng chữ nằm ngang / dọc');
    const g = new Uint8Array(6); [1, 2, 3, 4, 5, 6].forEach((v, i) => g[i] = v);     // 3 cột × 2 hàng: [1 2 3 / 4 5 6]
    const r1 = P.rotate90(g, 3, 2, 1);                                               // 90° CW -> 2 cột × 3 hàng: [4 1 / 5 2 / 6 3]
    ok(r1.w === 2 && r1.h === 3 && Array.from(r1.g).join() === '4,1,5,2,6,3', 'xoay 90° theo chiều kim đồng hồ đúng');
    const r3 = P.rotate90(g, 3, 2, 3);                                               // 270° CW -> [3 6 / 2 5 / 1 4]
    ok(r3.w === 2 && r3.h === 3 && Array.from(r3.g).join() === '3,6,2,5,1,4', 'xoay 270° đúng');
    const r2 = P.rotate90(g, 3, 2, 2);
    ok(r2.w === 3 && Array.from(r2.g).join() === '6,5,4,3,2,1', 'xoay 180° đúng');
    const back = P.rotate90(P.rotate90(g, 3, 2, 1).g, 2, 3, 3);
    ok(Array.from(back.g).join() === Array.from(g).join() && P.rotate90(g, 3, 2, 4).g === g, '90° rồi 270° trả về ảnh gốc; 360° không đổi');
}
// 6) phép biến đổi phối cảnh
{
    const dst = [[0, 0], [99, 0], [99, 49], [0, 49]], src = [[10, 20], [210, 30], [190, 130], [5, 110]];
    const h = T.solveHomography(dst, src);
    const apply = (x, y) => { const d = h[6] * x + h[7] * y + 1; return [(h[0] * x + h[1] * y + h[2]) / d, (h[3] * x + h[4] * y + h[5]) / d]; };
    ok(dst.every((p, i) => Math.hypot(apply(p[0], p[1])[0] - src[i][0], apply(p[0], p[1])[1] - src[i][1]) < 1e-6), 'ma trận phối cảnh ánh xạ chính xác 4 góc');
    ok(T.solveHomography([[0, 0], [1, 1], [2, 2], [3, 3]], src) === null, '4 điểm thẳng hàng (suy biến): trả null, không ném lỗi');
    const g = new Uint8Array(40 * 30); g.forEach((_, i) => g[i] = (i * 7) % 251);
    const same = T.warp(g, 40, 30, 1, [[0, 0], [39, 0], [39, 29], [0, 29]], 40, 30);
    ok(same.every((v, i) => Math.abs(v - g[i]) <= 1), 'nắn với tứ giác = khung ảnh cho ra chính ảnh gốc');
}
// 7) hiệu năng ảnh 12MP (giới hạn 4200px): không được treo
{
    const w = 4000, h = 3000, big = new Uint8ClampedArray(w * h * 4).fill(60);
    for (let y = 300; y < 2700; y++) for (let x = 400 + (y >> 4); x < 3600 - (y >> 5); x++) { const o = (y * w + x) * 4; big[o] = big[o + 1] = big[o + 2] = 230; big[o + 3] = 255; }
    const t0 = Date.now(), r = P.rectify(big, w, h);
    ok(!!r && Date.now() - t0 < 6000, 'ảnh 12MP: tìm + nắn phẳng trong ' + (Date.now() - t0) + ' ms (< 6000)');
}
done();
