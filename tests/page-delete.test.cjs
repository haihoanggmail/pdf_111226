// Regression: page selection, deletion, undo, and real PDF export on both save paths.
const assert = require('node:assert/strict');
const {fs,vm,baseCtx,load,makeWorker,makePdf,ROOT,LEG} = require('./helpers.cjs');
const core = fs.readFileSync(LEG+'10-core.js','utf8');
const section = (a,b) => core.slice(core.indexOf(a),core.indexOf(b,core.indexOf(a)));
(async()=>{
 const elements = new Map(); const alerts=[]; let confirmOk=true, renders=0, downloaded=null;
 const el=id=>{if(!elements.has(id))elements.set(id,{value:'',checked:false,disabled:false});return elements.get(id);};
 const ctx=baseCtx({document:{getElementById:el,createElement:()=>({click(){}})},alert:m=>alerts.push(m),confirm:()=>confirmOk,Blob,URL:{createObjectURL:b=>{downloaded=b;return 'blob:test'},revokeObjectURL(){}},setTimeout:()=>0,renderGrid:()=>renders++});
 load(ctx,ROOT+'public/vendor/pdf-lib.min.js');
 vm.runInContext(`let originalPdfBytes = null, pageOrder=[], pageRotations=[], pageMirrors=[], historyStack=[], dragSourceIndex=null, mainFileName='test';\n`+section('function saveToHistory()', 'async function loadPDF(')+section('function parsePageSelection(', 'function updateViewMode(')+section('function hexToRgb(', 'async function savePDF(')+section('function drawRebuiltPageNumber(', 'let mergeFilesArray =')+`\nthis.reset=()=>{pageOrder=[0,1,2,3,4,5];pageRotations=[0,90,180,270,0,90];pageMirrors=[false,true,false,false,true,false];historyStack=[];originalPdfBytes=new Uint8Array([1]);};this.state=()=>JSON.stringify({pageOrder,pageRotations,pageMirrors,history:historyStack.length});this.setBytes=b=>originalPdfBytes=new Uint8Array(b);`,ctx);
 const parse=(s,n=6,allow=true)=>Array.from(ctx.parsePageSelection(s,n,allow));
 assert.deepEqual(parse('1,2,5'),[0,1,4]);assert.deepEqual(parse('3-5'),[2,3,4]);assert.deepEqual(parse(' 2, 3 - 5, 4, 2 '),[1,2,3,4]);assert.deepEqual(parse(''),[0,1,2,3,4,5]);
 for(const s of ['','0','7','2-1','1,','2.5','1e0','1-99999999999999999','1,,2','1-2-3','-1','2,foo'])assert.throws(()=>parse(s,6,false));
 console.log('PASS selection: mixed ranges, duplicates, invalid input, empty-delete guard');
 ctx.reset();const before=ctx.state();el('pages-input').value='1-6';ctx.deleteSelectedPages();assert.equal(ctx.state(),before);
 el('pages-input').value='1,2,5';confirmOk=false;ctx.deleteSelectedPages();assert.equal(ctx.state(),before);
 confirmOk=true;ctx.deleteSelectedPages();assert.deepEqual(JSON.parse(ctx.state()),{pageOrder:[2,3,5],pageRotations:[180,270,90],pageMirrors:[false,false,false],history:1});assert.equal(el('pages-input').value,'');
 ctx.undo();assert.equal(ctx.state(),before);
 el('pages-input').value='3-5';ctx.deleteSelectedPages();assert.deepEqual(JSON.parse(ctx.state()).pageOrder,[0,1,5]);el('pages-input').value='2';await ctx.rotate(90);assert.deepEqual(JSON.parse(ctx.state()).pageRotations,[0,180,90]);
 console.log('PASS deletion: reject all/cancel, preserve rotations/mirrors, undo, operate on current indices');
 // Exercise the real renderGrid control flow with a small PDF.js/DOM stub.
 const getCalls=[]; const destroyed=[];
 const makeEl=()=>({style:{},children:[],value:'',appendChild(c){this.children.push(c)},addEventListener(){},setAttribute(){},getContext(){return {}}});
 const dom=new Map(); const get=id=>{if(!dom.has(id))dom.set(id,makeEl());return dom.get(id)};
 get('view-mode').value='all';
 const previewCtx=baseCtx({document:{getElementById:get,createElement:makeEl,querySelectorAll:()=>[]},pdfjsLib:{getDocument:()=>({promise:Promise.resolve({numPages:6,async getPage(i){getCalls.push(i);return {getViewport:()=>({width:100,height:100}),render:()=>({promise:Promise.resolve()})}},async destroy(){destroyed.push(true)}})})},setupWatermarkDragging(){},updateWatermarkStyles(){},handleDragStart(){},handleDragOver(){},handleDragEnter(){},handleDragLeave(){},handleDrop(){},handleDragEnd(){}});
 vm.runInContext(`let originalPdfBytes=new Uint8Array([1]),currentRenderTaskId=0,currentPageStartIndex=5,pageOrder=[0,2,5],pageRotations=[0,90,180],pageMirrors=[false,false,true];\n`+section('async function renderGrid()', 'function hexToRgb('),previewCtx);
 await previewCtx.renderGrid();assert.deepEqual(getCalls,[1,3,6]);assert.equal(get('page-count-status').textContent,'3 trang hiện có / 6 trang gốc');assert.equal(get('grid-container').children[2].children[1].innerText,'Trang 3 (gốc 6) (Lật)');assert.equal(destroyed.length,1);
 console.log('PASS preview control flow: subset, current/original labels, all-view reset, document disposal');

 const a=await makePdf([[200,300],[210,310],[220,320],[230,330],[240,340],[250,350]]);
 const open=b=>a.PDFLib.PDFDocument.load(a.fix(b));
 for (const renumber of [false,true]) {
  const w=makeWorker();w.send({id:1,op:'rebuild',payload:{bytes:a.bytes.slice(),pageOrder:[5,2,0,3],rotations:[90,180,0,270],mirrors:[false,false,false,false],renumber}});
  const b=new Uint8Array((await w.done(1)).bytes);const d=await open(b);
  assert.deepEqual(Array.from(d.getPages(),p=>p.getWidth()),[250,220,200,230]);assert.deepEqual(Array.from(d.getPages(),p=>p.getRotation().angle),[90,180,0,270]);
  const hasFont=p=>!!p.node.Resources().lookupMaybe(a.PDFLib.PDFName.of('Font'),a.PDFLib.PDFDict)?.keys().length;
  assert.equal(d.getPages().every(hasFont),renumber);
  if(process.env.PAGE_TEST_OUTPUT)fs.writeFileSync(process.env.PAGE_TEST_OUTPUT+'/worker-'+renumber+'.pdf',b);
 }
 ctx.setBytes(a.bytes);el('main-renumber').checked=true;el('wm-enable').checked=false;
 await ctx._savePDFCoreMain();const b=new Uint8Array(await downloaded.arrayBuffer());const d=await open(b);
 assert.deepEqual(Array.from(d.getPages(),p=>p.getWidth()),[200,210,250]);assert.deepEqual(Array.from(d.getPages(),p=>p.getRotation().angle),[0,180,90]);
 if(process.env.PAGE_TEST_OUTPUT)fs.writeFileSync(process.env.PAGE_TEST_OUTPUT+'/main-true.pdf',b);
 assert.equal(section('function drawRebuiltPageNumber(', 'async function _savePDFCoreMain(').trim(),fs.readFileSync(LEG+'pdf-ops.worker.js','utf8').split('function drawRebuiltPageNumber(')[1].split('// ---------- Dựng lại PDF:')[0].trim().replace(/^/,'function drawRebuiltPageNumber('));
 console.log('PASS actual PDF: page order, rotation, numbering on/off, main fallback');
})().catch(e=>{console.error(e);process.exitCode=1});
