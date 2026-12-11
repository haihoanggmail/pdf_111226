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
assert.throws(()=>E.records({rows:[['A','a'],['1','2']]},1),/trùng/);
const f=await E.sampleFiles(),data=await E.readData(f.data),r=E.records(data[0],1);assert.equal(r.rows.length,3);assert.equal(r.rows[0].values.HoTen,'Nguyễn Văn An');
const bytes=new Uint8Array(await f.template.arrayBuffer()),info=await E.inspectPDF(bytes);assert.equal(info.pages.length,1);
const positions=['MaKH','HoTen','SanPham'].map((col,i)=>({col,page:0,x:160,y:140+i*50,width:380,size:12,font:'roboto',color:'#000000',bold:false,align:'left',fit:'shrink'}));
const group=await PDFLib.PDFDocument.create();for(const rec of r.rows){const b=await E.mergePDF(bytes,rec.values,positions,{});await E.appendPDF(group,b,true);}assert.equal(group.getPageCount(),6);
const out=await group.save();assert.equal((await PDFLib.PDFDocument.load(out)).getPageCount(),6);
const formDoc=await PDFLib.PDFDocument.create(),p=formDoc.addPage(),form=formDoc.getForm(),text=form.createTextField('HoTen');text.addToPage(p,{x:50,y:600,width:250,height:30});const checkbox=form.createCheckBox('DongY');checkbox.addToPage(p,{x:50,y:550,width:20,height:20});const filled=await E.mergePDF(await formDoc.save(),{HoTen:'Nguyễn Văn An',DongY:'1'},[],{HoTen:'HoTen',DongY:'DongY'});assert.equal((await PDFLib.PDFDocument.load(filled)).getForm().getFields().length,0);
console.log('PASS CSV, XLSX sample, PDF overlay Vietnamese, PDF merge and duplex, AcroForm flatten');
// Optional DOM implementation for testing Word in Node. Browser uses native XML DOM.
const require=createRequire(import.meta.url);let dom;try{dom=require('jsdom');}catch{}
if(dom){const w=new dom.JSDOM('').window;globalThis.DOMParser=w.DOMParser;globalThis.XMLSerializer=w.XMLSerializer;}
else if(process.env.XMLDOM_PATH){const x=require(process.env.XMLDOM_PATH);globalThis.DOMParser=class extends x.DOMParser{parseFromString(...args){const d=super.parseFromString(...args);d.querySelector=()=>null;for(const n of Array.from(d.getElementsByTagName('*'))){Object.defineProperty(n,'children',{get(){return Array.from(this.childNodes).filter(a=>a.nodeType===1);}});n.closest=()=>null;n.remove=function(){this.parentNode?.removeChild(this);};n.before=function(a){this.parentNode.insertBefore(a,this);};n.append=function(a){this.appendChild(a);};n.replaceWith=function(a){this.parentNode.replaceChild(a,this);};const clone=n.cloneNode.bind(n);n.cloneNode=function(...args){const a=clone(...args);Object.defineProperty(a,'children',{get(){return Array.from(this.childNodes).filter(x=>x.nodeType===1);}});a.append=function(n){this.appendChild(n);};for(const c of a.children)c.remove=function(){this.parentNode.removeChild(this);};return a;};}return d;}};globalThis.XMLSerializer=x.XMLSerializer;}
if(globalThis.DOMParser){const z=new JSZip();z.file('[Content_Types].xml','<Types/>');z.file('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Xin {{Ho</w:t></w:r><w:r><w:t>Ten}}!</w:t></w:r></w:p><w:p><w:fldSimple w:instr=" MERGEFIELD MaKH "><w:r><w:t>old</w:t></w:r></w:fldSimple></w:p><w:sectPr/></w:body></w:document>');const orig=await z.generateAsync({type:'uint8array'});assert.deepEqual(await E.inspectWord(orig),['HoTen','MaKH']);const merged=await E.mergeWord(orig,{HoTen:'Nguyễn Văn An',MaKH:'KH001'});const xml=await (await JSZip.loadAsync(merged)).file('word/document.xml').async('string');assert(xml.includes('Nguyễn Văn An')&&xml.includes('KH001')&&!xml.includes('MERGEFIELD'));const pdf=await E.wordPDF(merged);assert.equal((await PDFLib.PDFDocument.load(pdf)).getPageCount(),1);console.log('PASS DOCX split token, simple MERGEFIELD and basic Word PDF');}else console.log('SKIP Word XML test: jsdom not installed');
