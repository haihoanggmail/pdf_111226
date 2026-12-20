// Tài nguyên offline: module chọn nguồn (PDFAssets), script đóng gói (offline-assets.mjs), kiểm tra phát hành, nối dây.
const { ROOT, LEG, fs, baseCtx, load, ok, done } = require('./helpers.cjs');
const os = require('os'), path = require('path');

// ---------- 1) PDFAssets: có / không có manifest ----------
async function mk(manifestResponse) {
  const ctx = baseCtx({
    URL: URL, document: { baseURI: 'https://app.example/pdf/' },
    fetch: async (url) => { if (!manifestResponse) throw new Error('mạng lỗi'); return manifestResponse(url); }
  });
  load(ctx, LEG + '02-offline-assets.js');
  await ctx.PDFAssets.ready;
  return ctx.PDFAssets;
}
const jsonRes = obj => async () => ({ ok: true, json: async () => obj });
const FULL = { pymupdf: 'vendor/pymupdf-wasm/', tesseract: { worker: 'vendor/tesseract/worker.min.js', core: 'vendor/tesseract/core/', lang: 'vendor/tesseract/lang/', langs: ['vie', 'eng'] } };

(async () => {
  let A = await mk(jsonRes(FULL));
  ok(A.isOffline() && A.pymupdfBase() === 'https://app.example/pdf/vendor/pymupdf-wasm/', 'có manifest: PyMuPDF dùng bản cùng nguồn, URL TUYỆT ĐỐI (Worker dạng Blob không hiểu đường dẫn tương đối)');
  let o = A.tessOptions(['vie', 'eng']);
  ok(o.workerPath === 'https://app.example/pdf/vendor/tesseract/worker.min.js' && o.corePath === 'https://app.example/pdf/vendor/tesseract/core/' && o.langPath === 'https://app.example/pdf/vendor/tesseract/lang/', 'Tesseract: worker/lõi/dữ liệu ngôn ngữ đều cùng nguồn, tuyệt đối');
  o = A.tessOptions(['vie', 'fra']);
  ok(o.workerPath && !o.langPath, 'ngôn ngữ không đóng gói sẵn (fra): vẫn dùng worker/lõi cục bộ, riêng dữ liệu ngôn ngữ để mặc định (CDN)');
  ok(JSON.stringify(A.tessOptions([])) !== undefined && !A.tessOptions([]).langPath, 'không có danh sách ngôn ngữ: không ép langPath');

  A = await mk(jsonRes({ pymupdf: 'vendor/pymupdf-wasm' }));
  ok(A.pymupdfBase() === 'https://app.example/pdf/vendor/pymupdf-wasm/', 'đường dẫn thiếu dấu "/" cuối được tự bổ sung');
  ok(Object.keys(A.tessOptions(['vie'])).length === 0, 'manifest không có Tesseract: dùng mặc định của thư viện');

  A = await mk(null);
  ok(!A.isOffline() && A.pymupdfBase() === A.CDN_PYMUPDF && Object.keys(A.tessOptions(['vie'])).length === 0, 'không tải được manifest (mạng lỗi/không có file): rơi về CDN, không ném lỗi');
  A = await mk(async () => ({ ok: true, json: async () => { throw new SyntaxError('Unexpected token <'); } }));
  ok(!A.isOffline() && A.pymupdfBase() === A.CDN_PYMUPDF, 'máy chủ trả index.html thay cho file không tồn tại (SPA fallback): rơi về CDN');
  A = await mk(async () => ({ ok: false, json: async () => ({}) }));
  ok(!A.isOffline(), 'HTTP 404: rơi về CDN');
  A = await mk(jsonRes('chuỗi lạ'));
  ok(A.pymupdfBase() === A.CDN_PYMUPDF, 'manifest sai kiểu: rơi về CDN');

  // ---------- 2) script đóng gói với node_modules giả ----------
  const { collect, LANGS } = await import(path.join(ROOT, 'scripts/offline-assets.mjs'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'offl-'));
  const nm = path.join(tmp, 'node_modules'), pub = path.join(tmp, 'public');
  const put = (p, c = 'x') => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, c); };
  const quiet = () => {};

  let r = collect({ nm, pub, log: quiet });
  ok(!r.complete && !fs.existsSync(path.join(pub, 'offline-manifest.json')), 'chưa có gói nào: không tạo manifest (ứng dụng dùng CDN)');

  put(path.join(nm, '@bentopdf/pymupdf-wasm/dist/index.js'), 'export {}');
  put(path.join(nm, '@bentopdf/pymupdf-wasm/assets/pyodide.asm.wasm'), 'W');
  put(path.join(nm, '@bentopdf/pymupdf-wasm/node_modules/rac/x.js'), 'BỎ');
  put(path.join(nm, 'tesseract.js/dist/worker.min.js'), 'worker');
  put(path.join(nm, 'tesseract.js-core/tesseract-core-lstm.wasm.js'), 'c1');
  put(path.join(nm, 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js'), 'c2');
  put(path.join(nm, 'tesseract.js-core/package.json'), '{}');
  put(path.join(nm, '@tesseract.js-data/vie/4.0.0_best_int/vie.traineddata.gz'), 'VIE-BEST');
  put(path.join(nm, '@tesseract.js-data/vie/4.0.0_fast/vie.traineddata.gz'), 'VIE-FAST');
  r = collect({ nm, pub, log: quiet });
  ok(r.manifest.pymupdf === 'vendor/pymupdf-wasm/' && fs.existsSync(path.join(pub, 'vendor/pymupdf-wasm/dist/index.js')), 'chép PyMuPDF-wasm (dist + assets)');
  ok(!fs.existsSync(path.join(pub, 'vendor/pymupdf-wasm/node_modules')), 'không chép node_modules lồng bên trong gói');
  ok(fs.readFileSync(path.join(pub, 'vendor/tesseract/lang/vie.traineddata.gz'), 'utf8') === 'VIE-BEST', 'ưu tiên dữ liệu "best_int" hơn "fast"');
  ok(fs.readdirSync(path.join(pub, 'vendor/tesseract/core')).length === 2, 'chép các lõi Tesseract (tesseract-core*), bỏ file khác');
  ok(JSON.stringify(r.manifest.tesseract.langs) === '["vie"]' && !r.complete, 'thiếu "eng": manifest chỉ liệt kê "vie", báo chưa đầy đủ');
  put(path.join(nm, '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'), 'ENG');
  r = collect({ nm, pub, log: quiet });
  ok(r.complete && JSON.stringify(r.manifest.tesseract.langs) === JSON.stringify(LANGS), 'đủ vie + eng + PyMuPDF + worker/lõi: complete = true');
  const mf = JSON.parse(fs.readFileSync(path.join(pub, 'offline-manifest.json'), 'utf8'));
  ok(mf.pymupdf && mf.tesseract.worker && mf.tesseract.core && mf.tesseract.lang, 'manifest đủ các khóa mà PDFAssets đọc');
  // manifest sinh ra + PDFAssets đọc được => URL trỏ đúng file đã chép
  A = await mk(jsonRes(mf));
  const rel = u => u.replace('https://app.example/pdf/', '');
  ok(fs.existsSync(path.join(pub, rel(A.tessOptions(['vie']).workerPath))) && fs.existsSync(path.join(pub, rel(A.tessOptions(['vie', 'eng']).langPath), 'eng.traineddata.gz')) && fs.existsSync(path.join(pub, rel(A.pymupdfBase()), 'dist/index.js')), 'URL do PDFAssets tạo ra trỏ đúng file đã được chép');
  fs.rmSync(path.join(nm, '@bentopdf'), { recursive: true });
  fs.rmSync(path.join(nm, 'tesseract.js'), { recursive: true });
  fs.rmSync(path.join(nm, 'tesseract.js-core'), { recursive: true });
  fs.rmSync(path.join(nm, '@tesseract.js-data'), { recursive: true });
  r = collect({ nm, pub, log: quiet });
  ok(!fs.existsSync(path.join(pub, 'offline-manifest.json')) && !fs.existsSync(path.join(pub, 'vendor/tesseract')), 'gỡ hết gói: manifest cũ bị xóa (không để lại trỏ vào file không còn)');

  // ---------- 3) kiểm tra phát hành ----------
  const { check } = await import(path.join(ROOT, 'scripts/check-release.mjs'));
  const rt = path.join(tmp, 'rel');
  put(path.join(rt, 'index.html'), "<script>window.PDFTOOL_TRACK_URL = '';</script><a href=\"SOURCE_URL_CHANGE_ME\">");
  let errs = check({ root: rt });
  ok(errs.length === 2 && /LICENSE/.test(errs[0]) && /SOURCE_URL/.test(errs[1]), 'thiếu LICENSE và còn SOURCE_URL_CHANGE_ME => 2 lỗi, nói rõ cách sửa');
  put(path.join(rt, 'LICENSE'), 'quá ngắn');
  ok(check({ root: rt }).some(e => /không phải văn bản đầy đủ/.test(e)), 'LICENSE giả/ngắn bị từ chối');
  put(path.join(rt, 'LICENSE'), 'GNU AFFERO GENERAL PUBLIC LICENSE\n' + 'x'.repeat(31000));
  put(path.join(rt, 'index.html'), "<script>window.PDFTOOL_TRACK_URL = '/api/track';</script><a href=\"https://github.com/a/b\">");
  errs = check({ root: rt });
  ok(errs.length === 1 && /PDFTOOL_TRACK_URL/.test(errs[0]), 'thống kê đang bật => báo lỗi (bản không máy chủ phải tắt)');
  put(path.join(rt, 'index.html'), "<script>window.PDFTOOL_TRACK_URL = '';</script><a href=\"https://github.com/a/b\">");
  ok(check({ root: rt }).length === 0, 'đủ LICENSE + liên kết mã nguồn + tắt thống kê: đạt');
  ok(check({ root: rt, dist: true }).some(e => /offline-manifest/.test(e)), '--dist: chưa đóng gói offline => lỗi');
  put(path.join(rt, 'dist/offline-manifest.json'), JSON.stringify(FULL));
  ok(check({ root: rt, dist: true }).length >= 3, '--dist: manifest có nhưng file không có thật => vẫn báo lỗi (không tin manifest)');
  for (const f of ['vendor/pymupdf-wasm/dist/index.js', 'vendor/tesseract/worker.min.js', 'vendor/tesseract/lang/vie.traineddata.gz', 'vendor/tesseract/lang/eng.traineddata.gz']) put(path.join(rt, 'dist', f));
  ok(check({ root: rt, dist: true }).length === 0, '--dist: đủ file thật => đạt');

  // ---------- 4) nối dây ----------
  const html = fs.readFileSync(ROOT + 'index.html', 'utf8'), sw = fs.readFileSync(ROOT + 'public/sw.js', 'utf8');
  const src = n => fs.readFileSync(LEG + n, 'utf8');
  ok(html.indexOf('legacy/02-offline-assets.js') > 0 && html.indexOf('legacy/02-offline-assets.js') < html.indexOf('legacy/04-lazy-libs.js'), 'index.html nạp 02-offline-assets.js sớm, trước các tab dùng nó');
  ok(sw.includes('./legacy/02-offline-assets.js'), 'service worker lưu sẵn module này');
  ok(/window\.PDFTOOL_TRACK_URL = ''/.test(html), 'thống kê TẮT mặc định');
  ok(/if \(!window\.PDFTOOL_TRACK_URL\) return;/.test(src('10-core.js')) && !/fetch\('\/api\/track'/.test(src('10-core.js')), 'logAction không gửi gì khi chưa cấu hình địa chỉ');
  for (const f of ['30-b.js', '40-c.js', '50-d.js']) ok(src(f).includes('PDFAssets.pymupdfBase()') && src(f).includes('PDFAssets.CDN_PYMUPDF'), f + ': gốc PyMuPDF lấy từ PDFAssets (người dùng vẫn có thể nhập địa chỉ riêng)');
  ok(src('50-d.js').includes('PDFAssets.tessOptions(') && src('55-ocr-rebuild.js').includes('PDFAssets.tessOptions('), 'cả hai nơi tạo bộ OCR dùng tessOptions');
  ok(!/https:\/\/(cdn|tessdata|raw\.github)/.test(src('02-offline-assets.js').replace(/CDN_PYMUPDF = '[^']+'/, '')), 'module nguồn tài nguyên chỉ có đúng 1 địa chỉ CDN dự phòng');
  const pj = JSON.parse(fs.readFileSync(ROOT + 'package.json', 'utf8'));
  ok(pj.scripts['vendor:offline'] && pj.scripts['check:release'] && /--strict/.test(pj.scripts.release) && /check-release.mjs --dist/.test(pj.scripts.release), 'package.json có vendor:offline, check:release, release (strict + build + kiểm tra dist)');
  ok(!/offline-assets\.mjs/.test(pj.scripts.build) && !/offline-assets/.test(pj.scripts.postinstall), 'build/postinstall thường KHÔNG phụ thuộc mạng hay gói offline (không làm hỏng quy trình cũ)');
  ok(html.includes('huong-dan-hachihi-pdf-tool.html') && html.includes('terms.html') && !html.includes('id="source-link"'), 'tab Giới thiệu có liên kết hướng dẫn + điều khoản; dòng giấy phép / liên kết mã nguồn đã được bỏ có chủ ý');
  fs.rmSync(tmp, { recursive: true, force: true });
  done();
})().catch(e => { console.error(e); ok(false, 'ngoại lệ: ' + (e && e.stack || e)); done(); });
