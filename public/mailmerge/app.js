import { checkPlan, batchLimits, uniqueFilename, createBatchLedger, alignPositions, duplicatePositions } from './quality.js';
import * as Recovery from './recovery.js';
import { createWordDesigner } from './word-designer.js';
import { suggestMapping } from './field-mapping.js';
import { parseRowSelection } from './formatter.js';
import * as E from './engine.js';
import { createPDFWorker } from './worker-client.js';
const track = (action, detail = '') => window.PDFToolTracking?.logAction(action, detail);
window.PDFToolTracking?.visitOnce();
track('view', 'mailmerge');
const $ = (id) => document.getElementById(id),
  state = {
    sheets: [],
    cols: [],
    rows: [],
    selected: new Set(),
    record: 0,
    dataPage: 0,
    template: null,
    fields: [],
    pages: [],
    mapping: Object.create(null),
    positions: [],
    picked: new Set(),
    wordDesigner: null,
    wordDirty: false,
    wordRevision: 0,
    multiPick: false,
    page: 0,
    design: true,
    placing: false,
    busy: false,
    loading: false,
    paused: false,
    cancel: false,
    errors: [],
    urls: [],
    renderId: 0,
    pdfTask: null,
    renderTask: null,
  };
const notify = (m) => {
  $('notice').textContent = m || '';
};
const report = (e) => notify(e?.message || String(e));
const el = (tag, text) => {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  return n;
};
const option = (v, t = v) => new Option(t, v);
const setOptions = (id, items) =>
  $(id).replaceChildren(...items.map((i) => (Array.isArray(i) ? option(...i) : option(i))));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const act = (id, fn, event = 'click') =>
  $(id).addEventListener(event, async (e) => {
    try {
      if((state.loading||restoring)&&id!=='theme'){notify('Đang đọc file, hãy đợi quá trình đọc hoàn tất.');return;}
      await fn(e);
    } catch (err) {
      report(err);
    }
  });
