(function(g){const modules={"image/filters":function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.applyDocumentFilter = applyDocumentFilter;
function clampByte(v) {
    return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}
/**
 * Separable box blur on a single-channel Float32Array/Uint8Array for fast local background estimation
 */
function boxBlurGray(src, width, height, radius) {
    const n = width * height;
    const temp = new Float32Array(n);
    const out = new Float32Array(n);
    const r = Math.max(1, Math.min(radius, Math.floor(Math.min(width, height) / 3)));
    // Horizontal pass using sliding prefix sum
    for (let y = 0; y < height; y++) {
        const row = y * width;
        let sum = 0;
        let count = 0;
        for (let x = 0; x <= r && x < width; x++) {
            sum += src[row + x];
            count++;
        }
        for (let x = 0; x < width; x++) {
            temp[row + x] = sum / count;
            const addX = x + r + 1;
            const remX = x - r;
            if (addX < width) {
                sum += src[row + addX];
                count++;
            }
            if (remX >= 0) {
                sum -= src[row + remX];
                count--;
            }
        }
    }
    // Vertical pass
    for (let x = 0; x < width; x++) {
        let sum = 0;
        let count = 0;
        for (let y = 0; y <= r && y < height; y++) {
            sum += temp[y * width + x];
            count++;
        }
        for (let y = 0; y < height; y++) {
            out[y * width + x] = sum / count;
            const addY = y + r + 1;
            const remY = y - r;
            if (addY < height) {
                sum += temp[addY * width + x];
                count++;
            }
            if (remY >= 0) {
                sum -= temp[remY * width + x];
                count--;
            }
        }
    }
    return out;
}
/**
 * Fast 3x3 gentle edge-preserving denoise
 */
function applyGentleDenoise(rgba, width, height, strength) {
    if (strength <= 0)
        return;
    const alpha = Math.min(0.45, (strength / 100) * 0.45);
    const copy = new Uint8ClampedArray(rgba);
    for (let y = 1; y < height - 1; y++) {
        const row = y * width;
        for (let x = 1; x < width - 1; x++) {
            const idx = (row + x) * 4;
            const up = ((y - 1) * width + x) * 4;
            const dn = ((y + 1) * width + x) * 4;
            const lf = (row + x - 1) * 4;
            const rt = (row + x + 1) * 4;
            for (let c = 0; c < 3; c++) {
                const center = copy[idx + c];
                const avg = (copy[up + c] + copy[dn + c] + copy[lf + c] + copy[rt + c]) * 0.25;
                // Only smooth low-contrast grain, preserve sharp text edges
                const diff = Math.abs(center - avg);
                if (diff < 28) {
                    rgba[idx + c] = clampByte(center * (1 - alpha) + avg * alpha);
                }
            }
        }
    }
}
/**
 * Halo-limited unsharp mask
 */
function applyUnsharpMask(rgba, width, height, amountPct) {
    if (amountPct <= 0)
        return;
    const amount = (amountPct / 100) * 0.85;
    const copy = new Uint8ClampedArray(rgba);
    const maxHalo = 36;
    for (let y = 1; y < height - 1; y++) {
        const row = y * width;
        for (let x = 1; x < width - 1; x++) {
            const idx = (row + x) * 4;
            const up = ((y - 1) * width + x) * 4;
            const dn = ((y + 1) * width + x) * 4;
            const lf = (row + x - 1) * 4;
            const rt = (row + x + 1) * 4;
            for (let c = 0; c < 3; c++) {
                const center = copy[idx + c];
                const blur = (copy[up + c] + copy[dn + c] + copy[lf + c] + copy[rt + c]) * 0.25;
                let delta = (center - blur) * amount;
                if (Math.abs(delta) < 2)
                    delta = 0; // avoid amplifying sensor noise
                if (delta > maxHalo)
                    delta = maxHalo;
                else if (delta < -maxHalo)
                    delta = -maxHalo;
                rgba[idx + c] = clampByte(center + delta);
            }
        }
    }
}
/**
 * Adaptive Bradley/Sauvola-inspired local threshold using integral image
 */
function applyAdaptiveBW(rgba, width, height, contrastAdj, brightnessAdj) {
    const n = width * height;
    const gray = new Uint8Array(n);
    for (let i = 0, p = 0; i < n; i++, p += 4) {
        gray[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8;
    }
    // Build 64-bit safe Float64 integral image
    const integral = new Float64Array((width + 1) * (height + 1));
    const iw = width + 1;
    for (let y = 1; y <= height; y++) {
        let rowSum = 0;
        const srcRow = (y - 1) * width;
        const intRow = y * iw;
        const prevRow = (y - 1) * iw;
        for (let x = 1; x <= width; x++) {
            rowSum += gray[srcRow + x - 1];
            integral[intRow + x] = integral[prevRow + x] + rowSum;
        }
    }
    const radius = Math.max(8, Math.round(Math.min(width, height) / 36));
    // Bias factor: higher brightnessAdj lowers threshold slightly (cleaner white); higher contrastAdj tightens threshold
    const tBias = 0.13 - brightnessAdj * 0.0015 + contrastAdj * 0.001;
    const clampedBias = Math.max(0.05, Math.min(0.26, tBias));
    for (let y = 0; y < height; y++) {
        const y1 = Math.max(0, y - radius);
        const y2 = Math.min(height - 1, y + radius);
        for (let x = 0; x < width; x++) {
            const x1 = Math.max(0, x - radius);
            const x2 = Math.min(width - 1, x + radius);
            const count = (x2 - x1 + 1) * (y2 - y1 + 1);
            const sum = integral[(y2 + 1) * iw + (x2 + 1)] -
                integral[y1 * iw + (x2 + 1)] -
                integral[(y2 + 1) * iw + x1] +
                integral[y1 * iw + x1];
            const localMean = sum / count;
            const lum = gray[y * width + x];
            const outVal = lum < localMean * (1 - clampedBias) && lum < 215 ? 0 : 255;
            const p = (y * width + x) * 4;
            rgba[p] = outVal;
            rgba[p + 1] = outVal;
            rgba[p + 2] = outVal;
            rgba[p + 3] = 255;
        }
    }
}
/**
 * Applies the selected document filter & adjustments cleanly on a copy of the warped RGBA buffer.
 */
/**
 * V3.6.1: estimate the paper surface (local "white level") of a page.
 * Works on a reduced copy: block-average of the max channel, grey dilation (removes text strokes),
 * box blur, then bilinear upsample. Returns a Float32Array of width*height.
 */
function estimatePaperBackground(rgba, width, height) {
    const n = width * height;
    const block = Math.max(1, Math.ceil(Math.max(width, height) / 360));
    const sw = Math.max(1, Math.ceil(width / block));
    const sh = Math.max(1, Math.ceil(height / block));
    const small = new Uint8Array(sw * sh);
    for (let by = 0; by < sh; by++) {
        const y0 = by * block;
        const y1 = Math.min(height, y0 + block);
        for (let bx = 0; bx < sw; bx++) {
            const x0 = bx * block;
            const x1 = Math.min(width, x0 + block);
            let sum = 0;
            let cnt = 0;
            for (let y = y0; y < y1; y++) {
                let p = (y * width + x0) * 4;
                for (let x = x0; x < x1; x++, p += 4) {
                    sum += Math.max(rgba[p], rgba[p + 1], rgba[p + 2]);
                    cnt++;
                }
            }
            small[by * sw + bx] = cnt ? Math.round(sum / cnt) : 255;
        }
    }
    // grey dilation (separable) removes dark strokes narrower than the kernel
    const k = block === 1 ? Math.max(2, Math.min(6, Math.round(Math.min(width, height) / 60))) : 3;
    const tmp = new Uint8Array(sw * sh);
    for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
            let m = 0;
            const xa = Math.max(0, x - k);
            const xb = Math.min(sw - 1, x + k);
            for (let xx = xa; xx <= xb; xx++) {
                const v = small[y * sw + xx];
                if (v > m)
                    m = v;
            }
            tmp[y * sw + x] = m;
        }
    }
    const dil = new Uint8Array(sw * sh);
    for (let y = 0; y < sh; y++) {
        const ya = Math.max(0, y - k);
        const yb = Math.min(sh - 1, y + k);
        for (let x = 0; x < sw; x++) {
            let m = 0;
            for (let yy = ya; yy <= yb; yy++) {
                const v = tmp[yy * sw + x];
                if (v > m)
                    m = v;
            }
            dil[y * sw + x] = m;
        }
    }
    const smooth = boxBlurGray(dil, sw, sh, Math.max(2, k + 1));
    // bilinear upsample to full size
    const bg = new Float32Array(n);
    const xi0 = new Int32Array(width);
    const xi1 = new Int32Array(width);
    const xf = new Float32Array(width);
    for (let x = 0; x < width; x++) {
        const fx = Math.min(sw - 1, Math.max(0, (x + 0.5) / block - 0.5));
        const i0 = Math.floor(fx);
        xi0[x] = i0;
        xi1[x] = Math.min(sw - 1, i0 + 1);
        xf[x] = fx - i0;
    }
    for (let y = 0; y < height; y++) {
        const fy = Math.min(sh - 1, Math.max(0, (y + 0.5) / block - 0.5));
        const j0 = Math.floor(fy);
        const j1 = Math.min(sh - 1, j0 + 1);
        const wy = fy - j0;
        const r0 = j0 * sw;
        const r1 = j1 * sw;
        const row = y * width;
        for (let x = 0; x < width; x++) {
            const a = smooth[r0 + xi0[x]] * (1 - xf[x]) + smooth[r0 + xi1[x]] * xf[x];
            const b = smooth[r1 + xi0[x]] * (1 - xf[x]) + smooth[r1 + xi1[x]] * xf[x];
            bg[row + x] = a * (1 - wy) + b * wy;
        }
    }
    return bg;
}
/**
 * V3.7: classify a page from its source pixels (before any normalisation).
 * paperLevel = bright end (90th percentile) of the estimated paper surface;
 * paperFraction = share of pixels that look like paper (close to the local paper level);
 * paperSat = mean saturation of those paper pixels.
 * kind: 'photo' (little paper), 'dark' (dim page), 'colored' (tinted paper) or 'white'.
 */
function analyzePageKind(rgba, bg, width, height) {
    const n = width * height;
    const stride = Math.max(1, Math.floor(n / 60000));
    const hist = new Uint32Array(256);
    const srcHist = new Uint32Array(256);
    let sampled = 0, paperLike = 0, paperLike90 = 0, satSum = 0;
    for (let i = 0; i < n; i += stride) {
        const p = i * 4;
        const mx = Math.max(rgba[p], rgba[p + 1], rgba[p + 2]);
        const mn = Math.min(rgba[p], rgba[p + 1], rgba[p + 2]);
        hist[Math.min(255, Math.round(bg[i]))]++;
        srcHist[mx]++;
        sampled++;
        if (mx >= 0.9 * bg[i])
            paperLike90++;
        if (mx >= 0.78 * bg[i]) {
            paperLike++;
            satSum += mx > 0 ? (mx - mn) / mx : 0;
        }
    }
    const percentile = (h, frac) => {
        let acc = 0;
        for (let v = 0; v < 256; v++) {
            acc += h[v];
            if (acc >= sampled * frac)
                return v;
        }
        return 255;
    };
    const paperLevel = percentile(hist, 0.9);
    const sourceMedian = percentile(srcHist, 0.5);
    const paperFraction = paperLike / Math.max(1, sampled);
    const paperFraction90 = paperLike90 / Math.max(1, sampled);
    const paperSat = paperLike ? satSum / paperLike : 0;
    let kind = 'white';
    if (sourceMedian < 90)
        kind = 'dark'; // most of the frame is dark, whatever the local brightest areas are
    else if (paperFraction < 0.4)
        kind = 'photo';
    else if (paperLevel < 90)
        kind = 'dark';
    else if (paperSat >= 0.14)
        kind = paperSat > 0.45 || paperFraction90 < 0.8 ? 'photo' : 'colored';
    return { kind, paperLevel, sourceMedian, paperFraction, paperFraction90, paperSat };
}
function applyDocumentFilter(warpedRGBA, width, height, preset, adjustments) {
    const out = new Uint8ClampedArray(warpedRGBA);
    const n = width * height;
    if (preset === 'original') {
        // Only apply user manual sliders if non-zero; zero changes by default
        if (adjustments.denoise > 0)
            applyGentleDenoise(out, width, height, adjustments.denoise);
        if (adjustments.brightness !== 0 || adjustments.contrast !== 0) {
            applyToneAdjust(out, adjustments.brightness, adjustments.contrast);
        }
        if (adjustments.sharpness > 0)
            applyUnsharpMask(out, width, height, adjustments.sharpness);
        return out;
    }
    if (adjustments.denoise > 0) {
        applyGentleDenoise(out, width, height, adjustments.denoise);
    }
    if (preset === 'bw') {
        applyAdaptiveBW(out, width, height, adjustments.contrast, adjustments.brightness);
        return out;
    }
    if (preset === 'gray') {
        const cFactor = (100 + adjustments.contrast) / 100;
        const bOffset = adjustments.brightness * 1.4;
        for (let i = 0; i < n * 4; i += 4) {
            let lum = (out[i] * 77 + out[i + 1] * 150 + out[i + 2] * 29) >> 8;
            lum = clampByte((lum - 128) * cFactor + 128 + bOffset);
            out[i] = lum;
            out[i + 1] = lum;
            out[i + 2] = lum;
        }
        if (adjustments.sharpness > 0)
            applyUnsharpMask(out, width, height, adjustments.sharpness);
        return out;
    }
    // V3.7: paper-level normalisation with page classification.
    // The paper surface is estimated on a reduced image (grey closing, so text does not darken the
    // estimate). The page is first classified from its SOURCE pixels (white paper / coloured paper /
    // dark page / ordinary photo) and the strength of the clean-up is chosen from that, so a dark grey
    // page or a photo is never forced to white. Each pixel is then divided by the local paper level.
    if (preset === 'magic' || preset === 'deshadow' || preset === 'signature' || preset === 'receipt') {
        const bg = estimatePaperBackground(out, width, height);
        const info = analyzePageKind(out, bg, width, height);
        const kind = info.kind;
        const paperLevel = Math.max(60, info.paperLevel);
        const maxGain = preset === 'deshadow' ? 3.2 : preset === 'receipt' ? 3.0 : 2.8;
        // overall lift of the paper towards white: full for bright paper, almost none for dark pages
        const liftCap = 1 + 0.75 * Math.max(0, Math.min(1, (paperLevel - 60) / 90));
        const lift = Math.max(1, Math.min(250 / paperLevel, liftCap));
        const strength = kind === 'photo' ? 0.35 : 1;
        const blend = (preset === 'deshadow' ? 1 : 0.94) * strength;
        const toneStrength = kind === 'dark' ? 0.15 : kind === 'photo' ? 0.4 : kind === 'colored' ? 0.5 : 1;
        const contrastBase = preset === 'receipt'
            ? 1.28 + adjustments.contrast * 0.012
            : preset === 'magic'
                ? 1.18 + adjustments.contrast * 0.01
                : 1.1 + adjustments.contrast * 0.01;
        const contrastBoost = 1 + (contrastBase - 1) * toneStrength;
        const brightShift = adjustments.brightness * 1.2;
        const useLevels = kind === 'white';
        const useKnee = kind === 'white';
        const inkFlag = new Uint8Array(n);
        const hist = new Uint32Array(256);
        const stride = Math.max(1, Math.floor(n / 250000));
        let sampled = 0;
        // pass 1: divide by local paper level, remember coloured ink, collect histogram
        for (let i = 0, p = 0; i < n; i++, p += 4) {
            const r = out[p];
            const g = out[p + 1];
            const b = out[p + 2];
            const localBg = Math.max(60, bg[i]);
            const relGain = kind === 'dark' ? 1 : Math.max(0.85, Math.min(maxGain, paperLevel / localBg));
            const gain = kind === 'dark' ? 1 : Math.min(relGain * lift, maxGain * 1.5);
            const effGain = 1 + (gain - 1) * blend;
            const maxC = Math.max(r, g, b);
            const minC = Math.min(r, g, b);
            const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
            if ((preset === 'signature' || adjustments.preserveColor) && sat > 0.24 && maxC < 235)
                inkFlag[i] = 1;
            const nr = Math.min(255, r * effGain);
            const ng = Math.min(255, g * effGain);
            const nb = Math.min(255, b * effGain);
            out[p] = nr;
            out[p + 1] = ng;
            out[p + 2] = nb;
            if (i % stride === 0) {
                hist[(nr * 77 + ng * 150 + nb * 29) >> 8]++;
                sampled++;
            }
        }
        // auto levels (white / coloured paper only). Coloured paper keeps its black point so its tint stays.
        let lo = 0;
        let hi = 255;
        if (useLevels && sampled > 1000) {
            const at = (frac) => {
                const target = sampled * frac;
                let acc = 0;
                for (let v = 0; v < 256; v++) {
                    acc += hist[v];
                    if (acc >= target)
                        return v;
                }
                return 255;
            };
            lo = kind === 'white' ? Math.min(70, at(0.005)) : 0;
            hi = Math.max(170, at(0.97));
            if (hi - lo < 60) {
                lo = 0;
                hi = 255;
            }
        }
        const levelScale = 255 / Math.max(1, hi - lo);
        // pass 2: levels + tone. Coloured ink (stamps, signatures) keeps its own chroma.
        for (let i = 0, p = 0; i < n; i++, p += 4) {
            if (inkFlag[i] && preset !== 'receipt') {
                const r1 = out[p], g1 = out[p + 1], b1 = out[p + 2];
                const lum1 = (r1 * 77 + g1 * 150 + b1 * 29) / 256;
                const inkFactor = 1.06 + adjustments.contrast * 0.004;
                const lumT = (lum1 - 140) * inkFactor + 140 + brightShift * 0.5;
                const maxN = Math.max(r1, g1, b1), minN = Math.min(r1, g1, b1);
                const sat1 = maxN > 0 ? (maxN - minN) / maxN : 0;
                let cr = r1 - lum1, cg = g1 - lum1, cb = b1 - lum1;
                let r2 = lumT + cr, g2 = lumT + cg, b2 = lumT + cb;
                const maxO = Math.max(r2, g2, b2), minO = Math.min(r2, g2, b2);
                const sat2 = maxO > 0 ? (maxO - minO) / maxO : 0;
                // never let the output be more saturated than the (normalised) source by more than 8%
                const limit = sat1 * 1.08 + 0.01;
                if (sat2 > limit && sat2 > 0) {
                    const k = limit / sat2;
                    r2 = lumT + cr * k;
                    g2 = lumT + cg * k;
                    b2 = lumT + cb * k;
                }
                out[p] = clampByte(r2);
                out[p + 1] = clampByte(g2);
                out[p + 2] = clampByte(b2);
                continue;
            }
            let nr = (out[p] - lo) * levelScale;
            let ng = (out[p + 1] - lo) * levelScale;
            let nb = (out[p + 2] - lo) * levelScale;
            if (preset === 'receipt') {
                const lum = (nr * 77 + ng * 150 + nb * 29) / 256;
                const pushed = (lum - 165) * contrastBoost + 165 + brightShift;
                const v = clampByte(useKnee && pushed > 228 ? 255 : pushed);
                out[p] = v;
                out[p + 1] = v;
                out[p + 2] = v;
            }
            else {
                const pivot = preset === 'magic' ? 168 : 178;
                nr = (nr - pivot) * contrastBoost + pivot + brightShift;
                ng = (ng - pivot) * contrastBoost + pivot + brightShift;
                nb = (nb - pivot) * contrastBoost + pivot + brightShift;
                if (useKnee) {
                    // white knee: near-white paper noise snaps to pure white, light greys are untouched
                    nr = nr > 232 ? Math.min(255, 232 + (nr - 232) * 3) : nr;
                    ng = ng > 232 ? Math.min(255, 232 + (ng - 232) * 3) : ng;
                    nb = nb > 232 ? Math.min(255, 232 + (nb - 232) * 3) : nb;
                }
                if (!adjustments.preserveColor) {
                    const lum = (nr * 77 + ng * 150 + nb * 29) / 256;
                    nr = ng = nb = lum;
                }
                out[p] = clampByte(nr);
                out[p + 1] = clampByte(ng);
                out[p + 2] = clampByte(nb);
            }
        }
    }
    else if (preset === 'natural') {
        applyToneAdjust(out, 6 + adjustments.brightness, 10 + adjustments.contrast);
    }
    if (adjustments.sharpness > 0) {
        applyUnsharpMask(out, width, height, adjustments.sharpness);
    }
    return out;
}
function applyToneAdjust(rgba, brightness, contrast) {
    const cFactor = (100 + contrast) / 100;
    const bOffset = brightness * 1.3;
    for (let i = 0; i < rgba.length; i += 4) {
        rgba[i] = clampByte((rgba[i] - 128) * cFactor + 128 + bOffset);
        rgba[i + 1] = clampByte((rgba[i + 1] - 128) * cFactor + 128 + bOffset);
        rgba[i + 2] = clampByte((rgba[i + 2] - 128) * cFactor + 128 + bOffset);
    }
}

},"image/geometry":function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clamp01 = clamp01;
exports.dist = dist;
exports.rotatePointForward = rotatePointForward;
exports.rotatePointInverse = rotatePointInverse;
exports.rotateQuadForward = rotateQuadForward;
exports.orderCornersClockwise = orderCornersClockwise;
exports.quadArea = quadArea;
exports.isValidQuad = isValidQuad;
exports.computeHomography = computeHomography;
exports.computeOutputDimensions = computeOutputDimensions;
exports.warpPerspectiveRGBA = warpPerspectiveRGBA;
exports.autoDeskewRGBA = autoDeskewRGBA;
const config_1 = require("../core/config");
function clamp01(val) {
    return Math.max(0, Math.min(1, val));
}
function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
}
/**
 * Rotate a normalized point [0..1] by rotationDeg clockwise (from unrotated source -> rotated display)
 */
