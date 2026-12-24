// Chẩn đoán lỗi (57-diagnostics.js) + kiểm tra hồ sơ sản phẩm (scripts/check-release.mjs: checkProduct)
const { ROOT, LEG, baseCtx, load, ok, done } = require('./helpers.cjs');
const fs = require('fs'), path = require('path'), os = require('os');

const handlers = {};
function env(extra, noUi) {
    const els = {};
    const mk = (id, o) => (els[id] = Object.assign({ id, type: 'text', value: '', checked: false, listeners: {}, attrs: {}, textContent: '',
        addEventListener(t, f) { this.listeners[t] = f; }, getAttribute(k) { return this.attrs[k]; }, setAttribute(k, v) { this.attrs[k] = v; } }, o));
    mk('w2d-autoocr', { type: 'checkbox', checked: true }); mk('w2d-orient', { type: 'checkbox', checked: false }); mk('w2d-ocr-lang', { value: 'vie+eng' }); mk('w2x-ocr-dpi', { value: '300' });
    if (!noUi) { mk('diag-copy'); mk('diag-issue'); mk('diag-status'); mk('source-link', { attrs: { href: 'https://github.com/acme/pdftool' } }); }
    const clip = { text: null };
    const doc = { readyState: 'complete', body: { appendChild() { } }, getElementById: id => els[id] || null,
        querySelector: sel => sel.includes('app-version') ? { getAttribute: () => '2.4.0' } : null,
        createElement: () => ({ style: {}, setAttribute() { }, select() { }, remove() { } }), execCommand: () => false, addEventListener() { } };
    const opened = [];
    const ctx = baseCtx(Object.assign({
        document: doc, URL, open: (...a) => opened.push(a),
        addEventListener: (t, f) => { handlers[t] = f; },
        navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/120', language: 'vi-VN', platform: 'Win32', hardwareConcurrency: 8, deviceMemory: 4, onLine: true, serviceWorker: { controller: {} }, clipboard: { writeText: async t => { clip.text = t; } } },
        screen: { width: 1920, height: 1080 }, pdfjsLib: {}, PDFLib: {}, PDFAssets: { isOffline: () => true }
    }, extra));
    load(ctx, LEG + '57-diagnostics.js');
    return { ctx, els, opened, clip, D: ctx.PDFDiag };
}

