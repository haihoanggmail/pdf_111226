// Smart Navigation (v2.9.4): logic thuần + chạy thử navigation.js trên DOM giả nhỏ (không có jsdom/trình duyệt trong môi trường kiểm thử).
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const SRC = fs.readFileSync(path.join(root, 'public/legacy/navigation.js'), 'utf8');
const HTML = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
let n = 0; const ok = (m) => { n++; console.log('ok  ' + m); };

// ---------- 1) logic thuần ----------
const lctx = { console }; vm.createContext(lctx); vm.runInContext(SRC, lctx);
const L = lctx.HNavLogic; assert.ok(L, 'HNavLogic');

// mọi nút trong thanh tab/menu cũ (trừ nút mở menu con) phải được phân loại vào danh mục có sẵn -> không mất chức năng nào
const btns = [...HTML.matchAll(/<button class="(tab-btn|menu-item)([^"]*)"[^>]*onclick="([^"]*)"[^>]*>([^<]*)/g)].map((m) => ({ cls: m[1] + m[2], onclick: m[3].replace(/&amp;/g, '&'), text: m[4] }));
assert.ok(btns.length >= 24, 'đọc được các nút cũ: ' + btns.length);
const real = btns.filter((b) => !/has-menu/.test(b.cls));
const ids = new Set();
for (const b of real) { const c = L.classify(b.onclick, b.text); assert.ok(c, b.onclick); assert.ok(!/^x/.test(c.id) || L.CATALOG.some((k) => k.id === c.id), 'mục chưa khai báo: ' + b.onclick); ids.add(c.id); }
const known = new Set(L.CATALOG.map((c) => c.id));
assert.equal([...ids].filter((i) => !known.has(i)).length, 0);
for (const c of L.CATALOG) if (c.id !== 'about') assert.ok(L.GROUPS.some((g) => g.id === c.group), 'nhóm hợp lệ: ' + c.id);
ok(`${real.length} nút cũ đều nằm trong danh mục menu mới (không mất chức năng)`);

const fb = L.classify("switchTab('tab-moi', this)", '🧾 Công cụ mới');
assert.equal(fb.group, 'batch'); assert.equal(fb.label, 'Công cụ mới'); assert.equal(L.classify("toggleMenu('menu-x', this)", 'Menu'), null);
ok('mục lạ tự rơi vào "Xử lý hàng loạt", nút mở menu con bị bỏ qua');

assert.equal(L.viewMode(1920, false), 'full'); assert.equal(L.viewMode(1280, false), 'full'); assert.equal(L.viewMode(1279, false), 'rail');
assert.equal(L.viewMode(768, false), 'rail'); assert.equal(L.viewMode(767, false), 'drawer'); assert.equal(L.viewMode(390, true), 'drawer'); assert.equal(L.viewMode(1920, true), 'rail');
ok('ngưỡng hiển thị: ≥1280 đầy đủ, 768–1279 biểu tượng, <768 ngăn kéo (zoom 200% ở 1920px ≈ 960 CSS px → biểu tượng)');

const items = L.CATALOG.map((c) => ({ ...c }));
const top = (q) => (L.search(items, q)[0] || {}).id;
assert.equal(top('docscan'), 'docscan'); assert.equal(top('nén'), 'compress'); assert.equal(top('nen'), 'compress'); assert.equal(top('word'), 'word'); assert.equal(top('in hang loat'), 'mailmerge');
assert.equal(top('mail'), 'mailmerge'); assert.equal(top('chu ky'), 'sign'); assert.equal(top('ocr'), 'ocr'); assert.equal(L.search(items, 'zzzzqq').length, 0);
assert.equal(L.search(items, '').length, items.length);
ok('tìm công cụ không phân biệt dấu (nén/nen, "in hàng loạt", "mail", "chữ ký")');

assert.deepEqual(L.pushRecent(['a', 'b', 'c'], 'b', 3), ['b', 'a', 'c']); assert.deepEqual(L.pushRecent(['a', 'b', 'c'], 'd', 3), ['d', 'a', 'b']);
assert.deepEqual(L.toggleFav(['a'], 'b'), ['a', 'b']); assert.deepEqual(L.toggleFav(['a', 'b'], 'a'), ['b']);
ok('gần đây (tối đa N, không trùng) và yêu thích bật/tắt');