function rotatePointForward(p, rotation) {
    switch (rotation) {
        case 90:
            return { x: 1 - p.y, y: p.x };
        case 180:
            return { x: 1 - p.x, y: 1 - p.y };
        case 270:
            return { x: p.y, y: 1 - p.x };
        default:
            return { x: p.x, y: p.y };
    }
}
/**
 * Inverse rotate a normalized point [0..1] (from rotated display -> unrotated source)
 */
function rotatePointInverse(p, rotation) {
    switch (rotation) {
        case 90:
            return { x: p.y, y: 1 - p.x };
        case 180:
            return { x: 1 - p.x, y: 1 - p.y };
        case 270:
            return { x: 1 - p.y, y: p.x };
        default:
            return { x: p.x, y: p.y };
    }
}
function rotateQuadForward(quad, rotation) {
    const rotated = quad.map((p) => rotatePointForward(p, rotation));
    return orderCornersClockwise(rotated);
}
function orderCornersClockwise(pts) {
    // Compute centroid
    const cx = (pts[0].x + pts[1].x + pts[2].x + pts[3].x) / 4;
    const cy = (pts[0].y + pts[1].y + pts[2].y + pts[3].y) / 4;
    // Sort by angle around centroid
    const sorted = [...pts].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
    // Find top-left (minimum x + y)
    let tlIdx = 0;
    let minSum = Infinity;
    for (let i = 0; i < 4; i++) {
        const s = sorted[i].x + sorted[i].y;
        if (s < minSum) {
            minSum = s;
            tlIdx = i;
        }
    }
    return [
        sorted[tlIdx],
        sorted[(tlIdx + 1) % 4],
        sorted[(tlIdx + 2) % 4],
        sorted[(tlIdx + 3) % 4],
    ];
}
function cross(o, a, b) {
    return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}
