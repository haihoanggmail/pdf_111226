// Word từ PDF tiếng Việt: ngôn ngữ mặc định vi-VN (không gạch đỏ chính tả tiếng Anh); tài liệu tiếng Anh không bị đổi.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const src = fs.readFileSync(path.join(__dirname, '../public/legacy/05-core-utils.js'), 'utf8');
const a = src.indexOf('    function tagVietnamese('), b = src.indexOf('    // Sửa DOCX sau khi chuyển đổi');
const tag = new Function(src.slice(a, b) + '\nreturn tagVietnamese;')();
let n = 0; const ok = (m) => { n++; console.log('ok  ' + m); };
const styles = (lang) => `<w:styles><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri"/><w:sz w:val="22"/>${lang}</w:rPr></w:rPrDefault></w:docDefaults></w:styles>`;
const doc = (t) => `<w:document><w:body><w:p><w:r><w:t>${t}</w:t></w:r></w:p></w:body></w:document>`;
const VI = 'Cộng hòa xã hội chủ nghĩa Việt Nam — Độc lập, Tự do, Hạnh phúc';

let out = tag(styles('<w:lang w:val="en-US" w:eastAsia="en-US" w:bidi="ar-SA"/>'), doc(VI));
assert.ok(out.includes('w:val="vi-VN"') && !out.includes('en-US')); assert.ok(out.includes('<w:sz w:val="22"/><w:lang')); ok('thay ngôn ngữ en-US mặc định bằng vi-VN, giữ nguyên các thuộc tính khác');
out = tag(styles(''), doc(VI)); assert.ok(out.endsWith('</w:styles>') && out.includes('<w:sz w:val="22"/><w:lang w:val="vi-VN"')); ok('chưa có ngôn ngữ: thêm vi-VN vào cuối rPrDefault');
assert.equal(tag(styles('<w:lang w:val="en-US"/>'), doc('Annual report for the board of directors')), null); ok('tài liệu tiếng Anh: không đổi');
assert.equal(tag(styles(''), doc('Xin chao')), null); ok('quá ít chữ tiếng Việt: không đổi');
assert.equal(tag('<w:styles/>', doc(VI)), null); assert.equal(tag(null, doc(VI)), null); ok('thiếu rPrDefault hoặc styles: không đổi, không lỗi');
console.log(`\n${n} kiểm thử đạt`);
