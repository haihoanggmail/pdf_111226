// Đóng gói tài nguyên nặng cùng ứng dụng để chạy OFFLINE, không phụ thuộc CDN và không cần máy chủ:
//   - PyMuPDF-wasm (PDF → Word/Excel)         -> public/vendor/pymupdf-wasm/
//   - Tesseract: worker + lõi WASM + dữ liệu vie/eng -> public/vendor/tesseract/
//   - public/offline-manifest.json ghi lại những gì có thật; thiếu mục nào, ứng dụng tự rơi về CDN cho mục đó.
// Dùng:  node scripts/offline-assets.mjs --install     (tải gói npm cần thiết rồi chép; cần mạng MỘT LẦN lúc dựng)
//        node scripts/offline-assets.mjs               (chỉ chép từ node_modules đã có)
//        thêm --strict để báo lỗi (exit 1) nếu thiếu bất kỳ thành phần nào — dùng cho bản phát hành.
import { cpSync, mkdirSync, existsSync, readdirSync, statSync, writeFileSync, rmSync, copyFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const PYMUPDF_VERSION = '0.11.16';
export const LANGS = ['vie', 'eng'];

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
const dirSize = d => walk(d).reduce((n, f) => n + statSync(f).size, 0);

// Ưu tiên bản dữ liệu "best_int" (chính xác, gọn), rồi "best", rồi "fast", rồi bất kỳ
function pickLang(nm, lang) {
  const files = walk(join(nm, '@tesseract.js-data', lang)).filter(f => f.endsWith(lang + '.traineddata.gz'));
  const rank = f => /4\.0\.0_best_int/.test(f) ? 0 : /best/.test(f) ? 1 : /fast/.test(f) ? 2 : 3;
  return files.sort((a, b) => rank(a) - rank(b))[0] || null;
}

export function collect({ nm = 'node_modules', pub = 'public', log = console.log } = {}) {
  const manifest = {};
  let bytes = 0;

  const pkg = join(nm, '@bentopdf', 'pymupdf-wasm');
  if (existsSync(join(pkg, 'dist', 'index.js')) && existsSync(join(pkg, 'assets'))) {
    const dst = join(pub, 'vendor', 'pymupdf-wasm');
    rmSync(dst, { recursive: true, force: true });
    cpSync(pkg, dst, { recursive: true, filter: src => !relative(pkg, src).split(sep).includes('node_modules') });
    manifest.pymupdf = 'vendor/pymupdf-wasm/';
    bytes += dirSize(dst);
    log('✔ PyMuPDF-wasm');
  } else log('✘ Thiếu @bentopdf/pymupdf-wasm (cần dist/index.js và assets/) — PDF → Word/Excel sẽ tải từ CDN');

  const worker = join(nm, 'tesseract.js', 'dist', 'worker.min.js');
  const coreDir = join(nm, 'tesseract.js-core');
  const cores = existsSync(coreDir) ? readdirSync(coreDir).filter(n => /^tesseract-core.*\.(js|wasm)$/.test(n)) : [];
  const tdst = join(pub, 'vendor', 'tesseract');
  rmSync(tdst, { recursive: true, force: true });
  const tess = {};
  if (existsSync(worker) && cores.length) {
    mkdirSync(join(tdst, 'core'), { recursive: true });
    copyFileSync(worker, join(tdst, 'worker.min.js'));
    for (const c of cores) copyFileSync(join(coreDir, c), join(tdst, 'core', c));
    tess.worker = 'vendor/tesseract/worker.min.js';
    tess.core = 'vendor/tesseract/core/';
    log('✔ Tesseract worker + lõi (' + cores.length + ' file)');
  } else log('✘ Thiếu tesseract.js (worker) hoặc tesseract.js-core — OCR sẽ tải worker/lõi từ CDN');

  const langs = [];
  for (const l of LANGS) {
    const f = pickLang(nm, l);
    if (!f) { log('✘ Thiếu dữ liệu ngôn ngữ "' + l + '" (@tesseract.js-data/' + l + ')'); continue; }
    mkdirSync(join(tdst, 'lang'), { recursive: true });
    copyFileSync(f, join(tdst, 'lang', l + '.traineddata.gz'));
    langs.push(l);
  }
  if (langs.length) { tess.lang = 'vendor/tesseract/lang/'; tess.langs = langs; log('✔ Dữ liệu ngôn ngữ: ' + langs.join(', ')); }
  if (tess.worker || tess.lang) { manifest.tesseract = tess; bytes += dirSize(tdst); }

  const mf = join(pub, 'offline-manifest.json');
  if (Object.keys(manifest).length) { mkdirSync(pub, { recursive: true }); writeFileSync(mf, JSON.stringify(manifest, null, 2) + '\n'); }
  else rmSync(mf, { force: true });                      // không có gì: bỏ manifest cũ để ứng dụng dùng CDN
  const complete = !!(manifest.pymupdf && tess.worker && tess.core && tess.lang && LANGS.every(l => langs.includes(l)));
  return { manifest, bytes, complete };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.includes('--install')) {
    const pkgs = ['@bentopdf/pymupdf-wasm@' + PYMUPDF_VERSION, ...LANGS.map(l => '@tesseract.js-data/' + l)];
    console.log('Đang tải gói npm (cần mạng):', pkgs.join(' '));
    execSync('npm install --no-save --no-audit --no-fund ' + pkgs.join(' '), { stdio: 'inherit' });
  }
  const r = collect();
  console.log('Tổng dung lượng tài nguyên offline: ' + (r.bytes / 1048576).toFixed(1) + ' MB' + (r.complete ? ' — ĐẦY ĐỦ' : ' — chưa đầy đủ'));
  if (args.includes('--strict') && !r.complete) { console.error('--strict: thiếu thành phần, không đủ điều kiện phát hành offline.'); process.exit(1); }
}