function segmentsIntersect(a1, a2, b1, b2) {
    const d1 = cross(b1, b2, a1);
    const d2 = cross(b1, b2, a2);
    const d3 = cross(a1, a2, b1);
    const d4 = cross(a1, a2, b2);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}
function quadArea(quad) {
    let area = 0;
    for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        area += quad[i].x * quad[j].y - quad[j].x * quad[i].y;
    }
    return Math.abs(area) / 2;
}
/**
 * Validates that a quad is strictly convex, non-self-intersecting, and covers at least minAreaRatio
 */
function isValidQuad(quad, minAreaRatio = 0.015) {
    const area = quadArea(quad);
    if (area < minAreaRatio) {
        return { valid: false, reason: 'Vùng chọn quá nhỏ' };
    }
    // Check self-intersection of diagonals / opposite edges
    if (segmentsIntersect(quad[0], quad[1], quad[2], quad[3]) || segmentsIntersect(quad[1], quad[2], quad[3], quad[0])) {
        return { valid: false, reason: 'Các cạnh không được cắt nhau' };
    }
    // Check convexity: all cross products must share the same non-zero sign
    let sign = 0;
    for (let i = 0; i < 4; i++) {
        const p0 = quad[i];
        const p1 = quad[(i + 1) % 4];
        const p2 = quad[(i + 2) % 4];
        const c = cross(p0, p1, p2);
        if (Math.abs(c) < 1e-6) {
            return { valid: false, reason: 'Bốn góc không được thẳng hàng' };
        }
        const s = c > 0 ? 1 : -1;
        if (sign === 0)
            sign = s;
        else if (sign !== s) {
            return { valid: false, reason: 'Tứ giác phải là hình lồi' };
        }
    }
    return { valid: true };
}
/**
 * Solves 8x8 linear system for 2D projective homography mapping src -> dst.
 * Returns 9-element matrix [h0, h1, h2, h3, h4, h5, h6, h7, 1] or null if singular.
 */
