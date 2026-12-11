// Mail Merge — định dạng giá trị, tên file, chọn dòng. Không phụ thuộc DOM nên kiểm thử được bằng Node.

// Chuẩn hóa tên để so khớp: bỏ dấu, chữ thường, chỉ giữ chữ + số. "Họ Tên" → "hoten"
export function normKey(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

const pad = (n, w = 2) => String(n).padStart(w, '0');

export function formatDate(d) {
  // ExcelJS trả ngày theo UTC → đọc bằng getUTC* để không lệch múi giờ
  const base = `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
  const hh = d.getUTCHours(),
    mm = d.getUTCMinutes();
  return hh || mm ? `${base} ${pad(hh)}:${pad(mm)}` : base;
}

export function formatNumber(v, numFmt) {
  const clean = Number(Number(v).toPrecision(15));
  if (!Number.isFinite(clean)) return String(v);
  if (/^0+$/.test(numFmt || '') && Number.isInteger(v))
    return (v < 0 ? '-' : '') + String(Math.abs(v)).padStart(numFmt.length, '0');
  if (!numFmt || numFmt === 'General') return String(clean);
  const sec = String(numFmt).split(';')[0];
  const dec = (sec.match(/\.([0#]+)/) || [])[1];
  const decimals = dec ? dec.length : 0;
  if (sec.includes('%')) return (clean * 100).toFixed(decimals).replace('.', ',') + '%';
  if (/#,##0|0,0/.test(sec))
    return new Intl.NumberFormat('vi-VN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(
      clean
    );
  if (dec) return clean.toFixed(decimals).replace('.', ',');
  return String(clean);
}

// Giá trị một ô (ExcelJS) → chuỗi hiển thị
export function cellToText(value, numFmt) {
  if (value == null) return '';
  if (value instanceof Date) return formatDate(value);
  if (typeof value === 'number') return formatNumber(value, numFmt);
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'object') {
    if (Array.isArray(value.richText)) return value.richText.map((r) => r.text).join('');
    if ('result' in value) return cellToText(value.result, numFmt); // ô công thức
    if ('text' in value) return cellToText(value.text, numFmt); // siêu liên kết
    if ('error' in value) return String(value.error || '#ERROR!');
    return '';
  }
  return String(value);
}

const TRUE_WORDS = new Set(['1', 'true', 'x', 'yes', 'y', 'co', 'c', 'da', 'ok', 'checked', 'v']);
export function isTruthy(text) {
  return TRUE_WORDS.has(normKey(text));
}

// "1-10, 15, 20-22" → [1..10, 15, 20..22] (số thứ tự dòng dữ liệu, tính từ 1). Rỗng = tất cả.
export function parseRowSelection(text, total) {
  if (!Number.isSafeInteger(total) || total < 0 || total > 100000) throw Error('Số dòng không hợp lệ');
  const t = String(text || '')
    .trim()
    .replace(/\s*-\s*/g, '-');
  if (!t) return Array.from({ length: total }, (_, i) => i);
  const out = new Set();
  for (const part of t.split(/[,;\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) throw new Error(`Không hiểu "${part}" — dùng dạng 1-10, 15, 20-25`);
    let a = +m[1],
      b = m[2] ? +m[2] : a;
    if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a < 1 || b < 1 || a > total || b > total)
      throw Error('Phạm vi ngoài danh sách: ' + part);
    if (a > b) [a, b] = [b, a];
    for (let i = Math.max(1, a); i <= Math.min(total, b); i++) out.add(i - 1);
  }
  if (!out.size) throw new Error('Không có dòng nào nằm trong phạm vi dữ liệu');
  return [...out].sort((x, y) => x - y);
}
