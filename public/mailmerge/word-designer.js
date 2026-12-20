// A local DOCX field editor. Only simple text runs are modified; all other XML and ZIP parts are preserved.
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main', XML='http://www.w3.org/XML/1998/namespace';
const children=(n,k)=>Array.from(n?.children||[]).filter(x=>x.namespaceURI===W&&(!k||x.localName===k));
const first=(n,k)=>children(n,k)[0];
const attr=(n,k)=>n?.getAttributeNS(W,k)||'';
const make=(d,k)=>d.createElementNS(W,'w:'+k);
const set=(n,k,v)=>n.setAttributeNS(W,'w:'+k,String(v));
const txt=(r)=>first(r,'t')?.textContent||'';
const simple=(r)=>r.localName==='r'&&children(r,'t').length<=1&&Array.from(r.children).every(x=>x.namespaceURI===W&&['rPr','t'].includes(x.localName));
const token=/^\{\{\s*([^{}]+?)\s*\}\}$/;
function newRun(p,source,text){const r=make(p.ownerDocument,'r');if(first(source,'rPr'))r.append(first(source,'rPr').cloneNode(true));const t=make(p.ownerDocument,'t');t.setAttributeNS(XML,'xml:space','preserve');t.textContent=text;r.append(t);return r;}
export function replaceText(p,start,end,key){
 const runs=children(p,'r');const joined=runs.map(txt).join('');if(Array.from(p.children).some(n=>n.namespaceURI!==W||!['pPr','r','proofErr','bookmarkStart','bookmarkEnd'].includes(n.localName))||runs.some(r=>!simple(r)))throw Error('Đoạn có đối tượng hoặc trường Word phức tạp; hãy chọn đoạn văn bản thường.');
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<start||end>runs.map(txt).join('').length)throw Error('Vị trí Word không hợp lệ');
 let pos=0,hit=[];for(const r of runs){const t=txt(r),a=pos,b=pos+t.length;pos=b;if(start===end?(start>=a&&start<=b&&!hit.length):(start<b&&end>a))hit.push({r,t,a,b});}
 if([...joined.matchAll(/\{\{[^{}]+\}\}/g)].some(m=>start===end?start>m.index&&start<m.index+m[0].length:start<m.index+m[0].length&&end>m.index))throw Error('Không chèn đè lên trường đã có. Chọn trường và xóa trước.');
 const field=newRun(p,hit[0]?.r,'{{'+key+'}}');
 if(!hit.length){p.append(field);return field;}
 const a=hit[0],b=hit.at(-1),before=a.t.slice(0,start-a.a),after=b.t.slice(end-b.a);
 if(before)a.r.before(newRun(p,a.r,before));a.r.before(field);if(after)b.r.after(newRun(p,b.r,after));for(const h of hit)h.r.remove();return field;
}
export function formatRun(r,prop,value){
 const p=r.parentNode,d=r.ownerDocument;let rp=first(r,'rPr');if(!rp){rp=make(d,'rPr');r.prepend(rp);}
 function put(parent,k,attrs){let n=first(parent,k);if(!n){n=make(d,k);parent.append(n);}for(const [a,v] of Object.entries(attrs))set(n,a,v);}
 if(prop==='font'){if(value==='inherit'){first(rp,'rFonts')?.remove();return;}const f={roboto:'Arial',tinos:'Times New Roman',bevietnam:'Be Vietnam Pro'}[value];if(f)put(rp,'rFonts',{ascii:f,hAnsi:f,eastAsia:f,cs:f});}
 if(prop==='size'){put(rp,'sz',{val:Math.round(value*2)});put(rp,'szCs',{val:Math.round(value*2)});}
 if(prop==='bold')put(rp,'b',{val:value?'1':'0'});
 if(prop==='color')put(rp,'color',{val:value.slice(1).toUpperCase()});
 if(prop==='align'){let pp=first(p,'pPr');if(!pp){pp=make(d,'pPr');p.prepend(pp);}put(pp,'jc',{val:value});}
}
function cssRun(span,r){const pr=first(r,'rPr'),sz=Number(attr(first(pr,'sz'),'val'))/2,f=attr(first(pr,'rFonts'),'ascii'),c=attr(first(pr,'color'),'val');if(sz>=5&&sz<=100)span.style.fontSize=sz+'pt';if(f)span.style.fontFamily=f;if(/^[0-9a-f]{6}$/i.test(c))span.style.color='#'+c;if(first(pr,'b')&&!['0','false','off'].includes(attr(first(pr,'b'),'val')))span.style.fontWeight='700';if(first(pr,'i')&&!['0','false','off'].includes(attr(first(pr,'i'),'val')))span.style.fontStyle='italic';}
export async function createWordDesigner(bytes,root,onSelect,multiMode=()=>false,readOnly=false){
 const zip=await JSZip.loadAsync(bytes),parts=[];for(const path of Object.keys(zip.files).filter(n=>/^word\/(document|header\d+|footer\d+)\.xml$/.test(n)).sort((a,b)=>a==='word/document.xml'?-1:b==='word/document.xml'?1:a.localeCompare(b))){const xml=await zip.file(path).async('string');if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('XML không an toàn');const doc=new DOMParser().parseFromString(xml,'application/xml');if(doc.querySelector('parsererror'))throw Error('DOCX XML không hợp lệ');parts.push({path,doc});}
 if(!parts.length)throw Error('DOCX không hợp lệ');
 let target=null, selected=new Set(), changed=new Set();const partOf=new Map(parts.map(x=>[x.doc,x]));const dirty=r=>changed.add(partOf.get(r.ownerDocument));
 function select(r,multi){if(!multi)selected.clear();if(multi&&selected.has(r))selected.delete(r);else selected.add(r);highlight();onSelect();}
 function highlight(){for(const n of root.querySelectorAll('.word-field'))n.classList.toggle('picked',selected.has(n._run));}
 function render(){root.replaceChildren();target=null;for(const {path,doc} of parts){const section=document.createElement('section');section.className='word-part';if(path!=='word/document.xml'){const h=document.createElement('div');h.className='word-part-label';h.textContent=path.includes('header')?'Đầu trang':'Chân trang';section.append(h);}function block(n,host){if(n.namespaceURI!==W)return;switch(n.localName){case 'p':{const p=document.createElement('div');p.className='word-paragraph';p._paragraph=n;p.tabIndex=0;const al=attr(first(first(n,'pPr'),'jc'),'val');if(['left','right','center','justify'].includes(al))p.style.textAlign=al;const editable=Array.from(n.children).every(x=>x.namespaceURI===W&&['pPr','r','proofErr','bookmarkStart','bookmarkEnd'].includes(x.localName))&&children(n,'r').every(simple);if(editable){for(const r of children(n,'r')){const s=document.createElement('span');s.textContent=txt(r);cssRun(s,r);if(!readOnly&&token.test(txt(r))){s.className='word-field';s._run=r;s.onclick=e=>{e.stopPropagation();if(readOnly)return;select(r,e.ctrlKey||e.metaKey||e.shiftKey||multiMode());target=null;};}p.append(s);}if(!p.textContent)p.append(document.createElement('br'));p.onpointerup=(event)=>{if(readOnly)return;const sel=getSelection();if(!sel?.rangeCount)return;const range=sel.getRangeAt(0);if(!p.contains(range.startContainer)||!p.contains(range.endContainer)){if(range.collapsed){target={p:n,start:p.textContent.length,end:p.textContent.length};}else target=null;return;}const a=document.createRange();a.selectNodeContents(p);a.setEnd(range.startContainer,range.startOffset);const b=document.createRange();b.selectNodeContents(p);b.setEnd(range.endContainer,range.endOffset);target={p:n,start:a.toString().length,end:b.toString().length};for(const q of root.querySelectorAll('.word-target'))q.classList.remove('word-target');p.classList.add('word-target');};p.onfocus=()=>{if(readOnly)return;if(!target||target.p!==n)target={p:n,start:p.textContent.length,end:p.textContent.length};};}else{p.classList.add('word-readonly');p.textContent=Array.from(n.getElementsByTagNameNS(W,'t')).map(t=>t.textContent).join('')||'[Đối tượng Word]';p.title='Đoạn phức tạp: giữ nguyên khi xuất DOCX';p.onclick=()=>{target=null;};}host.append(p);break;}case 'tbl':{const table=document.createElement('table');table.className='word-table';for(const tr of children(n,'tr')){const row=table.insertRow();for(const tc of children(tr,'tc')){const cell=row.insertCell();const span=Number(attr(first(first(tc,'tcPr'),'gridSpan'),'val'));if(span>1&&span<100)cell.colSpan=span;for(const ch of Array.from(tc.children))block(ch,cell);}}host.append(table);break;}default:if(['document','body','hdr','ftr','sdt','sdtContent'].includes(n.localName))for(const ch of Array.from(n.children))block(ch,host);}}
 block(doc.documentElement,section);root.append(section);}highlight();}
 // Snapshot only affected paragraphs, preserving their identity across successive undo operations.
 function targetAt(x,y,hit){
  target=null;if(readOnly)return false;
  const p=hit?.closest?.('.word-paragraph');if(!p||!root.contains(p)||p.classList.contains('word-readonly')||!p._paragraph)return false;
  if(!p.textContent){target={p:p._paragraph,start:0,end:0};return true;}
  let node,offset;const pos=document.caretPositionFromPoint?.(x,y);if(pos){node=pos.offsetNode;offset=pos.offset;}else{const r=document.caretRangeFromPoint?.(x,y);if(r){node=r.startContainer;offset=r.startOffset;}}
  if(!node||!p.contains(node))return false;
  try{const r=document.createRange();r.selectNodeContents(p);r.setEnd(node,offset);const i=r.toString().length;target={p:p._paragraph,start:i,end:i};return true;}catch{return false;}
 }
 function snapshot(inserting=false){
   const paragraphs=[...new Set(inserting?(target?[target.p]:[]):[...selected].map(r=>r.parentNode))];
   const copies=paragraphs.map(p=>({p,copy:p.cloneNode(true)}));
   return ()=>{for(const {p,copy} of copies){p.replaceChildren(...Array.from(copy.childNodes,n=>n.cloneNode(true)));dirty(p);}selected.clear();render();onSelect();};
 }
 return {render,snapshot,targetAt,selected:()=>[...selected],insert(key){if(!target)throw Error('Bấm vào vị trí Word hoặc bôi đen chữ trước khi chọn cột.');const r=replaceText(target.p,target.start,target.end,key);dirty(r);selected=new Set([r]);render();onSelect();},format(prop,value){for(const r of selected){formatRun(r,prop,value);dirty(r);}render();onSelect();},remove(){for(const r of selected){dirty(r);r.remove();}selected.clear();render();onSelect();},selectAll(){selected=new Set([...root.querySelectorAll('.word-field')].map(n=>n._run));highlight();onSelect();},clear(){selected.clear();highlight();onSelect();},async bytes(){for(const p of changed)zip.file(p.path,new XMLSerializer().serializeToString(p.doc));return zip.generateAsync({type:'uint8array',compression:'DEFLATE'});}};
}