function computeHomography(src, dst) {
    const A = [];
    const b = [];
    for (let i = 0; i < 4; i++) {
        const sx = src[i].x;
        const sy = src[i].y;
        const dx = dst[i].x;
        const dy = dst[i].y;
        A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy]);
        b.push(dx);
        A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy]);
        b.push(dy);
    }
    // Gaussian elimination with partial pivoting
    const n = 8;
    for (let col = 0; col < n; col++) {
        let maxRow = col;
        let maxVal = Math.abs(A[col][col]);
        for (let row = col + 1; row < n; row++) {
            const val = Math.abs(A[row][col]);
            if (val > maxVal) {
                maxVal = val;
                maxRow = row;
            }
        }
        if (maxVal < 1e-10) {
            return null;
        }
        if (maxRow !== col) {
            [A[col], A[maxRow]] = [A[maxRow], A[col]];
            [b[col], b[maxRow]] = [b[maxRow], b[col]];
        }
        const pivot = A[col][col];
        for (let j = col; j < n; j++)
            A[col][j] /= pivot;
        b[col] /= pivot;
        for (let row = 0; row < n; row++) {
            if (row === col)
                continue;
            const factor = A[row][col];
            if (Math.abs(factor) < 1e-12)
                continue;
            for (let j = col; j < n; j++) {
                A[row][j] -= factor * A[col][j];
            }
            b[row] -= factor * b[col];
        }
    }
    return new Float64Array([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], 1]);
}
function computeOutputDimensions(cornersUnrotated, srcW, srcH, rotation, paperAspect, targetMaxEdge) {
    // First rotate the normalized quad to display orientation
    const rotatedQuad = rotateQuadForward(cornersUnrotated, rotation);
    const dispW = rotation === 90 || rotation === 270 ? srcH : srcW;
    const dispH = rotation === 90 || rotation === 270 ? srcW : srcH;
    const pxQuad = rotatedQuad.map((p) => ({ x: p.x * dispW, y: p.y * dispH }));
    const topW = dist(pxQuad[0], pxQuad[1]);
    const botW = dist(pxQuad[3], pxQuad[2]);
    const leftH = dist(pxQuad[0], pxQuad[3]);
    const rightH = dist(pxQuad[1], pxQuad[2]);
    let estW = Math.max(topW, botW);
    let estH = Math.max(leftH, rightH);
    // Subtle perspective aspect correction
    const avgW = (topW + botW) / 2;
    const avgH = (leftH + rightH) / 2;
    if (avgW > 1 && avgH > 1) {
        estW = Math.max(estW, avgW);
        estH = Math.max(estH, avgH);
    }
    // Optional paper aspect ratio constraint (without shrinking below legible bounds)
    const paper = config_1.PAPER_SIZES[paperAspect];
    if (paper && paper.ratio) {
        const isLandscape = estW > estH;
        const targetRatio = isLandscape ? 1 / paper.ratio : paper.ratio;
        if (estW / Math.max(1, estH) > targetRatio) {
            estH = estW / targetRatio;
        }
        else {
            estW = estH * targetRatio;
        }
    }
    const maxSide = Math.max(estW, estH, 64);
    // Never upscale beyond source quad pixels!
    const scale = maxSide > targetMaxEdge ? targetMaxEdge / maxSide : 1;
    return {
        width: Math.max(64, Math.round(estW * scale)),
        height: Math.max(64, Math.round(estH * scale)),
        rotatedQuad,
    };
}
/**
 * Performs bilinear perspective warp from unrotated source RGBA buffer
 * using unrotated normalized quad + target rotation.
 */
function warpPerspectiveRGBA(srcRGBA, srcW, srcH, dstW, dstH, cornersUnrotated, rotation) {
    // Determine which unrotated source corner maps to each destination corner
    // In rotated display, rotatedQuad = rotateQuadForward(cornersUnrotated, rotation)
    // For each display corner (TL, TR, BR, BL), inverse-rotate to find exact unrotated source point!
    const rotQuad = rotateQuadForward(cornersUnrotated, rotation);
    const srcCornersNormalized = rotQuad.map((p) => rotatePointInverse(p, rotation));
    const srcPts = [
        { x: srcCornersNormalized[0].x * srcW, y: srcCornersNormalized[0].y * srcH },
        { x: srcCornersNormalized[1].x * srcW, y: srcCornersNormalized[1].y * srcH },
        { x: srcCornersNormalized[2].x * srcW, y: srcCornersNormalized[2].y * srcH },
        { x: srcCornersNormalized[3].x * srcW, y: srcCornersNormalized[3].y * srcH },
    ];
    const dstPts = [
        { x: 0, y: 0 },
        { x: dstW - 1, y: 0 },
        { x: dstW - 1, y: dstH - 1 },
        { x: 0, y: dstH - 1 },
    ];
    // Inverse homography: destination -> source
    const H = computeHomography(dstPts, srcPts);
    const out = new Uint8ClampedArray(dstW * dstH * 4);
    if (!H) {
        // Safe axis-aligned fallback if degenerate
        out.fill(255);
        return out;
    }
    const h0 = H[0], h1 = H[1], h2 = H[2];
    const h3 = H[3], h4 = H[4], h5 = H[5];
    const h6 = H[6], h7 = H[7], h8 = H[8];
    const maxX = srcW - 1;
    const maxY = srcH - 1;
    for (let y = 0; y < dstH; y++) {
        let px = h1 * y + h2;
        let py = h4 * y + h5;
        let pw = h7 * y + h8;
        const rowOffset = y * dstW * 4;
        for (let x = 0; x < dstW; x++) {
            const invW = 1 / (pw || 1e-7);
            let sx = px * invW;
            let sy = py * invW;
            px += h0;
            py += h3;
            pw += h6;
            if (sx < 0)
                sx = 0;
            else if (sx > maxX)
                sx = maxX;
            if (sy < 0)
                sy = 0;
            else if (sy > maxY)
                sy = maxY;
            const x0 = sx | 0;
            const y0 = sy | 0;
            const x1 = x0 < maxX ? x0 + 1 : maxX;
            const y1 = y0 < maxY ? y0 + 1 : maxY;
            const fx = sx - x0;
            const fy = sy - y0;
            const ifx = 1 - fx;
            const ify = 1 - fy;
            const w00 = ifx * ify;
            const w10 = fx * ify;
            const w01 = ifx * fy;
            const w11 = fx * fy;
            const i00 = (y0 * srcW + x0) * 4;
            const i10 = (y0 * srcW + x1) * 4;
            const i01 = (y1 * srcW + x0) * 4;
            const i11 = (y1 * srcW + x1) * 4;
            const dstIdx = rowOffset + x * 4;
            out[dstIdx] = (srcRGBA[i00] * w00 + srcRGBA[i10] * w10 + srcRGBA[i01] * w01 + srcRGBA[i11] * w11 + 0.5) | 0;
            out[dstIdx + 1] =
                (srcRGBA[i00 + 1] * w00 + srcRGBA[i10 + 1] * w10 + srcRGBA[i01 + 1] * w01 + srcRGBA[i11 + 1] * w11 + 0.5) | 0;
            out[dstIdx + 2] =
                (srcRGBA[i00 + 2] * w00 + srcRGBA[i10 + 2] * w10 + srcRGBA[i01 + 2] * w01 + srcRGBA[i11 + 2] * w11 + 0.5) | 0;
            out[dstIdx + 3] = 255;
        }
    }
    return out;
}
/**
 * Estimates subtle text line skew (-6 deg to +6 deg) using horizontal projection variance
 * and rotates the warped RGBA buffer around center with edge clamping.
 */
