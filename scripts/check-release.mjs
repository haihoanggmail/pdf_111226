// Kiểm tra trước khi phát hành bản miễn phí / mã nguồn mở. Thất bại (exit 1) nếu còn thiếu thứ bắt buộc.
//   node scripts/check-release.mjs            kiểm tra mã nguồn (giấy phép, liên kết mã nguồn, tắt thống kê)
//   node scripts/check-release.mjs --dist     kiểm tra thêm thư mục dist (đã đóng gói offline đầy đủ chưa)
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export function check({ root = '.', dist = false } = {}) {
  const errs = [];
  const read = p => existsSync(join(root, p)) ? readFileSync(join(root, p), 'utf8') : null;

  const lic = read('LICENSE');
  if (!lic) errs.push('Thiếu file LICENSE. Tải văn bản chính thức AGPL-3.0 tại https://www.gnu.org/licenses/agpl-3.0.txt và lưu thành LICENSE.');
  else if (!/GNU AFFERO GENERAL PUBLIC LICENSE/.test(lic) || lic.length < 30000) errs.push('LICENSE không phải văn bản đầy đủ của GNU AGPL-3.0.');

  const html = read('index.html') || '';
  if (html.includes('SOURCE_URL_CHANGE_ME')) errs.push('index.html còn "SOURCE_URL_CHANGE_ME": đặt địa chỉ kho mã nguồn công khai (AGPL yêu cầu cho người dùng truy cập được mã nguồn).');
  if (!/window\.PDFTOOL_TRACK_URL\s*=\s*''/.test(html)) errs.push('Thống kê (PDFTOOL_TRACK_URL) không để trống: bản không máy chủ phải tắt thống kê.');

  if (dist) {
    if (/href="source\.zip"/.test(html) && !existsSync(join(root,'dist','source.zip'))) errs.push('dist/source.zip chưa được tạo.');
    const tracker = read('dist/legacy/03-tracking.js');
    if (tracker && !/const DEFAULT_TRACK_URL = ''/.test(tracker)) errs.push('Bản offline đang bật tracking; build với PDFTOOL_TRACKING=0.');
    let m = null;
    try { m = JSON.parse(read('dist/offline-manifest.json')); } catch (e) {}
    if (!m) errs.push('dist/offline-manifest.json không có: chạy "npm run vendor:offline -- --strict" trước khi build.');
    else {
      if (!m.pymupdf || !existsSync(join(root, 'dist', m.pymupdf, 'dist', 'index.js'))) errs.push('dist thiếu PyMuPDF-wasm (PDF → Word/Excel sẽ phụ thuộc CDN).');
      const t = m.tesseract || {};
      if (!t.worker || !existsSync(join(root, 'dist', t.worker))) errs.push('dist thiếu worker Tesseract.');
      for (const l of ['vie', 'eng']) if (!(t.langs || []).includes(l) || !existsSync(join(root, 'dist', t.lang || '', l + '.traineddata.gz'))) errs.push('dist thiếu dữ liệu OCR "' + l + '".');
    }
  }
  return errs;
}

// Hồ sơ sản phẩm: phiên bản nhất quán, có trang pháp lý/bảo mật/đóng góp, CHANGELOG có mục cho bản hiện tại.
export function checkProduct({ root = '.' } = {}) {
  const errs = [], exists = p => existsSync(join(root, p)), read = p => (exists(p) ? readFileSync(join(root, p), 'utf8') : '');
  let ver = null;
  try { ver = JSON.parse(read('package.json')).version; } catch (e) { errs.push('Không đọc được package.json.'); }
  const html = read('index.html');
  const meta = (html.match(/<meta name="app-version" content="([^"]*)"/) || [])[1];
  if (ver && meta !== ver) errs.push('Phiên bản không khớp: package.json = ' + ver + ', index.html (meta app-version) = ' + (meta || 'thiếu') + '.');
  if (ver && !new RegExp('^## ' + ver.replace(/\./g, '\\.') + '\\b', 'm').test(read('CHANGELOG.md'))) errs.push('CHANGELOG.md chưa có mục "## ' + ver + '".');
  for (const f of ['public/privacy.html', 'public/terms.html', 'SECURITY.md', 'CONTRIBUTING.md', '.github/ISSUE_TEMPLATE/bug_report.yml']) if (!exists(f)) errs.push('Thiếu ' + f + '.');
  if (!/href="privacy\.html"/.test(html) || !/href="terms\.html"/.test(html)) errs.push('index.html chưa liên kết tới privacy.html và terms.html.');
  return errs;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const errs = [...check({ dist: process.argv.includes('--dist') }), ...checkProduct({})];
  if (errs.length) { console.error('CHƯA ĐỦ ĐIỀU KIỆN PHÁT HÀNH:\n- ' + errs.join('\n- ')); process.exit(1); }
  console.log('Đạt kiểm tra phát hành.');
}