// ---------- 2) DOM giả ----------
class El {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.parentNode = null; this._cls = new Set(); this.attrs = {}; this.listeners = {}; this.style = {}; this._html = ''; this.value = ''; this.hidden = false; this.clicks = 0; }
  get className() { return [...this._cls].join(' '); } set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get classList() { const s = this._cls; return { add: (...c) => c.forEach((x) => s.add(x)), remove: (...c) => c.forEach((x) => s.delete(x)), contains: (c) => s.has(c), toggle: (c, f) => { const on = f === undefined ? !s.has(c) : !!f; on ? s.add(c) : s.delete(c); return on; } }; }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'class') this.className = v; } getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; } removeAttribute(k) { delete this.attrs[k]; }
  get id() { return this.attrs.id || ''; } set id(v) { this.attrs.id = v; }
  get innerHTML() { return this._html; } set innerHTML(v) { this._html = v; if (v === '') this.children.forEach((c) => (c.parentNode = null)), (this.children = []); }
  get textContent() { return this._text != null ? this._text : this._html.replace(/<[^>]+>/g, ''); } set textContent(v) { this._text = v; }
  get firstChild() { return this.children[0] || null; }
  appendChild(c) { if (c.parentNode) c.parentNode.children.splice(c.parentNode.children.indexOf(c), 1); c.parentNode = this; this.children.push(c); return c; }
  insertBefore(c, ref) { if (c.parentNode) c.parentNode.children.splice(c.parentNode.children.indexOf(c), 1); c.parentNode = this; const i = ref ? this.children.indexOf(ref) : -1; i < 0 ? this.children.push(c) : this.children.splice(i, 0, c); return c; }
  contains(x) { for (let e = x; e; e = e.parentNode) if (e === this) return true; return false; }
  closest(sel) { for (let e = this; e && e.tagName; e = e.parentNode) if (matches(e, sel.split(',')[0].trim().split(/\s+/).pop())) return e; return null; }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  click() { this.clicks++; if (this.onclick) this.onclick({ target: this, stopPropagation() {} }); if (this.attrs.onclick) global.__clicked.push(this.attrs.onclick); }
  focus() {} scrollIntoView() {}
  all() { const out = []; (function w(e) { e.children.forEach((c) => { out.push(c); w(c); }); })(this); return out; }
  querySelectorAll(sel) { return query(this, sel); } querySelector(sel) { return query(this, sel)[0] || null; }
}
function parsePart(p) { const r = { tag: null, cls: [], attrs: [] }; const re = /^([a-z0-9-]+)|\.([\w-]+)|\[([\w-]+)(?:([*^$]?=)"?([^\]"]*)"?)?\]|:not\(([^)]*)\)/gi; let m; while ((m = re.exec(p))) { if (m[1]) r.tag = m[1].toUpperCase(); else if (m[2]) r.cls.push(m[2]); else if (m[3]) r.attrs.push([m[3], m[5]]); else if (m[6]) (r.not = r.not || []).push(m[6]); } return r; }
function matches(e, part) { const p = parsePart(part); if (p.tag && e.tagName !== p.tag) return false; if (!p.cls.every((c) => e._cls.has(c))) return false; if (!p.attrs.every(([k, v]) => (v === undefined ? k in e.attrs : e.attrs[k] === v))) return false; if (p.not && p.not.some((nn) => matches(e, nn))) return false; return true; }
function query(rootEl, sel) {
  const chains = sel.split(',').map((s) => s.trim().split(/\s+/));
  return rootEl.all().filter((e) => chains.some((ch) => { if (!matches(e, ch[ch.length - 1])) return false; let a = e.parentNode, i = ch.length - 2; while (i >= 0) { while (a && a.tagName && !matches(a, ch[i])) a = a.parentNode; if (!a || !a.tagName) return false; a = a.parentNode; i--; } return true; }));
}
function makeEnv(width) {
  global.__clicked = [];
  const body = new El('body'), doc = { body, readyState: 'complete', listeners: {} };
  doc.createElement = (t) => new El(t); doc.addEventListener = (t, f) => { (doc.listeners[t] = doc.listeners[t] || []).push(f); };
  doc.querySelectorAll = (s) => query(body, s); doc.querySelector = (s) => query(body, s)[0] || null; doc.getElementById = (id) => body.all().find((e) => e.attrs.id === id) || null;
  const navTabs = new El('div'); navTabs.className = 'nav-tabs'; body.appendChild(navTabs);
  const menus = {};
  for (const b of btns) {
    const e = new El('button'); e.className = b.cls; e.setAttribute('onclick', b.onclick); e._text = b.text.trim();
    if (b.cls.includes('tab-btn')) navTabs.appendChild(e);
    else { const m = /switchTab|toolsSelect/.test(b.onclick) && b.cls.includes('menu-item') ? 'm' : 'm'; (menus[m] = menus[m] || (() => { const d = new El('div'); d.className = 'nav-menu'; body.appendChild(d); return d; })()).appendChild(e); }
  }
  ['theme-toggle', 'clear-session-btn', 'nav-login-btn'].forEach((id) => { const e = new El('button'); e.id = id; e.className = id === 'nav-login-btn' ? 'nav-login-btn' : 'theme-toggle'; navTabs.appendChild(e); });
  const store = {};
  const win = { innerWidth: width, listeners: {}, addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }, localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } },
    requestAnimationFrame: (f) => { f(); return 1; }, cancelAnimationFrame() {}, console };
  const ctx = { window: win, document: doc, localStorage: win.localStorage, MutationObserver: class { observe() {} }, requestAnimationFrame: win.requestAnimationFrame, cancelAnimationFrame() {}, setTimeout: (f) => { f(); return 0; }, clearTimeout() {}, console, JSON, Object, Array, String, Math, Set };
  ctx.globalThis = ctx; vm.createContext(ctx); win.document = doc; Object.assign(win, { HNavLogic: undefined });
  vm.runInContext(SRC, ctx);
  return { ctx, win, doc, body, navTabs, store };
}
const fire = (doc, type, ev) => (doc.listeners[type] || []).forEach((f) => f(ev));