function autoDeskewRGBA(rgba, width, height) {
    if (width < 80 || height < 80)
        return rgba;
    // Downsample to ~220px max edge for fast angle search
    const maxDim = 220;
    const s = Math.max(width, height) > maxDim ? maxDim / Math.max(width, height) : 1;
    const sw = Math.max(40, Math.round(width * s));
    const sh = Math.max(40, Math.round(height * s));
    const small = new Float32Array(sw * sh);
    let meanLum = 0;
    for (let y = 0; y < sh; y++) {
        const sy = Math.min(height - 1, Math.floor((y / sh) * height));
        for (let x = 0; x < sw; x++) {
            const sx = Math.min(width - 1, Math.floor((x / sw) * width));
            const idx = (sy * width + sx) * 4;
            const lum = (rgba[idx] * 77 + rgba[idx + 1] * 150 + rgba[idx + 2] * 29) >> 8;
            small[y * sw + x] = lum;
            meanLum += lum;
        }
    }
    meanLum /= sw * sh;
    // Binary-like ink strength (darker than paper average)
    const ink = new Float32Array(sw * sh);
    const inkThresh = Math.max(20, meanLum - 22);
    let inkPixels = 0;
    for (let i = 0; i < small.length; i++) {
        if (small[i] < inkThresh) {
            ink[i] = 1;
            inkPixels++;
        }
    }
    // Skip deskew on blank or photo-only pages
    if (inkPixels < sw * sh * 0.01 || inkPixels > sw * sh * 0.65) {
        return rgba;
    }
    let bestAngle = 0;
    let bestScore = -1;
    const cxS = sw / 2;
    const cyS = sh / 2;
    const rowSums = new Float32Array(sh);
    for (let deg = -6.0; deg <= 6.01; deg += 0.5) {
        const rad = (deg * Math.PI) / 180;
        const sinA = Math.sin(rad);
        const cosA = Math.cos(rad);
        rowSums.fill(0);
        for (let y = 4; y < sh - 4; y++) {
            const dy = y - cyS;
            for (let x = 4; x < sw - 4; x++) {
                if (ink[y * sw + x] === 0)
                    continue;
                const dx = x - cxS;
                const ry = Math.round(cyS + dx * sinA + dy * cosA);
                if (ry >= 0 && ry < sh) {
                    rowSums[ry] += 1;
                }
            }
        }
        let sumSq = 0;
        for (let r = 0; r < sh; r++) {
            sumSq += rowSums[r] * rowSums[r];
        }
        if (sumSq > bestScore) {
            bestScore = sumSq;
            bestAngle = deg;
        }
    }
    if (Math.abs(bestAngle) < 0.6) {
        return rgba;
    }
    // Apply inverse affine rotation onto full buffer
    const rad = (-bestAngle * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);
    const cx = width / 2;
    const cy = height / 2;
    const maxX = width - 1;
    const maxY = height - 1;
    const out = new Uint8ClampedArray(rgba.length);
    for (let y = 0; y < height; y++) {
        const dy = y - cy;
        const rowOff = y * width * 4;
        for (let x = 0; x < width; x++) {
            const dx = x - cx;
            let sx = cx + dx * cosA - dy * sinA;
            let sy = cy + dx * sinA + dy * cosA;
            if (sx < 0)
                sx = 0;
            else if (sx > maxX)
                sx = maxX;
            if (sy < 0)
                sy = 0;
            else if (sy > maxY)
                sy = maxY;
            const x0 = sx | 0;
            const y0 = sy | 0;
            const x1 = x0 < maxX ? x0 + 1 : maxX;
            const y1 = y0 < maxY ? y0 + 1 : maxY;
            const fx = sx - x0;
            const fy = sy - y0;
            const ifx = 1 - fx;
            const ify = 1 - fy;
            const w00 = ifx * ify;
            const w10 = fx * ify;
            const w01 = ifx * fy;
            const w11 = fx * fy;
            const i00 = (y0 * width + x0) * 4;
            const i10 = (y0 * width + x1) * 4;
            const i01 = (y1 * width + x0) * 4;
            const i11 = (y1 * width + x1) * 4;
            const dIdx = rowOff + x * 4;
            out[dIdx] = (rgba[i00] * w00 + rgba[i10] * w10 + rgba[i01] * w01 + rgba[i11] * w11 + 0.5) | 0;
            out[dIdx + 1] =
                (rgba[i00 + 1] * w00 + rgba[i10 + 1] * w10 + rgba[i01 + 1] * w01 + rgba[i11 + 1] * w11 + 0.5) | 0;
            out[dIdx + 2] =
                (rgba[i00 + 2] * w00 + rgba[i10 + 2] * w10 + rgba[i01 + 2] * w01 + rgba[i11 + 2] * w11 + 0.5) | 0;
            out[dIdx + 3] = 255;
        }
    }
    return out;
}

},"image/detect":function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectDocumentFromRGBA = detectDocumentFromRGBA;
exports.computePerceptualHash = computePerceptualHash;
exports.hammingDistance = hammingDistance;
const config_1 = require("../core/config");
const geometry_1 = require("./geometry");
/**
 * Multi-strategy document quad detector + quality analyzer.
 * Runs cleanly on a downscaled RGBA frame (360-480px long edge).
 */