function syncDownloads(){
  const count=state.urls.length;
  $('downloadPanel').hidden=!count;
  $('downloadCount').textContent=`(${count})`;
  $('selectDownloads').disabled=state.busy||!count;
  if(!count)$('selectDownloads').checked=false;
  $('deleteDownloads').disabled=state.busy||!count||!$('selectDownloads').checked;
  $('downloads').classList.toggle('all-selected',!!count&&$('selectDownloads').checked);
  for(const b of $('downloads').querySelectorAll('button'))b.disabled=state.busy;
}
const clearUrls = () => {
  for (const u of state.urls) URL.revokeObjectURL(u);
  state.urls = [];
  $('downloads').replaceChildren();
  $('selectDownloads').checked=false;
  syncDownloads();
};
act('selectDownloads',syncDownloads,'change');
act('deleteDownloads',()=>{if(state.busy||state.starting||!$('selectDownloads').checked||!state.urls.length)return;const count=state.urls.length;if(!confirm(`Xóa tất cả ${count} kết quả khỏi ứng dụng? File đã tải về máy không bị xóa.`))return;clearUrls();notify(`Đã xóa ${count} kết quả khỏi danh sách.`);});
try {
  document.documentElement.dataset.theme =
    localStorage.getItem('pdftool-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
} catch {}
function updateThemeLabel(){
  const dark=document.documentElement.dataset.theme==='dark';
  const btn=$('theme');
  btn.textContent=dark?'☀ Sáng':'☾ Tối';
  btn.title='Chuyển sáng / tối (Ctrl+Shift+F8)';
  btn.setAttribute('aria-label',btn.title);
  btn.setAttribute('aria-keyshortcuts','Control+Shift+F8');
}
updateThemeLabel();
function toggleMergeTheme() {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  try {
    localStorage.setItem('pdftool-theme', t);
  } catch {}
  updateThemeLabel();
}
act('theme',toggleMergeTheme);
window.addEventListener('storage',e=>{if(e.key==='pdftool-theme'&&['light','dark'].includes(e.newValue)){document.documentElement.dataset.theme=e.newValue;updateThemeLabel();}});
// Ctrl+Shift+F8: capture để tránh handler nghiệp vụ xử lý trùng.
window.addEventListener('keydown', (e) => {
  if (e.isComposing || !e.ctrlKey || !e.shiftKey || e.altKey || e.metaKey) return;
  const code = e.code || '';
  const key = String(e.key || '').toLowerCase();
  const legacy = e.keyCode || e.which;
  if (code !== 'F8' && key !== 'f8' && !((!code || code === 'Unidentified') && legacy === 119)) return;
  if (e.cancelable) e.preventDefault();
  e.stopImmediatePropagation();
  if (!e.repeat) toggleMergeTheme();
}, true);
if (window.pdfjsLib?.GlobalWorkerOptions)
  pdfjsLib.GlobalWorkerOptions.workerSrc = '../vendor/pdf.worker.min.js?v=6.2.108';
function invalidate() {
  $('checkResult').hidden=true;
  scheduleDraft();
  if (state.urls.length) $('status').textContent = 'Cấu hình đã thay đổi. File bên dưới là kết quả lần xuất trước.';
}
async function loadData(file, sample = false) {
  if (!file || state.busy || state.starting || state.loading) return;
  state.loading=true;
  try {
  notify('');
  const sheets = await E.readData(file);
  // Validate first; a malformed or empty file must not overwrite the previous dataset.
  const header=Number($('headerRow').value);
  let initial=null,initialSheet=0,lastError;
  for(let i=0;i<sheets.length;i++){try{initial=E.records(sheets[i],header);initialSheet=i;break;}catch(e){lastError=e;}}
  if(!initial)throw lastError||Error('Không tìm thấy sheet hợp lệ');
  state.dataName=file.name;
  state.sheets = sheets;
  setOptions(
    'sheet',
    sheets.map((s, i) => [String(i), s.name])
  );
  $('sheet').disabled = false;
  $('sheet').value=String(initialSheet);
  $('dataInfo').textContent = file.name;
  await changeSheet(initial);
  summarizeFiles();
  if (!sample)
    track(
      'mailmerge_load_data',
      `type=${window.PDFToolTracking?.fileKind(file.name) || 'other'};rows=${state.rows.length};cols=${state.cols.length}`
    );
  }finally{state.loading=false;if(hasDraftContent())scheduleDraft();}
}
async function changeSheet(validated) {
  if (!state.sheets.length) return;
  invalidate();
  const r = Array.isArray(validated?.cols)&&Array.isArray(validated?.rows)?validated:E.records(state.sheets[Number($('sheet').value)], Number($('headerRow').value));
  clearUrls();
  state.retrying = false;
  state.errors = [];
  $('retry').disabled = true;
  $('status').textContent = '';
  $('progress').value = 0;
  clearHistory();
  state.cols = r.cols;
  state.rows = r.rows;
  state.rowIndices=new Map(r.rows.map((r,i)=>[r.id,i]));
  $('rowRange').value = '';
  if (r.renamed.length)
    notify(
      'Đã đặt lại tên cột: ' +
        r.renamed.map((c) => c.column + ' → ' + c.name).join(', ') +
        '. Hãy kiểm tra ghép trường.'
    );
  state.selected = new Set(r.rows.map((r) => r.id));
  state.record = 0;
  state.dataPage = 0;
  state.positions = state.positions.filter((p) => state.cols.includes(p.col));
  state.mapping = Object.create(null);
  autoMap();
  renderData();
  renderDesign();
  await preview();
}
async function loadTemplate(file, sample = false) {
  if (!file || state.busy || state.starting || state.loading) return;
  state.loading=true;
  try {
  notify('');
  if(file.size>100*1024*1024)throw Error('Mẫu quá lớn (tối đa 100 MiB).');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = /\.docx$/i.test(file.name) ? 'word' : /\.pdf$/i.test(file.name) ? 'pdf' : null;
  if (!type) throw Error('Chỉ hỗ trợ DOCX hoặc PDF');
  let fields,
    pages = [];
  if (type === 'word') fields = await E.inspectWord(bytes);
  else ({ fields, pages } = await E.inspectPDF(bytes));
  clearUrls();
  state.retrying = false;
  state.errors = [];
  $('retry').disabled = true;
  $('status').textContent = '';
  $('progress').value = 0;
  const designer = type === 'word' ? await createWordDesigner(bytes, $('wordPaper'), syncToolbar, () => state.multiPick) : null;
  clearHistory();
  state.template = { type, bytes, name: file.name };
  state.newTemplate=true;
  state.renderId++;
  $('paper').classList.remove('placing');
  state.wordDesigner = designer;
  state.picked.clear();
  state.wordDirty = false;
  state.wordRevision = 0;
  state.fields = fields;
  state.pages = pages;
  state.positions = [];
  state.mapping = Object.create(null);
  state.page = 0;
  state.design = true;
  state.placing = false;
  autoMap();
  $('templateInfo').textContent = file.name;
  renderDesign();
  state.newTemplate=false;
  await preview();
  summarizeFiles();
  if (!sample) track('mailmerge_load_template', `type=${type};fields=${fields.length};pages=${pages.length}`);
  }finally{state.loading=false;if(hasDraftContent())scheduleDraft();}
}
function summarizeFiles(){scheduleDraft();const ready=state.cols.length&&state.template; $('sourceSummary').textContent=ready?' · '+$('dataInfo').textContent+' + '+state.template.name+' · Đổi file':''; if(ready)$('sourceFiles').open=false;}
function autoMap() {
  const { mapping, suggestions } = suggestMapping(state.fields, state.cols);
  state.suggestions = suggestions;
  for (const k of Object.keys(mapping)) if (!state.mapping[k]) state.mapping[k] = mapping[k];
}
const filtered = () => {
  let q = E.normalize($('search').value);
  return state.rows.filter((r) => !q || Object.values(r.values).some((v) => E.normalize(v).includes(q)));
};
function renderData() {
  $('dataCard').hidden = !state.rows.length;
  const f = filtered(),
    max = Math.max(0, Math.ceil(f.length / 50) - 1);
  state.dataPage = Math.min(state.dataPage, max);
  const head = el('tr');
  head.append(el('th', 'Chọn'), el('th', 'STT'), el('th', 'Dòng Excel'), ...state.cols.map((c) => el('th', c)));
  const thead = el('thead');
  thead.append(head);
  const tb = el('tbody');
  for (const r of f.slice(state.dataPage * 50, (state.dataPage + 1) * 50)) {
    const tr = el('tr');
    if (state.rows[state.record]?.id === r.id) tr.className = 'current';
    const td = el('td'),
      ck = el('input');
    ck.type = 'checkbox';
    ck.checked = state.selected.has(r.id);
    ck.disabled = state.busy;
    ck.onclick = (e) => e.stopPropagation();
    ck.onchange = () => {
      ck.checked ? state.selected.add(r.id) : state.selected.delete(r.id);
      counts();
    };
    td.append(ck);
    tr.append(
      td,
      el('td', (state.rowIndices?.get(r.id)??0) + 1),
      el('td', r.id),
      ...state.cols.map((c) => {
        const n = el('td', r.values[c]);
        n.title = r.values[c];
        return n;
      })
    );
    tr.onclick = () => {
      if (state.busy||state.starting||state.loading) return;
      state.record = (state.rowIndices?.get(r.id)??0);
      state.page = 0;
      renderData();
      preview().catch(report);
    };
    tb.append(tr);
  }
  $('table').replaceChildren(thead, tb);
  $('dataPage').textContent = `Trang ${state.dataPage + 1}/${max + 1}`;
  $('dataPrev').disabled = state.dataPage === 0;
  $('dataNext').disabled = state.dataPage === max;
  counts();
}
function counts() {
  $('checkResult').hidden=true; scheduleDraft();
  $('count').textContent = `Đã chọn ${state.selected.size}/${state.rows.length} · Lọc ${filtered().length}`;
}
function rowValues(r) {
  return Object.assign(Object.create(null), { STT: String((r ? (state.rowIndices?.get(r.id)??0) : 0) + 1) }, r?.values || {});
}
function wordValues(r) {
  return Object.fromEntries(state.fields.map((k) => [k, state.mapping[k] ? (r?.values[state.mapping[k]] ?? '') : '']));
}
function renderDesign() {
  const ready = !!state.template && state.cols.length > 0;
  $('design').hidden = !ready;
  $('exportCard').hidden = !ready;
  if (!ready) return;
  const word = state.template.type === 'word';
  $('overlayControls').hidden = word;
  $('designMode').hidden = false;
  $('saveWord').hidden = !word;
  $('insertHint').textContent = word ? 'Kéo cột Excel vào đoạn Word hoặc bấm vị trí/bôi đen chữ rồi chọn cột.' : 'Kéo cột Excel vào PDF, hoặc nhấn cột rồi bấm vị trí.';
  $('mapDetails').hidden = !state.fields.length;
  renderFields();
  syncToolbar();
  renderMapping();
  setOptions('fieldCol', state.cols);
  const oldFormat=$('format').value,oldMode=$('mode').value;
  setOptions('format', word ? [['docx', 'Word DOCX (giữ cấu trúc)'], ['pdf', 'PDF (bố cục giản lược)']] : [['pdf', 'PDF']]);
  if([...$('format').options].some(o=>o.value===oldFormat))$('format').value=oldFormat;
  updateFormat();
  if([...$('mode').options].some(o=>o.value===oldMode))$('mode').value=oldMode;
  updateMode();
  renderPositions();
}
function renderMapping(){
  const word=state.template?.type==='word';
  $('mapDetails').hidden=!state.fields.length;
  const box = $('mapping');
  box.replaceChildren();
  if (!state.fields.length)
    box.append(
      el(
        'p',
        word ? 'Chèn trường từ danh sách cột Excel.' : 'PDF thường: hãy đặt trường từ Excel lên trang.'
      )
    );
  for (const k of state.fields) {
    const line = el('div');
    line.className = 'mappingRow';
    const s = el('select');
    s.add(option('', '— Bỏ qua —'));
    for (const c of state.cols) s.add(option(c));
    s.value = state.mapping[k] || '';
    s.onchange = () => {
      if((state.mapping[k]||'')!==s.value)remember(snapshotDesign(false, false));
      state.mapping[k] = s.value;
      invalidate();
    };
    const title = el('span', k);
    if (state.suggestions?.[k]?.length) {
      const hint = el('small', 'Gợi ý (chọn thủ công): ' + state.suggestions[k].join(', '));
      title.append(el('br'), hint);
    }
    line.append(title, s);
    box.append(line);
  }
}
function updateFormat() {
  const word = state.template?.type === 'word',
    pdf = $('format').value === 'pdf';
  setOptions(
    'mode',
    pdf
      ? [
          ['merged', 'PDF gộp để in'],
          ['zip', 'ZIP – PDF riêng'],
          ['single', 'Từng PDF riêng'],
        ]
      : [
          ['zip', 'ZIP – Word riêng'],
          ['single', 'Từng Word riêng'],
        ]
  );
  $('formatHint').textContent = word
    ? pdf
      ? 'PDF từ Word có bố cục giản lược. Muốn giữ đúng bố cục, hãy dùng mẫu PDF.'
      : 'Xuất DOCX giữ cấu trúc Word; không hỗ trợ gộp Word nhiều section.'
    : 'PDF xuất theo mẫu gốc. PDF gộp luôn làm phẳng; PDF riêng có thể giữ form chỉnh sửa.';
  updateMode();
}
function updateMode() {
  const merged = $('format').value === 'pdf' && $('mode').value === 'merged';
  $('chunk').disabled = !merged && $('mode').value!=='zip';
  $('duplex').disabled = !merged;
  const editable = state.template?.type === 'pdf' && state.fields.length > 0 && !merged;
  $('editableFormWrap').hidden = !editable;
  $('editableForm').disabled = !editable;
}
function renderPositions() { syncToolbar(); }
const fieldSelection = () => state.template?.type === 'word' ? (state.wordDesigner?.selected() || []) : [...state.picked].filter(p=>state.positions.includes(p));
// Bounded, session-local design undo. Word stores affected paragraphs only; PDF stores field metadata, not document bytes.
const history=[];
function clearHistory(){history.length=0;syncUndo();}
function syncUndo(){$('undoFields').disabled=!history.length||!state.design||state.busy;}
function snapshotDesign(inserting=false, withWord=true){
  const template=state.template, fields=[...state.fields], mapping={...state.mapping};
  const word=template?.type==='word';
  const restoreWord=word&&withWord?state.wordDesigner.snapshot(inserting):null;
  const positions=word?null:state.positions.map(p=>({...p}));
  return ()=>{
    if(template!==state.template)return;
    state.fields=fields;state.mapping=Object.assign(Object.create(null),mapping);
    if(word){if(restoreWord){restoreWord();markWordDirty();}else state.wordDesigner.clear();}
    else{state.positions=positions;state.picked.clear();}
    // Keep the currently viewed page; undo must not switch PDF pages without re-rendering.
    state.placing=false;$('paper').classList.remove('placing');
    renderMapping();markers();syncToolbar();invalidate();
  };
}
function remember(restore){history.push(restore);if(history.length>30)history.shift();syncUndo();}
function undoDesign(){if(state.busy||state.starting||state.loading||!state.design||!history.length)return false;history.pop()();syncUndo();notify('Đã hoàn tác thao tác thiết kế.');return true;}
act('undoFields',undoDesign);
addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.isComposing||e.altKey||e.shiftKey||!(e.ctrlKey||e.metaKey)||e.key.toLowerCase()!=='z')return;
  const target=e.target;
  if(target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])'))return;
  if(undoDesign())e.preventDefault();
});
function syncToolbar() {
  syncUndo();
  const word=state.template?.type==='word', picked=fieldSelection(), p=picked[0], active=!!picked.length&&state.design&&!state.busy;
  $('selectionCount').textContent=picked.length?`Đã chọn ${picked.length} trường`:'Chưa chọn trường';
  $('widthWrap').hidden=word; $('fitWrap').hidden=word; $('inheritFont').hidden=!word; $('coordsWrap').hidden=word||picked.length!==1||!state.design; if(p&&!word){$('fmtX').value=p.x.toFixed(1);$('fmtY').value=p.y.toFixed(1);}
  for(const id of ['fmtFont','fmtSize','fmtBold','fmtColor','fmtAlign','fmtWidth','fmtFit','fmtX','fmtY','deleteFields']) $(id).disabled=!active;
  $('pdfArrange').hidden=word;
  $('alignLeftFields').disabled=$('alignTopFields').disabled=word||!active||picked.length<2;
  $('duplicateFields').disabled=word||!active;
  $('selectFields').disabled=!state.design||state.busy; $('multiFields').disabled=!state.design||state.busy; $('selectFields').textContent=word?'Chọn tất cả':'Chọn trang này'; $('clearFields').disabled=!picked.length||state.busy;
  if(p&&!word){for(const [id,k] of Object.entries({fmtFont:'font',fmtSize:'size',fmtColor:'color',fmtAlign:'align',fmtWidth:'width',fmtFit:'fit'}))$(id).value=p[k];$('fmtBold').setAttribute('aria-pressed',String(!!p.bold));}
  if(p&&word){const pr=[...p.children].find(n=>n.localName==='rPr'),get=(k,a='val')=>[...(pr?.children||[])].find(n=>n.localName===k)?.getAttributeNS('http://schemas.openxmlformats.org/wordprocessingml/2006/main',a);$('fmtSize').value=Number(get('sz'))/2||12;const c=get('color');$('fmtColor').value=/^[0-9a-f]{6}$/i.test(c||'')?'#'+c:'#000000';const f=get('rFonts','ascii');$('fmtFont').value=f==='Times New Roman'?'tinos':f==='Be Vietnam Pro'?'bevietnam':f==='Arial'?'roboto':'inherit';$('fmtBold').setAttribute('aria-pressed',String(!![...(pr?.children||[])].find(n=>n.localName==='b')&&!['0','false','off'].includes(get('b'))));}
}
function renderFields(){const q=E.normalize($('fieldSearch').value),box=$('fieldList');box.replaceChildren();for(const col of state.cols.filter(c=>!q||E.normalize(c).includes(q))){const b=el('button', '+ '+col);b.type='button';b.title=col;b.draggable=!!state.template;b.ondragstart=e=>{if(!state.design||state.busy||state.starting||state.loading||restoring){e.preventDefault();return;}e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData('application/x-hachihi-field',col);e.dataTransfer.setData('text/plain',col);};b.onclick=()=>insertField(col).catch(report);box.append(b);}}
function markWordDirty(){state.wordDirty=true;state.wordRevision++;scheduleDraft();}
async function saveWordChanges(){while(state.wordDirty){const designer=state.wordDesigner,revision=state.wordRevision;const bytes=await designer.bytes();if(designer!==state.wordDesigner)throw Error('Mẫu đã thay đổi; hãy thao tác lại.');if(revision!==state.wordRevision)continue;state.template.bytes=bytes;state.wordDirty=false;}}
async function insertField(col){if(state.busy||state.starting||state.loading||restoring||!state.template)return;if(!state.design){notify('Chuyển về Thiết kế để chèn trường.');return;}if(state.template.type==='word'){if(/[{}]/.test(col))throw Error('Tên cột chứa dấu ngoặc nhọn; hãy đổi tiêu đề Excel.');const undo=snapshotDesign(true);state.wordDesigner.insert(col);remember(undo);markWordDirty();if(!state.fields.includes(col))state.fields.push(col);state.mapping[col]=col;renderMapping();invalidate();notify('Đã chèn '+col);return;} $('fieldCol').value=col; if(state.pages[state.page]?.rotation%360)throw Error('Hãy chuẩn hóa hướng trang PDF trước khi đặt trường');state.placing=true;$('paper').classList.add('placing');notify('Bấm vị trí trên PDF để đặt '+col);}
act('fieldSearch',renderFields,'input');
async function formatSelected(k,v){if(state.busy||state.starting||!state.design)return;const picked=fieldSelection();if(!picked.length)return;const undo=snapshotDesign();if(state.template.type==='word'){state.wordDesigner.format(k,v);markWordDirty();}else{for(const p of picked)p[k]=v;markers();}remember(undo);invalidate();syncToolbar();}
for(const [id,k] of Object.entries({fmtFont:'font',fmtSize:'size',fmtColor:'color',fmtAlign:'align',fmtWidth:'width',fmtFit:'fit'}))act(id,()=>{let v=$(id).value;if(k==='size'||k==='width'){v=Number(v);if(!Number.isFinite(v))return;v=Math.max(k==='size'?5:10,Math.min(k==='size'?100:2000,v));}return formatSelected(k,v);},'change');
for(const [id,k] of [['fmtX','x'],['fmtY','y']])act(id,()=>{const picked=fieldSelection(),p=picked[0];if(state.template?.type!=='pdf'||picked.length!==1||state.busy||state.starting||!state.design)return;const crop=state.pages[p.page].crop;const v=Number($(id).value);if(Number.isFinite(v)){const undo=snapshotDesign();p[k]=Math.min(Math.max(0,v),Math.max(0,(k==='x'?crop.width:crop.height)-10));remember(undo);markers();invalidate();syncToolbar();}},'change');
act('fmtBold',()=>formatSelected('bold',$('fmtBold').getAttribute('aria-pressed')!=='true'));
for(const [id,axis] of [['alignLeftFields','x'],['alignTopFields','y']])act(id,()=>{if(state.busy||state.starting||!state.design||state.template?.type!=='pdf')return;const picked=fieldSelection(),crop=state.pages[state.page]?.crop;const undo=snapshotDesign();if(crop&&alignPositions(picked,crop,axis)){remember(undo);invalidate();markers();syncToolbar();}});
act('duplicateFields',()=>{if(state.busy||state.starting||!state.design||state.template?.type!=='pdf')return;const picked=fieldSelection(),crop=state.pages[state.page]?.crop;if(!crop||!picked.length)return;const undo=snapshotDesign();const copies=duplicatePositions(picked,crop);state.positions.push(...copies);remember(undo);state.picked=new Set(copies);invalidate();markers();syncToolbar();});

