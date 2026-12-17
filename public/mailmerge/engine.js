import { cellToText } from './formatter.js';
import { fillForm, validateForm } from './pdf-form-engine.js';
/* Local-only document generation. Uses vendored libraries from PDF Tool. */
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const XML = 'http://www.w3.org/XML/1998/namespace';
const list = (n, t) => Array.from(n.getElementsByTagNameNS(W, t));
const direct = (n, t) => Array.from(n?.children || []).filter((e) => e.namespaceURI === W && e.localName === t);
const attr = (n, t) => n?.getAttributeNS(W, t) || '';
const first = (n, t) => direct(n, t)[0];
const token = /\{\{\s*([^{}]+?)\s*\}\}/g;
export const normalize = (s) => String(s).normalize('NFC').trim().toLocaleLowerCase('vi');
export function fill(s, row) {
  return String(s).replace(token, (_, k) => String(Object.hasOwn(row, k.trim()) ? (row[k.trim()] ?? '') : ''));
}
export function safeName(s) {
  let n =
    String(s)
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
      .slice(0, 140)
      .replace(/[. ]+$/g, '') || 'TaiLieu';
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(n) ? '_' + n : n;
}
export function csvRows(text, forced) {
  let rows = [],
    row = [],
    v = '',
    q = false;
  text = text.replace(/^\uFEFF/, '');
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') i++;
      else quoted = !quoted;
    } else if (!quoted) {
      if (c === '\r' || c === '\n') break;
      if (Object.hasOwn(counts, c)) counts[c]++;
    }
  }
  const sep = forced || Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (q && text[i + 1] === '"') {
        v += '"';
        i++;
      } else if (q || !v) q = !q;
      else v += c;
    } else if (!q && c === sep) {
      row.push(v);
      v = '';
    } else if (!q && (c === '\n' || c === '\r')) {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(v);
      rows.push(row);
      row = [];
      v = '';
    } else v += c;
  }
  if (q) throw Error('CSV có dấu ngoặc kép chưa đóng');
  if (v || row.length) {
    row.push(v);
    rows.push(row);
  }
  return rows;
}
const MAX_ROWS = 100001,
  MAX_COLS = 512,
  MAX_CELLS = 2000000;