function detectDocumentFromRGBA(rgba, width, height) {
    const n = width * height;
    const gray = new Uint8Array(n);
    let sumLum = 0;
    let clippedCount = 0;
    for (let i = 0, p = 0; i < n; i++, p += 4) {
        const r = rgba[p];
        const g = rgba[p + 1];
        const b = rgba[p + 2];
        const lum = (r * 77 + g * 150 + b * 29) >> 8;
        gray[i] = lum;
        sumLum += lum;
        if (r >= 251 && g >= 251 && b >= 251) {
            clippedCount++;
        }
    }
    const brightnessMean = sumLum / Math.max(1, n);
    const glareRatio = clippedCount / Math.max(1, n);
    // 3x3 Gaussian blur for noise reduction
    const blurred = new Uint8Array(n);
    for (let y = 1; y < height - 1; y++) {
        const row = y * width;
        for (let x = 1; x < width - 1; x++) {
            const idx = row + x;
            blurred[idx] =
                (gray[idx - width - 1] +
                    gray[idx - width] * 2 +
                    gray[idx - width + 1] +
                    gray[idx - 1] * 2 +
                    gray[idx] * 4 +
                    gray[idx + 1] * 2 +
                    gray[idx + width - 1] +
                    gray[idx + width] * 2 +
                    gray[idx + width + 1]) >>
                    4;
        }
    }
    // Sobel edge magnitude + Laplacian variance for sharpness
    const grad = new Uint8Array(n);
    let lapSumSq = 0;
    let lapCount = 0;
    let strongEdgeCount = 0;
    for (let y = 1; y < height - 1; y++) {
        const row = y * width;
        for (let x = 1; x < width - 1; x++) {
            const idx = row + x;
            const gx = -blurred[idx - width - 1] +
                blurred[idx - width + 1] -
                2 * blurred[idx - 1] +
                2 * blurred[idx + 1] -
                blurred[idx + width - 1] +
                blurred[idx + width + 1];
            const gy = -blurred[idx - width - 1] -
                2 * blurred[idx - width] -
                blurred[idx - width + 1] +
                blurred[idx + width - 1] +
                2 * blurred[idx + width] +
                blurred[idx + width + 1];
            const mag = Math.min(255, Math.abs(gx) + Math.abs(gy));
            grad[idx] = mag;
            if (mag > 48)
                strongEdgeCount++;
            // Laplacian on central 60% of frame for blur estimation
            if (x > width * 0.2 && x < width * 0.8 && y > height * 0.2 && y < height * 0.8) {
                const lap = blurred[idx - width] +
                    blurred[idx + width] +
                    blurred[idx - 1] +
                    blurred[idx + 1] -
                    4 * blurred[idx];
                lapSumSq += lap * lap;
                lapCount++;
            }
        }
    }
    const blurScore = Math.sqrt(lapSumSq / Math.max(1, lapCount));
    const edgeDensity = strongEdgeCount / Math.max(1, n);
    // Strategy 1: Bright region boundary detection (great for white/light paper on dark desk)
    const cand1 = detectBrightPaperQuad(blurred, width, height, brightnessMean);
    // Strategy 2: Edge-contour extremal quad (great for colored paper or light backgrounds)
    const cand2 = detectEdgeBoundaryQuad(grad, width, height);
    const candidates = [];
    if (cand1)
        candidates.push({ quad: cand1, ...scoreQuad(cand1, grad, blurred, width, height) });
    if (cand2)
        candidates.push({ quad: cand2, ...scoreQuad(cand2, grad, blurred, width, height) });
    // Strategy 3 (V3.7): remove the global lighting slope, then look for the paper again. Helps when white
    // paper lies on a light surface under uneven light, where one global threshold cannot split them.
    const flat = flattenIllumination(blurred, width, height);
    const cand3 = flat ? detectBrightPaperQuad(flat, width, height, 128) : null;
    if (cand3)
        candidates.push({ quad: cand3, ...scoreQuad(cand3, grad, blurred, width, height) });
    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0];
    const warnings = [];
    const hints = [];
    if (brightnessMean < 62) {
        warnings.push('low_light');
        hints.push('Thiếu sáng — hãy bật đèn hoặc thêm ánh sáng');
    }
    if (glareRatio > 0.16 && edgeDensity < 0.08) {
        warnings.push('glare');
        hints.push('Có thể bị lóa sáng — nghiêng nhẹ máy');
    }
    if (blurScore < 6.5) {
        warnings.push('blur');
        hints.push('Ảnh hơi mờ — giữ chắc tay hoặc chạm để lấy nét');
    }
    if (!best || best.score < 0.42 || best.paperBoundary < 0.65) {
        if (hints.length === 0) {
            hints.push('Đưa toàn bộ trang giấy vào trong khung');
        }
        const metrics = {
            blurScore,
            brightnessMean,
            glareRatio,
            contrastScore: edgeDensity,
            edgeCoverage: best ? best.edgeCov : 0,
            paperBoundary: best ? best.paperBoundary || 0 : 0,
        };
        return {
            corners: config_1.DEFAULT_QUAD.map((p) => ({ ...p })),
            confidence: best ? best.score : 0.15,
            isDefaultFallback: true,
            hints,
            warnings,
            metrics,
        };
    }
    const area = (0, geometry_1.quadArea)(best.quad);
    if (area < 0.16) {
        hints.unshift('Tiến gần hơn để chữ rõ nét');
    }
    else {
        // Check if any corner touches frame border dangerously
        const nearEdge = best.quad.some((p) => p.x < 0.02 || p.x > 0.98 || p.y < 0.02 || p.y > 0.98);
        if (nearEdge) {
            warnings.push('cropped_edge');
            hints.unshift('Mép giấy sát viền — lùi nhẹ máy ra');
        }
    }
    // Check strong perspective skew
    const topW = (0, geometry_1.dist)(best.quad[0], best.quad[1]);
    const botW = (0, geometry_1.dist)(best.quad[3], best.quad[2]);
    const leftH = (0, geometry_1.dist)(best.quad[0], best.quad[3]);
    const rightH = (0, geometry_1.dist)(best.quad[1], best.quad[2]);
    const skewRatio = Math.max(Math.max(topW, botW) / Math.max(0.01, Math.min(topW, botW)), Math.max(leftH, rightH) / Math.max(0.01, Math.min(leftH, rightH)));
    if (skewRatio > 1.45) {
        warnings.push('high_perspective');
    }
    if (hints.length === 0 && best.score >= 0.72) {
        hints.push('Sẵn sàng — Giữ yên để chụp');
    }
    else if (hints.length === 0) {
        hints.push('Đã nhận diện góc — có thể chụp hoặc căn lại');
    }
    return {
        corners: best.quad,
        confidence: Math.min(0.99, best.score),
        isDefaultFallback: false,
        hints,
        warnings,
        metrics: {
            blurScore,
            brightnessMean,
            glareRatio,
            contrastScore: edgeDensity,
            edgeCoverage: best.edgeCov,
            paperBoundary: best.paperBoundary || 0,
        },
    };
}
function detectBrightPaperQuad(blurred, width, height, meanLum) {
    // Otsu-like adaptive threshold biased slightly above mean
    const hist = new Int32Array(256);
    for (let i = 0; i < blurred.length; i++)
        hist[blurred[i]]++;
    const total = blurred.length;
    let sum = 0;
    for (let t = 0; t < 256; t++)
        sum += t * hist[t];
    let sumB = 0;
    let wB = 0;
    let maxVar = 0;
    let threshold = Math.max(95, Math.min(205, meanLum + 12));
    for (let t = 0; t < 256; t++) {
        wB += hist[t];
        if (wB === 0)
            continue;
        const wF = total - wB;
        if (wF === 0)
            break;
        sumB += t * hist[t];
        const mB = sumB / wB;
        const mF = (sum - sumB) / wF;
        const v = wB * wF * (mB - mF) * (mB - mF);
        if (v > maxVar) {
            maxVar = v;
            threshold = t;
        }
    }
    // Collect extremal points of foreground mask (ignore outer 2px border)
    let minSumPt = null, minSum = Infinity;
    let maxSumPt = null, maxSum = -Infinity;
    let minDiffPt = null, minDiff = Infinity;
    let maxDiffPt = null, maxDiff = -Infinity;
    let fgCount = 0;
    for (let y = 4; y < height - 4; y += 2) {
        const row = y * width;
        for (let x = 4; x < width - 4; x += 2) {
            if (blurred[row + x] >= threshold) {
                fgCount++;
                const s = x + y;
                const d = x - y;
                if (s < minSum) {
                    minSum = s;
                    minSumPt = { x: x / width, y: y / height };
                }
                if (s > maxSum) {
                    maxSum = s;
                    maxSumPt = { x: x / width, y: y / height };
                }
                if (d > maxDiff) {
                    maxDiff = d;
                    maxDiffPt = { x: x / width, y: y / height };
                }
                if (d < minDiff) {
                    minDiff = d;
                    minDiffPt = { x: x / width, y: y / height };
                }
            }
        }
    }
    const fgRatio = (fgCount * 4) / (width * height);
    if (fgRatio < 0.12 || fgRatio > 0.93)
        return null;
    if (!minSumPt || !maxDiffPt || !maxSumPt || !minDiffPt)
        return null;
    const quad = (0, geometry_1.orderCornersClockwise)([minSumPt, maxDiffPt, maxSumPt, minDiffPt]);
    return (0, geometry_1.isValidQuad)(quad, 0.1).valid ? quad : null;
}
/** V3.7: subtract a least-squares brightness plane (global lighting slope) and re-centre on 128. */
function flattenIllumination(blurred, width, height) {
    const n = width * height;
    let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, sv = 0, sxv = 0, syv = 0, cnt = 0;
    for (let y = 2; y < height - 2; y += 3)
        for (let x = 2; x < width - 2; x += 3) {
            const u = x / width - .5, v = y / height - .5, l = blurred[y * width + x];
            sx += u; sy += v; sxx += u * u; syy += v * v; sxy += u * v; sv += l; sxv += u * l; syv += v * l; cnt++;
        }
    if (cnt < 50)
        return null;
    // solve [cnt sx sy; sx sxx sxy; sy sxy syy] * [c a b] = [sv sxv syv]
    const m = [[cnt, sx, sy, sv], [sx, sxx, sxy, sxv], [sy, sxy, syy, syv]];
    for (let i = 0; i < 3; i++) {
        let p = i;
        for (let r = i + 1; r < 3; r++)
            if (Math.abs(m[r][i]) > Math.abs(m[p][i]))
                p = r;
        [m[i], m[p]] = [m[p], m[i]];
        if (Math.abs(m[i][i]) < 1e-9)
            return null;
        for (let r = i + 1; r < 3; r++) {
            const f = m[r][i] / m[i][i];
            for (let c = i; c < 4; c++)
                m[r][c] -= f * m[i][c];
        }
    }
    const b = m[2][3] / m[2][2], a = (m[1][3] - m[1][2] * b) / m[1][1], c0 = (m[0][3] - m[0][1] * a - m[0][2] * b) / m[0][0];
    const out = new Uint8Array(n);
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
            const plane = c0 + a * (x / width - .5) + b * (y / height - .5);
            const v = blurred[y * width + x] - plane + 128;
            out[y * width + x] = v < 0 ? 0 : v > 255 ? 255 : v;
        }
    // clip dark outliers (text strokes) and glare so they cannot dominate the threshold search
    const hist = new Uint32Array(256);
    let total = 0;
    for (let i = 0; i < n; i += 7) {
        hist[out[i]]++;
        total++;
    }
    const pct = (f) => {
        let acc = 0;
        for (let v = 0; v < 256; v++) {
            acc += hist[v];
            if (acc >= total * f)
                return v;
        }
        return 255;
    };
    const lo = Math.max(0, pct(0.25) - 2), hi = Math.min(255, pct(0.75) + 2);
    for (let i = 0; i < n; i++)
        out[i] = out[i] < lo ? lo : out[i] > hi ? hi : out[i];
    return out;
}
function detectEdgeBoundaryQuad(grad, width, height) {
    const edgePts = [];
    const step = 2;
    const thresh = 56;
    for (let y = 6; y < height - 6; y += step) {
        const row = y * width;
        for (let x = 6; x < width - 6; x += step) {
            if (grad[row + x] >= thresh) {
                edgePts.push({ x: x / width, y: y / height });
            }
        }
    }
    if (edgePts.length < 40)
        return null;
    // Convex hull via Graham/Andrew monotone chain
    const hull = convexHull(edgePts);
    if (hull.length < 4)
        return null;
    // Pick 4 extremal corners from hull
    let tl = hull[0], tr = hull[0], br = hull[0], bl = hull[0];
    for (const p of hull) {
        if (p.x + p.y < tl.x + tl.y)
            tl = p;
        if (p.x - p.y > tr.x - tr.y)
            tr = p;
        if (p.x + p.y > br.x + br.y)
            br = p;
        if (p.y - p.x > bl.y - bl.x)
            bl = p;
    }
    const quad = (0, geometry_1.orderCornersClockwise)([tl, tr, br, bl]);
    return (0, geometry_1.isValidQuad)(quad, 0.12).valid ? quad : null;
}
function convexHull(points) {
    const sorted = [...points].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
    const cross2 = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const lower = [];
    for (const p of sorted) {
        while (lower.length >= 2 && cross2(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
            lower.pop();
        }
        lower.push(p);
    }
    const upper = [];
    for (let i = sorted.length - 1; i >= 0; i--) {
        const p = sorted[i];
        while (upper.length >= 2 && cross2(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
            upper.pop();
        }
        upper.push(p);
    }
    lower.pop();
    upper.pop();
    return lower.concat(upper);
}
function scoreQuad(quad, grad, blurred, width, height) {
    const area = (0, geometry_1.quadArea)(quad);
    if (area < 0.12 || area > 0.94) {
        return { score: 0.1, edgeCov: 0 };
    }
    // V3.7: thresholds adapt to the real paper/background contrast measured along the outline, so
    // white paper on a light desk can still be recognised; high-contrast scenes behave as before.
    const center = { x: quad.reduce((s, p) => s + p.x, 0) / 4, y: quad.reduce((s, p) => s + p.y, 0) / 4 };
    const offset = Math.max(5, Math.round(Math.min(width, height) * .022));
    const sample = (x, y) => blurred[Math.max(1, Math.min(height - 2, Math.round(y))) * width + Math.max(1, Math.min(width - 2, Math.round(x)))];
    const diffs = [];
    let contrastSum = 0;
    for (let side = 0; side < 4; side++) {
        const a = quad[side], b = quad[(side + 1) % 4], dx = (b.x - a.x) * width, dy = (b.y - a.y) * height, len = Math.hypot(dx, dy) || 1;
        let nx = -dy / len, ny = dx / len;
        if (nx * (center.x - a.x) * width + ny * (center.y - a.y) * height < 0) {
            nx = -nx;
            ny = -ny;
        }
        const row = [];
        for (let i = 1; i <= 20; i++) {
            const t = .08 + .84 * i / 21, x = (a.x + (b.x - a.x) * t) * width, y = (a.y + (b.y - a.y) * t) * height;
            const inside = (sample(x + nx * offset, y + ny * offset) + sample(x + nx * offset * 1.6, y + ny * offset * 1.6)) / 2;
            const outside = (sample(x - nx * offset, y - ny * offset) + sample(x - nx * offset * 1.6, y - ny * offset * 1.6)) / 2;
            row.push(inside - outside);
            contrastSum += inside - outside;
        }
        diffs.push(row);
    }
    const avgContrast = contrastSum / 80;
    if (avgContrast < 6) {
        return { score: 0.12, edgeCov: 0, paperBoundary: 0 };
    }
    const contrastThr = Math.max(5, Math.min(14, avgContrast * 0.5));
    const supportThr = Math.max(18, Math.min(34, avgContrast * 2.2));
    // Sample 24 points along each of the 4 sides to verify real contrast/edge support
    let supported = 0;
    const totalSamples = 24 * 4;
    for (let side = 0; side < 4; side++) {
        const a = quad[side];
        const b = quad[(side + 1) % 4];
        for (let s = 1; s <= 24; s++) {
            const t = s / 25;
            const px = Math.round((a.x + (b.x - a.x) * t) * (width - 1));
            const py = Math.round((a.y + (b.y - a.y) * t) * (height - 1));
            let maxG = 0;
            for (let dy = -2; dy <= 2; dy++) {
                const yy = Math.max(1, Math.min(height - 2, py + dy));
                for (let dx = -2; dx <= 2; dx++) {
                    const xx = Math.max(1, Math.min(width - 2, px + dx));
                    const g = grad[yy * width + xx];
                    if (g > maxG)
                        maxG = g;
                }
            }
            if (maxG >= supportThr)
                supported++;
        }
    }
    const edgeCov = supported / totalSamples;
    const areaScore = area >= 0.2 && area <= 0.85 ? 1 : 0.72;
    let insideSum = 0;
    for (let k = 0; k < 4; k++) {
        const px = Math.round(((quad[k].x + 0.5) / 2) * (width - 1));
        const py = Math.round(((quad[k].y + 0.5) / 2) * (height - 1));
        insideSum += blurred[py * width + px];
    }
    const interiorBonus = insideSum / 4 > 90 ? 0.1 : 0.04;
    // A true paper outline has sustained brighter interior than exterior on each side.
    const cover = diffs.map((row) => row.filter((d) => d >= contrastThr).length / 20);
    const paperBoundary = Math.min(...cover);
    const score = (0, geometry_1.clamp01)(edgeCov * .78 + areaScore * .16 + interiorBonus) * (paperBoundary >= .65 ? 1 : .48);
    return { score, edgeCov, paperBoundary };
}
/**
 * Simple perceptual 8x8 dHash for duplicate page avoidance in Auto Capture
 */
function computePerceptualHash(rgba, width, height) {
    const cols = 9;
    const rows = 8;
    const grid = new Uint8Array(cols * rows);
    for (let r = 0; r < rows; r++) {
        const y = Math.floor(((r + 0.5) / rows) * height);
        for (let c = 0; c < cols; c++) {
            const x = Math.floor(((c + 0.5) / cols) * width);
            const idx = (y * width + x) * 4;
            grid[r * cols + c] = (rgba[idx] * 77 + rgba[idx + 1] * 150 + rgba[idx + 2] * 29) >> 8;
        }
    }
    let hash = '';
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < 8; c++) {
            hash += grid[r * cols + c] > grid[r * cols + c + 1] ? '1' : '0';
        }
    }
    return hash;
}
function hammingDistance(a, b) {
    if (a.length !== b.length)
        return 64;
    let d = 0;
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i])
            d++;
    }
    return d;
}

},"core/config":function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_SETTINGS = exports.FULL_QUAD = exports.DEFAULT_QUAD = exports.MARGIN_OPTIONS = exports.PAPER_SIZES = exports.FILTER_PRESETS = exports.QUALITY_PROFILES = exports.DEFAULT_FEEDBACK_URL = exports.THUMB_MAX_EDGE = exports.PREVIEW_MAX_EDGE = exports.MAX_BATCH_IMPORT = exports.MAX_SOURCE_BYTES = exports.MAX_SOURCE_PIXELS = exports.TRASH_RETENTION_MS = exports.V1_DB_NAME = exports.DB_VERSION = exports.DB_NAME = exports.SCHEMA_VERSION = exports.APP_VERSION = void 0;
exports.createDefaultRecipe = createDefaultRecipe;
exports.hashRecipe = hashRecipe;
exports.APP_VERSION = '2.0.0';
exports.SCHEMA_VERSION = 2;
exports.DB_NAME = 'hachihi-docscan';
exports.DB_VERSION = 1;
exports.V1_DB_NAME = 'docscan-pro-v1';
exports.TRASH_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
exports.MAX_SOURCE_PIXELS = 24000000; // 24MP safe mobile limit
exports.MAX_SOURCE_BYTES = 30 * 1024 * 1024; // 30MB
exports.MAX_BATCH_IMPORT = 30;
exports.PREVIEW_MAX_EDGE = 1050;
exports.THUMB_MAX_EDGE = 260;
exports.DEFAULT_FEEDBACK_URL = 'https://forms.gle/Ba8PnMNAZ7yhskwt7';
exports.QUALITY_PROFILES = {
    compact: {
        id: 'compact',
        label: 'Nhỏ gọn',
        description: '1600 px · Nhanh, nhẹ khi gửi chat',
        maxEdge: 1600,
        jpegQuality: 0.72,
    },
    balanced: {
        id: 'balanced',
        label: 'Cân bằng',
        description: '2600 px · Khuyên dùng hằng ngày',
        maxEdge: 2600,
        jpegQuality: 0.86,
    },
    crisp: {
        id: 'crisp',
        label: 'Rõ nét',
        description: '3508 px · Phù hợp in ấn, chữ nhỏ',
        maxEdge: 3508,
        jpegQuality: 0.92,
    },
    max: {
        id: 'max',
        label: 'Tối đa nguồn',
        description: 'Giữ tối đa theo ảnh nguồn & RAM',
        maxEdge: 4400,
        jpegQuality: 0.95,
    },
};
exports.FILTER_PRESETS = [
    {
        id: 'original',
        label: 'Gốc',
        shortDesc: 'Chỉ cắt & làm phẳng, không đổi màu hay tăng nét',
        defaultAdjustments: { brightness: 0, contrast: 0, sharpness: 0, denoise: 0, preserveColor: true },
    },
    {
        id: 'natural',
        label: 'Tự nhiên',
        shortDesc: 'Cân sáng nhẹ, giữ màu giấy và mực chân thực',
        defaultAdjustments: { brightness: 4, contrast: 8, sharpness: 15, denoise: 10, preserveColor: true },
    },
    {
        id: 'magic',
        label: 'Magic Color',
        shortDesc: 'Nền sáng đều, chữ đậm nét, giữ màu dấu & chữ ký',
        defaultAdjustments: { brightness: 6, contrast: 18, sharpness: 25, denoise: 15, preserveColor: true },
    },
    {
        id: 'deshadow',
        label: 'Khử bóng',
        shortDesc: 'Giảm bóng đổ tay/đèn, giữ chi tiết nét mảnh',
        defaultAdjustments: { brightness: 4, contrast: 12, sharpness: 20, denoise: 15, preserveColor: true },
    },
    {
        id: 'signature',
        label: 'Giữ dấu & chữ ký',
        shortDesc: 'Làm sạch nền trắng, bảo vệ mực đỏ/xanh',
        defaultAdjustments: { brightness: 6, contrast: 16, sharpness: 22, denoise: 12, preserveColor: true },
    },
    {
        id: 'receipt',
        label: 'Hóa đơn',
        shortDesc: 'Tăng tương phản cục bộ cho giấy nhiệt chữ mờ',
        defaultAdjustments: { brightness: 4, contrast: 24, sharpness: 30, denoise: 20, preserveColor: false },
    },
    {
        id: 'gray',
        label: 'Xám',
        shortDesc: 'Độ sáng chuẩn grayscale, không nhị phân hóa',
        defaultAdjustments: { brightness: 2, contrast: 12, sharpness: 18, denoise: 10, preserveColor: false },
    },
    {
        id: 'bw',
        label: 'Trắng đen',
        shortDesc: 'Ngưỡng cục bộ rõ chữ in, dung lượng nhẹ',
        defaultAdjustments: { brightness: 0, contrast: 15, sharpness: 20, denoise: 15, preserveColor: false },
    },
];
exports.PAPER_SIZES = {
    auto: { label: 'Theo ảnh', widthMm: 0, heightMm: 0, ratio: null },
    a4: { label: 'A4 (210×297 mm)', widthMm: 210, heightMm: 297, ratio: 210 / 297 },
    a5: { label: 'A5 (148×210 mm)', widthMm: 148, heightMm: 210, ratio: 148 / 210 },
    letter: { label: 'Letter (216×279 mm)', widthMm: 215.9, heightMm: 279.4, ratio: 215.9 / 279.4 },
    legal: { label: 'Legal (216×356 mm)', widthMm: 215.9, heightMm: 355.6, ratio: 215.9 / 355.6 },
};
exports.MARGIN_OPTIONS = [
    { value: 0, label: '0 mm' },
    { value: 5, label: '5 mm' },
    { value: 10, label: '10 mm' },
    { value: 15, label: '15 mm' },
];
exports.DEFAULT_QUAD = [
    { x: 0.05, y: 0.05 },
    { x: 0.95, y: 0.05 },
    { x: 0.95, y: 0.95 },
    { x: 0.05, y: 0.95 },
];
exports.FULL_QUAD = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
];
exports.DEFAULT_SETTINGS = {
    theme: 'dark',
    defaultFilter: 'magic',
    defaultProfile: 'balanced',
    autoCaptureDefault: false,
    continuousAutoSave: false,
    showGrid: true,
    soundFeedback: false,
    hapticFeedback: true,
    fingerOffset: true,
    snapCorners: true,
    simpleMode: false,
    hasSeenTutorial: false,
    feedbackUrl: exports.DEFAULT_FEEDBACK_URL,
};
function createDefaultRecipe(corners = exports.DEFAULT_QUAD, filter = 'magic', profile = 'balanced', scanMode = 'document') {
    const presetInfo = exports.FILTER_PRESETS.find((f) => f.id === filter) ?? exports.FILTER_PRESETS[2];
    return {
        version: 2,
        corners: corners.map((p) => ({ ...p })),
        rotation: 0,
        autoDeskew: false,
        filter,
        adjustments: { ...presetInfo.defaultAdjustments },
        qualityProfile: profile,
        paperAspect: 'auto',
        scanMode,
    };
}
function hashRecipe(recipe) {
    return JSON.stringify({
        v: recipe.version,
        c: recipe.corners.map((p) => [Math.round(p.x * 10000), Math.round(p.y * 10000)]),
        r: recipe.rotation,
        d: Boolean(recipe.autoDeskew),
        f: recipe.filter,
        a: recipe.adjustments,
        q: recipe.qualityProfile,
        p: recipe.paperAspect,
    });
}

},"types/docscan":function(require,module,exports){
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });

}};const cache={};function load(k){if(cache[k])return cache[k].exports;const m={exports:{}};cache[k]=m;const req=(p)=>{const a=k.split("/");a.pop();for(const x of p.split("/")){if(x==="..")a.pop();else if(x!==".")a.push(x)}return load(a.join("/"))};modules[k](req,m,m.exports);return m.exports}g.ScanEngine={...load("image/detect"),...load("image/filters"),...load("image/geometry")};})(globalThis);
// A fine luminance signature for detecting a page replacement. Not a permanent duplicate blacklist.
ScanEngine.frameSignature=function(rgba,w,h){const n=24,out=new Uint8Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const x0=Math.floor(x*w/n),x1=Math.max(x0+1,Math.floor((x+1)*w/n)),y0=Math.floor(y*h/n),y1=Math.max(y0+1,Math.floor((y+1)*h/n));let s=0,c=0;for(let yy=y0;yy<Math.min(y1,h);yy++)for(let xx=x0;xx<Math.min(x1,w);xx++){const i=4*(yy*w+xx);s+=.299*rgba[i]+.587*rgba[i+1]+.114*rgba[i+2];c++}out[y*n+x]=c?s/c:0}return Array.from(out)};