act('multiFields',()=>{state.multiPick=!state.multiPick;$('multiFields').setAttribute('aria-pressed',String(state.multiPick));});
act('selectFields',()=>{if(state.template.type==='word')state.wordDesigner.selectAll();else{state.picked=new Set(state.positions.filter(p=>p.page===state.page));markers();syncToolbar();}});
act('clearFields',()=>{state.wordDesigner?.clear();state.picked.clear();markers();syncToolbar();});
act('deleteFields',async()=>{if(!state.design||state.busy||state.starting||!fieldSelection().length)return;const undo=snapshotDesign();if(state.template.type==='word'){state.starting=true;try{state.wordDesigner.remove();remember(undo);markWordDirty();await saveWordChanges();state.fields=await E.inspectWord(state.template.bytes);for(const k of Object.keys(state.mapping))if(!state.fields.includes(k))delete state.mapping[k];renderMapping();}finally{state.starting=false;}}else{state.positions=state.positions.filter(p=>!state.picked.has(p));remember(undo);state.picked.clear();markers();}invalidate();syncToolbar();});
act('saveWord',async()=>{await saveWordChanges();const a=el('a');const u=URL.createObjectURL(new Blob([state.template.bytes],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}));a.href=u;a.download='Mau_'+state.template.name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);});
function markers() {
  const box = $('markers');
  box.replaceChildren();
  if (!state.design || state.template?.type !== 'pdf') return;
  const pg = state.pages[state.page];
  if (!pg || pg.rotation % 360) return;
  const { width: w, height: h } = pg.crop;
  for (const p of state.positions.filter((p) => p.page === state.page)) {
    const n = el('div', '{{' + p.col + '}}');
    n.className = 'marker'+(state.picked.has(p)?' picked':'');
    n.style.color=p.color; n.style.fontWeight=p.bold?'700':'400'; n.style.fontFamily=({roboto:'Arial',tinos:'Times New Roman',bevietnam:'Arial'})[p.font];
    n.style.left = (p.x / w) * 100 + '%';
    n.style.top = (p.y / h) * 100 + '%';
    n.style.maxWidth = (p.width / w) * 100 + '%';
    n.style.fontSize = Math.max(9, (p.size * $('canvas').clientWidth) / w) + 'px';
    n.onpointerdown = (e) => {
      if (state.busy||state.starting||state.loading) return;
      e.preventDefault();
      e.stopPropagation();
      if(e.ctrlKey||e.metaKey||e.shiftKey||state.multiPick){if(state.picked.has(p))state.picked.delete(p);else state.picked.add(p);markers();syncToolbar();return;}
      if(!state.picked.has(p)){state.picked=new Set([p]);for(const m of box.children)m.classList.remove('picked');n.classList.add('picked');}syncToolbar();
      n.setPointerCapture(e.pointerId);
      const start = { x: e.clientX, y: e.clientY, px: p.x, py: p.y };
      const undo=snapshotDesign();
      n.onpointermove = (ev) => {
        const r = $('paper').getBoundingClientRect();
        p.x = Math.min(w - 5, Math.max(0, start.px + ((ev.clientX - start.x) * w) / r.width));
        p.y = Math.min(h - 5, Math.max(0, start.py + ((ev.clientY - start.y) * h) / r.height));
        n.style.left = (p.x / w) * 100 + '%';
        n.style.top = (p.y / h) * 100 + '%';
      };
      n.onpointerup = n.onpointercancel = () => {
        n.onpointermove = null;
        if(p.x!==start.px||p.y!==start.py)remember(undo);
        invalidate();
        renderPositions();
        markers();
      };
    };
    box.append(n);
  }
}
async function renderPDF(bytes, id) {
  if (id !== state.renderId) return;
  if (state.renderTask)
    try {
      state.renderTask.cancel();
    } catch {}
  if (state.pdfTask)
    try {
      await state.pdfTask.destroy();
    } catch {}
  if (id !== state.renderId) return;
  const task = pdfjsLib.getDocument({
    data: bytes.slice(),
    isEvalSupported: false,
    wasmUrl: new URL('../vendor/pdfjs/6.2.108/wasm/', location.href).href,
  });
  state.pdfTask = task;
  const doc = await task.promise;
  if (id !== state.renderId) return;
  state.page = Math.max(0, Math.min(state.page, doc.numPages - 1));
  const p = await doc.getPage(state.page + 1);
  if (id !== state.renderId) return;
  const vp = p.getViewport({ scale: 1 });
  const scale = Math.min(1.8, Math.sqrt(6000000/(vp.width*vp.height)), Math.max(0.1, ($('stage').clientWidth - 25) / vp.width));
  const v = p.getViewport({ scale });
  const cv = $('canvas');
  cv.width = Math.ceil(v.width);
  cv.height = Math.ceil(v.height);
  const rt = p.render({ canvasContext: cv.getContext('2d'), viewport: v });
  state.renderTask = rt;
  await rt.promise;
  if (id !== state.renderId) return;
  p.cleanup();
  $('pageLabel').textContent = `${state.page + 1}/${doc.numPages}`;
  $('prevPage').disabled = state.page === 0;
  $('nextPage').disabled = state.page >= doc.numPages - 1;
  markers();
}
async function preview() {
  if (!state.template || !state.cols.length || state.busy) return;
  const id = ++state.renderId;
  const r = state.rows[state.record];
  $('recordLabel').textContent = r ? `${state.record + 1}/${state.rows.length} (Excel ${r.id})` : '0/0 · Chưa có dòng dữ liệu';
  $('prevRecord').disabled=state.record<=0; $('nextRecord').disabled=state.record>=state.rows.length-1;
  $('previewInfo').textContent = 'Đang dựng xem trước...';
  try {
    const word = state.template.type === 'word';
    const wordView=word&&(state.design||$('format').value==='docx');
    $('wordPaper').hidden = !wordView; $('paper').hidden = wordView;
    $('designMode').textContent=state.design?'Xem kết quả':'Thiết kế';
    $('prevPage').hidden=$('nextPage').hidden=$('pageLabel').hidden=wordView;
    if(wordView&&state.pdfTask){const oldTask=state.pdfTask,oldRender=state.renderTask;state.pdfTask=null;state.renderTask=null;try{oldRender?.cancel();await oldTask.destroy();}catch{}if(id!==state.renderId)return;$('canvas').width=$('canvas').height=1;}
    if(word&&state.design){state.wordDesigner.render();$('previewInfo').textContent='Mẫu Word trực quan (bố cục gần đúng). Kéo cột vào đoạn văn hoặc bấm vị trí/bôi đen chữ rồi chọn cột. Ctrl/Shift + nhấn để chọn nhiều trường.';syncToolbar();return;}
    let bytes;
    if (word) {
      await saveWordChanges();
      if(wordView){const merged=await E.mergeWord(state.template.bytes,wordValues(r));if(id!==state.renderId)return;const result=await createWordDesigner(merged,$('wordPaper'),()=>{},()=>false,true);if(id!==state.renderId)return;result.render();$('previewInfo').textContent='Kết quả Word của dòng đang chọn (bố cục xem trước gần đúng).';return;}
      bytes = await E.wordPDF(await E.mergeWord(state.template.bytes, wordValues(r)));
    } else
      bytes = state.design
        ? state.template.bytes
        : await E.mergePDF(state.template.bytes, rowValues(r), state.positions, state.mapping);
    await renderPDF(bytes, id);
    if (id !== state.renderId) return;
    $('previewInfo').textContent = word
      ? 'Xem trước giản lược, không phải bố cục Word chính xác.'
      : state.design
        ? 'Thiết kế trường trên nền PDF gốc.'
        : 'Kết quả PDF của dòng đang chọn.';
  } catch (e) {
    if (id !== state.renderId || e.name === 'RenderingCancelledException') return;
    $('previewInfo').textContent = 'Không xem được: ' + e.message;
  }
}
act('data', (e) => loadData(e.target.files[0]), 'change');
act('template', (e) => loadTemplate(e.target.files[0]), 'change');
act('sheet', changeSheet, 'change');
act('headerRow', changeSheet, 'change');
act(
  'search',
  () => {
    state.dataPage = 0;
    renderData();
  },
  'input'
);
act('selectAll', () => {
  for (const r of filtered()) state.selected.add(r.id);
  renderData();
});
act('selectNone', () => {
  state.selected.clear();
  renderData();
});
act('applyRange', () => {
  const indices = parseRowSelection($('rowRange').value, state.rows.length);
  state.selected = new Set(indices.map((i) => state.rows[i].id));
  renderData();
  notify('Đã chọn ' + indices.length + ' dòng theo thứ tự danh sách dữ liệu.');
});
act('dataPrev', () => {
  state.dataPage--;
  renderData();
});
act('dataNext', () => {
  state.dataPage++;
  renderData();
});
act('prevRecord', () => {
  state.record = Math.max(0, state.record - 1);
  state.page = 0;
  renderData();
  return preview();
});
act('nextRecord', () => {
  state.record = Math.max(0,Math.min(state.rows.length - 1, state.record + 1));
  state.page = 0;
  renderData();
  return preview();
});
act('prevPage', () => {
  state.page--;state.picked.clear();syncToolbar();scheduleDraft();
  return preview();
});
act('nextPage', () => {
  state.page++;state.picked.clear();syncToolbar();scheduleDraft();
  return preview();
});
act('preview', preview);
act('designMode', () => {
  state.design = !state.design;
  scheduleDraft();
  syncToolbar();
  state.placing = false;
  $('paper').classList.remove('placing');
  return preview();
});
act('format', () => {updateFormat();if(!state.design)return preview();}, 'change');
act('mode', updateMode, 'change');
act('place', async () => {
  if (state.pages[state.page]?.rotation % 360)
    throw Error('Trang PDF xoay: hãy chuẩn hóa hướng trang bằng PDF Tool trước khi đặt trường');
  state.design = true;
  state.placing = true;
  $('paper').classList.add('placing');
  await preview();
  notify('Bấm vào vị trí cần đặt trường trên trang PDF.');
});
act('paper', (e) => {
  if (e.target !== $('canvas') || state.busy || state.starting || state.loading || !state.design) return;
  if (!state.placing){state.picked.clear();markers();syncToolbar();return;}
  const pg = state.pages[state.page];
  if (!pg || pg.rotation % 360) return;
  const r = $('canvas').getBoundingClientRect(),
    w = pg.crop.width,
    h = pg.crop.height,
    x = Math.min(w - 10, Math.max(0, ((e.clientX - r.left) * w) / r.width)),
    y = Math.min(h - 15, Math.max(0, ((e.clientY - r.top) * h) / r.height));
  const undo=snapshotDesign();
  state.positions.push({
    col: $('fieldCol').value,
    page: state.page,
    x,
    y,
    width: Math.min(200, w - x),
    size: 12,
    font: 'roboto',
    color: '#000000',
    bold: false,
    align: 'left',
    fit: 'shrink',
  });
  remember(undo);
  state.picked=new Set([state.positions.at(-1)]);
  state.placing = false;
  $('paper').classList.remove('placing');
  invalidate();
  renderPositions();
  markers();
  notify('');
});
function canDrop(e,type){return state.template?.type===type&&state.design&&!state.busy&&!state.starting&&!state.loading&&!restoring&&Array.from(e.dataTransfer?.types||[]).includes('application/x-hachihi-field');}
for(const [id,type] of [['paper','pdf'],['wordPaper','word']]){
 const host=$(id);host.addEventListener('dragover',e=>{if(!canDrop(e,type))return;e.preventDefault();e.dataTransfer.dropEffect='copy';host.classList.add('field-drop-active');});
 host.addEventListener('dragleave',e=>{if(!host.contains(e.relatedTarget))host.classList.remove('field-drop-active');});
 host.addEventListener('drop',e=>{host.classList.remove('field-drop-active');if(!canDrop(e,type))return;e.preventDefault();const col=e.dataTransfer.getData('application/x-hachihi-field');if(!state.cols.includes(col))return;
 if(type==='word'){if(!state.wordDesigner.targetAt(e.clientX,e.clientY,e.target)){notify('Thả vào vị trí văn bản hoặc ô bảng Word có thể chỉnh sửa.');return;}insertField(col).catch(report);}
 else{const cv=$('canvas'),r=cv.getBoundingClientRect();if(!r.width||!r.height||e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return;const page=state.page,template=state.template;insertField(col).then(()=>{if(state.placing&&state.page===page&&state.template===template)cv.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:e.clientX,clientY:e.clientY}));}).catch(report);}
 });
}
addEventListener('dragend',()=>{for(const id of ['paper','wordPaper'])$(id).classList.remove('field-drop-active');});
for (const [id, fn] of [
  ['dataDrop', loadData],
  ['templateDrop', loadTemplate],
]) {
  const n = $(id);
  n.ondragover = (e) => {
    e.preventDefault();
    n.classList.add('drag');
  };
  n.ondragleave = () => n.classList.remove('drag');
  n.ondrop = (e) => {
    e.preventDefault();
    n.classList.remove('drag');
    fn(e.dataTransfer.files[0]).catch(report);
  };
}
act('sample', async () => {
  const f = await E.sampleFiles();
  $('headerRow').value = 1;
  await loadData(f.data, true);
  await loadTemplate(f.template, true);
  track('mailmerge_sample');
  state.positions = ['MaKH', 'HoTen', 'SanPham'].map((col, i) => ({
    col,
    page: 0,
    x: 160,
    y: 140 + i * 50,
    width: 380,
    size: 12,
    font: 'roboto',
    color: '#000000',
    bold: false,
    align: 'left',
    fit: 'shrink',
  }));
  renderPositions();
  markers();
  notify('Đã nạp mẫu 3 dòng; chọn Thiết kế / Kết quả để xem thử.');
});
function link(bytes, name, mime) {
  const blob = new Blob([bytes], { type: mime });
  const u = URL.createObjectURL(blob);
  state.urls.push(u);
  const a = el('a', name);
  a.href = u;
  a.download = name;
  const item=el('span');item.className='download-item';const remove=el('button','×');remove.type='button';remove.title='Bỏ kết quả này khỏi danh sách và giải phóng bộ nhớ';remove.setAttribute('aria-label','Bỏ '+name);remove.onclick=()=>{if(state.busy||state.starting)return;URL.revokeObjectURL(u);state.urls=state.urls.filter(x=>x!==u);item.remove();$('selectDownloads').checked=false;syncDownloads();};item.append(a,remove);$('downloads').append(item);$('selectDownloads').checked=false;syncDownloads();
}
act('saveConfig', async () => {
  if(state.template.type==='word'&&state.wordDirty){await saveWordChanges();notify('Hãy tải cả mẫu Word đã chèn trường để dùng cùng cấu hình.');}
  const obj = {
    version: 1,
    type: state.template.type,
    fields: state.fields,
    pages: state.pages,
    mapping: state.mapping,
    positions: state.positions,
    filename: $('filename').value,
  };
  const a = el('a');
  const u = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }));
  a.href = u;
  a.download = 'HACHIHI-merge-config.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
});
act(
  'loadConfig',
  async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const c = JSON.parse(await f.text());
    if (c.version !== 1 || c.type !== state.template.type) throw Error('Cấu hình không cùng loại mẫu');
    if (
      JSON.stringify(c.fields) !== JSON.stringify(state.fields) ||
      JSON.stringify(c.pages) !== JSON.stringify(state.pages)
    )
      throw Error('Cấu hình không khớp cấu trúc mẫu');
    const positions = c.positions || [];
    if (
      !Array.isArray(positions) ||
      positions.some(
        (p) =>
          !state.cols.includes(p.col) ||
          !Number.isInteger(p.page) ||
          !state.pages[p.page] ||
          state.pages[p.page].rotation % 360 ||
          !['roboto', 'tinos', 'bevietnam'].includes(p.font) ||
          !['shrink', 'wrap', 'error'].includes(p.fit) ||
          !['left', 'center', 'right'].includes(p.align) ||
          !/^#[0-9a-f]{6}$/i.test(p.color) ||
          ![p.x, p.y, p.width, p.size].every(Number.isFinite) ||
          p.x < 0 ||
          p.y < 0 ||
          p.width < 10 ||
          p.size < 5 ||
          p.size > 100
      )
    )
      throw Error('Cấu hình vị trí không hợp lệ');
    clearHistory();
    state.positions = positions;
    state.picked.clear();
    state.mapping = Object.create(null);
    for (const k of state.fields) {
      const v = c.mapping?.[k];
      if (state.cols.includes(v)) state.mapping[k] = v;
    }
    if (typeof c.filename === 'string') $('filename').value = c.filename;
    invalidate();
    renderDesign();
    await preview();
    e.target.value = '';
  },
  'change'
);
function setBusy(v) {
  state.busy = v;
  for (const n of document.querySelectorAll('main input, main select, main button')) {
    if (['pause', 'cancel'].includes(n.id)) continue;
    if (v) {
      n.dataset.oldDisabled = String(n.disabled);
      n.disabled = true;
    } else if ('oldDisabled' in n.dataset) {
      n.disabled = n.dataset.oldDisabled === 'true';
      delete n.dataset.oldDisabled;
    }
  }
  $('pause').disabled = !v;
  $('cancel').disabled = !v;
  syncToolbar();
  syncDownloads();
}
act('pause', () => {
  state.paused = !state.paused;
  $('pause').textContent = state.paused ? 'Tiếp tục' : 'Tạm dừng';
});
act('cancel', () => {
  state.cancel = true;
  state.paused = false;
});
act('retry', () => {
  state.retrying = true;
  state.selected = new Set(state.errors.map((e) => e.id));
  renderData();
  notify('Đã chọn các dòng lỗi hoặc chưa xuất. Sửa cấu hình nếu cần rồi tạo lại.');
});
act('run', async () => {
  if (state.busy || state.starting || state.loading) return;
  state.starting=true;
  try {
  notify('');
  if (!state.template || !state.cols.length) throw Error('Hãy nạp dữ liệu và mẫu');
  if (!state.selected.size) throw Error('Chưa chọn dòng dữ liệu');
  if(state.template.type==='word')await saveWordChanges();
  if (state.template.type === 'word' && !state.fields.length) throw Error('Mẫu Word không có biến để ghép');
  if (state.template.type === 'word' && state.fields.some((k) => !state.mapping[k]))
    throw Error('Còn trường Word chưa ghép; hãy chọn cột cho tất cả trường');
  if (state.template.type === 'pdf' && !state.positions.length && !Object.values(state.mapping).some(Boolean))
    throw Error('Chưa đặt hoặc ghép trường PDF');
  const format = $('format').value,
    mode = $('mode').value;
  const rows = state.rows.filter((r) => state.selected.has(r.id));
  const chunk = Math.min(1000,Math.max(0, Math.floor(Number($('chunk').value) || 0)));
  const zipLimit=batchLimits(chunk);
  const plan=planNow(); showPlan(plan);
  if(plan.errors.length)throw Error('Hãy sửa lỗi ở phần Kiểm tra trước khi xuất.');
  if(plan.warnings.length&&!confirm('Có cảnh báo: '+plan.warnings.slice(0,4).join('\n')+'\nVẫn xuất tài liệu?'))return;
  const duplex = $('duplex').checked;
  const formOptions = { flatten: mode === 'merged' || $('editableForm').disabled || !$('editableForm').checked };
  const trackBatch = `source=${state.template.type};format=${format};mode=${mode};rows=${rows.length}`;
  track('mailmerge_export_start', trackBatch);
  const retryPrefix = state.retrying ? 'Thu_lai_' + Date.now() + '_' : '';
  if (!state.retrying) clearUrls();
  state.retrying = false;
  state.errors = [];
  state.cancel = state.paused = false;
  setBusy(true);
  $('retry').disabled = true;
  $('pause').textContent = 'Tạm dừng';
  $('progress').max = rows.length;
  $('progress').value = 0;
  let zip = mode === 'zip' ? new JSZip() : null, zipCount=0, zipBytes=0, zipPart=0;
  const zipByteLimit=48*1024*1024, counters=new Map();
  const ledger=createBatchLedger(rows);
  let groupIds=[],zipIds=[];
  let group = null,
    groupCount = 0,
    part = 0,
    used = new Set(),
    fatal = null,
    worker = null;
  const mime =
    format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  async function flush() {
    if (!group || !groupCount) return;
    const b = await group.save();
    link(b, `${retryPrefix}TaiLieu_gop_${String(++part).padStart(3, '0')}.pdf`, 'application/pdf');
    ledger.publish(groupIds);groupIds=[];
    group = null;
    groupCount = 0;
  }
  async function flushZip(){if(!zip||!zipCount)return; const b=await zip.generateAsync({type:'uint8array',compression:'STORE'}); link(b,`${retryPrefix}TaiLieu_${String(++zipPart).padStart(3,'0')}.zip`,'application/zip');ledger.publish(zipIds);zipIds=[];zip=new JSZip();zipCount=0;zipBytes=0;}
  try {
    if (state.template.type === 'pdf') {
      $('status').textContent = 'Đang khởi tạo bộ xử lý PDF…';
      worker = await createPDFWorker(state.template.bytes);
    }
    for (let i = 0; i < rows.length; i++) {
      while (state.paused && !state.cancel) {
        $('status').textContent = `Tạm dừng · ${i}/${rows.length}`;
        await sleep(120);
      }
      if (state.cancel) break;
      const r = rows[i];
      let packaging=false;
      try {
        let bytes;
        if (state.template.type === 'word') {
          bytes = await E.mergeWord(state.template.bytes, wordValues(r));
          if (format === 'pdf') bytes = await E.wordPDF(bytes);
        } else
          bytes = worker
            ? await worker.merge(rowValues(r), state.positions, state.mapping, formOptions)
            : await E.mergePDF(state.template.bytes, rowValues(r), state.positions, state.mapping, formOptions);
        const base = retryPrefix+E.safeName(E.fill($('filename').value, rowValues(r)));
        const name=uniqueFilename(base,format,used,counters);
        if (mode === 'merged') {
          if (!group) group = await PDFLib.PDFDocument.create();
          await E.appendPDF(group, bytes, duplex);
          groupCount++;groupIds.push(r.id);
          if (chunk && groupCount >= chunk){packaging=true;await flush();}
        } else if (zip) {
          if(zipCount&&(zipCount>=zipLimit||zipBytes+bytes.byteLength>zipByteLimit)){packaging=true;await flushZip();packaging=false;}
          zip.file(name,bytes);zipCount++;zipBytes+=bytes.byteLength;zipIds.push(r.id);
        }
        else {link(bytes, name, mime);ledger.publish([r.id]);}
      } catch (err) {
        if(packaging)throw err;
        ledger.fail(r.id,err.message||String(err));
      }
      $('progress').value = i + 1;
      $('status').textContent = `${i + 1}/${rows.length} · Đã đóng gói ${ledger.published} · Lỗi ${ledger.failed}`;
      await sleep(0);
    }
    if (mode === 'merged') await flush();
    if(zip&&zipCount){$('status').textContent+='\nĐang đóng gói ZIP...';await flushZip();}
  } catch (err) {
    fatal = err.message || String(err);
  } finally {
    worker?.close();
    state.errors=ledger.finish(fatal?'Chưa xuất do lỗi đóng gói: '+fatal:state.cancel?'Chưa xuất do người dùng dừng':null);
    const ok=ledger.published;
    track(
      state.cancel
        ? 'mailmerge_export_cancel'
        : fatal || state.errors.length
          ? 'mailmerge_export_error'
          : 'mailmerge_export_finish',
      `${trackBatch};ok=${ok};errors=${state.errors.length};fatal=${fatal ? 1 : 0}`
    );
    setBusy(false);
    $('retry').disabled = !state.errors.length;
    $('status').textContent =
      `${state.cancel ? 'Đã dừng' : 'Kết thúc'} · ${ok}/${rows.length} thành công · ${state.errors.length} lỗi/chưa xuất${fatal ? '\nLỗi đóng gói: ' + fatal : ''}`;
    if (state.errors.length) {
      link(JSON.stringify(state.errors, null, 2), retryPrefix + 'Loi_xuat.json', 'application/json');
      $('status').textContent +=
        '\n' +
        state.errors
          .slice(0, 5)
          .map((e) => `Dòng ${e.id}: ${e.message}`)
          .join('\n');
    }
    renderData();
  }
  } finally {state.starting=false;scheduleDraft();}
});
function planNow(){const rows=state.rows.filter(r=>state.selected.has(r.id));return checkPlan({type:state.template?.type,fields:state.fields,cols:state.cols,mapping:state.mapping,positions:state.positions,pages:state.pages,rows,filename:$('filename').value,nameForRow:r=>E.safeName(E.fill($('filename').value,rowValues(r)))});}
function showPlan(plan){const box=$('checkResult');box.hidden=false;box.textContent=`${plan.total} tài liệu · ${plan.errors.length} lỗi cấu hình · ${plan.blank} dòng có trường trống · ${plan.duplicates} tên trùng\n`+[...plan.errors,...plan.warnings].slice(0,20).join('\n')+(plan.errors.length?'':'\nKiểm tra cấu hình không thay thế xem trước; khi tạo tài liệu vẫn kiểm tra lại từng dòng.');}
act('checkPlan',async()=>{if(state.busy||state.starting)return;state.starting=true;try{if(state.template?.type==='word')await saveWordChanges();const plan=planNow();showPlan(plan);if(plan.errors.length||state.template?.type!=='pdf')return;state.cancel=false;setBusy(true);$('pause').disabled=true;const box=$('checkResult');box.textContent+='\nĐang kiểm tra kích thước chữ và PDF Form...';try{const rows=state.rows.filter(r=>state.selected.has(r.id)).map(r=>({id:r.id,values:rowValues(r)}));const r=await E.checkPDFRows(state.template.bytes,rows,state.positions,state.mapping,{cancelled:()=>state.cancel,progress:(n,t)=>{$('status').textContent=`Đang kiểm tra ${n}/${t} dòng`;}});showPlan(plan);box.textContent+=`\nKiểm tra PDF: ${r.checked}/${rows.length} dòng · ${r.totalErrors} dòng lỗi`+(state.cancel?' · Đã dừng':'')+'\n'+r.errors.map(x=>`Dòng Excel ${x.id}: ${x.message}`).join('\n');$('status').textContent=state.cancel?'Đã dừng kiểm tra.':'Đã kiểm tra kích thước chữ và lựa chọn PDF Form. Kiểm tra không bảo đảm mọi font hoặc bố cục đều đúng.';}finally{setBusy(false);}}finally{state.starting=false;}});
let draftEnabled=true,draftTimer,draftChain=Promise.resolve(),restoring=false,draftRevision=0,draftSavedRevision=0;
try{draftEnabled=sessionStorage.getItem('hachihi-merge-autosave')!=='0';}catch{}
$('autosave').checked=draftEnabled;
function draftMessage(s){$('draftStatus').textContent=s;$('draftIndicator').textContent=' · '+s;}
function hasDraftContent(){return !!state.template||!!state.sheets.length;}
function setDraftEnabled(v){draftEnabled=v;$('autosave').checked=v;try{sessionStorage.setItem('hachihi-merge-autosave',v?'1':'0');}catch{}}
function scheduleDraft(){if(restoring)return;draftRevision++;if(!draftEnabled||!hasDraftContent()||state.busy||state.starting)return;clearTimeout(draftTimer);draftMessage('Đang chờ lưu…');draftTimer=setTimeout(()=>persistDraft().catch(e=>draftMessage('Chưa lưu: '+e.message)),250);}
async function persistDraft(force=false){if(!hasDraftContent())return;clearTimeout(draftTimer);
 const job=async()=>{if(!force&&!draftEnabled)return;if(state.busy||state.starting||state.loading||restoring)throw Error('Đang xử lý; hãy thử lại sau.');const revision=draftRevision;if(state.template?.type==='word')await saveWordChanges();const d={sheets:state.sheets,dataName:state.dataName,template:state.template,sheet:$('sheet').value,headerRow:$('headerRow').value,selected:[...state.selected],positions:state.positions,mapping:state.mapping,record:state.record,page:state.page,design:state.design,filename:$('filename').value,format:$('format').value,mode:$('mode').value,chunk:$('chunk').value,duplex:$('duplex').checked,editable:$('editableForm').checked};await Recovery.saveDraft(d);draftSavedRevision=revision;$('restoreDraft').disabled=false;draftMessage('Đã lưu '+new Date().toLocaleTimeString('vi-VN'));if(revision!==draftRevision&&draftEnabled)scheduleDraft();};
 const run=draftChain.catch(()=>{}).then(job);draftChain=run.catch(()=>{});return run;}
