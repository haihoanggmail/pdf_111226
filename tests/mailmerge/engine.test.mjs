import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const root=new URL('../../public/',import.meta.url);
// Run exactly the UMD libraries shipped to the browser, with no network.
globalThis.window=globalThis;globalThis.self=globalThis;
for(const name of ['vendor/pdf-lib.min.js','vendor/jszip.min.js','vendor/exceljs.min.js','vendor/fontkit.umd.min.js','legacy/fonts-data.js'])vm.runInThisContext(fs.readFileSync(new URL(name,root),'utf8'),{filename:name});
const E=await import('../../public/mailmerge/engine.js');
assert.equal(E.safeName('CON'),'_CON');assert.equal(E.safeName('Test. '),'Test');assert.equal(E.fill('{{constructor}}',{}),'');
assert.deepEqual(E.csvRows('A,B\r\n"a,b","c""d"\r\n'),[['A','B'],['a,b','c"d']]);
assert.deepEqual(E.records({rows:[['A','a'],['1','2']]},1).cols,['A','a_2']);
const f=await E.sampleFiles(),data=await E.readData(f.data),r=E.records(data[0],1);assert.equal(r.rows.length,3);assert.equal(r.rows[0].values.HoTen,'Nguyễn Văn An');
const bytes=new Uint8Array(await f.template.arrayBuffer()),info=await E.inspectPDF(bytes);assert.equal(info.pages.length,1);
const positions=['MaKH','HoTen','SanPham'].map((col,i)=>({col,page:0,x:160,y:140+i*50,width:380,size:12,font:'roboto',color:'#000000',bold:false,align:'left',fit:'shrink'}));
const group=await PDFLib.PDFDocument.create();for(const rec of r.rows){const b=await E.mergePDF(bytes,rec.values,positions,{});await E.appendPDF(group,b,true);}assert.equal(group.getPageCount(),6);
const out=await group.save();assert.equal((await PDFLib.PDFDocument.load(out)).getPageCount(),6);
const formDoc=await PDFLib.PDFDocument.create(),p=formDoc.addPage(),form=formDoc.getForm(),text=form.createTextField('HoTen');text.addToPage(p,{x:50,y:600,width:250,height:30});const checkbox=form.createCheckBox('DongY');checkbox.addToPage(p,{x:50,y:550,width:20,height:20});const filled=await E.mergePDF(await formDoc.save(),{HoTen:'Nguyễn Văn An',DongY:'1'},[],{HoTen:'HoTen',DongY:'DongY'});assert.equal((await PDFLib.PDFDocument.load(filled)).getForm().getFields().length,0);
console.log('PASS CSV, XLSX sample, PDF overlay Vietnamese, PDF merge and duplex, AcroForm flatten');
// Unified tests adapted from the chief engineer's suite, asserting stricter semantics.
const F=await import('../../public/mailmerge/formatter.js');
const M=await import('../../public/mailmerge/field-mapping.js');
const checks=[];const test=async(name,fn)=>{await fn();checks.push(name);console.log('PASS unified: '+name);};
await test('Vietnamese normalization',()=>assert.equal(F.normKey('Đơn_giá'),'dongia'));
await test('UTC date + time',()=>assert.equal(F.formatDate(new Date(Date.UTC(2026,0,2,14,30))),'02/01/2026 14:30'));
await test('currency grouping',()=>assert.equal(F.formatNumber(1234567,'#,##0'),'1.234.567'));
await test('percentage',()=>assert.equal(F.formatNumber(.256,'0.0%'),'25,6%'));
await test('leading zeros including cached formulas',()=>assert.equal(F.cellToText({formula:'A1',result:123},'000000'),'000123'));
await test('rich text and hyperlink',()=>{assert.equal(F.cellToText({richText:[{text:'a'},{text:'b'}]}),'ab');assert.equal(F.cellToText({text:'abc',hyperlink:'https://example.com'}),'abc');});
await test('range selection sorted/dedup',()=>assert.deepEqual(F.parseRowSelection('5, 1 - 3, 2',5),[0,1,2,4]));
await test('out-of-range rejected',()=>{for(const x of ['0','8-99','abc','1e4'])assert.throws(()=>F.parseRowSelection(x,10));});
await test('quoted CSV delimiter',()=>assert.deepEqual(E.csvRows('"a,b";c\n"x;1";"he said ""hi"""'),[['a,b','c'],['x;1','he said "hi"']]));
await test('unclosed CSV rejected',()=>assert.throws(()=>E.csvRows('a,b\n"x,2'),/chưa đóng/));
await test('TSV',async()=>assert.deepEqual((await E.readData(new File(['A\tB\n001\tx,y'],'test.tsv')))[0].rows,[['A','B'],['001','x,y']]));
await test('XLSM loading (xlsx-compatible data container)',async()=>{const x=await E.readData(new File([await f.data.arrayBuffer()],'test.xlsm'));assert.equal(x[0].rows.length,4);});
await test('actual workbook number formats',async()=>{const wb=new ExcelJS.Workbook(),ws=wb.addWorksheet('Test');ws.addRows([['Money','ID','Percent','Date'],[1234567,123,.256,new Date(Date.UTC(2026,0,2,14,30))]]);['#,##0','000000','0.0%','dd/mm/yyyy hh:mm'].forEach((fmt,i)=>ws.getCell(2,i+1).numFmt=fmt);const d=await E.readData(new File([await wb.xlsx.writeBuffer()],'format.xlsx'));assert.deepEqual(d[0].rows[1],['1.234.567','000123','25,6%','02/01/2026 14:30']);});
await test('empty/duplicate headings without losing collisions',()=>{const r=E.records({rows:[['Tên','','Tên','Tên_2'],['a','b','c','d'],['','','',''],['e','f','g','h']]},1);assert.deepEqual(r.cols,['Tên','Cot2','Tên_3','Tên_2']);assert.equal(r.rows[1].id,4);assert.equal(r.rows[0].values['Tên_3'],'c');assert.equal(r.renamed.length,2);});
await test('auto mapping exact and accentless',()=>{const x=M.suggestMapping(['HoTen','NgaySinh','Don_Gia'],['Họ tên','Ngày sinh','Đơn giá']);assert.deepEqual({...x.mapping},{HoTen:'Họ tên',NgaySinh:'Ngày sinh',Don_Gia:'Đơn giá'});});
await test('ambiguous and partial mapping suggestion only',()=>{const x=M.suggestMapping(['HoTen','Ma'],['Họ tên','Ho_Ten','Mã KH']);assert.equal(x.mapping.HoTen,undefined);assert.deepEqual(x.suggestions.HoTen,['Họ tên','Ho_Ten']);const y=M.suggestMapping(['MaKH'],['Mã KH cũ']);assert.equal(y.mapping.MaKH,undefined);assert.deepEqual(y.suggestions.MaKH,['Mã KH cũ']);});
const advanced=await PDFLib.PDFDocument.create(),pg=advanced.addPage(),af=advanced.getForm();
af.createTextField('HoTen').addToPage(pg,{x:20,y:650,width:220,height:25});af.createCheckBox('DongY').addToPage(pg,{x:20,y:610,width:20,height:20});const dd=af.createDropdown('Loai');dd.addOptions(['Mới','Cũ']);dd.addToPage(pg,{x:20,y:560,width:100,height:25});const radio=af.createRadioGroup('GioiTinh');radio.addOptionToPage('Nam',pg,{x:20,y:500,width:20,height:20});radio.addOptionToPage('Nữ',pg,{x:60,y:500,width:20,height:20});const advancedBytes=await advanced.save();const fm={HoTen:'Name',DongY:'Agree',Loai:'Type',GioiTinh:'Gender'};const v={Name:'Nguyễn Văn Ánh',Agree:'Có',Type:'moi',Gender:'nu'};
await test('editable PDF Form, Vietnamese and options',async()=>{const b=await E.mergePDF(advancedBytes,v,[],fm,{flatten:false});const form=(await PDFLib.PDFDocument.load(b)).getForm();assert.equal(form.getTextField('HoTen').getText(),v.Name);assert(form.getCheckBox('DongY').isChecked());assert.deepEqual(form.getDropdown('Loai').getSelected(),['Mới']);assert.equal(form.getRadioGroup('GioiTinh').getSelected(),'Nữ');});
await test('invalid option is a row error',async()=>assert.rejects(()=>E.mergePDF(advancedBytes,{...v,Type:'Hỏng'},[],fm),/Trường Loai/));
await test('invalid checkbox is a row error',async()=>assert.rejects(()=>E.mergePDF(advancedBytes,{...v,Agree:'???'},[],fm),/Trường DongY/));
await test('flatten output remains printable',async()=>{const b=await E.mergePDF(advancedBytes,v,[],fm);const d=await PDFLib.PDFDocument.load(b);assert.equal(d.getForm().getFields().length,0);assert.equal(d.getPageCount(),1);});
await test('preflight shares real font widths',async()=>{const check=await E.checkPDFRows(bytes,[{id:2,values:{HoTen:'An'}},{id:3,values:{HoTen:'Rất dài '.repeat(100)}}],[{...positions[1],width:30,fit:'error'}],{});assert.equal(check.checked,2);assert.equal(check.totalErrors,1);assert.equal(check.errors[0].id,3);});
await test('preflight validates form options without producing PDFs',async()=>{const check=await E.checkPDFRows(advancedBytes,[{id:2,values:v},{id:3,values:{...v,Type:'Sai'}}],[],fm);assert.equal(check.totalErrors,1);assert.equal(check.errors[0].id,3);});
console.log('Unified checks: '+checks.length+' PASS');
// Optional DOM implementation for testing Word in Node. Browser uses native XML DOM.
const require=createRequire(import.meta.url);let dom;try{dom=require('jsdom');}catch{}
if(dom){const w=new dom.JSDOM('').window;globalThis.DOMParser=w.DOMParser;globalThis.XMLSerializer=w.XMLSerializer;}
else if(process.env.XMLDOM_PATH){const x=require(process.env.XMLDOM_PATH);globalThis.DOMParser=class extends x.DOMParser{parseFromString(...args){const d=super.parseFromString(...args);d.querySelector=()=>null;for(const n of Array.from(d.getElementsByTagName('*'))){Object.defineProperty(n,'children',{get(){return Array.from(this.childNodes).filter(a=>a.nodeType===1);}});n.closest=()=>null;n.remove=function(){this.parentNode?.removeChild(this);};n.before=function(a){this.parentNode.insertBefore(a,this);};n.append=function(a){this.appendChild(a);};n.replaceWith=function(a){this.parentNode.replaceChild(a,this);};const clone=n.cloneNode.bind(n);n.cloneNode=function(...args){const a=clone(...args);Object.defineProperty(a,'children',{get(){return Array.from(this.childNodes).filter(x=>x.nodeType===1);}});a.append=function(n){this.appendChild(n);};for(const c of a.children)c.remove=function(){this.parentNode.removeChild(this);};return a;};}return d;}};globalThis.XMLSerializer=x.XMLSerializer;}
if(globalThis.DOMParser){const z=new JSZip();z.file('[Content_Types].xml','<Types/>');z.file('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Xin {{Ho</w:t></w:r><w:r><w:t>Ten}}!</w:t></w:r></w:p><w:p><w:fldSimple w:instr=" MERGEFIELD MaKH "><w:r><w:t>old</w:t></w:r></w:fldSimple></w:p><w:sectPr/></w:body></w:document>');const orig=await z.generateAsync({type:'uint8array'});assert.deepEqual(await E.inspectWord(orig),['HoTen','MaKH']);const merged=await E.mergeWord(orig,{HoTen:'Nguyễn Văn An',MaKH:'KH001'});const xml=await (await JSZip.loadAsync(merged)).file('word/document.xml').async('string');assert(xml.includes('Nguyễn Văn An')&&xml.includes('KH001')&&!xml.includes('MERGEFIELD'));const pdf=await E.wordPDF(merged);assert.equal((await PDFLib.PDFDocument.load(pdf)).getPageCount(),1);console.log('PASS DOCX split token, simple MERGEFIELD and basic Word PDF');}else console.log('SKIP Word XML test: jsdom not installed');
// Simulate failure while appending duplex padding: no partial page remains in the group.
const rollback=await PDFLib.PDFDocument.create();rollback.addPage();const add=rollback.addPage.bind(rollback);let adds=0;rollback.addPage=(...args)=>{if(++adds===2)throw Error('simulated addPage failure');return add(...args);};
await assert.rejects(()=>E.appendPDF(rollback,bytes,true),/simulated/);assert.equal(rollback.getPageCount(),1);rollback.addPage=add;await E.appendPDF(rollback,bytes,true);assert.equal(rollback.getPageCount(),3);console.log('PASS failed PDF append rolls back pages; retry succeeds');
