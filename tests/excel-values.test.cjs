// PDF → Excel: chuyển chữ thành giá trị Excel (số, phần trăm, ngày) mà không làm hỏng mã/số tài khoản.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const src = fs.readFileSync(path.join(__dirname, '../public/legacy/40-c.js'), 'utf8');
const a = src.indexOf('    // d/m/y (hoặc m/d/y'), b = src.indexOf('    // ---------- Dựng workbook');
assert.ok(a > 0 && b > a);
const toValue = new Function(src.slice(a, b) + '\nreturn toValue;')();
let n = 0; const ok = (m) => { n++; console.log('ok  ' + m); };
const T = (t, st = 'vn', mode = 'auto') => toValue(t, st, mode);
const iso = (r) => r.v instanceof Date ? r.v.toISOString().slice(0, 10) : r.v;

assert.deepEqual(T('0,75'), { v: 0.75, fmt: '0.00' }); assert.deepEqual(T('0.5', 'en'), { v: 0.5, fmt: '0.0' }); assert.equal(T('0.500').v, '0.500');
ok('số thập phân bắt đầu bằng 0 là số thật ("0,75" kiểu VN, "0.5" kiểu EN); "0.500" kiểu VN vẫn giữ nguyên');
for (const code of ['0912345678', '001248', '090.123.456', '0123 456 789']) assert.equal(T(code).v, code);
ok('số điện thoại, mã có số 0 đầu vẫn giữ dạng chữ');
assert.equal(T('1234567890123456789').v, '1234567890123456789'); assert.equal(T('1.234.567.890.123.456.789').v, '1.234.567.890.123.456.789');
ok('số dài hơn 15 chữ số (số tài khoản, thẻ) giữ dạng chữ, không bị làm tròn');
assert.deepEqual(T('1.234.567'), { v: 1234567, fmt: '#,##0' }); assert.equal(T('−1.234,5').v, -1234.5); assert.equal(T('(1,234.50)', 'en').v, -1234.5); assert.equal(T('12,5%').v, 0.125);
ok('số kiểu VN/EN, dấu trừ Unicode, số âm trong ngoặc, phần trăm');
let r = T('15/10/2026'); assert.equal(iso(r), '2026-10-15'); assert.equal(r.fmt, 'dd/mm/yyyy'); assert.ok(r.v instanceof Date);
r = T('5-1-24'); assert.equal(iso(r), '2024-01-05'); assert.equal(r.fmt, 'd-m-yy');
r = T('2026-10-15'); assert.equal(iso(r), '2026-10-15'); assert.equal(r.fmt, 'yyyy-mm-dd');
ok('ngày dd/mm/yyyy, d-m-yy, yyyy-mm-dd thành ngày thật; hiển thị giữ đúng định dạng gốc');
assert.equal(iso(T('03/25/2026', 'en')), '2026-03-25'); assert.equal(T('03/25/2026', 'en').fmt, 'mm/dd/yyyy'); assert.equal(iso(T('25/03/2026', 'en')), '2026-03-25');
ok('kiểu EN đọc tháng/ngày; tự đảo khi ngày lớn hơn 12');
for (const bad of ['31/02/2026', '32/01/2026', '15/13/2026', '1.2.24', '15/10/1800']) assert.equal(T(bad).v, bad, bad);
ok('chuỗi giống ngày nhưng không hợp lệ giữ nguyên chữ (31/02, 15/13, 1.2.24...)');
assert.equal(T('15/10/2026', 'vn', 'text').v, '15/10/2026'); assert.equal(T('(15/10/2026)').v, '(15/10/2026)');
ok('chế độ "giữ nguyên chữ" và ngày trong ngoặc không bị đổi');
console.log(`\n${n} kiểm thử đạt`);
