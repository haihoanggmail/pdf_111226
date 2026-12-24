// ===================== Xử lý ảnh chụp điện thoại: tìm tờ giấy, nắn phẳng, khử bóng đổ, xoay 90° =====================
// Tất cả là hàm thuần trên mảng điểm ảnh (không cần DOM) nên kiểm thử được bằng ảnh tổng hợp. Dùng bởi 55-ocr-rebuild.js:
//   rectify(rgba,w,h)          tìm 4 góc tờ giấy rồi nắn phẳng hình thang -> chữ nhật (null nếu không chắc chắn / đã phẳng)
//   flattenIllumination(gray)  chia cho nền ước lượng để khử bóng đổ / ánh sáng không đều (chỉ làm khi ảnh thật sự không đều)
//   textAxis(bin), rotate90    xác định dòng chữ nằm ngang hay dọc, xoay ảnh theo bội số 90°
// Nguyên tắc: không chắc thì KHÔNG làm gì (trả null / false) — một lần nắn sai còn tệ hơn không nắn.
(function (global) {
    'use strict';

    // ---------- Tiện ích ----------
    function downscaleGray(g, w, h, maxSide) {
        const k = Math.min(1, maxSide / Math.max(w, h));
        if (k >= 1) return { g: g, w: w, h: h, k: 1 };
        const ow = Math.max(1, Math.round(w * k)), oh = Math.max(1, Math.round(h * k));
        const out = new Uint8Array(ow * oh);
        for (let y = 0; y < oh; y++) {
            const y0 = Math.floor(y / k), y1 = Math.min(h, Math.max(y0 + 1, Math.floor((y + 1) / k)));
            for (let x = 0; x < ow; x++) {
                const x0 = Math.floor(x / k), x1 = Math.min(w, Math.max(x0 + 1, Math.floor((x + 1) / k)));
                let s = 0, n = 0;
                for (let yy = y0; yy < y1; yy++) { const row = yy * w; for (let xx = x0; xx < x1; xx++) { s += g[row + xx]; n++; } }
                out[y * ow + x] = n ? s / n : 255;
            }
        }
        return { g: out, w: ow, h: oh, k: ow / w };
    }

    // Ngưỡng Otsu trên histogram 256 mức
    function otsu(g) {
        const hist = new Uint32Array(256);
        for (let i = 0; i < g.length; i++) hist[g[i]]++;
        const total = g.length;
        let sum = 0;
        for (let t = 0; t < 256; t++) sum += t * hist[t];
        let wB = 0, sumB = 0, best = 0, thr = 127;
        for (let t = 0; t < 256; t++) {
            wB += hist[t];
            if (!wB) continue;
            const wF = total - wB;
            if (!wF) break;
            sumB += t * hist[t];
            const mB = sumB / wB, mF = (sum - sumB) / wF;
            const v = wB * wF * (mB - mF) * (mB - mF);
            if (v > best) { best = v; thr = t; }
        }
        return thr;
    }

    // Làm mờ hộp tách được (bán kính r)
    function boxBlur(g, w, h, r) {
        const tmp = new Float32Array(w * h), out = new Uint8Array(w * h);
        for (let y = 0; y < h; y++) {
            let s = 0, n = 0; const row = y * w;
            for (let x = -r; x <= r; x++) if (x >= 0 && x < w) { s += g[row + x]; n++; }
            for (let x = 0; x < w; x++) {
                tmp[row + x] = s / n;
                const a = x - r, b = x + r + 1;
                if (a >= 0) { s -= g[row + a]; n--; }
                if (b < w) { s += g[row + b]; n++; }
            }
        }
        for (let x = 0; x < w; x++) {
            let s = 0, n = 0;
            for (let y = -r; y <= r; y++) if (y >= 0 && y < h) { s += tmp[y * w + x]; n++; }
            for (let y = 0; y < h; y++) {
                out[y * w + x] = s / n;
                const a = y - r, b = y + r + 1;
                if (a >= 0) { s -= tmp[a * w + x]; n--; }
                if (b < h) { s += tmp[b * w + x]; n++; }
            }
        }
        return out;
    }

    // Co (erode) mặt nạ nhị phân 3x3, lặp iters lần
    function erode(m, w, h, iters) {
        let cur = m;
        for (let it = 0; it < iters; it++) {
            const nx = new Uint8Array(w * h);
            for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
                const i = y * w + x;
                if (cur[i] && cur[i - 1] && cur[i + 1] && cur[i - w] && cur[i + w] && cur[i - w - 1] && cur[i - w + 1] && cur[i + w - 1] && cur[i + w + 1]) nx[i] = 1;
            }
            cur = nx;
        }
        return cur;
    }

    // ---------- Tìm tờ giấy ----------
    // Trả về { corners: [TL, TR, BR, BL] (toạ độ ảnh gốc), areaFrac, identity } hoặc null.
    function paperQuad(gray, w, h) {
        const ds = downscaleGray(gray, w, h, 640);
        const g = boxBlur(ds.g, ds.w, ds.h, 2);
        const thr = otsu(g);
        const W = ds.w, H = ds.h, N = W * H;
        const raw = new Uint8Array(N);
        let bright = 0;
        for (let i = 0; i < N; i++) if (g[i] > thr) { raw[i] = 1; bright++; }
        if (bright < N * 0.15 || bright > N * 0.97) return null;             // gần như toàn nền hoặc toàn giấy: không có ranh giới để tìm
        const ER = 2;
        const mask = erode(raw, W, H, ER);
        // thành phần liên thông lớn nhất (BFS không đệ quy), ghi các điểm cực trị theo x+y và x−y
        const seen = new Uint8Array(N), stack = new Int32Array(N);
        let best = null;
        for (let s = 0; s < N; s++) {
            if (!mask[s] || seen[s]) continue;
            let sp = 0, area = 0;
            const ext = { tl: [1e9, 0, 0], br: [-1e9, 0, 0], tr: [-1e9, 0, 0], bl: [1e9, 0, 0] };
            stack[sp++] = s; seen[s] = 1;
            while (sp) {
                const i = stack[--sp], x = i % W, y = (i / W) | 0;
                area++;
                const a = x + y, d = x - y;
                if (a < ext.tl[0]) ext.tl = [a, x, y];
                if (a > ext.br[0]) ext.br = [a, x, y];
                if (d > ext.tr[0]) ext.tr = [d, x, y];
                if (d < ext.bl[0]) ext.bl = [d, x, y];
                if (x > 0 && mask[i - 1] && !seen[i - 1]) { seen[i - 1] = 1; stack[sp++] = i - 1; }
                if (x < W - 1 && mask[i + 1] && !seen[i + 1]) { seen[i + 1] = 1; stack[sp++] = i + 1; }
                if (y > 0 && mask[i - W] && !seen[i - W]) { seen[i - W] = 1; stack[sp++] = i - W; }
                if (y < H - 1 && mask[i + W] && !seen[i + W]) { seen[i + W] = 1; stack[sp++] = i + W; }
            }
            if (!best || area > best.area) best = { area: area, ext: ext };
        }
        if (!best || best.area < N * 0.2) return null;
        const c = [best.ext.tl, best.ext.tr, best.ext.br, best.ext.bl].map(e => [e[1], e[2]]);
        // bù phần đã co mặt nạ: đẩy mỗi góc ra ngoài theo hướng từ tâm, cộng thêm lề nhỏ để không cắt chữ sát mép
        const cx = (c[0][0] + c[1][0] + c[2][0] + c[3][0]) / 4, cy = (c[0][1] + c[1][1] + c[2][1] + c[3][1]) / 4;
        const grow = ER * 1.5 + 0.5;                       // bù đúng phần mặt nạ đã bị co (đỉnh góc lùi vào ~1,4×ER theo đường chéo)
        const q = c.map(p => { const dx = p[0] - cx, dy = p[1] - cy, L = Math.hypot(dx, dy) || 1; return [Math.min(W - 1, Math.max(0, p[0] + dx / L * grow)), Math.min(H - 1, Math.max(0, p[1] + dy / L * grow))]; });
        // kiểm tra hình dạng: lồi, diện tích tứ giác không lớn hơn nhiều so với vùng thật (nếu vùng hình chữ L, 4 điểm cực trị cho tứ giác sai)
        const quadArea = polyArea(q);
        if (!isConvex(q)) return null;
        // Vùng sáng phải phủ phần lớn tứ giác (chữ là các lỗ tối nhỏ trong giấy nên vẫn đạt; vùng hình chữ L hay hai vật sáng dính nhau thì không)
        let inside = 0, lit = 0;
        const bx0 = Math.max(0, Math.floor(Math.min(q[0][0], q[1][0], q[2][0], q[3][0]))), bx1 = Math.min(W - 1, Math.ceil(Math.max(q[0][0], q[1][0], q[2][0], q[3][0])));
        const by0 = Math.max(0, Math.floor(Math.min(q[0][1], q[1][1], q[2][1], q[3][1]))), by1 = Math.min(H - 1, Math.ceil(Math.max(q[0][1], q[1][1], q[2][1], q[3][1])));
        for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) if (pointInConvex(q, x, y)) { inside++; if (raw[y * W + x]) lit++; }
        if (inside < 1 || lit / inside < 0.5) return null;
        const areaFrac = quadArea / N;
        // góc gần trùng 4 góc ảnh => ảnh đã được cắt sát tờ giấy, không cần nắn
        const tol = 0.03 * Math.max(W, H);
        const ic = [[0, 0], [W - 1, 0], [W - 1, H - 1], [0, H - 1]];
        const identity = q.every((p, i) => Math.hypot(p[0] - ic[i][0], p[1] - ic[i][1]) <= tol);
        const k = ds.k;
        return { corners: q.map(p => [p[0] / k, p[1] / k]), areaFrac: areaFrac, identity: identity };
    }
    function polyArea(p) { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; }
    function cross(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
    function isConvex(p) { let sg = 0; for (let i = 0; i < 4; i++) { const c = cross(p[i], p[(i + 1) % 4], p[(i + 2) % 4]); if (Math.abs(c) < 1e-6) return false; const s = c > 0 ? 1 : -1; if (sg && s !== sg) return false; sg = s; } return true; }
    function pointInConvex(p, x, y) { let sg = 0; for (let i = 0; i < 4; i++) { const c = cross(p[i], p[(i + 1) % 4], [x, y]); if (c === 0) continue; const s = c > 0 ? 1 : -1; if (sg && s !== sg) return false; sg = s; } return true; }

    // ---------- Phép biến đổi phối cảnh ----------
    // Giải ma trận 8x8 (khử Gauss, chọn trụ): ánh xạ dst[i] -> src[i]; trả về [h0..h7] với h8 = 1
    function solveHomography(dst, src) {
        const A = [], b = [];
        for (let i = 0; i < 4; i++) {
            const [x, y] = dst[i], [u, v] = src[i];
            A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
            A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
        }
        for (let c = 0; c < 8; c++) {
            let p = c;
            for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
            if (Math.abs(A[p][c]) < 1e-12) return null;
            [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
            for (let r = c + 1; r < 8; r++) { const f = A[r][c] / A[c][c]; for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; }
        }
        const x = new Array(8);
        for (let r = 7; r >= 0; r--) { let s = b[r]; for (let k = r + 1; k < 8; k++) s -= A[r][k] * x[k]; x[r] = s / A[r][r]; }
        return x;
    }

    // Nắn ảnh nhiều kênh (1 = xám, 4 = RGBA) từ tứ giác nguồn sang hình chữ nhật ow×oh; ngoài vùng => trắng
    function warp(src, w, h, ch, quad, ow, oh) {
        const H = solveHomography([[0, 0], [ow - 1, 0], [ow - 1, oh - 1], [0, oh - 1]], quad);
        if (!H) return null;
        const out = ch === 4 ? new Uint8ClampedArray(ow * oh * 4) : new Uint8Array(ow * oh);
        out.fill(255);
        for (let y = 0; y < oh; y++) {
            for (let x = 0; x < ow; x++) {
                const d = H[6] * x + H[7] * y + 1;
                const sx = (H[0] * x + H[1] * y + H[2]) / d, sy = (H[3] * x + H[4] * y + H[5]) / d;
                if (!(sx >= 0 && sy >= 0 && sx <= w - 1 && sy <= h - 1)) continue;
                const x0 = sx | 0, y0 = sy | 0, x1 = x0 + 1 < w ? x0 + 1 : x0, y1 = y0 + 1 < h ? y0 + 1 : y0;
                const fx = sx - x0, fy = sy - y0, o = (y * ow + x) * ch;
                for (let c = 0; c < (ch === 4 ? 3 : 1); c++) {
                    const a = src[(y0 * w + x0) * ch + c], b = src[(y0 * w + x1) * ch + c], cc = src[(y1 * w + x0) * ch + c], dd = src[(y1 * w + x1) * ch + c];
                    out[o + c] = (a * (1 - fx) + b * fx) * (1 - fy) + (cc * (1 - fx) + dd * fx) * fy;
                }
                if (ch === 4) out[o + 3] = 255;
            }
        }
        return out;
    }

    // Tìm tờ giấy trong ảnh chụp RGBA và nắn phẳng. Trả về { data, w, h, corners } hoặc null (không chắc / đã phẳng / lỗi).
    function rectify(rgba, w, h, maxSide) {
        const gray = new Uint8Array(w * h);
        for (let i = 0, j = 0; j < gray.length; i += 4, j++) gray[j] = (rgba[i] * 299 + rgba[i + 1] * 587 + rgba[i + 2] * 114) / 1000 | 0;
        const q = paperQuad(gray, w, h);
        if (!q || q.identity || q.areaFrac < 0.25) return null;
        const [tl, tr, br, bl] = q.corners;
        const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
        let ow = Math.round(Math.max(d(tl, tr), d(bl, br))), oh = Math.round(Math.max(d(tl, bl), d(tr, br)));
        if (ow < 32 || oh < 32) return null;
        const cap = maxSide || 4200, k = Math.min(1, cap / Math.max(ow, oh));
        ow = Math.max(1, Math.round(ow * k)); oh = Math.max(1, Math.round(oh * k));
        // cạnh đối diện chênh quá lớn (>2.5 lần) => tứ giác bất thường, không nắn
        const r1 = d(tl, tr) / Math.max(1, d(bl, br)), r2 = d(tl, bl) / Math.max(1, d(tr, br));
        if (r1 > 2.5 || r1 < 0.4 || r2 > 2.5 || r2 < 0.4) return null;
        const data = warp(rgba, w, h, 4, q.corners, ow, oh);
        return data ? { data: data, w: ow, h: oh, corners: q.corners } : null;
    }

    // ---------- Khử bóng đổ / ánh sáng không đều ----------
    // Ước lượng nền = làm mờ của "dilate" (xoá chữ tối) trên bản thu nhỏ, rồi chia từng điểm cho nền. Chỉ áp dụng khi nền thật sự không đều.
    // Trả về true nếu đã sửa ảnh xám g tại chỗ.
    function flattenIllumination(g, w, h, minCv) {
        const ds = downscaleGray(g, w, h, 400);
        const r = Math.max(3, Math.round(Math.min(ds.w, ds.h) / 25));
        const dil = new Uint8Array(ds.w * ds.h), tmp = new Uint8Array(ds.w * ds.h);
        for (let y = 0; y < ds.h; y++) for (let x = 0; x < ds.w; x++) {                 // dilate ngang
            let m = 0; const x0 = Math.max(0, x - r), x1 = Math.min(ds.w - 1, x + r);
            for (let xx = x0; xx <= x1; xx++) { const v = ds.g[y * ds.w + xx]; if (v > m) m = v; }
            tmp[y * ds.w + x] = m;
        }
        for (let y = 0; y < ds.h; y++) for (let x = 0; x < ds.w; x++) {                 // dilate dọc
            let m = 0; const y0 = Math.max(0, y - r), y1 = Math.min(ds.h - 1, y + r);
            for (let yy = y0; yy <= y1; yy++) { const v = tmp[yy * ds.w + x]; if (v > m) m = v; }
            dil[y * ds.w + x] = m;
        }
        const bg = boxBlur(dil, ds.w, ds.h, r);
        let s = 0, s2 = 0;
        for (let i = 0; i < bg.length; i++) { s += bg[i]; s2 += bg[i] * bg[i]; }
        const mean = s / bg.length, sd = Math.sqrt(Math.max(0, s2 / bg.length - mean * mean));
        if (!(mean > 40) || sd / mean < (minCv == null ? 0.08 : minCv)) return false;   // nền đã đều (bản scan) hoặc quá tối: không đụng vào
        for (let y = 0; y < h; y++) {
            const fy = Math.min(ds.h - 1, y * ds.k), y0 = fy | 0, y1 = Math.min(ds.h - 1, y0 + 1), ty = fy - y0;
            for (let x = 0; x < w; x++) {
                const fx = Math.min(ds.w - 1, x * ds.k), x0 = fx | 0, x1 = Math.min(ds.w - 1, x0 + 1), tx = fx - x0;
                const b = (bg[y0 * ds.w + x0] * (1 - tx) + bg[y0 * ds.w + x1] * tx) * (1 - ty) + (bg[y1 * ds.w + x0] * (1 - tx) + bg[y1 * ds.w + x1] * tx) * ty;
                const v = g[y * w + x] * 255 / Math.max(b, 30);
                g[y * w + x] = v > 255 ? 255 : v;
            }
        }
        return true;
    }

    // ---------- Hướng của dòng chữ ----------
    // 'h' nếu dòng chữ nằm ngang (hình chiếu theo hàng có phương sai lớn hơn), 'v' nếu dọc (trang bị xoay 90°/270°). ratio = độ chênh.
    // Phải gọi trên ảnh nhị phân ĐÃ XÓA đường kẻ bảng, nếu không các vạch kẻ làm lệch kết quả.
    function textAxis(bin, w, h) {
        const rows = new Float64Array(h), cols = new Float64Array(w);
        for (let y = 0; y < h; y++) { const row = y * w; for (let x = 0; x < w; x++) if (bin[row + x]) { rows[y]++; cols[x]++; } }
        const variance = a => { let s = 0, s2 = 0; for (let i = 0; i < a.length; i++) { s += a[i]; s2 += a[i] * a[i]; } const m = s / a.length; return s2 / a.length - m * m; };
        const vr = variance(rows) * (w / h), vc = variance(cols) * (h / w);                // chuẩn hóa theo kích thước
        const ratio = Math.max(vr, vc) / Math.max(1e-9, Math.min(vr, vc));
        return { axis: vr >= vc ? 'h' : 'v', ratio: ratio };
    }

    // Xoay ảnh xám theo bội số 90° ngược/ cùng chiều kim đồng hồ: k=1 -> 90° CW, 2 -> 180°, 3 -> 270° CW (= 90° CCW)
    function rotate90(g, w, h, k) {
        k = ((k % 4) + 4) % 4;
        if (k === 0) return { g: g, w: w, h: h };
        const out = new Uint8Array(g.length);
        if (k === 2) { for (let i = 0; i < g.length; i++) out[g.length - 1 - i] = g[i]; return { g: out, w: w, h: h }; }
        const ow = h, oh = w;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            // 90° CW: (x,y) -> (h-1-y, x);   270° CW: (x,y) -> (y, w-1-x)
            if (k === 1) out[x * ow + (h - 1 - y)] = g[y * w + x];
            else out[(w - 1 - x) * ow + y] = g[y * w + x];
        }
        return { g: out, w: ow, h: oh };
    }

    global.PDFPhotoPrep = {
        rectify: rectify,
        flattenIllumination: flattenIllumination,
        textAxis: textAxis,
        rotate90: rotate90,
        _t: { downscaleGray, otsu, boxBlur, erode, paperQuad, solveHomography, warp, polyArea, isConvex, pointInConvex }
    };
})(typeof window !== 'undefined' ? window : globalThis);
