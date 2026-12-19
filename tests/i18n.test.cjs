const ROOT=require('path').resolve(__dirname,'..')+'/';
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const PUB=ROOT+'public/';
const order=[],queue=[];
const labels=['Tổ chức trang PDF','So sánh hai PDF','Giới thiệu & hướng dẫn','Cài đặt','Tìm công cụ…'];
const elements=labels.map((label)=>{
  const el={nodeType:1,nodeName:'SPAN',attrs:{title:label,'aria-label':label},firstChild:null,nextSibling:null,
    closest(){return null},getAttribute(k){return this.attrs[k]||null},setAttribute(k,v){this.attrs[k]=v;}};
  el.firstChild={nodeType:3,nodeValue:label,parentNode:el,nextSibling:null};
  return el;
});
elements.forEach((el,i)=>el.nextSibling=elements[i+1]||null);
const body={nodeType:1,nodeName:'BODY',firstChild:elements[0],getAttribute(){return null},closest(){return null},querySelectorAll(){return elements;},prepend(){}};
const ctx={console,setTimeout,clearTimeout,Promise,localStorage:{getItem:()=>null,setItem:()=>{}},navigator:{language:'vi'},MutationObserver:function(){this.observe=()=>{}},WeakMap};
ctx.window=ctx;ctx.globalThis=ctx;
ctx.document={readyState:'complete',documentElement:{lang:'',getAttribute:()=>'light'},body,getElementById:()=>null,addEventListener(){},createTreeWalker:()=>{let n=0;return {nextNode:()=>elements[n++]?.firstChild||null}},
  createElement:()=>({style:{},appendChild(){},setAttribute(){}}),
  head:{appendChild:(s)=>{ if(s.src){ queue.push(s)} }}};
vm.createContext(ctx);
setInterval(()=>{while(queue.length){const s=queue.shift();order.push(s.src);vm.runInContext(fs.readFileSync(PUB+s.src,'utf8'),ctx);s.onload();}},10).unref();
vm.runInContext(fs.readFileSync(PUB+'legacy/80-g.js','utf8'),ctx);
(async()=>{
  const I=ctx.PDFTOOL_I18N;
  assert.equal(order.length,0);
  I.setLang('vi');assert.equal(order.length,0);
  I.setLang('en');assert.equal(I.lang,'vi');
  I.setLang('fr'); // a quick second choice must win while dictionaries load
  await new Promise(r=>setTimeout(r,150));
  assert.equal(I.lang,'fr');
  assert.equal(order.join(),['legacy/90-i18n-a.js','legacy/91-i18n-b.js','legacy/92-i18n-ribbon.js','legacy/93-i18n-ui.js','legacy/94-i18n-v2.js'].join());
  const Lctx={PDFTOOL_I18N:I,console};vm.createContext(Lctx);vm.runInContext(fs.readFileSync(PUB+'legacy/navigation.js','utf8'),Lctx);const L=Lctx.HNavLogic;
  assert.equal(I.translate('So sánh hai PDF'),'Comparer deux PDF');
  assert.equal(L.search(L.CATALOG,'compresser')[0].id,'compress');
  assert.equal(L.search(L.CATALOG,'nén')[0].id,'compress');
  assert.equal(L.search(L.CATALOG,'signer')[0].id,'sign');
  for(const lang of ['fr','en','zh','ja','es','vi']){
    I.setLang(lang);assert.equal(I.lang,lang);assert.equal(ctx.document.documentElement.lang,lang);
    for(const el of elements){
      const source=labels[elements.indexOf(el)],expected=I.translate(source);
      assert.equal(el.firstChild.nodeValue,expected,lang+' text '+source);
      assert.equal(el.attrs.title,expected,lang+' title '+source);
      assert.equal(el.attrs['aria-label'],expected,lang+' aria '+source);
    }
    for(const it of [...L.CATALOG,...L.GROUPS]){
      if(lang!=='vi')assert.notEqual(I.translate(it.label),it.label,lang+': '+it.label);
      else assert.equal(I.translate(it.label),it.label);
    }
    console.log('PASS navigation text, title, aria, catalog',lang);
  }
  assert.equal(order.length,5);
  console.log('PASS lazy packs, latest locale, French and Vietnamese search, restore original, all six languages');
  process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
