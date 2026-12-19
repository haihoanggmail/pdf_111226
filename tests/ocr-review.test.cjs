// Màn hình rà soát OCR (56-ocr-review.js): mô hình dữ liệu + giao diện chạy trên một DOM giả tối thiểu (không có jsdom ở môi trường này).
const { LEG, baseCtx, load, ok, done } = require('./helpers.cjs');

// ---------- DOM giả tối thiểu ----------
class Node_ { constructor() { this.children = []; this.parent = null; } }
class Text_ extends Node_ { constructor(t) { super(); this.nodeType = 3; this.data = String(t); } get textContent() { return this.data; } }
class El extends Node_ {
    constructor(tag) { super(); this.nodeType = 1; this.tagName = tag.toUpperCase(); this.attrs = {}; this.style = {}; this.listeners = {}; this._cls = new Set(); this.value = ''; this.checked = false; this.id = ''; this.focused = false; }
    get className() { return [...this._cls].join(' '); } set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
    get classList() { const s = this._cls; return { add: c => s.add(c), remove: c => s.delete(c), contains: c => s.has(c), toggle: (c, f) => { const on = f === undefined ? !s.has(c) : !!f; on ? s.add(c) : s.delete(c); return on; } }; }
    setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'id') this.id = String(v); } getAttribute(k) { return this.attrs[k]; }
    get disabled() { return 'disabled' in this.attrs; }
    appendChild(c) { if (c.parent) c.parent.removeChild(c); c.parent = this; this.children.push(c); return c; }
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parent = null; }
    remove() { if (this.parent) this.parent.removeChild(this); }
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
    removeEventListener(t, f) { this.listeners[t] = (this.listeners[t] || []).filter(x => x !== f); }
    dispatch(t, ev) { (this.listeners[t] || []).slice().forEach(f => f(Object.assign({ target: this, preventDefault() { } }, ev))); }
    click() { if (!this.disabled) this.dispatch('click'); }
    focus() { this.focused = true; this.dispatch('focus'); } scrollIntoView() { }
    get textContent() { return this.children.map(c => c.textContent).join(''); }
    set textContent(v) { this.children.forEach(c => { c.parent = null; }); this.children = []; if (v !== '') this.appendChild(new Text_(v)); }
    all(pred, out = []) { this.children.forEach(c => { if (c.nodeType === 1) { if (pred(c)) out.push(c); c.all(pred, out); } }); return out; }
    querySelectorAll(sel) { const m = sel.startsWith('.') ? e => e._cls.has(sel.slice(1)) : e => e.tagName === sel.toUpperCase(); return this.all(m); }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
function makeDoc() {
    const d = { body: new El('body'), head: new El('head'), listeners: {},
        createElement: t => new El(t), createTextNode: t => new Text_(t),
        getElementById: id => d.head.all(e => e.id === id)[0] || d.body.all(e => e.id === id)[0] || null,
        addEventListener(t, f) { (d.listeners[t] = d.listeners[t] || []).push(f); },
        removeEventListener(t, f) { d.listeners[t] = (d.listeners[t] || []).filter(x => x !== f); },
        key(ev) { (d.listeners.keydown || []).slice().forEach(f => f(Object.assign({ preventDefault() { } }, ev))); } };
    return d;
}
const ctx = baseCtx(); load(ctx, LEG + '56-ocr-review.js');
const R = ctx.PDFOcrReview, T = R._t;

const mkSeg = (text, x0, y0, low, conf) => ({ text, x0, y0, x1: x0 + 200, y1: y0 + 30, low: low || [], conf: conf == null ? 90 : conf, base: y0 + 26 });
const mkData = () => ({ name: 'hoa-don.pdf', pages: [
    { index: 0, pxW: 1000, pxH: 1400, thumb: 'data:image/jpeg;base64,AAAA', segs: [mkSeg('Tổng cộng', 100, 100), mkSeg('1.2S0.000', 400, 100, ['1.2S0.000'], 41), mkSeg('Con dau', 600, 900, ['Con'], 30)] },
    { index: 1, pxW: 1000, pxH: 1400, thumb: '', segs: [mkSeg('Trang hai', 50, 50)] }
] });