act('autosave',async()=>{setDraftEnabled($('autosave').checked);clearTimeout(draftTimer);if(draftEnabled){if(hasDraftContent())await persistDraft();else draftMessage('Sẽ tự lưu khi nạp file.');}else{await draftChain;await Recovery.deleteDraft();draftSavedRevision=-1;$('restoreDraft').disabled=true;draftMessage('Đã tắt tự lưu và xóa bản lưu của tab này.');}},'change');
act('saveDraft',async()=>{if(!hasDraftContent())throw Error('Chưa có file để lưu.');await persistDraft(true);});
act('deleteDraft',async()=>{setDraftEnabled(false);clearTimeout(draftTimer);await draftChain;await Recovery.deleteDraft();draftSavedRevision=-1;$('restoreDraft').disabled=true;draftMessage('Đã xóa bản lưu và tắt tự lưu.');});
async function restoreDraft(d){if(state.busy||state.starting||restoring)return;restoring=true;try{if(!d)throw Error('Không còn bản lưu hợp lệ.');
 if(d.sheets?.length){state.sheets=d.sheets;state.dataName=d.dataName;setOptions('sheet',d.sheets.map((s,i)=>[String(i),s.name]));$('sheet').disabled=false;$('sheet').value=d.sheet;$('headerRow').value=d.headerRow;$('dataInfo').textContent=d.dataName||'Excel đã lưu';await changeSheet();}
 if(d.template){await loadTemplate(new File([d.template.bytes],d.template.name),true);state.positions=(d.positions||[]).filter(p=>state.cols.includes(p.col));state.mapping=Object.assign(Object.create(null),Object.fromEntries(Object.entries(d.mapping||{}).filter(([k,v])=>state.fields.includes(k)&&state.cols.includes(v))));}
 if(d.sheets?.length){state.selected=new Set((d.selected||[]).filter(id=>state.rowIndices.has(id)));state.record=Math.max(0,Math.min(d.record||0,state.rows.length-1));renderData();}
 state.page=Math.max(0,Math.min(d.page||0,state.pages.length-1));state.design=d.design!==false;$('filename').value=d.filename||'TaiLieu_{{STT}}';renderDesign();if(state.template&&state.cols.length){$('format').value=d.format;updateFormat();$('mode').value=d.mode;updateMode();$('chunk').value=d.chunk;$('duplex').checked=d.duplex;$('editableForm').checked=d.editable;await preview();}summarizeFiles();draftSavedRevision=draftRevision;draftMessage('Đã khôi phục phiên.');
 }finally{restoring=false;}}
