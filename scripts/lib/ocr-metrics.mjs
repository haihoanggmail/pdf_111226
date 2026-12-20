// Chỉ số chất lượng OCR: tỉ lệ lỗi ký tự (CER), từ (WER), CER không tính dấu tiếng Việt, và độ chính xác của các con số.
// Dùng bởi scripts/eval-ocr.mjs. Hàm thuần, không phụ thuộc gói ngoài.

export const normalize = t => String(t || '').normalize('NFC').replace(/[ \t\r\f\v]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();

// Khoảng cách chỉnh sửa Levenshtein trên mảng phần tử (hai hàng, O(n·m) thời gian, O(m) bộ nhớ)
export function editDistance(a, b) {
  if (a.length < b.length) [a, b] = [b, a];
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i), cur = new Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    [prev, cur] = [cur, prev];
  }
  return prev[b.length];
}

export const stripDiacritics = t => String(t).normalize('NFD').replace(/\p{M}+/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').normalize('NFC');
// Mọi khoảng trắng/xuống dòng coi như nhau: tránh phạt vì cách ngắt dòng khác nhau
const flat = t => normalize(t).replace(/\s+/g, ' ');

export function cer(ref, hyp) { const r = Array.from(flat(ref)); return r.length ? editDistance(r, Array.from(flat(hyp))) / r.length : (flat(hyp) ? 1 : 0); }
export function wer(ref, hyp) { const r = flat(ref).split(' ').filter(Boolean); return r.length ? editDistance(r, flat(hyp).split(' ').filter(Boolean)) / r.length : (flat(hyp) ? 1 : 0); }
export const cerNoDiacritics = (ref, hyp) => cer(stripDiacritics(ref), stripDiacritics(hyp));

// Các con số trong văn bản (giữ dấu chấm/phẩy giữa các chữ số: 1.250.000, 3,14); so sánh dạng đa tập
export function numbers(t) { return (String(t).normalize('NFC').match(/\d(?:[\d.,]*\d)?/g) || []); }
export function numberScore(ref, hyp) {
  const R = numbers(ref), H = numbers(hyp), count = new Map();
  H.forEach(n => count.set(n, (count.get(n) || 0) + 1));
  const missing = []; let hit = 0;
  R.forEach(n => { if ((count.get(n) || 0) > 0) { count.set(n, count.get(n) - 1); hit++; } else missing.push(n); });
  const extra = []; count.forEach((c, n) => { for (let i = 0; i < c; i++) extra.push(n); });
  const recall = R.length ? hit / R.length : 1, precision = H.length ? hit / H.length : (R.length ? 0 : 1);
  return { total: R.length, recall, precision, f1: recall + precision ? 2 * recall * precision / (recall + precision) : 0, missing, extra };
}

// Đưa JSON xuất từ màn hình rà soát về văn bản theo thứ tự đọc: sắp theo hàng (cùng hàng nếu lệch dọc < 60% chiều cao đoạn), rồi theo x
export function resultToText(json) {
  return (json.pages || []).map(pg => {
    const segs = (pg.segments || []).map(s => ({ ...s, cy: (s.y0 + s.y1) / 2, h: Math.max(1, s.y1 - s.y0) })).sort((a, b) => a.cy - b.cy);
    const rows = [];
    segs.forEach(s => { const r = rows[rows.length - 1]; if (r && Math.abs(s.cy - r.cy) < 0.6 * Math.max(s.h, r.h)) { r.items.push(s); r.cy = (r.cy * (r.items.length - 1) + s.cy) / r.items.length; r.h = Math.max(r.h, s.h); } else rows.push({ cy: s.cy, h: s.h, items: [s] }); });
    return rows.map(r => r.items.sort((a, b) => a.x0 - b.x0).map(s => s.text).join(' ')).join('\n');
  }).join('\n\n');
}

export function score(ref, hyp) {
  return { cer: cer(ref, hyp), cerNoDia: cerNoDiacritics(ref, hyp), wer: wer(ref, hyp), num: numberScore(ref, hyp) };
}