// Scan First: bounded, non-destructive manual adjustments. Additional shadow leveling
// is blended BEFORE the chosen preset, independently from theme and crop geometry.
ScanEngine.filterWithTuning=function(data,w,h,preset,tuning){
 const bounded=(v,min,max,d)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):d;
 const t=tuning||{};const a={brightness:bounded(t.brightness,-50,50,0),contrast:bounded(t.contrast,-40,80,0),sharpness:bounded(t.sharpness,0,100,preset==='magic'?20:0),denoise:bounded(t.denoise,0,100,0),preserveColor:t.preserveColor!==false};
 const shadow=bounded(t.shadow,0,100,0)/100;let base=data;
 if(shadow){const leveled=ScanEngine.applyDocumentFilter(data,w,h,'deshadow',{brightness:0,contrast:0,sharpness:0,denoise:0,preserveColor:a.preserveColor});base=leveled;for(let i=0;i<data.length;i+=4){for(let j=0;j<3;j++)base[i+j]=data[i+j]*(1-shadow)+leveled[i+j]*shadow;base[i+3]=data[i+3];}}
 return ScanEngine.applyDocumentFilter(base,w,h,preset,a);
};
// Estimate small text-line tilt only. Reject ambiguous, blank, dense or boundary-only images.
// This is NOT recognition of 90/180-degree reading orientation.
ScanEngine.estimateDeskew=function(data,w,h){
 if(w<60||h<60)return 0;const s=Math.min(1,240/Math.max(w,h)),W=Math.max(1,Math.round(w*s)),H=Math.max(1,Math.round(h*s));if(W<55||H<55)return 0;
 const a=new Float32Array(W*H);let avg=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=4*(Math.min(h-1,Math.floor((y+.5)*h/H))*w+Math.min(w-1,Math.floor((x+.5)*w/W)));let v=.299*data[i]+.587*data[i+1]+.114*data[i+2];a[y*W+x]=v;avg+=v;}avg/=a.length;
 const ink=[];let used=0;const mx=Math.ceil(W*.12),my=Math.ceil(H*.1);for(let y=my;y<H-my;y++)for(let x=mx;x<W-mx;x++){used++;if(a[y*W+x]<Math.min(180,avg-28))ink.push([x-W/2,y-H/2]);}if(ink.length<used*.025||ink.length>used*.40)return 0;
 const scores=[];for(let k=-10;k<=10;k++){let angle=k*.5,r=angle*Math.PI/180,sn=Math.sin(r),cs=Math.cos(r),rows=new Float64Array(H+W);for(const [x,y] of ink){const v=(H+W)/2+y*cs+x*sn,i=Math.floor(v),f=v-i;rows[i]+=1-f;rows[i+1]+=f;}let score=0;for(const n of rows)score+=n*n;scores.push({angle,score});}
 const best=scores.reduce((a,b)=>b.score>a.score?b:a),zero=scores[10];if(Math.abs(best.angle)<.75||Math.abs(best.angle)>=5||best.score<zero.score*1.18)return 0;
 const other=Math.max(...scores.filter(x=>Math.abs(x.angle-best.angle)>=1.5).map(x=>x.score));if(best.score<other*1.06)return 0;return best.angle;
};