(async () => {
    let { D, els, opened, clip, ctx } = env();
    const S = D._t.sanitize;
    // ---------- làm sạch ----------
    ok(S('Lỗi đọc hoa-don-cong-ty.pdf trang 3') === 'Lỗi đọc <file> trang 3', 'tên file bị thay bằng <file>');
    ok(!/nguyen|Desktop/.test(S('fail C:\\Users\\nguyen.van.a\\Desktop\\bao cao.xlsx x')) && !/tran\.b/.test(S('at /home/tran.b/docs/x.docx:1')), 'đường dẫn Windows/Linux không lộ tên người dùng');
    ok(S('GET https://cdn.example.com/lib/a.js?token=SECRET&x=1 failed') === 'GET https://cdn.example.com/lib/a.js failed', 'URL mất tham số truy vấn (có thể chứa khóa/bí mật)');
    ok(S('x'.repeat(1000)).length === 300 && S(null) === '' && S(undefined) === '', 'cắt ngắn 300 ký tự; null/undefined an toàn');
    ok(S('ảnh Hóa đơn 2026.JPG hỏng') === 'ảnh Hóa đơn <file> hỏng' || /<file>/.test(S('ảnh Hóa đơn 2026.JPG hỏng')), 'đuôi viết hoa vẫn nhận ra tên file');
    // ---------- bắt lỗi ----------
    ok(typeof handlers.error === 'function' && typeof handlers.unhandledrejection === 'function', 'đăng ký bộ bắt lỗi toàn cục (error, unhandledrejection)');
    handlers.error({ error: new Error('Hỏng khi đọc scan-01.pdf'), filename: 'https://app.test/legacy/30-b.js?v=123', lineno: 42 });
    handlers.unhandledrejection({ reason: new Error('Promise lỗi') });
    handlers.unhandledrejection({ reason: 'chuỗi thuần' });
    let info = D.collect();
    ok(info.errors.length === 3 && info.errors[0].msg === 'Hỏng khi đọc <file>' && info.errors[0].where === '30-b.js:42' && info.errors[1].where === 'promise', 'ghi nhận lỗi đã làm sạch; nguồn chỉ còn tên file:dòng, không còn đường dẫn/tham số');
    for (let i = 0; i < 40; i++) D.record(new Error('lỗi ' + i));
    ok(D.collect().errors.length === 20 && D.collect().errors[19].msg === 'lỗi 39', 'chỉ giữ 20 lỗi gần nhất (không phình bộ nhớ)');
    // ---------- thu thập ----------
    info = D.collect();
    ok(info.version === '2.4.0' && info.cores === 8 && info.screen === '1920x1080' && info.offlinePack === true && info.serviceWorker === true, 'thu thập phiên bản, cấu hình máy, gói offline, service worker');
    ok(info.libs.pdfjs && info.libs.pdfLib && info.libs.tesseract === false, 'cho biết thư viện nào đã nạp');
    ok(info.options['w2d-autoocr'] === true && info.options['w2d-orient'] === false && info.options['w2d-ocr-lang'] === 'vie+eng' && info.options['w2x-ocr-dpi'] === '300', 'ghi các tùy chọn đang chọn (chỉ id nằm trong danh sách an toàn)');
    ok(!JSON.stringify(info).match(/value.*SECRET/) && Object.keys(info.options).every(k => /^w2[dx]-/.test(k)), 'không thu thập thứ gì ngoài danh sách tùy chọn');
    // ---------- văn bản & phiếu báo lỗi ----------
    const txt = D.toText(info);
    ok(/\*\*Phiên bản:\*\* 2\.4\.0/.test(txt) && /Chrome\/120/.test(txt) && /\d+\. \[/.test(txt) && /không chứa nội dung hay tên file/.test(txt), 'văn bản chẩn đoán đủ phần và có lời cam kết riêng tư');
    ok(!/scan-01\.pdf/.test(txt), 'văn bản cuối cùng không còn tên file đã gặp trong lỗi');
    ok(/không có/.test(D.toText({ ...info, errors: [] }).split('Lỗi gần đây')[1]), 'không có lỗi: ghi rõ "(không có)"');
    const url = D.issueUrl('https://github.com/acme/pdftool/', info, 'Báo lỗi');
    ok(url.startsWith('https://github.com/acme/pdftool/issues/new?title=B%C3%A1o%20l%E1%BB%97i&body=') && decodeURIComponent(url.split('body=')[1]).includes('**Phiên bản:**'), 'URL phiếu báo lỗi: mã hóa đúng tiếng Việt, đã gắn thông tin chẩn đoán');
    ok(D.issueUrl('https://github.com/acme/x', { ...info, errors: Array.from({ length: 20 }, () => ({ t: 'T', msg: 'a'.repeat(300), where: '' })) }).length <= 7000, 'URL quá dài được rút gọn (≤ 7000 ký tự)');
    ok(D.issueUrl('SOURCE_URL_CHANGE_ME', info) === null && D.issueUrl('', info) === null && D.issueUrl('javascript:alert(1)', info) === null, 'chưa cấu hình / địa chỉ không phải http(s): không tạo URL');
    // ---------- nút ----------
    els['diag-copy'].listeners.click && await els['diag-copy'].listeners.click();
    ok(/Phiên bản/.test(clip.text || '') && /Đã sao chép/.test(els['diag-status'].textContent), 'nút Sao chép: ghi vào clipboard và báo "Đã sao chép"');
    await els['diag-issue'].listeners.click();
    ok(opened.length === 1 && /issues\/new/.test(opened[0][0]) && opened[0][2] === 'noopener', 'nút Báo lỗi: mở phiếu GitHub với noopener');
    els['source-link'].attrs.href = 'SOURCE_URL_CHANGE_ME'; opened.length = 0; clip.text = null;
    await els['diag-issue'].listeners.click();
    ok(opened.length === 0 && /Chưa cấu hình kho mã nguồn/.test(els['diag-status'].textContent) && /Phiên bản/.test(clip.text), 'chưa cấu hình kho: không mở gì, tự sao chép thông tin chẩn đoán');
    const e2 = env({ navigator: { userAgent: 'x', clipboard: { writeText: async () => { throw new Error('bị chặn'); } } } });
    await e2.els['diag-copy'].listeners.click();
    ok(/Không sao chép được/.test(e2.els['diag-status'].textContent), 'clipboard bị chặn và cách dự phòng thất bại: báo lỗi rõ ràng, không ném lỗi');
    ok((await e2.D.copy('x')) === false, 'copy() trả false thay vì ném lỗi');

    // ---------- hồ sơ sản phẩm ----------
    const { checkProduct } = await import(path.join(ROOT, 'scripts/check-release.mjs'));
    ok(checkProduct({ root: ROOT }).length === 0, 'kho hiện tại đạt kiểm tra hồ sơ sản phẩm: ' + JSON.stringify(checkProduct({ root: ROOT })));
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prod-')), put = (p, c = 'x') => { fs.mkdirSync(path.dirname(path.join(tmp, p)), { recursive: true }); fs.writeFileSync(path.join(tmp, p), c); };
    put('package.json', '{"version":"3.0.0"}'); put('index.html', '<meta name="app-version" content="2.9.0"><a href="privacy.html"></a>'); put('CHANGELOG.md', '## 2.9.0 — x\n');
    let errs = checkProduct({ root: tmp });
    ok(errs.some(e => /không khớp/.test(e)) && errs.some(e => /CHANGELOG.*3\.0\.0/.test(e)) && errs.some(e => /Thiếu public\/terms\.html/.test(e)) && errs.some(e => /liên kết tới terms/.test(e)), 'phát hiện: lệch phiên bản, CHANGELOG thiếu mục, thiếu trang pháp lý, thiếu liên kết');
    for (const f of ['public/terms.html', 'SECURITY.md', 'CONTRIBUTING.md', '.github/ISSUE_TEMPLATE/bug_report.yml']) put(f);
    put('index.html', '<meta name="app-version" content="3.0.0"><a href="terms.html"></a>'); put('CHANGELOG.md', '## 3.0.0 — x\n');
    ok(checkProduct({ root: tmp }).length === 0, 'sửa đủ thì đạt');
    put('CHANGELOG.md', '## 3.0.01 — x\n');
    ok(checkProduct({ root: tmp }).some(e => /CHANGELOG/.test(e)), 'mục "3.0.01" không bị nhầm là "3.0.0"');
    fs.rmSync(tmp, { recursive: true, force: true });

    // ---------- nội dung tĩnh ----------
    const html = fs.readFileSync(ROOT + 'index.html', 'utf8');
    ok(html.indexOf('legacy/57-diagnostics.js') > html.indexOf('legacy/02-offline-assets.js') && html.indexOf('legacy/57-diagnostics.js') < html.indexOf('legacy/04-lazy-libs.js'), 'nạp sớm (sau 02, trước các tab) để bắt được lỗi ngay từ đầu');
    ok(!['diag-copy', 'diag-issue', 'diag-status'].some(i => html.includes('id="' + i + '"')), 'tab Giới thiệu không còn khối "Gặp lỗi?" (đã bỏ có chủ ý)');
    { const e3 = env({}, true); ok(Object.keys(e3.els).every(k => !/^diag-|^source-link$/.test(k)) && typeof e3.D.collect === 'function' && /Phiên bản/.test(e3.D.toText(e3.D.collect())), 'script chẩn đoán vẫn nạp sớm và chạy an toàn dù tab Giới thiệu không có nút (không ném lỗi)'); }
    ok(fs.readFileSync(ROOT + 'public/sw.js', 'utf8').includes('./legacy/57-diagnostics.js'), 'service worker lưu sẵn module');
    const priv = fs.readFileSync(ROOT + 'public/terms.html', 'utf8');
    // Opt-out và nút Sáng/Tối nằm trong trang điều khoản; chỉ cho phép ba script cục bộ này.
    const privacyScripts=[...priv.matchAll(/<script\b[^>]*>[\s\S]*?<\/script>/gi)].map(m=>m[0]);
    const permitted=['<script src="legacy/03-tracking.js"></script>','<script src="privacy-settings.js"></script>','<script src="legal-theme.js"></script>'];
    ok(/không được tải lên máy chủ/.test(priv) && /<html lang="vi">/.test(priv) && privacyScripts.length===3 && privacyScripts.every(x=>permitted.includes(x)) && permitted.every(x=>privacyScripts.includes(x)) && !/<script/i.test(priv.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')) && /id="privacy-optout"/.test(priv) && /bindToggle\(document.getElementById\('privacy-optout'\)\)/.test(fs.readFileSync(ROOT+'public/privacy-settings.js','utf8')), 'trang pháp lý: không tải file lên máy chủ; chỉ ba script cục bộ (thống kê, tùy chọn riêng tư, đổi sáng/tối), không script ngoài hoặc inline');
    const hd = fs.readFileSync(ROOT + 'public/_headers', 'utf8');
    ok(/X-Content-Type-Options: nosniff/.test(hd) && /\/sw\.js\n\s+Cache-Control: no-cache/.test(hd) && !/Cross-Origin-(Opener|Embedder)/.test(hd), 'tiêu đề bảo mật có nosniff, sw.js không cache; KHÔNG bật COOP/COEP (sẽ làm hỏng nạp WASM từ CDN)');
    done();
})().catch(e => { console.error(e); ok(false, 'ngoại lệ: ' + (e && e.stack || e)); done(); });