act('restoreDraft',async()=>{const d=await Recovery.readDraft(true);if(!d)throw Error('Không còn bản lưu hợp lệ.');if(hasDraftContent()&&(!d.template||!d.sheets?.length))throw Error('Bản lưu chỉ chứa một file. Hãy tải lại tab để khôi phục tự động, hoặc xóa phiên hiện tại trước khi nạp file mới.');if(hasDraftContent()&&!confirm('Thay phiên hiện tại bằng bản lưu?'))return;await restoreDraft(d);if(draftEnabled&&hasDraftContent())await persistDraft();});
// Auto-restore the same tab after F5; old shared drafts remain available via manual restore.
(async()=>{restoring=true;try{const d=await Recovery.readDraft();if(d){$('restoreDraft').disabled=false;if(draftEnabled){restoring=false;await restoreDraft(d);}else draftMessage('Có bản lưu thủ công.');}else if(await Recovery.readDraft(true)){$('restoreDraft').disabled=false;draftMessage('Có bản lưu từ phiên bản trước.');}else draftMessage(draftEnabled?'Tự lưu đang bật':'Tự lưu đang tắt');await Recovery.pruneDrafts();}catch(e){draftMessage('Không khôi phục được: '+e.message);}finally{restoring=false;}})();
for(const id of ['filename','format','mode','chunk','duplex','editableForm'])$(id).addEventListener('change',()=>{invalidate();});
$('filename').addEventListener('input',scheduleDraft);
// Intercept ordinary refresh when delivered to the page; wait for the IndexedDB transaction before reloading.
let refreshing=false;
addEventListener('keydown',async e=>{if(e.defaultPrevented||e.isComposing||e.shiftKey||e.altKey||!(e.key==='F5'||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='r')))return;if(!draftEnabled||!hasDraftContent()||state.busy||state.starting||state.loading||restoring)return;e.preventDefault();if(refreshing)return;refreshing=true;try{while(draftRevision!==draftSavedRevision||state.wordDirty){if(!draftEnabled)throw Error('Tự lưu đã tắt');await persistDraft();}location.reload();}catch(err){draftMessage('Không thể lưu trước khi tải lại: '+err.message);notify('Chưa lưu phiên. Hãy thử Lưu ngay trước khi tải lại.');}finally{refreshing=false;}});
addEventListener('beforeunload',e=>{if(state.busy||state.loading||state.wordDirty||hasDraftContent()&&draftRevision!==draftSavedRevision){e.preventDefault();e.returnValue='';}});
act('reset', async () => {
  if (state.busy||state.starting) return;
  if (!confirm('Xóa dữ liệu và mẫu của phiên Mail Merge này?')) return;
  state.renderId++;
  try {
    await state.pdfTask?.destroy();
  } catch {}
  clearUrls();
  clearTimeout(draftTimer);await draftChain;try{await Recovery.deleteDraft();}catch(e){if(!confirm('Không truy cập được bộ nhớ lưu phiên. Vẫn xóa phiên hiện tại?'))return;}
  state.template=null;state.sheets=[];state.wordDirty=false;draftSavedRevision=draftRevision;
  location.reload();
});
addEventListener('pagehide', (e) => {
  if(e.persisted)return;
  for (const u of state.urls) URL.revokeObjectURL(u);
});