(async () => {
    // ---------- 1) mô hình thuần ----------
    {
        const m = T.buildModel(mkData());
        ok(m.pages.length === 2 && m.pages[0].items.length === 3 && m.name === 'hoa-don.pdf', 'dựng mô hình: 2 trang, 3 đoạn ở trang 1');
        ok(m.pages[0].items.filter(i => i.shaky).length === 2 && !m.pages[1].items[0].shaky, 'đoạn có từ nghi ngờ được đánh dấu shaky');
        let s = T.summary(m);
        ok(s.total === 4 && s.shaky === 2 && s.edited === 0 && s.deleted === 0, 'tóm tắt ban đầu: 4 đoạn, 2 nghi ngờ');
        m.pages[0].items[1].text = '1.250.000';
        s = T.summary(m);
        ok(s.edited === 1 && s.shaky === 1, 'sửa đoạn nghi ngờ: tính là đã sửa, không còn tính nghi ngờ');
        m.pages[0].items[2].deleted = true; m.pages[1].items[0].text = '   ';
        s = T.summary(m);
        ok(s.deleted === 2, 'xóa đoạn hoặc xóa trắng chữ đều tính là xóa (' + s.deleted + ')');
        ok(T.visibleItems(m.pages[0], true).length === 2 && T.visibleItems(m.pages[0], false).length === 3, 'bộ lọc "chỉ nghi ngờ" giữ cả đoạn đã sửa/đã xóa để người dùng còn hoàn tác');
        const data = mkData(), m2 = T.buildModel(data);
        m2.pages[0].items[0].text = 'Tổng cộng:'; m2.pages[0].items[2].deleted = true;
        const r = T.applyModel(m2);
        ok(r.edited === 1 && r.deleted === 1 && data.pages[0].segs.length === 2 && data.pages[0].segs[0].text === 'Tổng cộng:' && data.pages[0].segs[0].edited === true, 'applyModel ghi chữ đã sửa, loại đoạn đã xóa, đánh dấu edited');
        const j = T.exportJson(m2);
        ok(j.file === 'hoa-don.pdf' && j.pages[0].segments.length === 2 && j.pages[0].page === 1 && j.pages[1].page === 2, 'xuất JSON: không gồm đoạn đã xóa, số trang đánh từ 1');
        const bs = T.boxStyle(m2.pages[0], m2.pages[0].items[0]);
        ok(bs.left === '10%' && bs.top === '7.142857142857142%' && bs.width === '20%', 'khung đoạn chữ quy ra % của ảnh xem trước');
        ok(T.buildModel(null).pages.length === 0 && T.buildModel({ pages: [{ index: 0, segs: null }] }).pages[0].items.length === 0, 'dữ liệu rỗng/lạ không ném lỗi');
    }

    // ---------- 2) giao diện: xác nhận sau khi sửa ----------
    {
        const doc = makeDoc(), data = mkData();
        const p = R.open(data, { document: doc });
        const root = doc.body.children[0];
        ok(root && root.getAttribute('role') === 'dialog' && root.getAttribute('aria-modal') === 'true', 'hộp thoại có role="dialog", aria-modal');
        ok(!!doc.getElementById('ocr-rv-style'), 'chèn CSS đúng một lần');
        const inputs = () => root.querySelectorAll('input').filter(i => i.attrs.type === 'text');
        ok(inputs().length === 2, 'mở ở trang đầu có đoạn nghi ngờ, chỉ liệt kê đoạn nghi ngờ (2 ô nhập)');
        ok(inputs()[0].focused, 'tự đặt con trỏ vào đoạn nghi ngờ đầu tiên');
        ok(root.querySelectorAll('.ocr-rv-box').length === 2 && root.querySelectorAll('img').length === 1, 'có ảnh xem trước và 2 khung vị trí');
        inputs()[0].value = '1.250.000'; inputs()[0].dispatch('input');
        ok(/Đã sửa: 1/.test(root.textContent) && /Nghi ngờ: 1/.test(root.textContent), 'bộ đếm cập nhật ngay khi gõ');
        const boxes = root.querySelectorAll('.ocr-rv-box'); boxes[1].click();
        ok(root.querySelectorAll('.ocr-rv-item').filter(r => r._cls.has('sel')).length === 1 && boxes[1]._cls.has('sel'), 'bấm khung trên ảnh: chọn đoạn tương ứng ở danh sách');
        const delBtn = root.querySelectorAll('button').find(b => b.textContent === 'Xóa đoạn' && b.parent.parent.querySelector('input') === inputs()[1]);
        delBtn.click();
        ok(/Đã xóa: 1/.test(root.textContent) && root.querySelectorAll('.ocr-rv-box').length === 1, 'xóa đoạn: bộ đếm tăng, khung của đoạn đó biến khỏi ảnh (còn 1)');
        root.querySelectorAll('button').find(b => b.textContent === 'Hoàn tác').click();
        ok(/Đã xóa: 0/.test(root.textContent), 'Hoàn tác khôi phục đoạn');
        root.querySelectorAll('button').find(b => b.textContent === 'Xóa đoạn').click();    // xóa lại đoạn đầu (đã sửa)? -> đoạn đầu tiên trong danh sách
        root.querySelectorAll('button').find(b => b.textContent === 'Hoàn tác').click();
        root.querySelectorAll('button').find(b => /Xác nhận/.test(b.textContent)).click();
        const res = await p;
        ok(res.action === 'ok' && res.edited === 1 && res.deleted === 0, 'xác nhận: trả về action=ok, 1 đoạn đã sửa (' + JSON.stringify(res) + ')');
        ok(data.pages[0].segs[1].text === '1.250.000' && data.pages[0].segs.length === 3, 'chữ đã sửa được ghi vào dữ liệu OCR');
        ok(doc.body.children.length === 0 && (doc.listeners.keydown || []).length === 0, 'đóng hộp thoại: gỡ phần tử và gỡ bộ nghe phím');
    }
    // ---------- 3) bỏ qua / hủy: không đụng dữ liệu ----------
    {
        for (const [label, action] of [['Bỏ qua rà soát', 'skip'], ['Hủy chuyển đổi', 'cancel']]) {
            const doc = makeDoc(), data = mkData(), p = R.open(data, { document: doc }), root = doc.body.children[0];
            root.querySelectorAll('input').filter(i => i.attrs.type === 'text')[0].value = 'ĐÃ SỬA'; root.querySelectorAll('input').filter(i => i.attrs.type === 'text')[0].dispatch('input');
            root.querySelectorAll('button').find(b => b.textContent === 'Xóa đoạn').click();
            root.querySelectorAll('button').find(b => b.textContent === label).click();
            const res = await p;
            ok(res.action === action && res.edited === 0 && data.pages[0].segs.length === 3 && data.pages[0].segs[1].text === '1.2S0.000', '"' + label + '": action=' + action + ', dữ liệu OCR giữ nguyên');
        }
    }
    // ---------- 4) chuyển trang, bộ lọc, phím tắt ----------
    {
        const doc = makeDoc(), data = mkData(), p = R.open(data, { document: doc }), root = doc.body.children[0];
        const btn = t => root.querySelectorAll('button').find(b => b.attrs['aria-label'] === t);
        ok(btn('Trang trước').disabled && !btn('Trang sau').disabled, 'trang đầu: nút "Trang trước" bị khóa');
        btn('Trang sau').click();
        ok(/Trang 2 \(2\/2\)/.test(root.textContent) && btn('Trang sau').disabled, 'sang trang 2; trang cuối: khóa "Trang sau"');
        ok(root.querySelectorAll('.ocr-rv-empty').length === 1 && /không có đoạn nào nghi ngờ/.test(root.textContent), 'trang không có đoạn nghi ngờ: báo rõ và hướng dẫn bỏ lọc');
        ok(root.querySelectorAll('img').length === 0 && /Không có ảnh xem trước/.test(root.textContent), 'không có ảnh xem trước: hiện khung giữ chỗ');
        root.querySelectorAll('input').find(i => i.attrs.type === 'checkbox').checked = false;
        root.querySelectorAll('input').find(i => i.attrs.type === 'checkbox').dispatch('change');
        ok(root.querySelectorAll('input').filter(i => i.attrs.type === 'text').length === 1, 'bỏ lọc: hiện tất cả đoạn của trang');
        doc.key({ key: 'ArrowLeft', altKey: true });
        ok(/Trang 1 \(1\/2\)/.test(root.textContent), 'Alt+← về trang trước');
        doc.key({ key: 'Escape' });
        ok(doc.body.children.length === 1, 'Esc KHÔNG đóng hộp thoại (tránh mất công sửa do bấm nhầm)');
        doc.key({ key: 'Enter', ctrlKey: true });
        const res = await p;
        ok(res.action === 'ok', 'Ctrl+Enter xác nhận');
    }
    // ---------- 5) trường hợp biên ----------
    {
        const doc = makeDoc();
        const r = await R.open({ name: 'x', pages: [] }, { document: doc });
        ok(r.action === 'skip' && doc.body.children.length === 0, 'không có trang nào: trả về skip ngay, không mở hộp thoại');
        const doc2 = makeDoc(), d2 = { name: '', pages: [{ index: 3, pxW: 500, pxH: 700, thumb: '', segs: [mkSeg('Chắc chắn', 10, 10)] }] };
        const p2 = R.open(d2, { document: doc2 }), root2 = doc2.body.children[0];
        ok(/Trang 4 \(1\/1\)/.test(root2.textContent), 'số trang hiển thị theo trang gốc (4), thứ tự trong danh sách (1/1)');
        ok(root2.querySelectorAll('input').filter(i => i.attrs.type === 'text').length === 1, 'không có đoạn nghi ngờ nào: mở ở chế độ hiện tất cả');
        root2.querySelectorAll('button').find(b => /Xác nhận/.test(b.textContent)).click();
        ok((await p2).edited === 0, 'xác nhận không sửa gì: edited=0');
        const doc3 = makeDoc(), p3 = R.open(mkData(), { document: doc3 }), root3 = doc3.body.children[0];
        const t0 = root3.querySelectorAll('input').filter(i => i.attrs.type === 'text')[0]; t0.value = '<img src=x onerror=alert(1)>'; t0.dispatch('input');
        root3.querySelectorAll('button').find(b => /Xác nhận/.test(b.textContent)).click();
        const d3 = (await p3);
        ok(d3.action === 'ok' && root3.querySelectorAll('img').every(i => i.attrs.src.startsWith('data:image')), 'chữ có thẻ HTML được xử lý như văn bản thường (không chèn phần tử)');
    }
    // ---------- 6) nối dây ----------
    {
        const fs = require('fs'), html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
        ok(html.indexOf('legacy/56-ocr-review.js') > html.indexOf('legacy/55-ocr-rebuild.js'), 'index.html nạp 56-ocr-review.js sau 55-ocr-rebuild.js');
        ok(fs.readFileSync(__dirname + '/../public/sw.js', 'utf8').includes('./legacy/56-ocr-review.js'), 'service worker lưu sẵn module rà soát');
    }
    done();
})().catch(e => { console.error(e); ok(false, 'ngoại lệ: ' + (e && e.stack || e)); done(); });