function checkSize(rows, cols) {
  if (rows > MAX_ROWS || cols > MAX_COLS || rows * cols > MAX_CELLS)
    throw Error('Dữ liệu quá lớn (tối đa 100.000 dòng dữ liệu, 512 cột, 2 triệu ô)');
}
export async function readData(file) {
  if (file.size > 50 * 1024 * 1024) throw Error('File dữ liệu quá lớn (tối đa 50 MiB)');
  if (/\.(csv|tsv)$/i.test(file.name)) {
    const rows = csvRows(await file.text(), /\.tsv$/i.test(file.name) ? '\t' : undefined);
    checkSize(
      rows.length,
      rows.reduce((max, r) => Math.max(max, r.length), 0)
    );
    return [{ name: /\.tsv$/i.test(file.name) ? 'TSV' : 'CSV', rows }];
  }
  if (!/\.xlsx$|\.xlsm$/i.test(file.name)) throw Error('Chỉ hỗ trợ XLSX, XLSM, CSV hoặc TSV. Lưu XLS cũ thành XLSX.');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  if (!wb.worksheets.length) throw Error('File Excel không có sheet');
  return wb.worksheets.map((s) => {
    checkSize(s.rowCount, s.columnCount);
    const rows = [];
    for (let i = 1; i <= s.rowCount; i++) {
      const row = [];
      for (let j = 1; j <= s.columnCount; j++) {
        const cell = s.getRow(i).getCell(j);
        row.push(cellToText(cell.value, cell.numFmt));
      }
      rows.push(row);
    }
    return { name: s.name, rows };
  });
}
export function records(sheet, header) {
  if (!Number.isInteger(header) || header < 1 || header > sheet.rows.length) throw Error('Dòng tiêu đề không hợp lệ');
  const raw = sheet.rows[header - 1];
  const width = sheet.rows.slice(header - 1).reduce(
    (max, r) =>
      Math.max(
        max,
        r.reduce((last, v, i) => (String(v ?? '').trim() ? i + 1 : last), 0)
      ),
    0
  );
  if (!width) throw Error('Không tìm thấy cột dữ liệu');
  checkSize(sheet.rows.length, width);
  const reserved = new Set(raw.map((v) => normalize(v)).filter(Boolean)),
    used = new Set(),
    renamed = [];
  const cols = Array.from({ length: width }, (_, i) => {
    const original = String(raw[i] ?? '').trim(),
      base = original || 'Cot' + (i + 1);
    let name = base,
      k = 2;
    while (used.has(normalize(name)) || ((!original || name !== original) && reserved.has(normalize(name))))
      name = base + '_' + k++;
    used.add(normalize(name));
    if (name !== original) renamed.push({ column: i + 1, name });
    return name;
  });
  return {
    cols,
    renamed,
    rows: sheet.rows
      .slice(header)
      .map((r, i) => ({ id: header + i + 1, values: Object.fromEntries(cols.map((c, j) => [c, String(r[j] ?? '')])) }))
      .filter((r) => Object.values(r.values).some((v) => v.trim())),
  };
}
function parse(xml) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error('XML không an toàn');
  const d = new DOMParser().parseFromString(xml, 'application/xml');
  if (d.querySelector('parsererror')) throw Error('DOCX XML không hợp lệ');
  return d;
}
function setText(n, v) {
  n.textContent = v;
  n.setAttributeNS(XML, 'xml:space', 'preserve');
}
function fieldName(s) {
  const m = String(s).match(/^\s*MERGEFIELD\s+(?:"([^"]+)"|([^\s\\]+))/i);
  return m && (m[1] || m[2]);
}
function mergeSimple(p, row, fields) {
  for (const f of list(p, 'fldSimple').filter((n) => {
    let a = n.parentNode;
    while (a && a !== p) {
      if (a.namespaceURI === W && a.localName === 'p') return false;
      a = a.parentNode;
    }
    return a === p;
  })) {
    const k = fieldName(attr(f, 'instr'));
    if (!k) continue;
    fields.add(k);
    if (!row) continue;
    const r = list(f, 'r')[0]?.cloneNode(true) || p.ownerDocument.createElementNS(W, 'w:r');
    for (const child of [...r.children]) if (child.localName !== 'rPr') child.remove();
    const t = p.ownerDocument.createElementNS(W, 'w:t');
    setText(t, row[k] ?? '');
    r.append(t);
    f.replaceWith(r);
  }
}
function mergeComplex(p, row, fields) {
  const runs = direct(p, 'r');
  for (let i = 0; i < runs.length; i++) {
    if (attr(first(runs[i], 'fldChar'), 'fldCharType') !== 'begin') continue;
    let instr = '',
      sep = -1,
      end = -1,
      nested = false;
    for (let j = i + 1; j < runs.length; j++) {
      const kind = attr(first(runs[j], 'fldChar'), 'fldCharType');
      if (kind === 'begin') {
        nested = true;
        break;
      }
      if (kind === 'separate') sep = j;
      if (kind === 'end') {
        end = j;
        break;
      }
      if (sep < 0)
        instr += list(runs[j], 'instrText')
          .map((n) => n.textContent)
          .join('');
    }
    if (nested || end < 0) continue;
    const k = fieldName(instr);
    if (!k) {
      i = end;
      continue;
    }
    fields.add(k);
    if (row) {
      const r = runs[sep >= 0 && sep + 1 < end ? sep + 1 : i].cloneNode(true);
      for (const child of [...r.children]) if (child.localName !== 'rPr') child.remove();
      const t = p.ownerDocument.createElementNS(W, 'w:t');
      setText(t, row[k] ?? '');
      r.append(t);
      runs[i].before(r);
      for (let j = i; j <= end; j++) runs[j].remove();
    }
    i = end;
  }
}
function mergeTokens(p, row, fields) {
  const nodes = list(p, 't').filter((n) => {
    for (let a = n.parentNode; a && a !== p; a = a.parentNode)
      if (a.namespaceURI === W && ['p', 'fldSimple'].includes(a.localName)) return false;
    return true;
  });
  const joined = nodes.map((n) => n.textContent).join('');
  const hits = [...joined.matchAll(token)];
  for (const hit of hits) fields.add(hit[1].trim());
  if (!row || !hits.length) return;
  const offsets = [];
  let pos = 0;
  for (const n of nodes) {
    offsets.push(pos);
    pos += n.textContent.length;
  }
  for (const hit of hits.reverse()) {
    let a = hit.index,
      b = a + hit[0].length;
    let start = nodes.findIndex((n, i) => offsets[i] + n.textContent.length > a);
    let end = nodes.findIndex((n, i) => offsets[i] + n.textContent.length >= b);
    if (start < 0 || end < 0) continue;
    const value = String(row[hit[1].trim()] ?? '');
    if (start === end) {
      let t = nodes[start].textContent;
      setText(nodes[start], t.slice(0, a - offsets[start]) + value + t.slice(b - offsets[start]));
    } else {
      setText(nodes[start], nodes[start].textContent.slice(0, a - offsets[start]) + value);
      for (let i = start + 1; i < end; i++) setText(nodes[i], '');
      setText(nodes[end], nodes[end].textContent.slice(b - offsets[end]));
    }
  }
}
function applyXML(xml, row, fields) {
  const d = parse(xml);
  for (const p of list(d, 'p')) {
    mergeTokens(p, row, fields);
    mergeSimple(p, row, fields);
    mergeComplex(p, row, fields);
  }
  // Word needs explicit breaks/tabs in runs, not raw newline/tab characters in w:t.
  if(row) for(const t of list(d,'t')){if(!/[\r\n\t]/.test(t.textContent)||t.parentNode?.localName!=='r')continue;const chunks=t.textContent.split(/(\r\n|\r|\n|\t)/);for(const part of chunks){if(!part)continue;const n=d.createElementNS(W,/^[\r\n]+$/.test(part)?'w:br':part==='\t'?'w:tab':'w:t');if(n.localName==='t')setText(n,part);t.parentNode.insertBefore(n,t);}t.parentNode.removeChild(t);}
  return new XMLSerializer().serializeToString(d);
}
export async function inspectWord(bytes) {
  const zip = await JSZip.loadAsync(bytes);
  if (!zip.file('word/document.xml')) throw Error('Không phải DOCX hợp lệ');
  const parts = Object.keys(zip.files).filter((n) =>
    /^word\/(document|header\d+|footer\d+|footnotes|endnotes)\.xml$/.test(n)
  );
  const fields = new Set();
  for (const name of parts) applyXML(await zip.file(name).async('string'), null, fields);
  return [...fields];
}
export async function mergeWord(bytes, row) {
  const zip = await JSZip.loadAsync(bytes);
  const fields = new Set();
  for (const n of Object.keys(zip.files).filter((n) =>
    /^word\/(document|header\d+|footer\d+|footnotes|endnotes)\.xml$/.test(n)
  ))
    zip.file(n, applyXML(await zip.file(n).async('string'), row, fields));
  if (zip.file('word/settings.xml')) {
    const d = parse(await zip.file('word/settings.xml').async('string'));
    for (const n of list(d, 'mailMerge')) n.parentNode.removeChild(n);
    zip.file('word/settings.xml', new XMLSerializer().serializeToString(d));
  }
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
export function fontBytes(key = 'roboto', style = 'regular') {
  const b = (key === 'roboto' ? window.EMBEDDED_ROBOTO : window.EMBEDDED_FONTS?.[key])?.[style];
  if (!b) throw Error('Thiếu font nhúng');
  return Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
}
async function getFont(doc, key = 'roboto', style = 'regular') {
  doc.registerFontkit(window.fontkit);
  return doc.embedFont(fontBytes(key, style), { subset: true });
}
export async function inspectPDF(bytes) {
  const doc = await PDFLib.PDFDocument.load(bytes);
  const form = doc.getForm();
  if (form.hasXFA()) throw Error('Không hỗ trợ PDF XFA');
  return {
    fields: form
      .getFields()
      .filter((f) =>
        [PDFLib.PDFTextField, PDFLib.PDFCheckBox, PDFLib.PDFDropdown, PDFLib.PDFRadioGroup, PDFLib.PDFOptionList].some(
          (t) => f instanceof t
        )
      )
      .map((f) => f.getName()),
    pages: doc
      .getPages()
      .map((p) => ({
        w: p.getWidth(),
        h: p.getHeight(),
        rotation: p.getRotation().angle,
        crop: p.getCropBox(),
        media: p.getMediaBox(),
      })),
  };
}
function wrapText(text, font, size, width) {
  const lines = [];
  for (const para of String(text).split(/\r?\n/)) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      let trial = line ? line + ' ' + word : word;
      if (font.widthOfTextAtSize(trial, size) <= width) {
        line = trial;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      for (const ch of Array.from(word)) {
        if (line && font.widthOfTextAtSize(line + ch, size) > width) {
          lines.push(line);
          line = '';
        }
        line += ch;
      }
    }
    lines.push(line);
  }
  return lines;
}
// A single layout function drives both preflight and final rendering.
export function layoutPosition(p,v,crop,f,rotation=0){
  if(rotation%360||![p.x,p.y,p.width,p.size].every(Number.isFinite)||p.x<0||p.y<0||p.width<=0||p.size<5||p.size>100)throw Error('Vị trí không hợp lệ: '+p.col);
  let size=p.size;const width=Math.min(p.width,crop.width-p.x);
  if(width<=0||p.y>=crop.height)throw Error('Trường nằm ngoài trang: '+p.col);
  const single=v.replace(/\r?\n/g,' ');
  if(p.fit==='shrink')while(size>5&&f.widthOfTextAtSize(single,size)>width)size=Math.max(5,size-0.5);
  const lines=p.fit==='wrap'?wrapText(v,f,size,width):[single];
  if(lines.some(l=>f.widthOfTextAtSize(l,size)>width+0.1)||p.y+lines.length*size*1.2>crop.height)throw Error('Dữ liệu tràn vùng: '+p.col);
  return {size,width,lines};
}
export async function checkPDFRows(bytes, rows, positions, mapping, options={}){
  const L=PDFLib,doc=await L.PDFDocument.load(bytes),form=doc.getForm(),pages=doc.getPages(),fonts=new Map();
  if(form.hasXFA())throw Error('Không hỗ trợ PDF XFA');
  const errors=[];let totalErrors=0,checked=0;
  // Reuse fonts and the parsed template, never build a PDF for each checked row.
  for(const row of rows){if(options.cancelled?.())break;try{for(const p of positions){const page=pages[p.page];if(!page)throw Error('Trang không hợp lệ');const key=p.font+(p.bold?'bold':'regular');if(!fonts.has(key))fonts.set(key,await getFont(doc,p.font,p.bold?'bold':'regular'));layoutPosition(p,String(row.values[p.col]??''),page.getCropBox(),fonts.get(key),page.getRotation().angle);}
    validateForm(form,row.values,mapping);
  }catch(e){totalErrors++;if(errors.length<50)errors.push({id:row.id,message:e.message});}checked++;if(checked%50===0){options.progress?.(checked,rows.length);await new Promise(r=>setTimeout(r,0));}}
  return {errors,totalErrors,checked};
}
export async function mergePDF(bytes, row, positions, formMap, options = {}) {
  const L = PDFLib;
  const doc = await L.PDFDocument.load(bytes);
  const form = doc.getForm();
  if (form.hasXFA()) throw Error('Không hỗ trợ PDF XFA');
  const fonts = new Map();
  async function font(k, style) {
    const key = k + style;
    if (!fonts.has(key)) fonts.set(key, await getFont(doc, k, style));
    return fonts.get(key);
  }
  await fillForm(form, row, formMap, () => font('roboto', 'regular'), options);
  for (const p of positions) {
    const page = doc.getPages()[p.page];
    if (!page) throw Error('Trang không hợp lệ');
    const crop=page.getCropBox();
    const f=await font(p.font,p.bold?'bold':'regular');
    const {size,width,lines}=layoutPosition(p,String(row[p.col]??''),crop,f,page.getRotation().angle);
    const hex = p.color || '#000000';
    const c = L.rgb(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));
    for (let i = 0; i < lines.length; i++) {
      const text = lines[i],
        tw = f.widthOfTextAtSize(text, size);
      const x = p.x + (p.align === 'right' ? width - tw : p.align === 'center' ? (width - tw) / 2 : 0);
      page.drawText(text, {
        x: crop.x + x,
        y: crop.y + crop.height - p.y - size - i * size * 1.2,
        size,
        font: f,
        color: c,
      });
    }
  }
  return doc.save({ updateFieldAppearances: false });
}
// Deliberately simplified conversion, not a Word layout engine. Preserves editable text, basic paragraphs/tables, page size and breaks.
export async function wordPDF(bytes) {
  const zip = await JSZip.loadAsync(bytes),
    d = parse(await zip.file('word/document.xml').async('string'));
  const body = list(d, 'body')[0],
    sect = list(body, 'sectPr').at(-1),
    pg = first(sect, 'pgSz'),
    m = first(sect, 'pgMar');
  const dim = (node, k, def) => {
    let v = Number(attr(node, k)) / 20;
    return v > 0 ? v : def;
  };
  const w = dim(pg, 'w', 595.28),
    h = dim(pg, 'h', 841.89),
    left = dim(m, 'left', 56),
    right = dim(m, 'right', 56),
    top = dim(m, 'top', 56),
    bottom = dim(m, 'bottom', 56);
  if (w - left - right < 80 || h - top - bottom < 80) throw Error('Khổ giấy/lề Word không hợp lệ');
  const doc = await PDFLib.PDFDocument.create();
  const normal = await getFont(doc, 'tinos'),
    bold = await getFont(doc, 'tinos', 'bold');
  let page, y;
  function newPage() {
    page = doc.addPage([w, h]);
    y = h - top;
  }
  newPage();
  const ensure = (hh) => {
    if (y - hh < bottom) newPage();
  };
  const textOf = (p) =>
    list(p, 't')
      .map((n) => n.textContent)
      .join('');
  function paragraph(p) {
    let txt = textOf(p);
    const props = first(p, 'pPr'),
      jc = attr(first(props, 'jc'), 'val'),
      run = list(p, 'r')[0],
      rp = first(run, 'rPr');
    const f = first(rp, 'b') && attr(first(rp, 'b'), 'val') !== '0' ? bold : normal;
    const size = Math.max(6, Math.min(48, Number(attr(first(rp, 'sz'), 'val')) / 2 || 12));
    if (first(props, 'pageBreakBefore') && y !== h - top) newPage();
    for (const l of wrapText(txt, f, size, w - left - right)) {
      ensure(size * 1.35);
      const tw = f.widthOfTextAtSize(l, size),
        x = jc === 'center' ? (w - tw) / 2 : jc === 'right' ? w - right - tw : left;
      page.drawText(l, { x, y: y - size, font: f, size });
      y -= size * 1.35;
    }
    y -= 5;
    if (list(p, 'br').some((n) => attr(n, 'type') === 'page')) newPage();
  }
  for (const el of body.children) {
    if (el.localName === 'p') paragraph(el);
    else if (el.localName === 'tbl') {
      for (const tr of direct(el, 'tr')) {
        const cells = direct(tr, 'tc');
        if (!cells.length) continue;
        const cw = (w - left - right) / cells.length,
          sz = 10;
        const lines = cells.map((tc) => wrapText(list(tc, 'p').map(textOf).join('\n'), normal, sz, cw - 8));
        let rh = Math.max(...lines.map((l) => l.length)) * 13 + 10;
        if (rh > h - top - bottom) throw Error('Hàng bảng quá cao cho bản PDF giản lược');
        ensure(rh);
        for (let i = 0; i < cells.length; i++) {
          const x = left + i * cw;
          page.drawRectangle({
            x,
            y: y - rh,
            width: cw,
            height: rh,
            borderWidth: 0.5,
            borderColor: PDFLib.rgb(0.5, 0.5, 0.5),
          });
          lines[i].forEach((l, j) => page.drawText(l, { x: x + 4, y: y - 12 - j * 13, size: sz, font: normal }));
        }
        y -= rh;
      }
      y -= 8;
    }
  }
  return doc.save();
}
export async function appendPDF(target, bytes, duplex) {
  const src = await PDFLib.PDFDocument.load(bytes);
  const pages = await target.copyPages(src, src.getPageIndices());
  const before=target.getPageCount();
  try {
    for (const p of pages) target.addPage(p);
    if (duplex && pages.length % 2) {
      const last = pages.at(-1);
      target.addPage([last.getWidth(), last.getHeight()]);
    }
  } catch(e) {
    while(target.getPageCount()>before)target.removePage(target.getPageCount()-1);
    throw e;
  }
}
export async function sampleFiles() {
  const wb = new ExcelJS.Workbook(),
    s = wb.addWorksheet('Danh sách');
  s.addRows([
    ['MaKH', 'HoTen', 'SanPham'],
    ['KH001', 'Nguyễn Văn An', 'NAS Synology'],
    ['KH002', 'Trần Minh Bình', 'Máy chủ Dell'],
    ['KH003', 'Lê Hoàng Nam', 'Camera'],
  ]);
  const doc = await PDFLib.PDFDocument.create(),
    p = doc.addPage([595.28, 841.89]),
    f = await getFont(doc, 'roboto');
  for (const [t, y, sz] of [
    ['PHIẾU BÀN GIAO', 770, 22],
    ['Mã khách hàng:', 690, 12],
    ['Khách hàng:', 640, 12],
    ['Sản phẩm:', 590, 12],
  ])
    p.drawText(t, { x: 48, y, size: sz, font: f });
  return {
    data: new File([await wb.xlsx.writeBuffer()], 'Mau.xlsx'),
    template: new File([await doc.save()], 'Mau.pdf'),
  };
}
