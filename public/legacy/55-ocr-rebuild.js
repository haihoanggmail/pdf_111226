// ===================== OCR dựng lại trang scan -> PDF chữ thật (dùng cho PDF → Word / Excel) =====================
// Vấn đề cũ: trang scan chỉ có ảnh nên pdf2docx / PyMuPDF chỉ xuất ra hình. Module này:
//   1) vẽ trang ra ảnh, làm thẳng trang nghiêng, tìm đường kẻ bảng (ngang/dọc) rồi xóa chúng khỏi ảnh trước khi OCR;
//   2) nhận dạng chữ bằng Tesseract (PSM 3, tự thử lại PSM 11 khi đọc kém — cùng quy tắc với tab OCR);
//   3) tách dòng chữ theo đường kẻ dọc / khoảng trống lớn để mỗi ô bảng là một đoạn chữ riêng;
//   4) dựng lại trang bằng chữ THẬT (font Unicode nhúng) + đường kẻ vector đúng vị trí, thay cho trang ảnh.
// File PDF dựng lại được đưa vào bộ chuyển Word/Excel như một PDF số hóa bình thường, nên bảng/đoạn văn/font
// đều đi qua đúng đường xử lý sẵn có. Các hàm xử lý thuần (không cần trình duyệt) nằm trong PDFOcrRebuild._t để kiểm thử.
(function (global) {
    'use strict';

    // ---------- Hằng số ----------
    const MIN_CONF = 10;                 // chỉ bỏ từ gần như chắc chắn là rác; từ đọc kém hơn vẫn GIỮ (bỏ im lặng sẽ làm mất chữ/số)
    const SHAKY_CONF = 60;               // dưới mức này thì tính là "đọc kém" và báo cho người dùng đối chiếu
    const GAP_FACTOR = 2.2;              // khoảng trống > 2,2 lần chiều cao chữ => ngắt thành đoạn riêng (cột khác)
    const RETRY_BELOW = 150, PSM_AUTO = '3', PSM_SPARSE = '11';   // cùng quy tắc với tab OCR (50-d.js)
    const MAX_SKEW = 6, MIN_SKEW = 0.3;  // chỉ làm thẳng khi lệch trong khoảng 0,3°–6°
    const MAX_PIXELS = 30e6;             // trần số điểm ảnh của một trang khi vẽ (≈ A4 ở 600 dpi)

    // ---------- Ảnh: xám, nhị phân hóa cục bộ ----------
    function toGray(rgba, w, h) {
        const g = new Uint8Array(w * h);
        for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (rgba[i] * 299 + rgba[i + 1] * 587 + rgba[i + 2] * 114) / 1000 | 0;
        return g;
    }

    // Điểm "đen" = tối hơn trung bình cục bộ 15% và đủ tối tuyệt đối. Dùng ảnh tích phân nên nhanh và chịu được nền không đều.
    function binarize(gray, w, h) {
        const r = Math.max(8, Math.round(Math.min(w, h) / 40));
        const W = w + 1;
        const ii = (w * h * 255 < 4.2e9) ? new Uint32Array(W * (h + 1)) : new Float64Array(W * (h + 1));
        for (let y = 0; y < h; y++) {
            let row = 0;
            for (let x = 0; x < w; x++) {
                row += gray[y * w + x];
                ii[(y + 1) * W + x + 1] = ii[y * W + x + 1] + row;
            }
        }
        const bin = new Uint8Array(w * h);
        for (let y = 0; y < h; y++) {
            const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
            for (let x = 0; x < w; x++) {
                const g = gray[y * w + x];
                if (g >= 170) continue;
                const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
                const area = (x1 - x0) * (y1 - y0);
                const sum = ii[y1 * W + x1] - ii[y0 * W + x1] - ii[y1 * W + x0] + ii[y0 * W + x0];
                if (g * area < sum * 0.85) bin[y * w + x] = 1;
            }
        }
        return bin;
    }

    // Kéo giãn tương phản khi ảnh thật sự thiếu tương phản (giống ocrPreprocess của tab OCR); sửa trực tiếp trên ảnh xám
    function stretchGray(g) {
        const hist = new Uint32Array(256), n = g.length;
        for (let i = 0; i < n; i++) hist[g[i]]++;
        let acc = 0, lo = 0, hi = 255;
        for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= n * 0.01) { lo = v; break; } }
        acc = 0;
        for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= n * 0.01) { hi = v; break; } }
        if (!(hi - lo > 40 && (hi - lo < 200 || lo > 20 || hi < 235))) return false;
        const k = 255 / (hi - lo);
        for (let i = 0; i < n; i++) { let v = (g[i] - lo) * k; g[i] = v < 0 ? 0 : (v > 255 ? 255 : v); }
        return true;
    }
    function grayToRGBA(g) {
        const o = new Uint8ClampedArray(g.length * 4);
        for (let i = 0, j = 0; i < g.length; i++, j += 4) { o[j] = o[j + 1] = o[j + 2] = g[i]; o[j + 3] = 255; }
        return o;
    }

    // ---------- Độ nghiêng ----------
    // Tìm góc a (độ) sao cho hình chiếu theo hàng của các điểm đen sau khi "kéo xiên" y' = y + x·tan(a) là nhọn nhất.
    // a > 0: dòng chữ dốc lên về bên phải (cần xoay theo chiều kim đồng hồ a độ để thẳng lại) — xem rotateRGBA.
    function estimateSkew(bin, w, h) {
        const f = Math.max(1, Math.round(Math.max(w, h) / 1000));
        const xs = [], ys = [];
        for (let by = 0; by < h; by += f) {
            const row = by * w;
            for (let bx = 0; bx < w; bx += f) if (bin[row + bx]) { xs.push(bx / f); ys.push(by / f); }
        }
        const n = xs.length, W = Math.ceil(w / f), H = Math.ceil(h / f);
        if (n < 400) return { angle: 0, gain: 1, n: n };
        const score = a => {
            const t = Math.tan(a * Math.PI / 180), off = Math.ceil(Math.abs(t) * W) + 1;
            const hist = new Uint32Array(H + 2 * off + 2);
            for (let i = 0; i < n; i++) hist[Math.round(ys[i] + xs[i] * t) + off]++;
            let s = 0;
            for (let i = 0; i < hist.length; i++) s += hist[i] * hist[i];
            return s;
        };
        const s0 = score(0);
        let best = 0, bs = s0;
        for (let a = -MAX_SKEW; a <= MAX_SKEW + 1e-9; a += 0.5) { const s = score(a); if (s > bs) { bs = s; best = a; } }
        const c = best;
        for (let a = c - 0.5; a <= c + 0.5 + 1e-9; a += 0.1) { const s = score(a); if (s > bs) { bs = s; best = a; } }
        return { angle: Math.round(best * 100) / 100, gain: s0 ? bs / s0 : 1, n: n };
    }

    // Xoay ảnh xám a độ (cùng quy ước với estimateSkew: theo chiều kim đồng hồ khi nhìn màn hình), nền trắng, nội suy song tuyến
    function rotateGray(src, w, h, deg) {
        const out = new Uint8Array(src.length);
        out.fill(255);
        const a = deg * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a);
        const cx = (w - 1) / 2, cy = (h - 1) / 2;
        for (let y = 0; y < h; y++) {
            const dy = y - cy;
            for (let x = 0; x < w; x++) {
                const dx = x - cx;
                const sx = dx * cs + dy * sn + cx, sy = -dx * sn + dy * cs + cy;
                if (sx < 0 || sy < 0 || sx > w - 1 || sy > h - 1) continue;
                const x0 = sx | 0, y0 = sy | 0, x1 = x0 + 1 < w ? x0 + 1 : x0, y1 = y0 + 1 < h ? y0 + 1 : y0;
                const fx = sx - x0, fy = sy - y0;
                const top = src[y0 * w + x0] * (1 - fx) + src[y0 * w + x1] * fx;
                const bot = src[y1 * w + x0] * (1 - fx) + src[y1 * w + x1] * fx;
                out[y * w + x] = top * (1 - fy) + bot * fy;
            }
        }
        return out;
    }

    // ---------- Đường kẻ bảng ----------
    // Tìm các đoạn điểm đen liên tục (cho phép đứt quãng nhỏ <= gap) dài >= minLen theo hàng (vertical=false) hoặc cột (vertical=true)
    function findRuns(bin, w, h, vertical, minLen, gap) {
        const out = [];
        const outer = vertical ? w : h, inner = vertical ? h : w;
        for (let o = 0; o < outer; o++) {
            let start = -1, last = -1;
            for (let i = 0; i < inner; i++) {
                const v = vertical ? bin[i * w + o] : bin[o * w + i];
                if (v) { if (start < 0) start = i; last = i; }
                else if (start >= 0 && i - last > gap) {
                    if (last - start + 1 >= minLen) out.push([o, start, last]);
                    start = -1;
                }
            }
            if (start >= 0 && last - start + 1 >= minLen) out.push([o, start, last]);
        }
        return out;
    }

    // Gộp các hàng/cột liền kề thành một nét; bỏ nét quá dày (mảng đen đặc, không phải đường kẻ)
    function mergeRuns(runs, maxThick) {
        const done = [];
        let open = [];
        for (const [o, s, e] of runs) {
            if (open.length) {
                const keep = [];
                for (const g of open) (g.last >= o - 1 ? keep : done).push(g);
                open = keep;
            }
            let hit = null;
            for (const g of open) {
                const ov = Math.min(e, g.e) - Math.max(s, g.s) + 1;
                if (ov >= 0.5 * Math.min(e - s + 1, g.e - g.s + 1)) { hit = g; break; }
            }
            if (hit) { hit.s = Math.min(hit.s, s); hit.e = Math.max(hit.e, e); hit.last = o; }
            else open.push({ first: o, last: o, s: s, e: e });
        }
        open.forEach(g => done.push(g));
        const all = done.filter(g => g.last - g.first + 1 <= maxThick)
            .map(g => ({ pos: (g.first + g.last) / 2, t: g.last - g.first + 1, s: g.s, e: g.e }));
        // Scan còn lệch rất nhẹ để lại các "bóng" 1–2 điểm ảnh dài vài trăm điểm bên cạnh đường kẻ thật:
        // bỏ đoạn nào nằm gọn (>= 80% chiều dài) cạnh một đường dài hơn trong phạm vi vài điểm ảnh
        const tol = Math.max(3, Math.round(maxThick / 2));
        return all.filter(a => !all.some(b => b !== a && (b.e - b.s) > (a.e - a.s) && Math.abs(b.pos - a.pos) <= tol + b.t / 2 &&
            Math.min(a.e, b.e) - Math.max(a.s, b.s) >= 0.8 * (a.e - a.s)));
    }

    // Giữ đoạn dài >= 12% cạnh trang, hoặc đoạn mà cả hai đầu đều chạm một vạch vuông góc (cho phép lệch tol điểm ảnh)
    function pruneRules(list, cross, span, short) {
        const tol = Math.max(10, Math.round(short * 0.015));
        const anchored = (r, at) => cross.some(c => Math.abs(c.pos - at) <= tol && r.pos >= c.s - tol && r.pos <= c.e + tol);
        return list.filter(r => (r.e - r.s) >= 0.12 * span || (anchored(r, r.s) && anchored(r, r.e)));
    }

    // Trả về { h: [{pos: y, s: x0, e: x1, t}], v: [{pos: x, s: y0, e: y1, t}] } theo điểm ảnh. dpi dùng để chỉnh ngưỡng.
    function detectRules(bin, w, h, dpi) {
        const short = Math.min(w, h);
        const minLen = Math.max(40, Math.round(short * 0.05));
        const gap = Math.max(2, Math.round((dpi || 200) / 80));
        const maxThick = Math.max(8, Math.round(short * 0.006));
        // Tìm cả các vạch NGẮN (ô cao/hẹp, ví dụ hàng tiêu đề chỉ vài chục điểm ảnh): chỉ giữ khi cả hai đầu chạm đường kẻ DÀI vuông góc,
        // nên vệt chữ đậm hay nét chữ dài không bị nhầm. (Nếu không, các ô thấp bị gộp thành một ô rộng.)
        const minLo = Math.max(20, Math.round(short * 0.02));
        const hsAll = mergeRuns(findRuns(bin, w, h, false, minLo, gap), maxThick), vsAll = mergeRuns(findRuns(bin, w, h, true, minLo, gap), maxThick);
        const hsLong = hsAll.filter(r => r.e - r.s + 1 >= minLen), vsLong = vsAll.filter(r => r.e - r.s + 1 >= minLen);
        const tolA = Math.max(10, Math.round(short * 0.015));
        const anchoredBoth = (r, cross) => { const at = p => cross.some(c => Math.abs(c.pos - p) <= tolA && r.pos >= c.s - tolA && r.pos <= c.e + tolA); return at(r.s) && at(r.e); };
        // vạch ngăn ô thật còn phải THẲNG HÀNG với một đường kẻ dài cùng chiều của bảng (cùng x / cùng y); cạnh ô tích hay nét chữ cao thì không
        const tolC = Math.max(6, Math.round(short * 0.006));
        const collinear = (r, long) => long.some(l => l !== r && Math.abs(l.pos - r.pos) <= tolC);
        const hs = hsAll.filter(r => hsLong.indexOf(r) >= 0 || (anchoredBoth(r, vsLong) && collinear(r, hsLong)));
        const vs = vsAll.filter(r => vsLong.indexOf(r) >= 0 || (anchoredBoth(r, hsLong) && collinear(r, vsLong)));
        // Chữ in đậm cỡ nhỏ dễ dính thành vệt đen ngang ~40px (ví dụ "Backdrop") và bị nhận nhầm là đường kẻ — còn bị xóa mất khỏi
        // ảnh OCR. Đường kẻ bảng thật thì hoặc dài, hoặc nối vào vạch vuông góc ở cả hai đầu: chỉ giữ những đoạn đó.
        const hs0 = pruneRules(hs, vs, w, short), vs0 = pruneRules(vs, hs, h, short);
        // bỏ khung viền sát mép trang (viền scan / khung giấy chứng nhận): nếu giữ sẽ thành "bảng 1 ô" bao cả trang
        const edgeH = h * 0.03, edgeW = w * 0.03;
        const H = hs0.filter(r => !((r.pos < edgeH || r.pos > h - edgeH) && r.e - r.s >= 0.85 * w));
        const V = vs0.filter(r => !((r.pos < edgeW || r.pos > w - edgeW) && r.e - r.s >= 0.85 * h));
        return { h: H, v: V };
    }

    // Xóa nét đường kẻ khỏi ảnh xám (chỉ những điểm đang là "đen") để Tesseract không đọc đường kẻ thành chữ
    function eraseRules(gray, bin, w, h, rules) {
        const paint = (x, y) => { const i = y * w + x; if (bin[i]) gray[i] = 255; };
        rules.h.forEach(r => {
            const y0 = Math.max(0, Math.floor(r.pos - r.t / 2) - 1), y1 = Math.min(h - 1, Math.ceil(r.pos + r.t / 2) + 1);
            for (let y = y0; y <= y1; y++) for (let x = r.s; x <= r.e; x++) paint(x, y);
        });
        rules.v.forEach(r => {
            const x0 = Math.max(0, Math.floor(r.pos - r.t / 2) - 1), x1 = Math.min(w - 1, Math.ceil(r.pos + r.t / 2) + 1);
            for (let x = x0; x <= x1; x++) for (let y = r.s; y <= r.e; y++) paint(x, y);
        });
    }


    // ---------- Ô bảng, ô tích, số nghi ngờ (hàm thuần) ----------
    // Gom các vị trí đường kẻ gần nhau (dung sai tol) thành một vị trí (trung bình)
    function clusterPos(list, tol) {
        const v = list.map(r => r.pos).sort((a, b) => a - b), out = [];
        v.forEach(p => { const g = out[out.length - 1]; if (g && p - g.max <= tol) { g.sum += p; g.n++; g.max = p; } else out.push({ sum: p, n: 1, max: p }); });
        return out.map(g => g.sum / g.n);
    }
    // Các đoạn kẻ cùng một vị trí (cho phép đứt nhỏ <= tol) hợp lại thành khoảng liên tục
    function coverage(list, pos, tol) {
        const iv = list.filter(r => Math.abs(r.pos - pos) <= tol).map(r => [r.s, r.e]).sort((a, b) => a[0] - b[0]), out = [];
        iv.forEach(x => { const l = out[out.length - 1]; if (l && x[0] <= l[1] + tol) l[1] = Math.max(l[1], x[1]); else out.push(x.slice()); });
        return out;
    }
    // Dựng ô bảng thật từ các đường kẻ: lưới theo vị trí đường kẻ, rồi gộp các ô lưới KHÔNG có vạch ngăn (ô gộp dòng/cột).
    // Trả về [{x0,y0,x1,y1}] theo thứ tự đọc.
    function buildCells(rules, tol) {
        tol = tol || 8;
        const xs = clusterPos(rules.v, tol), ys = clusterPos(rules.h, tol);
        const n = xs.length - 1, m = ys.length - 1;
        if (n < 1 || m < 1) return [];
        const vcov = xs.map(x => coverage(rules.v, x, tol)), hcov = ys.map(y => coverage(rules.h, y, tol));
        const has = (cov, a, b) => cov.some(iv => iv[0] <= a + tol && iv[1] >= b - tol);
        const parent = Array.from({ length: n * m }, (_, i) => i);
        const find = i => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
        const union = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[b] = a; };
        for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
            if (i + 1 < n && !has(vcov[i + 1], ys[j], ys[j + 1])) union(j * n + i, j * n + i + 1);
            if (j + 1 < m && !has(hcov[j + 1], xs[i], xs[i + 1])) union(j * n + i, (j + 1) * n + i);
        }
        const groups = new Map();
        for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
            const r = find(j * n + i), g = groups.get(r) || { i0: i, i1: i, j0: j, j1: j };
            g.i0 = Math.min(g.i0, i); g.i1 = Math.max(g.i1, i); g.j0 = Math.min(g.j0, j); g.j1 = Math.max(g.j1, j);
            groups.set(r, g);
        }
        return Array.from(groups.values()).map(g => ({ x0: xs[g.i0], y0: ys[g.j0], x1: xs[g.i1 + 1], y1: ys[g.j1 + 1] })).sort((a, b) => (a.y0 - b.y0) || (a.x0 - b.x0));
    }
    const segCenter = sg => [(sg.x0 + sg.x1) / 2, (sg.y0 + sg.y1) / 2];
    const inCell = (sg, c) => { const p = segCenter(sg); return p[0] > c.x0 && p[0] < c.x1 && p[1] > c.y0 && p[1] < c.y1; };
    // Điểm chất lượng của một nhóm đoạn: tổng (độ tin cậy × số ký tự) — dài và chắc thì cao
    const segScore = segs => segs.reduce((n, sg) => n + (sg.conf == null ? 50 : sg.conf) * Array.from(sg.text || '').length, 0);
    // Ô cần đọc lại: có đoạn nghi ngờ / độ tin cậy < 70, hoặc ô trống nhưng có mực (inkFn). Bỏ ô quá nhỏ/quá lớn.
    function weakCells(cells, segs, inkFn, pageArea) {
        const out = [];
        cells.forEach(c => {
            const w = c.x1 - c.x0, h = c.y1 - c.y0;
            if (w < 24 || h < 14 || (pageArea && w * h > 0.25 * pageArea)) return;
            const inside = segs.filter(sg => inCell(sg, c));
            const low = inside.some(sg => (sg.low && sg.low.length) || (sg.conf != null && sg.conf < 70));
            const empty = !inside.length && inkFn && inkFn(c);
            if (low || empty) out.push({ cell: c, reason: low ? 'low' : 'empty', old: inside, worst: inside.length ? Math.min(...inside.map(sg => sg.conf == null ? 50 : sg.conf)) : -1 });
        });
        return out.sort((a, b) => a.worst - b.worst);                 // ô tệ nhất đọc trước (khi bị giới hạn thời gian/số ô)
    }
    // Phóng to ảnh xám theo số nguyên k (nội suy song tuyến)
    function resizeGray(g, w, h, k) {
        if (k <= 1) return { g: g, w: w, h: h };
        const ow = w * k, oh = h * k, out = new Uint8Array(ow * oh);
        for (let y = 0; y < oh; y++) {
            const sy = Math.min(h - 1, (y + 0.5) / k - 0.5), y0 = Math.max(0, sy | 0), y1 = Math.min(h - 1, y0 + 1), fy = Math.max(0, sy - y0);
            for (let x = 0; x < ow; x++) {
                const sx = Math.min(w - 1, (x + 0.5) / k - 0.5), x0 = Math.max(0, sx | 0), x1 = Math.min(w - 1, x0 + 1), fx = Math.max(0, sx - x0);
                out[y * ow + x] = (g[y0 * w + x0] * (1 - fx) + g[y0 * w + x1] * fx) * (1 - fy) + (g[y1 * w + x0] * (1 - fx) + g[y1 * w + x1] * fx) * fy;
            }
        }
        return { g: out, w: ow, h: oh };
    }
    // Dịch các đoạn từ toạ độ ảnh cắt (đã phóng k lần) về toạ độ trang
    function shiftSegs(segs, ox, oy, k) {
        return segs.map(sg => Object.assign({}, sg, { x0: ox + sg.x0 / k, x1: ox + sg.x1 / k, y0: oy + sg.y0 / k, y1: oy + sg.y1 / k, base: oy + sg.base / k, hmed: sg.hmed / k }));
    }
    // Tính lại tổng từ các đoạn (sau khi thay đoạn ở ô đọc lại)
    function totals(segs) {
        let words = 0, cs = 0, shaky = 0, sus = 0;
        segs.forEach(sg => { const n = sg.n || 1; words += n; cs += (sg.conf == null ? 50 : sg.conf) * n; shaky += sg.nshaky || 0; sus += sg.numFix ? 1 : 0; });
        return { words: words, conf: words ? cs / words : 0, shaky: shaky, numSuspect: sus };
    }

    // Tìm ô tích ☐: thành phần liên thông nhỏ, gần vuông, rỗng ở giữa (viền mảnh). Trả về [{x0,y0,x1,y1,checked}]
    function findCheckboxes(bin, w, h, dpi) {
        const minS = Math.max(8, Math.round((dpi || 200) * 0.045)), maxS = Math.round((dpi || 200) * 0.3);
        const seen = new Uint8Array(w * h), stack = new Int32Array(Math.min(w * h, 4 * maxS * maxS + 16)), out = [];
        for (let s = 0; s < w * h; s++) {
            if (!bin[s] || seen[s]) continue;
            let sp = 0, cnt = 0, x0 = w, x1 = 0, y0 = h, y1 = 0, big = false;
            stack[sp++] = s; seen[s] = 1;
            while (sp) {
                const i = stack[--sp], x = i % w, y = (i / w) | 0;
                cnt++;
                if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
                if (x1 - x0 > maxS || y1 - y0 > maxS) big = true;                  // quá lớn: không phải ô tích, vẫn duyệt hết để đánh dấu đã thăm
                const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
                for (let k = 0; k < 4; k++) { const j = nb[k]; if (j >= 0 && bin[j] && !seen[j]) { seen[j] = 1; if (sp < stack.length) stack[sp++] = j; } }
            }
            if (big) continue;
            const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
            if (bw < minS || bh < minS || Math.abs(bw - bh) > 0.2 * Math.max(bw, bh)) continue;
            const fill = cnt / (bw * bh);
            if (fill < 0.12 || fill > 0.75) continue;
            // ruột: vùng giữa (50%) phải gần như rỗng với ô trống; có nét chéo/dấu tích bên trong thì coi là ô đã tích
            const mx0 = x0 + Math.round(bw * 0.25), mx1 = x1 - Math.round(bw * 0.25), my0 = y0 + Math.round(bh * 0.25), my1 = y1 - Math.round(bh * 0.25);
            let inner = 0, area = 0;
            for (let y = my0; y <= my1; y++) for (let x = mx0; x <= mx1; x++) { area++; if (bin[y * w + x]) inner++; }
            const d = area ? inner / area : 0;
            if (d > 0.5) continue;                                                     // đặc: không phải ô tích
            // phân biệt với chữ O / D / 0: ô tích có (gần) 4 GÓC VUÔNG sắc và 4 cạnh liền nét; chữ tròn thì góc trống
            const px = (x, y) => (x >= 0 && y >= 0 && x < w && y < h && bin[y * w + x]) ? 1 : 0;
            let corners = 0;
            [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]].forEach(c => { let k = 0; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) k += px(c[0] + a * c[2], c[1] + b * c[3]); if (k >= 4) corners++; });
            if (corners < 3) continue;                                                // cho phép 1 góc khuyết do bước che đường kẻ
            const side = (ax, ay, bx, by, n) => { let k = 0; for (let t = 0; t < n; t++) { const x = Math.round(ax + (bx - ax) * t / (n - 1)), y = Math.round(ay + (by - ay) * t / (n - 1)); if (px(x, y) || px(x + (ax === bx ? (ax === x0 ? 1 : -1) : 0), y + (ay === by ? (ay === y0 ? 1 : -1) : 0))) k++; } return k / n; };
            const n = Math.max(6, Math.min(bw, bh));
            if (Math.min(side(x0, y0, x1, y0, n), side(x0, y1, x1, y1, n), side(x0, y0, x0, y1, n), side(x1, y0, x1, y1, n)) < 0.8) continue;
            // ô tích đứng RIÊNG trong ô: hai bên không có nét chữ sát cạnh (chữ cái như "Đ" nằm giữa các chữ khác bị loại ở đây)
            const gap = Math.max(4, Math.round(0.5 * Math.max(bw, bh)));
            const sideInk = (xa, xb) => { let k = 0, a2 = 0; for (let y = y0; y <= y1; y++) for (let x = Math.max(0, xa); x < Math.min(w, xb); x++) { a2++; if (bin[y * w + x]) k++; } return a2 ? k / a2 : 0; };
            if (sideInk(x1 + 3, x1 + 3 + gap) > 0.02 || sideInk(x0 - 2 - gap, x0 - 2) > 0.02) continue;
            out.push({ x0: x0, y0: y0, x1: x1 + 1, y1: y1 + 1, checked: d > 0.08 });
        }
        // các ô tích trong cùng một tài liệu có cùng cỡ: khi đã có >= 3 ứng viên, bỏ những cái lệch quá 35% so với cỡ trung vị
        if (out.length >= 3) {
            const sz = out.map(b => (b.x1 - b.x0 + b.y1 - b.y0) / 2).sort((p, q) => p - q), med = sz[sz.length >> 1];
            return out.filter(b => Math.abs((b.x1 - b.x0 + b.y1 - b.y0) / 2 - med) <= 0.35 * med);
        }
        return out;
    }

    // Số bị lẫn chữ dễ nhầm (O→0, l→1, S→5...): chỉ đề xuất khi token bắt đầu VÀ kết thúc bằng chữ số, chỉ chứa chữ số/dấu phân cách/chữ dễ nhầm
    const CONFUSABLE = { O: '0', o: '0', Q: '0', D: '0', I: '1', l: '1', '|': '1', S: '5', s: '5', B: '8', Z: '2', z: '2', g: '9' };
    function suspectNumber(tok) {
        const core = String(tok || '').replace(/^[(\[+\-]+/, '').replace(/[)\].,;:%đ₫]+$/, '');
        if (!/^\d[\s\S]*\d$/.test(core)) return null;
        const letters = core.match(/[A-Za-z|]/g) || [];
        if (!letters.length || letters.some(ch => !(ch in CONFUSABLE))) return null;
        if (/[^\dA-Za-z|.,\/\-:]/.test(core)) return null;
        const digits = (core.match(/\d/g) || []).length;
        if (digits < 2 || digits < letters.length * 2) return null;                  // chữ chiếm quá nhiều: nhiều khả năng là mã/từ thật
        return tok.replace(core, core.replace(/[A-Za-z|]/g, ch => CONFUSABLE[ch]));
    }


    // ---------- Màu chữ, chữ đậm, căn cột, kiểm tra tổng (hàm thuần) ----------
    // Từ toạ độ trong ảnh đã xử lý (sau xoay 90° và làm thẳng góc nhỏ) về toạ độ ảnh gốc vừa vẽ — để lấy MÀU thật từ ảnh gốc
    function makeToSource(W0, H0, rot, skew) {
        const sw = rot % 180 ? H0 : W0, sh = rot % 180 ? W0 : H0;
        const a = (skew || 0) * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), cx = (sw - 1) / 2, cy = (sh - 1) / 2;
        return (x, y) => {
            const dx = x - cx, dy = y - cy;
            const px = skew ? dx * cs + dy * sn + cx : x, py = skew ? -dx * sn + dy * cs + cy : y;
            if (rot === 90) return [py, H0 - 1 - px];
            if (rot === 270) return [W0 - 1 - py, px];
            if (rot === 180) return [W0 - 1 - px, H0 - 1 - py];
            return [px, py];
        };
    }
    // Màu mực của một đoạn: trung bình các điểm mực ĐẬM NHẤT trong khung, lấy từ ảnh màu gốc. Chỉ trả màu khi bão hòa >= 0,6 (không biến chữ đen thành xám/tím do viền màu);
    // bỏ qua chữ trắng trên nền tối (mực chiếm > 60% khung).
    function inkColor(sg, rgba, W0, H0, gray, W, H, toSrc) {
        const bw = sg.x1 - sg.x0, bh = sg.y1 - sg.y0;
        if (bw < 4 || bh < 4) return null;
        const step = Math.max(1, Math.round(Math.sqrt(bw * bh / 500)));
        let total = 0; const ink = [];
        for (let y = Math.max(0, Math.floor(sg.y0)); y < Math.min(H, Math.ceil(sg.y1)); y += step) for (let x = Math.max(0, Math.floor(sg.x0)); x < Math.min(W, Math.ceil(sg.x1)); x += step) {
            total++;
            if (gray[y * W + x] >= 150) continue;
            const m = toSrc(x, y), sx = Math.round(m[0]), sy = Math.round(m[1]);
            if (sx < 0 || sy < 0 || sx >= W0 || sy >= H0) continue;
            const o = (sy * W0 + sx) * 4;
            ink.push([rgba[o], rgba[o + 1], rgba[o + 2], (rgba[o] * 299 + rgba[o + 1] * 587 + rgba[o + 2] * 114) / 1000]);
        }
        if (ink.length < 6 || ink.length / total > 0.6) return null;
        ink.sort((a, b) => a[3] - b[3]);
        const take = ink.slice(0, Math.max(4, Math.round(ink.length * 0.4)));
        const c = [0, 1, 2].map(i => take.reduce((n, p) => n + p[i], 0) / take.length);
        const mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]);
        if (mx < 80 || (mx - mn) / mx < 0.6) return null;          // 0,6: chữ đỏ thật ~0,76; viền màu của ảnh chụp màn hình / chữ đen khử răng cưa ≤ ~0,5
        return [c[0] / 255, c[1] / 255, c[2] / 255];
    }
    // Độ dày nét chữ so với chiều cao chữ: trung bình độ dài đoạn mực liên tục theo hàng / chiều cao (bỏ đoạn quá dài = nét ngang)
    function strokeRatio(sg, gray, W, H) {
        const h = sg.hmed || (sg.y1 - sg.y0);
        if (!(h > 4)) return null;
        let runs = 0, sum = 0;
        for (let y = Math.max(0, Math.floor(sg.y0)); y < Math.min(H, Math.ceil(sg.y1)); y++) {
            let run = 0;
            for (let x = Math.max(0, Math.floor(sg.x0)); x <= Math.min(W - 1, Math.ceil(sg.x1)); x++) {
                if (x < Math.min(W, Math.ceil(sg.x1)) && gray[y * W + x] < 150) run++;
                else { if (run > 0 && run <= 0.5 * h) { runs++; sum += run; } run = 0; }
            }
        }
        return runs >= 10 ? sum / runs / h : null;
    }
    // Ngưỡng 1,2: đo trên ảnh chụp màn hình thật, tiêu đề đậm ~0,87–1,40× trung vị, chữ thường tối đa 1,16× (ảnh phân giải thấp tách kém; ảnh 200–300 dpi tách tốt hơn)
    const BOLD_RATIO = 1.2;
    // Đánh dấu chữ đậm: nét dày hơn >= 20% so với trung vị của trang (cần >= 6 mẫu để có trung vị đáng tin)
    function markBold(segs, gray, W, H) {
        const r = segs.map(sg => (sg.box || Array.from(sg.text || '').length < 2) ? null : strokeRatio(sg, gray, W, H));
        const vals = r.filter(v => v != null).sort((a, b) => a - b);
        if (vals.length < 6) return 0;
        const med = vals[vals.length >> 1];
        let n = 0;
        segs.forEach((sg, i) => { if (r[i] != null && r[i] >= BOLD_RATIO * med) { sg.bold = true; n++; } });
        return n;
    }
    function applyStyles(segs, rgba, W0, H0, gray, W, H, toSrc) {
        let colored = 0;
        segs.forEach(sg => { if (sg.box) return; const c = inkColor(sg, rgba, W0, H0, gray, W, H, toSrc); if (c) { sg.color = c; colored++; } });
        return { colored: colored, bold: markBold(segs, gray, W, H) };
    }

    // Căn thẳng cột: các đoạn thuộc cùng cột (>= 4 đoạn ở >= 4 hàng khác nhau) có x0 (hoặc x1 với số liệu) lệch nhau vài điểm ảnh
    // được dịch về trung vị. Giúp bộ trích bảng của PyMuPDF/pdf2docx thấy cột thẳng hàng ở bảng KHÔNG có đường viền.
    const NUM_TOKEN = '[(\\-+]?\\d+(?:[.,]\\d+)*\\)?';
    const NUM_SEG = new RegExp('^(' + NUM_TOKEN + ')\\s*(?:đ|đồng|vnđ|vnd|%)?$', 'i');
    const medianOf = a => { const b = a.slice().sort((x, y) => x - y); return b[b.length >> 1]; };
    function alignColumns(segs) {
        const hs = segs.map(sg => sg.hmed || (sg.y1 - sg.y0)).filter(v => v > 0);
        if (segs.length < 8 || !hs.length) return 0;
        const tol = Math.max(3, 0.6 * medianOf(hs));
        let moved = 0;
        const pass = (cand, key, shift) => {
            const items = cand.slice().sort((a, b) => a[key] - b[key]), groups = [];
            items.forEach(sg => { const g = groups[groups.length - 1]; if (g && sg[key] - g[g.length - 1][key] <= tol) g.push(sg); else groups.push([sg]); });
            groups.forEach(g => {
                if (g.length < 4) return;
                const rows = new Set(g.map(sg => Math.round(sg.base / (2 * tol))));
                if (rows.size < 4) return;
                const med = medianOf(g.map(sg => sg[key]));
                g.forEach(sg => { const d = med - sg[key]; if (Math.abs(d) > 0.5 && Math.abs(d) <= tol && !sg.snapped) { sg.x0 += d; sg.x1 += d; sg.snapped = true; moved++; } });
            });
        };
        pass(segs.filter(sg => !sg.box && NUM_SEG.test((sg.text || '').trim())), 'x1', true);      // số liệu: căn lề phải
        pass(segs.filter(sg => !sg.box && !sg.snapped), 'x0', false);                                  // còn lại: căn lề trái
        return moved;
    }

    // Đọc số theo cách viết Việt/Anh: "1.250.000", "1,250,000", "1.250,5", "(300)" = âm
    function parseNum(t) {
        const m = NUM_SEG.exec(String(t || '').trim());
        if (!m) return null;
        let x = m[1], neg = false;
        if (/^\(.*\)$/.test(x)) { neg = true; x = x.slice(1, -1); }
        if (x[0] === '-') { neg = true; x = x.slice(1); } else if (x[0] === '+') x = x.slice(1);
        const dots = (x.match(/\./g) || []).length, commas = (x.match(/,/g) || []).length;
        let v;
        if (dots && commas) { const dec = x.lastIndexOf('.') > x.lastIndexOf(',') ? '.' : ','; v = parseFloat(x.split(dec === '.' ? ',' : '.').join('').replace(dec, '.')); }
        else if (dots + commas === 0) v = parseFloat(x);
        else { const sep = dots ? '.' : ','; const parts = x.split(sep); v = (parts.length > 2 || parts[parts.length - 1].length === 3) ? parseFloat(parts.join('')) : parseFloat(parts.join('.')); }
        return isNaN(v) ? null : (neg ? -v : v);
    }
    const noDia = t => String(t).normalize('NFD').replace(/\p{M}+/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
    // Kiểm tra dòng "Tổng cộng": số ở dòng đó phải bằng tổng các số cùng cột phía trên. Chỉ cảnh báo (sumWarn), không tự sửa.
    function checkSums(segs) {
        const nums = segs.filter(sg => !sg.box && parseNum(sg.text) != null).map(sg => ({ sg: sg, v: parseNum(sg.text), cy: (sg.y0 + sg.y1) / 2, h: sg.y1 - sg.y0 }));
        let warned = 0;
        const isTotalRow = n => segs.some(l => l !== n.sg && !l.box && (l.x1 <= n.sg.x0 + 2) && Math.abs((l.y0 + l.y1) / 2 - n.cy) < 0.6 * Math.max(l.y1 - l.y0, n.h) && /\b(tong|cong|total|sum)\b/.test(noDia(l.text)));
        nums.forEach(tot => {
            if (!isTotalRow(tot)) return;
            const tol = Math.max(4, 0.7 * tot.h);
            const col = nums.filter(n => n !== tot && n.cy < tot.cy && Math.abs(n.sg.x1 - tot.sg.x1) <= tol).sort((a, b) => b.cy - a.cy);
            const add = []; let last = tot.cy;
            for (const n of col) { if (last - n.cy > 3.2 * Math.max(tot.h, n.h)) break; if (isTotalRow(n)) break; add.push(n); last = n.cy; }
            if (add.length < 2) return;
            const sum = add.reduce((a, n) => a + n.v, 0);
            if (Math.abs(sum - tot.v) > Math.max(0.5, 0.0005 * Math.abs(sum))) { tot.sg.sumWarn = { expected: sum, got: tot.v, count: add.length }; (tot.sg.low = tot.sg.low || []).push(tot.sg.text); warned++; }
        });
        return warned;
    }
    const fmtNum = v => { const s = String(Math.round(v * 100) / 100), p = s.split('.'); return p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (p[1] ? ',' + p[1] : ''); };

    // ---------- Kết quả OCR -> đoạn chữ ----------
    function confidentWords(res) {
        let n = 0;
        const blocks = (res && res.data && res.data.blocks) || [];
        blocks.forEach(b => (b.paragraphs || []).forEach(pa => (pa.lines || []).forEach(ln => (ln.words || []).forEach(wd => {
            if ((wd.confidence || 0) >= 70 && ((wd.text || '').trim().length >= 2)) n++;
        }))));
        return n;
    }
    const needsRetry = n1 => n1 < RETRY_BELOW;
    const retryIsBetter = (n1, n2) => n2 >= n1 * 1.3 && n2 - n1 >= 10;

    // Bỏ ký tự rác sinh ra từ đường kẻ (|, _, ----) mà OCR thường đọc nhầm
    function cleanToken(t) {
        t = (t || '').replace(/\s+/g, ' ').trim();
        if (!t) return '';
        if (/^[|¦_\[\]{}]+$/.test(t)) return '';
        if (/^[-=~]{3,}$/.test(t)) return '';
        return t;
    }

    // Tách một dòng (danh sách từ đã sắp theo x) thành các đoạn: ngắt khi có đường kẻ dọc nằm giữa hai từ hoặc khoảng trống lớn
    function segmentLine(words, vx, gapFactor) {
        if (!words.length) return [];
        const hs = words.map(w => w.y1 - w.y0).sort((a, b) => a - b);
        const med = hs[hs.length >> 1] || 10;
        const gf = gapFactor || GAP_FACTOR;
        const segs = [];
        let cur = null;
        for (const w of words) {
            if (cur) {
                const gap = w.x0 - cur.x1;
                const cut = gap > gf * med || (vx || []).some(x => x > cur.x1 - 2 && x < w.x0 + 2);
                if (!cut) {
                    cur.words.push(w);
                    cur.x1 = Math.max(cur.x1, w.x1); cur.y0 = Math.min(cur.y0, w.y0); cur.y1 = Math.max(cur.y1, w.y1);
                    continue;
                }
                segs.push(cur);
            }
            cur = { words: [w], x0: w.x0, y0: w.y0, x1: w.x1, y1: w.y1 };
        }
        if (cur) segs.push(cur);
        segs.forEach(s => { s.text = s.words.map(w => w.t).join(' '); });
        return segs;
    }

    // Đường cơ sở (baseline) tại hoành độ x theo dữ liệu Tesseract; không có thì ước lượng từ đáy khung chữ
    function baselineAt(bl, x, y1, hpx) {
        if (bl && bl.has_baseline !== false && isFinite(bl.x0) && isFinite(bl.x1) && bl.x1 !== bl.x0) {
            return bl.y0 + (bl.y1 - bl.y0) * ((x - bl.x0) / (bl.x1 - bl.x0));
        }
        return y1 - hpx * 0.2;
    }

    const overlapRatio = (a, b) => {
        const iw = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), ih = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
        if (iw <= 0 || ih <= 0) return 0;
        return iw * ih / Math.min((a.x1 - a.x0) * (a.y1 - a.y0), (b.x1 - b.x0) * (b.y1 - b.y0));
    };
    // Tesseract đôi khi nhận dạng cùng một dòng hai lần (hai khối chồng nhau, hay gặp với chữ màu/nền màu): giữ bản có tổng độ tin cậy cao hơn
    function dedupeSegments(segs) {
        const order = segs.slice().sort((a, b) => b.score - a.score);
        const kept = [];
        order.forEach(sg => { if (!kept.some(k => overlapRatio(k, sg) >= 0.5)) kept.push(sg); });
        return kept;
    }

    // Từ kết quả recognize -> { segs: [{text,x0,y0,x1,y1,base}], words, conf, dropped, shaky }
    function extractSegments(res, rules) {
        const vx = rules && rules.v ? rules.v.map(r => r.pos) : [];
        let lines = [];
        let dropped = 0;
        const blocks = (res && res.data && res.data.blocks) || [];
        blocks.forEach(b => (b.paragraphs || []).forEach(pa => (pa.lines || []).forEach(ln => {
            const ws = [];
            (ln.words || []).forEach(wd => {
                const t = cleanToken(wd.text);
                const bb = wd.bbox;
                if (!t || !bb || bb.x1 <= bb.x0 || bb.y1 <= bb.y0) return;
                const c = wd.confidence != null ? wd.confidence : 80;
                if (c < MIN_CONF) { dropped++; return; }
                const fix = suspectNumber(t);
                ws.push({ t: t, x0: bb.x0, y0: bb.y0, x1: bb.x1, y1: bb.y1, c: c, fix: fix && fix !== t ? fix : null });
            });
            ws.sort((a, b) => a.x0 - b.x0);
            segmentLine(ws, vx).forEach(sg => { sg.bl = ln.baseline; lines.push(sg); });
        })));
        lines.forEach(sg => { sg.score = sg.words.reduce((n, w) => n + w.c, 0); });
        lines = dedupeSegments(lines);
        let kept = 0, confSum = 0, shaky = 0;
        lines.forEach(sg => {
            sg.words.forEach(w => { kept++; confSum += w.c; if (w.c < SHAKY_CONF) shaky++; });
            sg.low = sg.words.filter(w => w.c < SHAKY_CONF || w.fix).map(w => w.t);   // các từ nghi ngờ (cho màn hình rà soát)
            sg.n = sg.words.length; sg.nshaky = sg.words.filter(w => w.c < SHAKY_CONF).length;
            if (sg.words.some(w => w.fix)) sg.numFix = sg.words.map(w => w.fix || w.t).join(' ');   // gợi ý đã sửa số (KHÔNG tự áp dụng)
            sg.conf = Math.round(sg.words.reduce((n, w) => n + w.c, 0) / sg.words.length);
            sg.hmed = (() => { const a = sg.words.map(w => w.y1 - w.y0).sort((x, y) => x - y); return a[a.length >> 1]; })();
            sg.base = baselineAt(sg.bl, sg.x0, sg.y1, sg.y1 - sg.y0);
            delete sg.bl; delete sg.words; delete sg.score;
        });
        lines.sort((a, b) => (a.base - b.base) || (a.x0 - b.x0));
        return { segs: lines, words: kept, conf: kept ? confSum / kept : 0, dropped: dropped, shaky: shaky, numSuspect: lines.filter(sg => sg.numFix).length };
    }

    // Cỡ chữ thân văn bản của trang = trung vị của cỡ khớp-độ-rộng ở các đoạn dài (>= 12 ký tự); null nếu quá ít đoạn
    function bodySize(segs, font, sc) {
        const sizes = [], hs = [];
        segs.forEach(sg => {
            const t = sg.text || '', n = Array.from(t).length;
            if (n < 12) return;
            let w1 = 0; try { w1 = font.widthOfTextAtSize(t, 1); } catch (e) { return; }
            if (w1 > 0) { sizes.push(((sg.x1 - sg.x0) / sc) / w1); hs.push((sg.hmed || (sg.y1 - sg.y0)) / sc); }
        });
        if (sizes.length < 5) return null;
        const med = a => a.sort((x, y) => x - y)[a.length >> 1];
        return { size: med(sizes), h: med(hs) };
    }

    const CHECK_FALLBACK = { '\u2610': '[ ]', '\u2611': '[x]' };

    // ---------- Dựng PDF ----------
    // pages: [{ index, wPt, hPt, scale, segs, rules }] (toạ độ segs/rules là điểm ảnh; scale = điểm ảnh / pt)
    // Trang không nằm trong danh sách được sao chép nguyên vẹn; trang scan được thay bằng trang chữ thật (ảnh scan bị bỏ).
    async function buildPdf(PDFLib, fontkit, srcBytes, fontBytes, pages, fontBytesBold) {
        const L = PDFLib;
        const src = await L.PDFDocument.load(srcBytes, { updateMetadata: false });
        const total = src.getPageCount();
        const byIdx = new Map(pages.map(p => [p.index, p]));
        const keep = [];
        for (let i = 0; i < total; i++) if (!byIdx.has(i)) keep.push(i);
        const doc = await L.PDFDocument.create();
        doc.registerFontkit(fontkit);
        const font = await doc.embedFont(fontBytes, { subset: true });
        const fontB = fontBytesBold ? await doc.embedFont(fontBytesBold, { subset: true }) : null;
        let cset = null;
        try { cset = new Set(font.getCharacterSet()); } catch (e) { cset = null; }
        const safe = s => { if (!cset) return s; let o = ''; for (const ch of s) { const cp = ch.codePointAt(0); if (cp === 32 || cset.has(cp)) o += ch; } return o; };
        const copied = keep.length ? await doc.copyPages(src, keep) : [];
        let ci = 0;
        for (let i = 0; i < total; i++) {
            const pg = byIdx.get(i);
            if (!pg) { doc.addPage(copied[ci++]); continue; }
            const page = doc.addPage([pg.wPt, pg.hPt]);
            const sc = pg.scale;
            const black = L.rgb(0, 0, 0);
            const body = bodySize(pg.segs, font, sc);
            // đường kẻ trước, chữ sau (cho bộ trích bảng thấy rõ khung)
            const rl = pg.rules || { h: [], v: [] };
            rl.h.forEach(r => page.drawLine({ start: { x: r.s / sc, y: pg.hPt - r.pos / sc }, end: { x: r.e / sc, y: pg.hPt - r.pos / sc }, thickness: Math.max(0.5, Math.min(1.5, r.t / sc)), color: black }));
            rl.v.forEach(r => page.drawLine({ start: { x: r.pos / sc, y: pg.hPt - r.s / sc }, end: { x: r.pos / sc, y: pg.hPt - r.e / sc }, thickness: Math.max(0.5, Math.min(1.5, r.t / sc)), color: black }));
            for (const s of pg.segs) {
                let t = safe(s.text);
                if (!t.trim() && CHECK_FALLBACK[s.text]) t = CHECK_FALLBACK[s.text];          // font không có ☐/☑: dùng [ ] / [x]
                if (!t.trim()) continue;
                const F = (s.bold && fontB) ? fontB : font;
                const hPt = (s.hmed || (s.y1 - s.y0)) / sc, wPt = (s.x1 - s.x0) / sc;
                const w1 = F.widthOfTextAtSize(t, 1);
                if (!(w1 > 0) || !(hPt > 0) || !(wPt > 0)) continue;
                const nch = Array.from(t).length;
                // Độ rộng khung chữ đáng tin hơn chiều cao (chiều cao nhiễu theo dấu/đuôi chữ): lấy cỡ khớp độ rộng.
                // Đoạn ngắn (dễ là chữ đọc sai) thì kéo về gần cỡ thân văn bản của trang để khỏi to/nhỏ bất thường.
                let size = wPt / w1;
                if (body && nch < 12 && !(hPt >= 1.4 * body.h)) size = Math.max(0.8 * body.size, Math.min(1.25 * body.size, size));
                size = Math.max(0.4 * hPt, Math.min(1.35 * hPt, size));
                // phần lệch còn lại bù bằng giãn cách ký tự (tối đa 12% cỡ chữ)
                let cs = 0;
                if (nch > 1) {
                    cs = (wPt - w1 * size) / (nch - 1);
                    const lim = 0.12 * size;
                    cs = Math.max(-lim, Math.min(lim, cs));
                }
                const x = s.x0 / sc, y = pg.hPt - s.base / sc;
                page.pushOperators(L.pushGraphicsState(), L.setCharacterSpacing(cs));
                page.drawText(t, { x: x, y: y, size: size, font: F, color: s.color ? L.rgb(s.color[0], s.color[1], s.color[2]) : black });
                page.pushOperators(L.popGraphicsState());
            }
        }
        return await doc.save();
    }

    // ---------- Ảnh (JPG/PNG/WebP/BMP/GIF) -> PDF 1 trang ----------
    const IMG_RE = /\.(jpe?g|png|webp|bmp|gif)$/i;
    const isImageFile = f => !!f && ((typeof f.type === 'string' && /^image\/(jpeg|png|webp|bmp|gif)$/.test(f.type)) || IMG_RE.test(f.name || ''));
    const IMG_LONG_PT = 842;             // cạnh dài của trang PDF dựng từ ảnh (= cạnh dài A4); giữ nguyên tỉ lệ ảnh
    const IMG_MAX_PX = 4200;             // ảnh lớn hơn (ảnh điện thoại 12MP...) được thu nhỏ để không tràn bộ nhớ

    // Trang PDF có đúng tỉ lệ của ảnh + DPI cần để vẽ lại ảnh ở độ phân giải gốc (không bị mất chi tiết chữ nhỏ)
    function imagePageSize(w, h) {
        const long = Math.max(w, h);
        const k = IMG_LONG_PT / long;
        return { wPt: Math.max(36, w * k), hPt: Math.max(36, h * k), dpi: Math.min(400, Math.max(72, Math.ceil(long * 72 / IMG_LONG_PT))) };
    }
    async function pdfFromRaster(PDFLib, dec) {
        const doc = await PDFLib.PDFDocument.create();
        const img = dec.kind === 'png' ? await doc.embedPng(dec.bytes) : await doc.embedJpg(dec.bytes);
        const sz = imagePageSize(dec.w, dec.h);
        const page = doc.addPage([sz.wPt, sz.hPt]);
        page.drawImage(img, { x: 0, y: 0, width: sz.wPt, height: sz.hPt });
        return { bytes: new Uint8Array(await doc.save()), dpi: sz.dpi, wPt: sz.wPt, hPt: sz.hPt };
    }
    // Giải mã ảnh bằng trình duyệt (tự xoay theo EXIF của ảnh điện thoại), vẽ lên nền trắng rồi xuất PNG (ảnh nhỏ/chụp màn hình) hoặc JPEG q0,92
    async function decodeImage(file, opt) {
        let bmp;
        try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
        catch (e) { bmp = await createImageBitmap(file); }
        let w = bmp.width, h = bmp.height;
        const k = Math.min(1, IMG_MAX_PX / Math.max(w, h));
        w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k));
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        const c = cv.getContext('2d');
        c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
        c.drawImage(bmp, 0, 0, w, h);
        try { bmp.close(); } catch (e) {}
        let rectified = false;
        // Ảnh chụp: tìm 4 góc tờ giấy và nắn phẳng hình thang (không chắc chắn thì giữ nguyên ảnh)
        if (opt && opt.flatten && global.PDFPhotoPrep) {
            try {
                const r = global.PDFPhotoPrep.rectify(c.getImageData(0, 0, w, h).data, w, h, IMG_MAX_PX);
                if (r) { cv.width = r.w; cv.height = r.h; c.putImageData(new ImageData(r.data, r.w, r.h), 0, 0); w = r.w; h = r.h; rectified = true; }
            } catch (e) { console.warn('Không nắn phẳng được ảnh:', e); }
        }
        const kind = (file.type === 'image/png' || w * h <= 3e6) ? 'png' : 'jpg';
        const blob = await new Promise(res => cv.toBlob(res, kind === 'png' ? 'image/png' : 'image/jpeg', 0.92));
        cv.width = cv.height = 1;
        if (!blob) throw new Error('Không giải mã được ảnh.');
        return { w: w, h: h, kind: kind, rectified: rectified, bytes: new Uint8Array(await blob.arrayBuffer()) };
    }
    // Trả về { file: File(PDF), dpi } — tên file giữ cả đuôi ảnh (a.jpg -> a.jpg.pdf) để a.jpg và a.png không ghi đè nhau khi xuất
    async function imageToPdf(file, opt) {
        if (!global.PDFLib) throw new Error('Thiếu thư viện pdf-lib.');
        let dec;
        try { dec = await decodeImage(file, opt); }
        catch (e) { throw new Error('Không đọc được ảnh "' + (file.name || '') + '" (định dạng không hỗ trợ hoặc ảnh hỏng).'); }
        const r = await pdfFromRaster(global.PDFLib, dec);
        return { file: new File([r.bytes], (file.name || 'anh') + '.pdf', { type: 'application/pdf' }), dpi: r.dpi, rectified: dec.rectified };
    }

    // ---------- Phần cần trình duyệt: vẽ trang, chạy Tesseract ----------
    let tessWorker = null, tessLang = '', idleTimer = null, tessEpoch = 0;
    const cancelErr = () => (global.PDFJob && global.PDFJob.cancelError) ? global.PDFJob.cancelError() : new Error('Đã hủy');
    const isCancel = e => (global.PDFJob && global.PDFJob.isCancel) ? global.PDFJob.isCancel(e) : false;

    function release() {
        tessEpoch++;
        if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
        const w = tessWorker; tessWorker = null; tessLang = '';
        if (w) { try { const r = w.terminate(); if (r && r.catch) r.catch(() => {}); } catch (e) {} }
    }
    function armIdle() {
        if (idleTimer) clearTimeout(idleTimer);
        idleTimer = setTimeout(release, 2 * 60 * 1000);          // bộ OCR chiếm nhiều RAM: tự giải phóng sau 2 phút
    }
    function loadScriptOnce(url, msg) {
        return new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = url; s.onload = resolve;
            s.onerror = () => { s.remove(); reject(new Error(msg)); };
            document.head.appendChild(s);
        });
    }
    async function ensureWorker(lang, onStatus) {
        const request = tessEpoch;
        if (typeof global.Tesseract === 'undefined') await loadScriptOnce('vendor/tesseract.min.js', 'Không tải được thư viện OCR (cần kết nối mạng lần đầu)');
        if (request !== tessEpoch) throw cancelErr();
        if (tessWorker && tessLang === lang) return tessWorker;
        release();
        const epoch = tessEpoch;
        if (global.PDFAssets && global.PDFAssets.ready) { try { await global.PDFAssets.ready; } catch (e) {} }
        if (epoch !== tessEpoch) throw cancelErr();
        const created = await global.Tesseract.createWorker(lang.split('+'), 1, Object.assign({
            logger: m => { if (onStatus && m.status && m.status.indexOf('loading') === 0) onStatus('Đang tải dữ liệu nhận dạng (' + m.status.replace('loading ', '') + ')...'); }
        }, global.PDFAssets ? global.PDFAssets.tessOptions(lang.split('+')) : {}));
        if (epoch !== tessEpoch) { try { await created.terminate(); } catch {} throw cancelErr(); }
        tessWorker = created; tessLang = lang;
        return tessWorker;
    }
    // Chờ một promise nhưng thoát ngay khi người dùng hủy (kiểm tra mỗi 250 ms), đồng thời dừng hẳn bộ OCR
    function cancellable(promise, o) {
        if (!o || !o.isCancelled) return promise;
        let timer;
        const gate = new Promise((_, rej) => { timer = setInterval(() => { if (o.isCancelled()) { clearInterval(timer); release(); rej(cancelErr()); } }, 250); });
        return Promise.race([promise, gate]).finally(() => clearInterval(timer));
    }

    // Nhường luồng giao diện giữa các bước nặng (để nút Hủy còn bấm được) và dừng sớm nếu đã hủy
    async function tick(o) {
        await new Promise(r => setTimeout(r, 0));
        if (o && o.isCancelled && o.isCancelled()) throw cancelErr();
    }

    async function recognizeWithRetry(wk, cv, o) {
        await wk.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: String(o.dpi), tessedit_pageseg_mode: PSM_AUTO });
        let res = await cancellable(wk.recognize(cv, {}, { text: true, blocks: true }), o);
        try {
            const n1 = confidentWords(res);
            if (needsRetry(n1)) {
                let res2 = null;
                try {
                    await wk.setParameters({ tessedit_pageseg_mode: PSM_SPARSE });
                    res2 = await cancellable(wk.recognize(cv, {}, { text: true, blocks: true }), o);
                } finally { try { await wk.setParameters({ tessedit_pageseg_mode: PSM_AUTO }); } catch (e) {} }
                if (res2 && retryIsBetter(n1, confidentWords(res2))) res = res2;
            }
        } catch (e) {
            if (isCancel(e)) throw e;
            console.warn('OCR lượt 2 bị bỏ qua:', e);
        }
        return res;
    }

    // Xóa các vạch kẻ bảng khỏi ảnh nhị phân (để phép đo hướng chữ không bị đường kẻ làm lệch)
    function maskRules(bin, w, h, rules) {
        rules.h.forEach(r => { const y0 = Math.max(0, Math.floor(r.pos - r.t / 2) - 1), y1 = Math.min(h - 1, Math.ceil(r.pos + r.t / 2) + 1); for (let y = y0; y <= y1; y++) for (let x = r.s; x <= r.e; x++) bin[y * w + x] = 0; });
        rules.v.forEach(r => { const x0 = Math.max(0, Math.floor(r.pos - r.t / 2) - 1), x1 = Math.min(w - 1, Math.ceil(r.pos + r.t / 2) + 1); for (let x = x0; x <= x1; x++) for (let y = r.s; y <= r.e; y++) bin[y * w + x] = 0; });
    }

    // Xác định trang cần xoay bao nhiêu độ (0/90/180/270, theo chiều kim đồng hồ) để chữ thẳng đứng.
    // Bước 1 (rẻ): dòng chữ nằm ngang hay dọc => chỉ còn 2 ứng viên. Bước 2: nhận dạng thử trên bản thu nhỏ, chọn hướng đọc được nhiều từ chắc chắn hơn.
    // Không đủ chứng cứ (trang gần như không có chữ) thì KHÔNG xoay.
    async function detectOrientation(wk, gray, bin, W, H, o) {
        const PP = global.PDFPhotoPrep;
        const rl = detectRules(bin, W, H, o.dpi);
        const m = bin.slice(); maskRules(m, W, H, rl);
        const ax = PP.textAxis(m, W, H);
        const cands = ax.axis === 'h' ? [0, 180] : [90, 270];
        const ds = PP._t.downscaleGray(gray, W, H, 1400);
        const score = async deg => {
            const r = PP.rotate90(ds.g, ds.w, ds.h, deg / 90);
            const cv = document.createElement('canvas');
            cv.width = r.w; cv.height = r.h;
            cv.getContext('2d').putImageData(new ImageData(grayToRGBA(r.g), r.w, r.h), 0, 0);
            await wk.setParameters({ preserve_interword_spaces: '1', tessedit_pageseg_mode: PSM_AUTO });
            const res = await cancellable(wk.recognize(cv, {}, { text: true, blocks: true }), o);
            cv.width = cv.height = 1;
            return confidentWords(res);
        };
        const a = await score(cands[0]);
        if (a >= 25) return cands[0];                       // đã đọc tốt: dừng ngay (trường hợp phổ biến, chỉ tốn 1 lần nhận dạng nhỏ)
        const b = await score(cands[1]);
        if (b >= Math.max(8, a * 1.4)) return cands[1];
        if (a >= Math.max(8, b * 1.4)) return cands[0];
        return 0;
    }


    // Thay các đoạn OCR nằm trong ô tích bằng ký hiệu ☐ / ☑ (chỉ thay đoạn ngắn trông như rác: "O", "0", "[]"...)
    function applyCheckboxes(ex, boxes) {
        let n = 0;
        boxes.forEach(b => {
            const m = 0.4 * Math.max(b.x1 - b.x0, b.y1 - b.y0), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
            const near = ex.segs.filter(sg => { const p = segCenter(sg); return Math.abs(p[0] - cx) <= (b.x1 - b.x0) / 2 + m && Math.abs(p[1] - cy) <= (b.y1 - b.y0) / 2 + m; });
            // chỉ xóa các đoạn trông như rác do OCR đọc ô tích ("O", "0", "oO", "[]", "|"...); từ thật như "Đức" được giữ nguyên
            const junk = sg => /^[^A-Za-zÀ-ỹ0-9]{1,3}$/.test(sg.text) || /^[oO0QDdIl|]{1,2}$/.test(sg.text);
            ex.segs = ex.segs.filter(sg => !(near.indexOf(sg) >= 0 && junk(sg)));
            const hh = b.y1 - b.y0;
            ex.segs.push({ text: b.checked ? '\u2611' : '\u2610', x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1, base: b.y1, hmed: hh, conf: 100, low: [], n: 1, nshaky: 0, box: true });
            n++;
        });
        if (n) ex.segs.sort((a, c) => (a.base - c.base) || (a.x0 - c.x0));
        return n;
    }

    // Đọc lại các ô yếu bằng ảnh cắt riêng (không còn đường kẻ, phóng to nếu ô thấp), PSM 6. Giới hạn số ô và thời gian cho mỗi trang.
    async function retryCells(wk, gray, bin, W, H, rules, ex, o) {
        const info = { retried: 0, improved: 0 };
        const cells = buildCells(rules, Math.max(6, Math.round(o.dpi / 25)));
        if (cells.length < 2) return info;
        const ink = c => {
            let n = 0, a = 0;
            const x0 = Math.max(0, Math.round(c.x0) + 4), x1 = Math.min(W, Math.round(c.x1) - 3), y0 = Math.max(0, Math.round(c.y0) + 4), y1 = Math.min(H, Math.round(c.y1) - 3);
            for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { a++; if (bin[y * W + x]) n++; }
            return a > 0 && n >= Math.max(30, 0.012 * a);
        };
        const weak = weakCells(cells, ex.segs, ink, W * H).slice(0, o.maxCells || 120);
        if (!weak.length) return info;
        const t0 = Date.now(), budget = o.cellBudgetMs || 90000;
        try {
            await wk.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
            for (const wc of weak) {
                if (Date.now() - t0 > budget) break;
                if (o.isCancelled && o.isCancelled()) throw cancelErr();
                const c = wc.cell, ix = 3;
                const cx0 = Math.max(0, Math.round(c.x0) + ix), cy0 = Math.max(0, Math.round(c.y0) + ix), cx1 = Math.min(W, Math.round(c.x1) - ix), cy1 = Math.min(H, Math.round(c.y1) - ix);
                const cw = cx1 - cx0, ch = cy1 - cy0;
                if (cw < 12 || ch < 8) continue;
                const crop = new Uint8Array(cw * ch);
                for (let y = 0; y < ch; y++) crop.set(gray.subarray((cy0 + y) * W + cx0, (cy0 + y) * W + cx1), y * cw);
                const k = ch < 120 ? 3 : (ch < 240 ? 2 : 1);
                const rz = resizeGray(crop, cw, ch, k);
                // viền trắng quanh ảnh cắt giúp Tesseract tách khối chữ ổn định hơn
                const pad = 6 * k, pw = rz.w + 2 * pad, ph = rz.h + 2 * pad, pg = new Uint8Array(pw * ph).fill(255);
                for (let y = 0; y < rz.h; y++) pg.set(rz.g.subarray(y * rz.w, (y + 1) * rz.w), (y + pad) * pw + pad);
                const cv = document.createElement('canvas');
                cv.width = pw; cv.height = ph;
                cv.getContext('2d').putImageData(new ImageData(grayToRGBA(pg), pw, ph), 0, 0);
                let res;
                try { res = await cancellable(wk.recognize(cv, {}, { text: true, blocks: true }), o); }
                finally { cv.width = cv.height = 1; }
                info.retried++;
                const sub = extractSegments(res, { v: [] });
                // toạ độ ảnh cắt có lề pad: trừ pad rồi chia k, cộng gốc ô
                const moved = shiftSegs(sub.segs.map(sg => Object.assign({}, sg, { x0: sg.x0 - pad, x1: sg.x1 - pad, y0: sg.y0 - pad, y1: sg.y1 - pad, base: sg.base - pad })), cx0, cy0, k);
                const newScore = segScore(moved), oldScore = segScore(wc.old);
                if (moved.length && newScore > oldScore * 1.1 && newScore > 0) {
                    ex.segs = ex.segs.filter(sg => wc.old.indexOf(sg) < 0).concat(moved.map(sg => Object.assign(sg, { cellOcr: true })));
                    info.improved++;
                }
            }
        } finally { try { await wk.setParameters({ tessedit_pageseg_mode: PSM_AUTO }); } catch (e) { /* bỏ qua */ } }
        if (info.improved) ex.segs.sort((a, c) => (a.base - c.base) || (a.x0 - c.x0));
        return info;
    }

    // Chạy OCR các trang pageIdx (đánh số từ 0) và dựng lại PDF.
    // o: { lang, dpi, deskew, rules, isCancelled, onStatus }
    // Trả về { bytes: Uint8Array, stats: [{ page, words, conf, dropped, skew, hRules, vRules, low }] }
    async function rebuild(srcBytes, pageIdx, o) {
        o = Object.assign({ lang: 'vie+eng', dpi: 200, deskew: true, rules: true, orient: true, flatten: true, cellOcr: true, checkboxes: true, styles: true, columns: true, sums: true, review: null, name: '' }, o || {});
        const say = m => { try { if (o.onStatus) o.onStatus(m); } catch (e) {} };
        if (!global.pdfjsLib) throw new Error('Thiếu thư viện đọc PDF (pdf.js).');
        if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }      // không để hẹn giờ của lần trước giải phóng bộ OCR giữa chừng
        say('Đang chuẩn bị bộ OCR...');
        if (global.PDFLazy && global.PDFLazy.fontkit) await global.PDFLazy.fontkit();
        const wk = await cancellable(ensureWorker(o.lang, say), o);
        const fontBytes = await global.getUnicodeFontBytes('regular');
        const doc = await global.pdfjsLib.getDocument({ data: new Uint8Array(srcBytes) }).promise;
        const pages = [], stats = [];
        try {
            for (let k = 0; k < pageIdx.length; k++) {
                if (o.isCancelled && o.isCancelled()) throw cancelErr();
                const pi = pageIdx[k];
                say('OCR trang ' + (pi + 1) + ' (' + (k + 1) + '/' + pageIdx.length + ')...');
                const page = await doc.getPage(pi + 1);
                const vp1 = page.getViewport({ scale: 1 });
                const scale = Math.min(o.dpi / 72, Math.sqrt(MAX_PIXELS / (vp1.width * vp1.height)));
                const vp = page.getViewport({ scale: scale });
                let W = Math.ceil(vp.width), H = Math.ceil(vp.height);
                const cv = document.createElement('canvas');
                cv.width = W; cv.height = H;
                const c = cv.getContext('2d', { willReadFrequently: true });
                c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
                await page.render({ canvasContext: c, viewport: vp }).promise;
                const W0 = W, H0 = H;
                let rgba0 = c.getImageData(0, 0, W, H).data;
                let gray = toGray(rgba0, W, H);
                stretchGray(gray);
                const PP = global.PDFPhotoPrep;
                // ánh sáng không đều (ảnh chụp, bóng đổ): chia cho nền ước lượng; ảnh scan đều sáng thì hàm tự bỏ qua
                const flattened = !!(o.flatten && PP && PP.flattenIllumination(gray, W, H));
                await tick(o);
                let bin = binarize(gray, W, H);
                // trang bị xoay ngang / lật ngược
                let rot = 0;
                if (o.orient && PP) {
                    await tick(o);
                    rot = await detectOrientation(wk, gray, bin, W, H, o);
                    if (rot) {
                        const r = PP.rotate90(gray, W, H, rot / 90);
                        gray = r.g; W = r.w; H = r.h;
                        bin = binarize(gray, W, H);
                    }
                }
                const wPt = rot % 180 ? vp1.height : vp1.width, hPt = rot % 180 ? vp1.width : vp1.height;
                let skew = 0;
                if (o.deskew) {
                    await tick(o);
                    const sk = estimateSkew(bin, W, H);
                    if (Math.abs(sk.angle) >= MIN_SKEW && Math.abs(sk.angle) <= MAX_SKEW && sk.gain > 1.03) {
                        skew = sk.angle;
                        await tick(o);
                        gray = rotateGray(gray, W, H, skew);
                        bin = binarize(gray, W, H);
                    }
                }
                await tick(o);
                const rules = o.rules ? detectRules(bin, W, H, o.dpi) : { h: [], v: [] };
                // ảnh xem trước cho màn hình rà soát (giữ nguyên đường kẻ), thu nhỏ để tiết kiệm bộ nhớ
                let thumb = '';
                if (o.review && PP) {
                    try {
                        const t = PP._t.downscaleGray(gray, W, H, 1400);
                        const tc = document.createElement('canvas');
                        tc.width = t.w; tc.height = t.h;
                        tc.getContext('2d').putImageData(new ImageData(grayToRGBA(t.g), t.w, t.h), 0, 0);
                        if (typeof tc.toDataURL === 'function') thumb = tc.toDataURL('image/jpeg', 0.8);
                        tc.width = tc.height = 1;
                    } catch (e) { thumb = ''; }
                }
                if (rules.h.length + rules.v.length) eraseRules(gray, bin, W, H, rules);
                cv.width = W; cv.height = H;
                cv.getContext('2d', { willReadFrequently: true }).putImageData(new ImageData(grayToRGBA(gray), W, H), 0, 0);
                const res = await recognizeWithRetry(wk, cv, Object.assign({}, o, { dpi: Math.round(scale * 72) }));
                cv.width = cv.height = 1;
                const ex = extractSegments(res, rules);
                // ô bảng đọc kém / ô trống có mực: cắt riêng từng ô, phóng to, đọc lại (PSM 6) — chỉ nhận kết quả tốt hơn rõ rệt
                let cellInfo = { retried: 0, improved: 0 };
                if (o.cellOcr && rules.h.length >= 2 && rules.v.length >= 2) {
                    await tick(o);
                    cellInfo = await retryCells(wk, gray, bin, W, H, rules, ex, o);
                }
                // ô tích ☐ (OCR hay đọc thành "O", "0")
                let boxes = 0;
                if (o.checkboxes) {
                    await tick(o);
                    maskRules(bin, W, H, rules);
                    boxes = applyCheckboxes(ex, findCheckboxes(bin, W, H, o.dpi));
                }
                // màu chữ + chữ đậm (đo trên ảnh đã xử lý, lấy màu từ ảnh gốc), căn thẳng cột, kiểm tra tổng
                let styled = { colored: 0, bold: 0 }, snapped = 0, sums = 0;
                if (o.styles) styled = applyStyles(ex.segs, rgba0, W0, H0, gray, W, H, makeToSource(W0, H0, rot, skew));
                if (o.columns) snapped = alignColumns(ex.segs);
                if (o.sums) sums = checkSums(ex.segs);
                rgba0 = null; bin = null; gray = null;
                if (cellInfo.improved || boxes) { const tt = totals(ex.segs); ex.words = tt.words; ex.conf = tt.conf; ex.shaky = tt.shaky; ex.numSuspect = tt.numSuspect; }
                pages.push({ index: pi, wPt: wPt, hPt: hPt, scale: W / wPt, segs: ex.segs, rules: rules, thumb: thumb, pxW: W, pxH: H });
                stats.push({ page: pi + 1, words: ex.words, conf: Math.round(ex.conf), dropped: ex.dropped, shaky: ex.shaky, numSuspect: ex.numSuspect || 0, cellsRetried: cellInfo.retried, cellsImproved: cellInfo.improved, checkboxes: boxes, colored: styled.colored, bold: styled.bold, snapped: snapped, sumWarn: sums, skew: skew, rot: rot, flattened: flattened, hRules: rules.h.length, vRules: rules.v.length, low: ex.words < 5 || ex.conf < 60 });
                page.cleanup();
                await new Promise(r => setTimeout(r, 0));
            }
        } catch (e) {
            if (o.isCancelled && o.isCancelled()) release();          // người dùng đã hủy: giải phóng bộ OCR ngay, không chờ hẹn giờ
            throw e;
        } finally {
            try { doc.destroy(); } catch (e) {}
            if (tessWorker) armIdle();
        }
        // Rà soát của người dùng (nếu bật): xem kết quả OCR cạnh trang gốc, sửa/xóa đoạn nghi ngờ rồi mới dựng
        let review = null;
        if (typeof o.review === 'function' && pages.length) {
            say('Chờ bạn rà soát kết quả OCR...');
            const rv = await o.review({ name: o.name, pages: pages, stats: stats });
            if (!rv || rv.action === 'cancel') throw cancelErr();
            review = { action: rv.action, edited: rv.edited || 0, deleted: rv.deleted || 0 };
        }
        pages.forEach(pg => { delete pg.thumb; });
        say('Đang dựng lại trang bằng chữ thật...');
        let fontBold = null;
        if (pages.some(pg => pg.segs.some(sg => sg.bold))) { try { fontBold = await global.getUnicodeFontBytes('bold'); } catch (e) { fontBold = null; } }
        const bytes = await buildPdf(global.PDFLib, global.fontkit, new Uint8Array(srcBytes), fontBytes, pages, fontBold);
        return { bytes: new Uint8Array(bytes), stats: stats, review: review };
    }

    global.PDFOcrRebuild = {
        rebuild: rebuild,
        release: release,
        isImageFile: isImageFile,
        imageToPdf: imageToPdf,
        _t: {
            toGray, grayToRGBA, binarize, stretchGray, estimateSkew, rotateGray, findRuns, mergeRuns, pruneRules, detectRules, eraseRules,
            confidentWords, needsRetry, retryIsBetter, cleanToken, segmentLine, baselineAt, extractSegments, buildPdf,
            GAP_FACTOR, MIN_CONF, SHAKY_CONF, dedupeSegments, bodySize, isImageFile, imagePageSize, pdfFromRaster,
            makeToSource, inkColor, strokeRatio, markBold, applyStyles, alignColumns, parseNum, checkSums, fmtNum, clusterPos, buildCells, weakCells, resizeGray, shiftSegs, totals, segScore, findCheckboxes, suspectNumber, applyCheckboxes
        }
    };
})(typeof window !== 'undefined' ? window : globalThis);