{ // desktop rộng
  const E = makeEnv(1920), nav = E.doc.getElementById('hnav');
  assert.ok(nav, 'có #hnav'); assert.ok(E.body.classList.contains('hn-on') && E.body.classList.contains('hn-mode-full'));
  const tools = nav.querySelectorAll('.hn-tool'); assert.ok(tools.length >= 24, 'số mục: ' + tools.length);
  assert.ok(nav.querySelectorAll('.hn-grouphead').length >= 6, 'đủ 5 nhóm và cài đặt');
  const settings = nav.querySelector('.hn-setbox'); for (const id of ['clear-session-btn', 'nav-login-btn']) assert.ok(settings.contains(E.doc.getElementById(id)), id + ' được chuyển vào Cài đặt');
  assert.ok(E.doc.querySelector('.hn-topbar').contains(E.doc.getElementById('theme-toggle'))); ok('desktop: Sáng/Tối nằm thanh trên; xóa dữ liệu và đăng nhập trong Cài đặt');

  // Inline toolbar: accent-free search, Enter dispatch, empty result, Escape, click dispatch.
  const quick=E.doc.querySelector('.hn-quickfind-input'), results=E.doc.getElementById('hn-quickfind-results');
  assert.ok(quick && results && results.hidden);
  const type=q=>{quick.value=q;quick.listeners.input.forEach(f=>f());};
  const keyQuick=key=>quick.listeners.keydown.forEach(f=>f({key,preventDefault(){},stopPropagation(){}}));
  global.__clicked.length=0;type('nen');assert.equal(results.hidden,false);assert.match(results.querySelector('.hn-quickfind-option').textContent,/Nén PDF/);
  keyQuick('Enter');assert.ok(global.__clicked.some(c=>c.includes("toolsSelect('compress')")));assert.equal(results.hidden,true);assert.equal(quick.value,'');
  type('zzxy-no-match-987');assert.ok(results.querySelector('.hn-quickfind-empty'));keyQuick('Enter');assert.equal(results.hidden,false);keyQuick('Escape');assert.equal(results.hidden,true);
  type('nen');global.__clicked.length=0;results.querySelector('.hn-quickfind-option').onclick();assert.ok(global.__clicked.some(c=>c.includes("toolsSelect('compress')")));assert.equal(results.hidden,true);
  ok('ô tìm kiếm trên topbar: tìm không dấu, Enter, click, không kết quả, Esc');

  const comp = tools.find((t) => t.attrs['data-id'] === 'compress'); comp.onclick();
  assert.ok(global.__clicked.some((c) => c.includes("toolsSelect('compress')")), 'bấm mục = bấm đúng nút cũ'); ok('bấm một mục menu mới chạy đúng nút cũ (switchTab/toolsSelect)');
  const mm = tools.find((t) => t.attrs['data-id'] === 'mailmerge'); global.__clicked.length = 0; mm.onclick(); assert.ok(global.__clicked.some((c) => c.includes('mailmerge/index.html'))); ok('In hàng loạt (Mail Merge) có trong menu và mở đúng trang');
  assert.equal(JSON.parse(E.store['pdftool-nav-recent'])[0], 'mailmerge'); ok('lưu "sử dụng gần đây"');

  fire(E.doc, 'keydown', { key: 'k', ctrlKey: true, preventDefault() {} });
  const home = E.doc.getElementById('hn-home'); assert.equal(home.hidden, false); assert.ok(E.body.classList.contains('hn-home-open'));
  assert.ok(home.querySelectorAll('.hn-card').length >= 24); ok('Ctrl+K mở thư viện công cụ với đủ thẻ');
  const input = home.querySelector('input'); input.value = 'nen'; (input.listeners.input || []).forEach((f) => f());
  const cards = home.querySelectorAll('.hn-card'); assert.ok(cards.length >= 1 && cards.length < 8 && /Nén PDF/.test(cards[0].innerHTML)); ok('gõ "nen" ra Nén PDF đầu tiên');
  global.__clicked.length = 0; (input.listeners.keydown || []).forEach((f) => f({ key: 'Enter', preventDefault() {} }));
  assert.ok(global.__clicked.some((c) => c.includes("toolsSelect('compress')")) && home.hidden === true); ok('Enter chạy công cụ đang chọn và đóng thư viện');
  fire(E.doc, 'keydown', { key: 'k', ctrlKey: true, preventDefault() {} }); fire(E.doc, 'keydown', { key: 'Escape' }); assert.equal(home.hidden, true); ok('Esc đóng thư viện');

  const fbtn = nav.querySelector('.hn-focusbtn'); fbtn.onclick(); assert.ok(E.body.classList.contains('hn-focus')); E.doc.querySelector('.hn-focus-exit').onclick(); assert.ok(!E.body.classList.contains('hn-focus')); ok('chế độ tập trung bật/tắt, khôi phục bố cục');
  nav.querySelector('.hn-collapse').onclick(); assert.ok(E.body.classList.contains('hn-mode-rail')); assert.equal(E.store['pdftool-nav-collapsed'], 'true'); ok('thu gọn menu và nhớ trạng thái');
}
{ // laptop / zoom
  const E = makeEnv(1000); assert.ok(E.body.classList.contains('hn-mode-rail'));
  const nav = E.doc.getElementById('hnav'); const g = nav.querySelectorAll('.hn-grouphead').find((h) => /Chỉnh sửa & trình bày/.test(h.innerHTML));
  g.onclick(); assert.ok(nav.classList.contains('peek')); ok('1000 px (laptop/zoom): chỉ biểu tượng; bấm nhóm thì mở rộng tạm thời');
  const ocr = nav.querySelectorAll('.hn-grouphead').find((h) => /OCR/.test(h.innerHTML)); nav.classList.remove('peek');
}
{ // điện thoại
  const E = makeEnv(390); assert.ok(E.body.classList.contains('hn-mode-drawer'));
  const nav = E.doc.getElementById('hnav'); assert.ok(!nav.classList.contains('drawer-open'));
  E.doc.querySelector('.hn-topbar').children[0].onclick(); assert.ok(nav.classList.contains('drawer-open'));
  const t = nav.querySelectorAll('.hn-tool')[0]; t.onclick(); assert.ok(!nav.classList.contains('drawer-open')); ok('390 px: ngăn kéo mở bằng ☰ và tự đóng sau khi chọn công cụ');
}

// ---------- 3) cấu hình phát hành ----------
assert.ok(HTML.indexOf('legacy/navigation.js') > HTML.indexOf('legacy/08-a11y.js')); assert.ok(HTML.includes('src/styles/navigation.css'));
assert.ok(fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8').includes("'./legacy/navigation.js'"));
assert.ok(fs.readFileSync(path.join(root, 'source-manifest.json'), 'utf8').includes('public/legacy/navigation.js'));
const css = fs.readFileSync(path.join(root, 'src/styles/navigation.css'), 'utf8');
for (const k of ['body.hn-on .nav-tabs', 'hn-mode-rail', 'hn-mode-drawer', 'hn-focus', 'data-theme="dark"', 'prefers-reduced-motion']) assert.ok(css.includes(k), k);
ok('index.html, service worker, manifest và CSS đã khai báo file mới');
console.log(`\n${n} kiểm thử đạt`);
