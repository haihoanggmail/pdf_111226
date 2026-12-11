/* HACHIHI PDF Tool — Smart Navigation (v2.9.4)
 * Thay thanh tab ngang bằng thanh điều hướng bên trái theo NHÓM CÔNG VIỆC, có trang chủ dạng thư viện công cụ,
 * tìm nhanh (Ctrl+K), yêu thích / gần đây, chế độ tập trung và tự đổi kiểu theo bề rộng cửa sổ.
 *
 * Nguyên tắc an toàn: KHÔNG sửa engine. Thanh tab cũ vẫn nằm trong DOM (chỉ ẩn); mọi mục mới chỉ bấm (click) vào
 * đúng nút cũ tương ứng, nên switchTab / toolsSelect / addTab / a11y... hoạt động y như trước.
 * Mục nào chưa được khai báo trong CATALOG sẽ tự rơi vào nhóm "Tiện ích PDF" -> không bao giờ mất chức năng.
 */
(function (root) {
  'use strict';

  /* ===================== DỮ LIỆU ===================== */
  var GROUPS = [
    { id: 'edit', label: 'Chỉnh sửa PDF', icon: 'edit' },
    { id: 'convert', label: 'Chuyển đổi', icon: 'convert' },
    { id: 'ocr', label: 'OCR & Số hóa', icon: 'scan' },
    { id: 'batch', label: 'In hàng loạt', icon: 'printer' },
    { id: 'secure', label: 'Ký & Bảo mật', icon: 'shield' },
    { id: 'utils', label: 'Tiện ích PDF', icon: 'toolbox' },
    { id: 'auto', label: 'Tự động hóa', icon: 'zap' }
  ];

  // match = chuỗi có trong thuộc tính onclick của nút cũ. kw = từ khóa tìm kiếm (không dấu).
  var CATALOG = [
    { id: 'editor', match: "'tab-editor'", group: 'edit', label: 'Chỉnh sửa PDF', icon: 'edit', popular: 1, kw: 'sua chinh sua edit van ban hinh anh' },
    { id: 'main', match: "'tab-main'", group: 'edit', label: 'Xoay & sắp xếp trang', icon: 'rotate', kw: 'xoay sap xep trang xoa trang doi cho' },
    { id: 'merge', match: "'tab-merge'", group: 'edit', label: 'Gộp file PDF', icon: 'merge', popular: 1, kw: 'gop ghep merge nhieu file' },
    { id: 'split', match: "toolsSelect('split')", group: 'edit', label: 'Tách file', icon: 'split', kw: 'tach cat split chia' },
    { id: 'compare', match: "'tab-compare'", group: 'edit', label: 'So sánh hai PDF', icon: 'compare', kw: 'so sanh compare khac biet' },

    { id: 'word', match: "'tab-word'", group: 'convert', label: 'PDF sang Word', icon: 'word', popular: 1, kw: 'word docx chuyen doi' },
    { id: 'excel', match: "'tab-excel'", group: 'convert', label: 'PDF sang Excel', icon: 'sheet', popular: 1, kw: 'excel xlsx bang tinh chuyen doi' },
    { id: 'pdf2img', match: "toolsSelect('pdf2img')", group: 'convert', label: 'PDF sang ảnh', icon: 'image', kw: 'anh jpg png hinh chuyen doi' },
    { id: 'img2pdf', match: "toolsSelect('img2pdf')", group: 'convert', label: 'Ảnh sang PDF', icon: 'image', kw: 'anh jpg png hinh tao pdf' },

    { id: 'ocr', match: "toolsSelect('ocr')", group: 'ocr', label: 'OCR tài liệu scan', icon: 'scan', popular: 1, kw: 'ocr nhan dang chu scan tieng viet so hoa tim kiem' },

    { id: 'mailmerge', match: 'mailmerge/index.html', group: 'batch', label: 'In hàng loạt (Mail Merge)', icon: 'printer', popular: 1, kw: 'in hang loat mail merge tron thu excel mau word form' },

    { id: 'sign', match: "'tab-sign'", group: 'secure', label: 'Ký tên PDF', icon: 'pen', kw: 'ky ten chu ky ve tay' },
    { id: 'form', match: "'tab-form'", group: 'secure', label: 'Điền form PDF', icon: 'form', kw: 'dien form bieu mau acroform' },
    { id: 'redact', match: "'tab-redact'", group: 'secure', label: 'Che thông tin nhạy cảm', icon: 'redact', kw: 'che bao mat redact boi den cccd' },
    { id: 'protect', match: "toolsSelect('protect')", group: 'secure', label: 'Đặt / gỡ mật khẩu', icon: 'lock', kw: 'mat khau password khoa mo khoa' },

    { id: 'compress', match: "toolsSelect('compress')", group: 'utils', label: 'Nén PDF', icon: 'compress', popular: 1, kw: 'nen giam dung luong compress nho file' },
    { id: 'margin', match: "toolsSelect('margin')", group: 'utils', label: 'Canh lề trang', icon: 'margin', kw: 'canh le margin le trang' },
    { id: 'blank', match: "toolsSelect('blank')", group: 'utils', label: 'Loại bỏ trang trắng', icon: 'file', kw: 'trang trang xoa trang trong blank' },
    { id: 'watermark', match: "toolsSelect('watermark')", group: 'utils', label: 'Chèn watermark', icon: 'drop', kw: 'watermark dau mo chim ban quyen' },
    { id: 'pagenum', match: "toolsSelect('pagenum')", group: 'utils', label: 'Đánh số trang', icon: 'hash', kw: 'danh so trang page number' },
    { id: 'bookmark', match: "toolsSelect('bookmark')", group: 'utils', label: 'Tạo mục lục (bookmark)', icon: 'bookmark', kw: 'muc luc bookmark' },
    { id: 'meta', match: "toolsSelect('meta')", group: 'utils', label: 'Xóa / sửa metadata', icon: 'tag', kw: 'metadata sieu du lieu tac gia tieu de' },

    { id: 'pipeline', match: "toolsSelect('pipeline')", group: 'auto', label: 'Chuỗi liên hoàn (nhiều bước)', icon: 'zap', kw: 'tu dong hoa chuoi lien hoan pipeline nhieu buoc' },

    { id: 'about', match: "'tab-about'", group: 'help', label: 'Giới thiệu & hướng dẫn', icon: 'info', kw: 'gioi thieu huong dan tro giup' }
  ];

  /* ===================== LOGIC THUẦN (có test) ===================== */
  function fold(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase();
  }
  function stripLead(label) { return String(label || '').replace(/^[^\p{L}\p{N}]+/u, '').trim(); }

  // onclick của nút cũ -> mục danh mục (hoặc mục tạm trong nhóm "Tiện ích PDF" nếu chưa khai báo)
  function classify(onclick, label) {
    var oc = String(onclick || '');
    for (var i = 0; i < CATALOG.length; i++) if (oc.indexOf(CATALOG[i].match) !== -1) { var c = {}; for (var k in CATALOG[i]) c[k] = CATALOG[i][k]; return c; }
    if (!oc || oc.indexOf('toggleMenu') !== -1) return null;
    var h = 0; for (var j = 0; j < oc.length; j++) h = (h * 31 + oc.charCodeAt(j)) | 0;
    return { id: 'x' + Math.abs(h).toString(36), match: oc, group: 'utils', label: stripLead(label) || 'Công cụ', icon: 'file', kw: fold(label) };
  }

  // full >= 1280 · rail (chỉ biểu tượng) 768–1279 · drawer (ngăn kéo) < 768. "collapsed" là lựa chọn của người dùng ở màn rộng.
  function viewMode(width, collapsed) {
    if (width < 768) return 'drawer';
    if (width < 1280) return 'rail';
    return collapsed ? 'rail' : 'full';
  }

  // Tìm không phân biệt dấu; mọi từ khóa đều phải có mặt. Khớp đầu tên được ưu tiên.
  function search(items, query) {
    var toks = fold(query).split(/\s+/).filter(Boolean);
    if (!toks.length) return items.slice();
    var out = [];
    items.forEach(function (it, idx) {
      var name = fold(it.label), hay = name + ' ' + fold(it.kw || '') + ' ' + fold(groupLabel(it.group));
      var score = 0;
      for (var i = 0; i < toks.length; i++) {
        var p = hay.indexOf(toks[i]);
        if (p < 0) return;
        score += name.indexOf(toks[i]) === 0 ? 3 : name.indexOf(toks[i]) > 0 ? 2 : 1;
      }
      out.push({ it: it, score: score, idx: idx });
    });
    out.sort(function (a, b) { return b.score - a.score || a.idx - b.idx; });
    return out.map(function (o) { return o.it; });
  }
  function groupLabel(id) { for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i].id === id) return GROUPS[i].label; return id === 'help' ? 'Trợ giúp' : ''; }
  function pushRecent(list, id, max) { var a = (list || []).filter(function (x) { return x !== id; }); a.unshift(id); return a.slice(0, max || 6); }
  function toggleFav(list, id) { var a = (list || []).slice(), i = a.indexOf(id); if (i >= 0) a.splice(i, 1); else a.push(id); return a; }

  root.HNavLogic = { GROUPS: GROUPS, CATALOG: CATALOG, fold: fold, stripLead: stripLead, classify: classify, viewMode: viewMode, search: search, pushRecent: pushRecent, toggleFav: toggleFav, groupLabel: groupLabel };

  if (typeof document === 'undefined' || !document.body) return;

  /* ===================== GIAO DIỆN ===================== */
  var ICONS = {
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/>',
    rotate: '<path d="M21 12a9 9 0 11-3-6.7"/><path d="M21 3v6h-6"/>',
    merge: '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/><path d="M11 7h4a2 2 0 012 2v4"/>',
    compare: '<path d="M12 3v18"/><rect x="3" y="5" width="6" height="14" rx="1"/><rect x="15" y="5" width="6" height="14" rx="1"/>',
    split: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12"/>',
    convert: '<path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 014-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 01-4 4H3"/>',
    word: '<path d="M14 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
    sheet: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
    scan: '<path d="M3 7V5a2 2 0 012-2h2M17 3h2a2 2 0 012 2v2M21 17v2a2 2 0 01-2 2h-2M7 21H5a2 2 0 01-2-2v-2"/><path d="M7 12h10"/>',
    printer: '<path d="M6 9V3h12v6"/><rect x="6" y="14" width="12" height="7"/><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    pen: '<path d="M3 17c3-6 5-9 7-9s0 6 3 6 3-3 8-3"/><path d="M3 21h18"/>',
    form: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h4"/>',
    redact: '<path d="M3 3l18 18"/><path d="M10.6 6.1A10 10 0 0122 12a17 17 0 01-3.2 4M6.6 6.6A17 17 0 002 12s4 7 10 7a9.7 9.7 0 004.4-1"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>',
    tag: '<path d="M20 12l-8 8-9-9V3h8z"/><circle cx="7.5" cy="7.5" r="1"/>',
    compress: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
    margin: '<rect x="3" y="3" width="18" height="18" rx="1"/><rect x="7" y="7" width="10" height="10"/>',
    file: '<path d="M14 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9z"/><path d="M14 3v6h6"/>',
    drop: '<path d="M12 2.7s7 7 7 12a7 7 0 01-14 0c0-5 7-12 7-12z"/>',
    hash: '<path d="M4 9h16M4 15h16M10 3L8 21M16 3l-2 18"/>',
    bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
    zap: '<path d="M13 2L3 14h8l-1 8 10-12h-8z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
    settings: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    chev: '<path d="M6 9l6 6 6-6"/>',
    panel: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/>',
    focus: '<path d="M8 3H5a2 2 0 00-2 2v3M21 8V5a2 2 0 00-2-2h-3M3 16v3a2 2 0 002 2h3M16 21h3a2 2 0 002-2v-3"/>',
    menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    star: '<path d="M12 2l3 6.5 7 .9-5.2 4.8 1.4 7L12 17.8 5.8 21.2l1.4-7L2 9.4l7-.9z"/>',
    x: '<path d="M18 6L6 18M6 6l12 12"/>',
    toolbox: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M8 8V6a2 2 0 012-2h4a2 2 0 012 2v2M3 14h18"/>'
  };
  function svg(name, cls) {
    return '<svg class="hn-ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.file) + '</svg>';
  }
  function el(tag, cls, html, attrs) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* trình duyệt chặn lưu: bỏ qua */ } }
  };
  var K = { collapsed: 'pdftool-nav-collapsed', recent: 'pdftool-nav-recent', fav: 'pdftool-nav-fav', open: 'pdftool-nav-open' };

  var items = [], byId = {}, state = { mode: 'full', collapsed: !!store.get(K.collapsed, false), peek: false, drawer: false, focus: false, homeOpen: false, openGroups: store.get(K.open, {}) };
  var nav, scroll, home, homeInput, homeBody, topbar, topTitle, backdrop, focusExit, sel = -1;

  function collect() {
    var seen = {}, list = [];
    document.querySelectorAll('.nav-tabs .tab-btn, .nav-menu .menu-item').forEach(function (b) {
      if (b.classList.contains('has-menu')) return;
      var c = classify(b.getAttribute('onclick'), b.textContent);
      if (!c || seen[c.id]) return;
      seen[c.id] = 1; c.el = b; list.push(c);
    });
    var order = {}; CATALOG.forEach(function (c, i) { order[c.id] = i; });
    list.sort(function (a, b) { return (order[a.id] != null ? order[a.id] : 999) - (order[b.id] != null ? order[b.id] : 999); });
    items = list; byId = {}; list.forEach(function (i) { byId[i.id] = i; });
  }

  /* ---------- Khung chính ---------- */
  function build() {
    nav = el('nav', '', '', { id: 'hnav', 'aria-label': 'Chức năng chính' });
    var head = el('div', 'hn-head', '<div class="hn-logo" aria-hidden="true">H</div><div class="hn-brand"><b>HACHIHI PDF Tool</b><small>Document Toolkit</small></div>');
    var btnCollapse = el('button', 'hn-iconbtn hn-collapse', svg('panel'), { type: 'button', title: 'Thu gọn / mở rộng menu', 'aria-label': 'Thu gọn hoặc mở rộng menu' });
    btnCollapse.onclick = function () { if (state.mode === 'drawer') return closeDrawer(); if (state.mode === 'rail' && window.innerWidth < 1280) { state.peek = !state.peek; } else { state.collapsed = !state.collapsed; state.peek = false; store.set(K.collapsed, state.collapsed); } applyMode(); };
    head.appendChild(btnCollapse);
    nav.appendChild(head);

    var sbtn = el('button', 'hn-search', svg('search') + '<span class="hn-lbl">Tìm công cụ…</span><kbd class="hn-lbl">Ctrl K</kbd>', { type: 'button', title: 'Tìm công cụ (Ctrl + K)' });
    sbtn.onclick = function () { openHome(true); };
    nav.appendChild(sbtn);

    scroll = el('div', 'hn-scroll');
    nav.appendChild(scroll);

    var foot = el('div', 'hn-foot');
    var fbtn = el('button', 'hn-item hn-focusbtn', svg('focus') + '<span class="hn-lbl">Chế độ tập trung</span>', { type: 'button', title: 'Ẩn menu để mở rộng vùng làm việc' });
    fbtn.onclick = function () { setFocus(true); };
    foot.appendChild(fbtn);
    foot.appendChild(buildSettings());
    nav.appendChild(foot);
    document.body.appendChild(nav);

    backdrop = el('div', 'hn-backdrop'); backdrop.onclick = closeDrawer; document.body.appendChild(backdrop);

    topbar = el('div', 'hn-topbar');
    var mb = el('button', 'hn-iconbtn', svg('menu'), { type: 'button', 'aria-label': 'Mở menu' });
    mb.onclick = function () { state.drawer = true; applyMode(); };
    topTitle = el('div', 'hn-toptitle', 'HACHIHI PDF Tool');
    var ts = el('button', 'hn-iconbtn', svg('search'), { type: 'button', 'aria-label': 'Tìm công cụ' });
    ts.onclick = function () { openHome(true); };
    topbar.appendChild(mb); topbar.appendChild(topTitle); topbar.appendChild(ts);
    document.body.insertBefore(topbar, document.body.firstChild);

    focusExit = el('button', 'hn-focus-exit', svg('menu') + '<span>Hiện menu</span>', { type: 'button', title: 'Thoát chế độ tập trung' });
    focusExit.onclick = function () { setFocus(false); };
    document.body.appendChild(focusExit);

    buildHome();
  }

  // Cài đặt: GIỮ NGUYÊN các nút cũ (đổi giao diện sáng/tối, xóa dữ liệu, đăng nhập) bằng cách chuyển chúng vào đây
  function buildSettings() {
    var wrap = el('div', 'hn-group hn-settings' + (state.openGroups.settings ? ' open' : ''));
    var head = el('button', 'hn-item hn-grouphead', svg('settings') + '<span class="hn-lbl">Cài đặt</span>' + svg('chev', 'hn-chev'), { type: 'button', 'aria-expanded': state.openGroups.settings ? 'true' : 'false', title: 'Cài đặt' });
    var sub = el('div', 'hn-sub hn-setbox');
    ['theme-toggle', 'clear-session-btn', 'nav-login-btn'].forEach(function (id) { var e = document.getElementById(id); if (e) sub.appendChild(e); });
    head.onclick = function () { if (!ensureExpanded()) return; toggleGroup('settings', wrap, head); };
    wrap.appendChild(head); wrap.appendChild(sub);
    return wrap;
  }

  /* ---------- Danh sách nhóm ---------- */
  function renderList() {
    scroll.innerHTML = '';
    var homeBtn = el('button', 'hn-item hn-homebtn', svg('home') + '<span class="hn-lbl">Trang chủ</span>', { type: 'button', title: 'Trang chủ — thư viện công cụ' });
    homeBtn.onclick = function () { openHome(false); };
    scroll.appendChild(homeBtn);

    GROUPS.forEach(function (g) {
      var its = items.filter(function (i) { return i.group === g.id; });
      if (!its.length) return;
      var wrap = el('div', 'hn-group' + (state.openGroups[g.id] ? ' open' : ''), '', { 'data-group': g.id });
      var head = el('button', 'hn-item hn-grouphead', svg(g.icon) + '<span class="hn-lbl">' + g.label + '</span>' + svg('chev', 'hn-chev'), { type: 'button', 'aria-expanded': state.openGroups[g.id] ? 'true' : 'false', title: g.label });
      var sub = el('div', 'hn-sub');
      its.forEach(function (it) {
        var b = el('button', 'hn-item hn-tool', svg(it.icon) + '<span class="hn-lbl">' + it.label + '</span>', { type: 'button', 'data-id': it.id, title: it.label });
        b.onclick = function () { run(it); };
        sub.appendChild(b);
      });
      head.onclick = function () {
        if (its.length === 1 && state.mode !== 'full' && !state.peek) { run(its[0]); return; }   // chế độ biểu tượng: nhóm chỉ có 1 mục thì mở thẳng
        if (!ensureExpanded()) return;
        toggleGroup(g.id, wrap, head);
      };
      wrap.appendChild(head); wrap.appendChild(sub);
      scroll.appendChild(wrap);
    });

    var help = byId.about;
    if (help) {
      var hb = el('button', 'hn-item hn-tool hn-helpbtn', svg('info') + '<span class="hn-lbl">Trợ giúp</span>', { type: 'button', 'data-id': 'about', title: 'Giới thiệu & hướng dẫn' });
      hb.onclick = function () { run(help); };
      scroll.appendChild(hb);
    }
    syncActive();
  }

  // Ở chế độ chỉ-biểu-tượng, bấm một nhóm sẽ mở rộng thanh tạm thời để xem các mục bên trong
  function ensureExpanded() {
    if (state.mode === 'rail') { state.peek = true; applyMode(); }
    return true;
  }
  function toggleGroup(id, wrap, head) {
    var open = !wrap.classList.contains('open');
    wrap.classList.toggle('open', open); head.setAttribute('aria-expanded', open ? 'true' : 'false');
    state.openGroups[id] = open; store.set(K.open, state.openGroups);
  }

  function run(it) {
    if (!it || !it.el) return;
    store.set(K.recent, pushRecent(store.get(K.recent, []), it.id, 6));
    closeHome(); closeDrawer(); state.peek = false; applyMode();
    try { it.el.click(); } catch (e) { if (window.console) console.warn('Không mở được công cụ', it.id, e); }
    setTimeout(syncActive, 30);
  }

  function syncActive() {
    if (!nav) return;
    var activeId = null;
    items.forEach(function (it) { if (it.el.classList.contains('active')) activeId = it.id; });
    nav.querySelectorAll('.hn-tool').forEach(function (b) {
      var on = b.getAttribute('data-id') === activeId;
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    nav.querySelectorAll('.hn-group[data-group]').forEach(function (g) {
      var has = !!g.querySelector('.hn-tool.active');
      g.classList.toggle('has-active', has);
      if (has && !g.classList.contains('open') && state.mode === 'full') { g.classList.add('open'); var h = g.querySelector('.hn-grouphead'); if (h) h.setAttribute('aria-expanded', 'true'); }
    });
    var cur = activeId && byId[activeId];
    if (topTitle) topTitle.textContent = cur ? cur.label : 'HACHIHI PDF Tool';
  }

  /* ---------- Trang chủ / tìm kiếm ---------- */
  function buildHome() {
    home = el('section', 'hn-home', '', { id: 'hn-home', role: 'dialog', 'aria-label': 'Trang chủ — thư viện công cụ', hidden: '' });
    var inner = el('div', 'hn-home-in');
    inner.appendChild(el('div', 'hn-home-top', '<div><h2>Bạn muốn làm gì?</h2><p>Miễn phí · Xử lý tài liệu ngay trên thiết bị của bạn</p></div>'));
    var close = el('button', 'hn-iconbtn hn-home-close', svg('x'), { type: 'button', 'aria-label': 'Đóng' });
    close.onclick = closeHome; inner.firstChild.appendChild(close);
    var sw = el('div', 'hn-home-search', svg('search'));
    homeInput = el('input', '', null, { type: 'search', placeholder: 'Tìm công cụ PDF… (ví dụ: nén, word, in hàng loạt)', 'aria-label': 'Tìm công cụ', autocomplete: 'off' });
    homeInput.addEventListener('input', function () { sel = 0; renderHome(); });
    homeInput.addEventListener('keydown', function (e) {
      var cards = homeBody.querySelectorAll('.hn-card');
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); sel = Math.min(cards.length - 1, sel + 1); markSel(cards); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); sel = Math.max(0, sel - 1); markSel(cards); }
      else if (e.key === 'Enter') { e.preventDefault(); var c = cards[Math.max(0, sel)]; if (c) c.click(); }
    });
    sw.appendChild(homeInput); inner.appendChild(sw);
    homeBody = el('div', 'hn-home-body'); inner.appendChild(homeBody);
    home.appendChild(inner);
    document.body.appendChild(home);
  }
  function markSel(cards) {
    cards.forEach(function (c, i) { c.classList.toggle('sel', i === sel); });
    if (cards[sel]) cards[sel].scrollIntoView({ block: 'nearest' });
  }
  function card(it) {
    var favs = store.get(K.fav, []), isFav = favs.indexOf(it.id) >= 0;
    var c = el('div', 'hn-card', '', { role: 'button', tabindex: '0', title: it.label });
    c.innerHTML = '<span class="hn-card-ic">' + svg(it.icon) + '</span><span class="hn-card-tx"><b>' + it.label + '</b><small>' + (groupLabel(it.group) || '') + '</small></span>';
    var st = el('button', 'hn-star' + (isFav ? ' on' : ''), svg('star'), { type: 'button', 'aria-label': isFav ? 'Bỏ ghim' : 'Ghim công cụ', 'aria-pressed': isFav ? 'true' : 'false', title: isFav ? 'Bỏ ghim' : 'Ghim làm công cụ yêu thích' });
    st.onclick = function (e) { e.stopPropagation(); store.set(K.fav, toggleFav(store.get(K.fav, []), it.id)); renderHome(); };
    c.appendChild(st);
    c.onclick = function () { run(it); };
    c.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); run(it); } };
    return c;
  }
  function section(title, list) {
    if (!list.length) return null;
    var s = el('div', 'hn-sec'); s.appendChild(el('h3', '', title));
    var g = el('div', 'hn-grid'); list.forEach(function (it) { g.appendChild(card(it)); }); s.appendChild(g); return s;
  }
  function renderHome() {
    homeBody.innerHTML = '';
    var q = homeInput.value.trim(), usable = items.filter(function (i) { return i.group !== 'help' || true; });
    if (q) {
      var res = search(usable, q);
      if (!res.length) homeBody.appendChild(el('p', 'hn-empty', 'Không tìm thấy công cụ phù hợp. Thử từ khác như “nén”, “word”, “ký”.'));
      else homeBody.appendChild(section('Kết quả (' + res.length + ')', res));
    } else {
      var favs = store.get(K.fav, []).map(function (id) { return byId[id]; }).filter(Boolean);
      var rec = store.get(K.recent, []).map(function (id) { return byId[id]; }).filter(Boolean);
      var pop = usable.filter(function (i) { return i.popular; });
      [section('Công cụ yêu thích', favs), section('Công cụ phổ biến', pop), section('Sử dụng gần đây', rec)].forEach(function (s) { if (s) homeBody.appendChild(s); });
      GROUPS.forEach(function (g) { var s = section(g.label, usable.filter(function (i) { return i.group === g.id; })); if (s) homeBody.appendChild(s); });
    }
    var cards = homeBody.querySelectorAll('.hn-card');
    if (q && cards.length) { sel = Math.min(Math.max(sel, 0), cards.length - 1); markSel(cards); } else sel = -1;
  }
  function openHome(focusSearch) {
    state.homeOpen = true; state.drawer = false; state.peek = false; applyMode();
    homeInput.value = ''; sel = -1; renderHome();
    home.hidden = false; document.body.classList.add('hn-home-open');
    if (focusSearch) setTimeout(function () { homeInput.focus(); }, 0);
  }
  function closeHome() { if (!home) return; state.homeOpen = false; home.hidden = true; document.body.classList.remove('hn-home-open'); }

  /* ---------- Chế độ hiển thị ---------- */
  function applyMode() {
    var mode = viewMode(window.innerWidth, state.collapsed);
    state.mode = mode;
    var b = document.body;
    b.classList.add('hn-on');
    b.classList.toggle('hn-mode-full', mode === 'full');
    b.classList.toggle('hn-mode-rail', mode === 'rail');
    b.classList.toggle('hn-mode-drawer', mode === 'drawer');
    if (mode !== 'rail') state.peek = false;
    if (mode !== 'drawer') state.drawer = false;
    nav.classList.toggle('peek', state.peek);
    nav.classList.toggle('drawer-open', state.drawer);
    backdrop.classList.toggle('on', state.drawer || state.peek);
    b.classList.toggle('hn-focus', state.focus);
    var collapseBtn = nav.querySelector('.hn-collapse');
    if (collapseBtn) collapseBtn.setAttribute('aria-label', mode === 'drawer' ? 'Đóng menu' : (mode === 'full' ? 'Thu gọn menu' : 'Mở rộng menu'));
  }
  function closeDrawer() { state.drawer = false; state.peek = false; applyMode(); }
  function setFocus(on) { state.focus = !!on; state.peek = false; state.drawer = false; applyMode(); }

  /* ---------- Khởi động ---------- */
  function init() {
    if (document.getElementById('hnav')) return;
    collect();
    build();
    renderList();
    applyMode();

    var raf = 0;
    window.addEventListener('resize', function () { cancelAnimationFrame(raf); raf = requestAnimationFrame(applyMode); });
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); state.homeOpen ? closeHome() : openHome(true); return; }
      if (e.key === 'Escape') {
        if (state.homeOpen) { closeHome(); return; }
        if (state.drawer || state.peek) { closeDrawer(); return; }
        if (state.focus) { setFocus(false); }
      }
    });
    document.addEventListener('click', function (e) {
      if (state.peek && nav && !nav.contains(e.target)) { state.peek = false; applyMode(); }
    });

    // Theo dõi nút cũ: tab được thêm động (addTab) hoặc đổi trạng thái 'active'
    var navTabs = document.querySelector('.nav-tabs'), t = 0;
    var rebuild = function () { clearTimeout(t); t = setTimeout(function () { collect(); renderList(); }, 60); };
    if (navTabs) new MutationObserver(rebuild).observe(navTabs, { childList: true });
    var act = new MutationObserver(function () { syncActive(); });
    document.querySelectorAll('.nav-tabs .tab-btn, .nav-menu .menu-item').forEach(function (b) { act.observe(b, { attributes: true, attributeFilter: ['class'] }); });
    if (navTabs) new MutationObserver(function () {
      document.querySelectorAll('.nav-tabs .tab-btn').forEach(function (b) { if (!b.__hnObs) { b.__hnObs = 1; act.observe(b, { attributes: true, attributeFilter: ['class'] }); } });
    }).observe(navTabs, { childList: true });
  }

  root.HNav = { openHome: function () { openHome(true); }, setFocus: setFocus, refresh: function () { collect(); renderList(); syncActive(); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : globalThis);
