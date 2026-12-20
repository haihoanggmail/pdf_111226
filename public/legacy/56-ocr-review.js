// ===================== Màn hình rà soát kết quả OCR =====================
// Hiện trang gốc (trái) cạnh các đoạn chữ vừa nhận dạng (phải). Đoạn có từ độ tin cậy thấp được tô vàng; bấm vào đoạn để xem vị trí
// trên trang, sửa chữ ngay tại chỗ, xóa đoạn rác (con dấu, nhiễu), rồi xác nhận để tiếp tục dựng Word/Excel.
// Dùng bởi PDFOcrRebuild.rebuild(o.review = PDFOcrReview.open). Không thư viện, không gửi dữ liệu đi đâu.
//   PDFOcrReview.open({ name, pages:[{ index, pxW, pxH, thumb, segs }] }, opt?) -> Promise<{ action:'ok'|'skip'|'cancel', edited, deleted }>
//   Khi 'ok': chữ đã sửa/xóa được ghi thẳng vào segs; 'skip'/'cancel' giữ nguyên dữ liệu OCR gốc.
// Mô hình dữ liệu (buildModel, applyModel, ...) là hàm thuần, nằm trong PDFOcrReview._t để kiểm thử.
(function (global) {
    'use strict';

    // ---------- Mô hình dữ liệu (thuần) ----------
    function buildModel(data) {
        const pages = ((data && data.pages) || []).map(pg => ({
            ref: pg,
            index: pg.index,
            pxW: pg.pxW || 1,
            pxH: pg.pxH || 1,
            thumb: pg.thumb || '',
            items: (pg.segs || []).map(sg => ({
                seg: sg,
                orig: sg.text,
                text: sg.text,
                deleted: false,
                low: sg.low || [],
                conf: sg.conf == null ? null : sg.conf,
                numFix: sg.numFix || null,
                sumWarn: sg.sumWarn || null,                      // dòng tổng không khớp tổng các số phía trên (chỉ cảnh báo)                       // gợi ý đã sửa số bị lẫn chữ (O→0, l→1...), KHÔNG tự áp dụng
                shaky: !!((sg.low && sg.low.length) || sg.numFix || sg.sumWarn)
            }))
        }));
        return { name: (data && data.name) || '', pages: pages, cur: 0, onlyShaky: false };
    }
    const isEmpty = it => !String(it.text || '').trim();
    const isEdited = it => !it.deleted && !isEmpty(it) && it.text !== it.orig;
    const isRemoved = it => it.deleted || isEmpty(it);          // xóa trắng chữ cũng coi như xóa đoạn

    function visibleItems(pm, onlyShaky) {
        return pm.items.filter(it => !onlyShaky || it.shaky || isEdited(it) || it.deleted);
    }
    function summary(model) {
        const r = { total: 0, shaky: 0, edited: 0, deleted: 0, numSuspect: 0, sumWarn: 0 };
        model.pages.forEach(pm => pm.items.forEach(it => {
            r.total++;
            if (isRemoved(it)) r.deleted++;
            else { if (it.shaky && it.text === it.orig) r.shaky++; if (isEdited(it)) r.edited++; if (it.numFix && it.text !== it.numFix) r.numSuspect++; if (it.sumWarn && it.text === it.orig) r.sumWarn++; }
        }));
        return r;
    }
    // Áp dụng mọi gợi ý sửa số cho các đoạn chưa bị xóa/chưa sửa tay. Trả về số đoạn đã áp dụng.
    function applyNumFixes(model) {
        let n = 0;
        model.pages.forEach(pm => pm.items.forEach(it => { if (it.numFix && !it.deleted && it.text === it.orig && it.text !== it.numFix) { it.text = it.numFix; n++; } }));
        return n;
    }
    // Ghi kết quả vào dữ liệu OCR: đoạn bị xóa bị loại, đoạn đã sửa nhận chữ mới (đánh dấu edited)
    function applyModel(model) {
        let edited = 0, deleted = 0;
        model.pages.forEach(pm => {
            const keep = [];
            pm.items.forEach(it => {
                if (isRemoved(it)) { deleted++; return; }
                if (isEdited(it)) { it.seg.text = it.text.trim(); it.seg.edited = true; edited++; }
                keep.push(it.seg);
            });
            pm.ref.segs = keep;
        });
        return { edited: edited, deleted: deleted };
    }
    // Dữ liệu xuất JSON (dùng cho bộ chấm điểm chất lượng: scripts/eval-ocr.mjs)
    function exportJson(model) {
        return {
            file: model.name,
            pages: model.pages.map(pm => ({
                page: pm.index + 1, width: pm.pxW, height: pm.pxH,
                segments: pm.items.filter(it => !isRemoved(it)).map(it => ({ text: it.text.trim(), x0: it.seg.x0, y0: it.seg.y0, x1: it.seg.x1, y1: it.seg.y1, conf: it.conf }))
            }))
        };
    }
    // Chuyển vị trí sang % của ảnh xem trước
    function boxStyle(pm, it) {
        const s = it.seg, pct = v => Math.max(0, Math.min(100, v)) + '%';
        return { left: pct(s.x0 / pm.pxW * 100), top: pct(s.y0 / pm.pxH * 100), width: pct((s.x1 - s.x0) / pm.pxW * 100), height: pct((s.y1 - s.y0) / pm.pxH * 100) };
    }

    // ---------- Giao diện ----------
    const CSS = `
.ocr-rv{position:fixed;inset:0;z-index:100000;background:rgba(15,23,42,.72);display:flex;align-items:center;justify-content:center;font:14px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.ocr-rv-panel{background:#fff;color:#0f172a;width:min(1280px,96vw);height:min(860px,94vh);border-radius:10px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.4)}
.ocr-rv-top,.ocr-rv-bot{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;padding:10px 14px;background:#f1f5f9;border-bottom:1px solid #e2e8f0}
.ocr-rv-bot{border-bottom:0;border-top:1px solid #e2e8f0;justify-content:flex-end}
.ocr-rv-title{font-weight:700;margin-right:auto;max-width:40%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ocr-rv-body{flex:1;display:flex;min-height:0}
.ocr-rv-imgwrap{flex:1.2;overflow:auto;background:#475569;padding:10px}
.ocr-rv-img{position:relative;display:block;width:100%;background:#fff;line-height:0}
.ocr-rv-img img{width:100%;display:block}
.ocr-rv-ph{padding:40px 10px;text-align:center;color:#64748b;line-height:1.4}
.ocr-rv-box{position:absolute;box-sizing:border-box;border:1px solid rgba(37,99,235,.35);cursor:pointer}
.ocr-rv-box.shaky{border:2px solid #f59e0b;background:rgba(250,204,21,.25)}
.ocr-rv-box.sel{border:2px solid #2563eb;background:rgba(37,99,235,.22)}
.ocr-rv-list{flex:1;overflow:auto;padding:8px;border-left:1px solid #e2e8f0}
.ocr-rv-item{padding:6px 8px;border:1px solid #e2e8f0;border-radius:6px;margin-bottom:6px}
.ocr-rv-item.shaky{border-color:#f59e0b;background:#fffbeb}
.ocr-rv-item.sel{outline:2px solid #2563eb}
.ocr-rv-item.del{opacity:.55;background:#f1f5f9}
.ocr-rv-item.del input{text-decoration:line-through}
.ocr-rv-item input[type=text]{width:100%;box-sizing:border-box;padding:5px 7px;border:1px solid #cbd5e1;border-radius:4px;font:inherit}
.ocr-rv-meta{display:flex;gap:8px;align-items:center;margin-top:3px;font-size:12px;color:#64748b}
.ocr-rv-meta .low{color:#b45309}
.ocr-rv-btn{border:1px solid #cbd5e1;background:#fff;border-radius:6px;padding:6px 12px;cursor:pointer;font:inherit}
.ocr-rv-btn.primary{background:#2563eb;border-color:#2563eb;color:#fff;font-weight:600}
.ocr-rv-btn.danger{color:#b91c1c;border-color:#fecaca}
.ocr-rv-btn.sm{padding:2px 8px;font-size:12px}
.ocr-rv-count{font-size:13px;color:#334155}
.ocr-rv-empty{padding:24px;text-align:center;color:#64748b}
@media (max-width:820px){.ocr-rv-body{flex-direction:column}.ocr-rv-list{border-left:0;border-top:1px solid #e2e8f0}}`;

    function injectStyle(doc) {
        if (doc.getElementById && doc.getElementById('ocr-rv-style')) return;
        const st = doc.createElement('style');
        st.id = 'ocr-rv-style';
        st.textContent = CSS;
        (doc.head || doc.body).appendChild(st);
    }
    // Tạo phần tử nhanh: attrs { class, style:{}, on:{click:fn}, ...thuộc tính khác }
    function h(doc, tag, attrs, children) {
        const el = doc.createElement(tag);
        Object.keys(attrs || {}).forEach(k => {
            const v = attrs[k];
            if (v == null || v === false) return;
            if (k === 'class') el.className = v;
            else if (k === 'style') Object.keys(v).forEach(p => { el.style[p] = v[p]; });
            else if (k === 'on') Object.keys(v).forEach(ev => el.addEventListener(ev, v[ev]));
            else if (k === 'value') el.value = v;
            else if (k === 'checked') el.checked = !!v;
            else el.setAttribute(k, v === true ? '' : String(v));
        });
        (children || []).forEach(c => { if (c == null) return; el.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c); });
        return el;
    }

    // Định dạng số kiểu Việt cho gợi ý tổng: 1250000 -> 1.250.000
    const fmt = v => { const s = String(Math.round(v * 100) / 100), p = s.split('.'); return p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (p[1] ? ',' + p[1] : ''); };

    function open(data, opt) {
        opt = opt || {};
        const doc = opt.document || global.document;
        injectStyle(doc);
        const model = buildModel(data);
        if (!model.pages.length) return Promise.resolve({ action: 'skip', edited: 0, deleted: 0 });
        // mở đầu ở trang đầu tiên có đoạn nghi ngờ (nếu có)
        const firstShaky = model.pages.findIndex(pm => pm.items.some(it => it.shaky));
        model.cur = firstShaky >= 0 ? firstShaky : 0;
        model.onlyShaky = firstShaky >= 0;
        let selected = null;

        return new Promise(resolve => {
            const root = h(doc, 'div', { class: 'ocr-rv', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Rà soát kết quả OCR' });
            const panel = h(doc, 'div', { class: 'ocr-rv-panel' });
            const top = h(doc, 'div', { class: 'ocr-rv-top' });
            const body = h(doc, 'div', { class: 'ocr-rv-body' });
            const imgWrap = h(doc, 'div', { class: 'ocr-rv-imgwrap' });
            const list = h(doc, 'div', { class: 'ocr-rv-list' });
            const bot = h(doc, 'div', { class: 'ocr-rv-bot' });
            const counter = h(doc, 'span', { class: 'ocr-rv-count', 'aria-live': 'polite' });
            body.appendChild(imgWrap); body.appendChild(list);
            panel.appendChild(top); panel.appendChild(body); panel.appendChild(bot);
            root.appendChild(panel);

            const page = () => model.pages[model.cur];
            const finish = action => {
                let res = { edited: 0, deleted: 0 };
                if (action === 'ok') res = applyModel(model);
                root.remove();
                doc.removeEventListener && doc.removeEventListener('keydown', onKey);
                resolve({ action: action, edited: res.edited, deleted: res.deleted });
            };
            const updateCounter = () => {
                const s = summary(model);
                counter.textContent = 'Nghi ngờ: ' + s.shaky + ' · Đã sửa: ' + s.edited + ' · Đã xóa: ' + s.deleted + (s.numSuspect ? ' · Số nghi ngờ: ' + s.numSuspect : '') + (s.sumWarn ? ' · Tổng không khớp: ' + s.sumWarn : '');
            };
            const select = it => {
                selected = it;
                const pm = page();
                imgWrap.querySelectorAll('.ocr-rv-box').forEach(b => { b.classList.toggle('sel', b.__item === it); });
                list.querySelectorAll('.ocr-rv-item').forEach(r => { r.classList.toggle('sel', r.__item === it); });
            };
            const go = d => { const n = model.cur + d; if (n >= 0 && n < model.pages.length) { model.cur = n; selected = null; render(); } };

            function nextShaky(){
                const pending=it=>it.shaky&&!isRemoved(it)&&it.text===it.orig;
                const ordered=[];model.pages.forEach((pm,pi)=>pm.items.forEach(it=>{if(pending(it))ordered.push({pi,it});}));
                if(!ordered.length)return;
                const current=ordered.findIndex(x=>x.it===selected);
                const target=ordered[current>=0?(current+1)%ordered.length:Math.max(0,ordered.findIndex(x=>x.pi>=model.cur))];
                model.cur=target.pi;model.onlyShaky=true;selected=target.it;render();
                const row=Array.from(list.querySelectorAll('.ocr-rv-item')).find(r=>r.__item===selected);if(row){row.scrollIntoView?.({block:'nearest'});row.querySelector('input')?.focus();}
            }
            function renderTop() {
                top.textContent = '';
                const pm = page();
                top.appendChild(h(doc, 'span', { class: 'ocr-rv-title', title: model.name }, ['Rà soát OCR' + (model.name ? ' — ' + model.name : '')]));
                top.appendChild(h(doc, 'button', { class: 'ocr-rv-btn', type: 'button', 'aria-label': 'Trang trước', disabled: model.cur === 0, on: { click: () => go(-1) } }, ['‹']));
                top.appendChild(h(doc, 'span', {}, ['Trang ' + (pm.index + 1) + ' (' + (model.cur + 1) + '/' + model.pages.length + ')']));
                top.appendChild(h(doc, 'button', { class: 'ocr-rv-btn', type: 'button', 'aria-label': 'Trang sau', disabled: model.cur === model.pages.length - 1, on: { click: () => go(1) } }, ['›']));
                const cb = h(doc, 'input', { type: 'checkbox', checked: model.onlyShaky, on: { change: e => { model.onlyShaky = !!e.target.checked; renderList(); renderImage(); } } });
                top.appendChild(h(doc, 'label', { style: { cursor: 'pointer' } }, [cb, ' Chỉ hiện đoạn nghi ngờ']));
                top.appendChild(counter);
                top.appendChild(h(doc,'button',{class:'ocr-rv-btn sm',type:'button',on:{click:nextShaky}},['Đến đoạn nghi ngờ tiếp theo']));
                if (summary(model).numSuspect) top.appendChild(h(doc, 'button', { class: 'ocr-rv-btn sm', type: 'button', title: 'Sửa các số bị lẫn chữ O/l/S... (ví dụ 1.25O.000 → 1.250.000) cho mọi đoạn nghi ngờ', on: { click: () => { applyNumFixes(model); renderList(); renderImage(); updateCounter(); } } }, ['Áp dụng mọi gợi ý số']));
                updateCounter();
            }
            function renderImage() {
                imgWrap.textContent = '';
                const pm = page();
                const box = h(doc, 'div', { class: 'ocr-rv-img' });
                if (pm.thumb) box.appendChild(h(doc, 'img', { src: pm.thumb, alt: 'Trang ' + (pm.index + 1) }));
                else box.appendChild(h(doc, 'div', { class: 'ocr-rv-ph', style: { aspectRatio: pm.pxW + ' / ' + pm.pxH } }, ['(Không có ảnh xem trước — các khung cho biết vị trí đoạn chữ)']));
                visibleItems(pm, model.onlyShaky).forEach(it => {
                    if (isRemoved(it)) return;
                    const b = h(doc, 'div', { class: 'ocr-rv-box' + (it.shaky ? ' shaky' : ''), style: boxStyle(pm, it), title: it.text });
                    b.__item = it;
                    b.addEventListener('click', () => { select(it); const row = Array.from(list.querySelectorAll('.ocr-rv-item')).find(r => r.__item === it); if (row) { row.scrollIntoView && row.scrollIntoView({ block: 'nearest' }); const inp = row.querySelector('input'); if (inp) inp.focus(); } });
                    box.appendChild(b);
                });
                imgWrap.appendChild(box);
            }
            function renderList() {
                list.textContent = '';
                const pm = page();
                const items = visibleItems(pm, model.onlyShaky);
                if (!items.length) list.appendChild(h(doc, 'div', { class: 'ocr-rv-empty' }, [model.onlyShaky ? 'Trang này không có đoạn nào nghi ngờ. Bỏ chọn "Chỉ hiện đoạn nghi ngờ" để xem tất cả.' : 'Trang này không có chữ nào được nhận dạng.']));
                items.forEach(it => {
                    const row = h(doc, 'div', { class: 'ocr-rv-item' + (it.shaky ? ' shaky' : '') + (it.deleted ? ' del' : '') });
                    row.__item = it;
                    const inp = h(doc, 'input', { type: 'text', value: it.text, 'aria-label': 'Chữ nhận dạng', disabled: it.deleted, on: {
                        input: e => { it.text = e.target.value; updateCounter(); },
                        focus: () => select(it)
                    } });
                    const meta = h(doc, 'div', { class: 'ocr-rv-meta' }, [
                        it.conf == null ? '' : 'Độ tin cậy ~' + it.conf + '%',
                        it.low.length ? h(doc, 'span', { class: 'low' }, ['Nghi ngờ: ' + it.low.slice(0, 6).join(', ')]) : null,
                        (it.sumWarn && !it.deleted) ? h(doc, 'span', { class: 'low', title: 'Tổng các ' + it.sumWarn.count + ' số phía trên khác số đọc được' }, ['Tổng tính được: ' + fmt(it.sumWarn.expected)]) : null,
                        (it.numFix && it.text !== it.numFix && !it.deleted) ? h(doc, 'button', { class: 'ocr-rv-btn sm', type: 'button', title: 'Gợi ý: ' + it.numFix, on: { click: () => { it.text = it.numFix; renderList(); renderImage(); updateCounter(); } } }, ['Gợi ý số: ' + it.numFix]) : null,
                        h(doc, 'button', { class: 'ocr-rv-btn sm' + (it.deleted ? '' : ' danger'), type: 'button', on: { click: () => { it.deleted = !it.deleted; renderList(); renderImage(); updateCounter(); } } }, [it.deleted ? 'Hoàn tác' : 'Xóa đoạn'])
                    ]);
                    row.appendChild(inp); row.appendChild(meta);
                    row.addEventListener('click', () => select(it));
                    list.appendChild(row);
                });
            }
            function render() { renderTop(); renderImage(); renderList(); select(selected); }

            // nút dưới
            bot.appendChild(h(doc, 'button', { class: 'ocr-rv-btn danger', type: 'button', on: { click: () => finish('cancel') } }, ['Hủy chuyển đổi']));
            bot.appendChild(h(doc, 'button', { class: 'ocr-rv-btn', type: 'button', on: { click: () => finish('skip') } }, ['Bỏ qua rà soát']));
            bot.appendChild(h(doc, 'button', { class: 'ocr-rv-btn', type: 'button', on: { click: () => {
                if (typeof Blob === 'undefined' || !global.URL || !global.URL.createObjectURL) return;
                const a = doc.createElement('a');
                a.href = global.URL.createObjectURL(new Blob([JSON.stringify(exportJson(model), null, 2)], { type: 'application/json' }));
                a.download = (model.name || 'ocr') + '.ocr.json';
                a.click();
                setTimeout(() => global.URL.revokeObjectURL(a.href), 4000);
            } } }, ['Xuất JSON']));
            const okBtn = h(doc, 'button', { class: 'ocr-rv-btn primary', type: 'button', on: { click: () => finish('ok') } }, ['Xác nhận & tiếp tục']);
            bot.appendChild(okBtn);

            // Phím tắt: Ctrl+Enter xác nhận; Alt+←/→ đổi trang. (Esc cố ý KHÔNG đóng, tránh mất công sửa do bấm nhầm)
            function onKey(e) {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault && e.preventDefault(); finish('ok'); }
                else if (e.altKey && e.key === 'ArrowRight') { e.preventDefault && e.preventDefault(); go(1); }
                else if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault && e.preventDefault(); go(-1); }
            }
            doc.addEventListener('keydown', onKey);

            render();
            doc.body.appendChild(root);
            const first = list.querySelector('input');
            if (first && first.focus) first.focus(); else okBtn.focus && okBtn.focus();
        });
    }

    global.PDFOcrReview = {
        open: open,
        _t: { buildModel, visibleItems, summary, applyModel, applyNumFixes, exportJson, boxStyle, isEdited, isRemoved }
    };
})(typeof window !== 'undefined' ? window : globalThis);
