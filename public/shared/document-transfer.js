/* Local, same-origin transfer only. No network, no document content in URL. */
(function(g){'use strict';
 const DB='hachihi-document-transfer-v1', STORE='pdf', TTL=30*60*1000, MAX=100*1024*1024;
 const targets=Object.freeze({ocr:'OCR – Nhận diện văn bản',editor:'Chỉnh sửa PDF',main:'Xoay & sắp xếp',merge:'Gộp PDF',word:'PDF sang Word',excel:'PDF sang Excel',compress:'Nén PDF'});
 const validId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
 const validTarget=t=>Object.prototype.hasOwnProperty.call(targets,t);
 function parse(hash){const p=new URLSearchParams(String(hash||'').replace(/^#/,'')),id=p.get('scan-transfer'),tool=p.get('tool');return validId(id)&&validTarget(tool)?{id,tool}:null;}
 function open(){return new Promise((resolve,reject)=>{const q=indexedDB.open(DB,1);q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains(STORE))q.result.createObjectStore(STORE,{keyPath:'id'});};q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error||Error('Không mở được bộ nhớ cục bộ.'));q.onblocked=()=>reject(Error('Kho chuyển tài liệu đang bị khóa.'));});}
 async function transact(work){const db=await open();try{return await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite'),s=tx.objectStore(STORE);let out;tx.oncomplete=()=>resolve(out);tx.onabort=tx.onerror=()=>reject(tx.error||Error('Không lưu được tài liệu tạm.'));try{work(s,v=>{out=v;},tx);}catch(e){try{tx.abort()}catch{}reject(e);}});}finally{db.close();}}
 function sweep(s,done){const q=s.openCursor();let count=0; q.onsuccess=()=>{const c=q.result;if(!c){done(count);return;}if(!Number.isFinite(c.value.expires)||c.value.expires<=Date.now())c.delete();else count++;c.continue();};}
 async function stage(file){if(!(file instanceof Blob)||file.size<5||file.size>MAX)throw Error('PDF chuyển tạm tối đa 100 MiB. Hãy lưu file và mở thủ công nếu lớn hơn.');if(await file.slice(0,5).text()!=='%PDF-')throw Error('File không phải PDF hợp lệ.');const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');const name=(String(file.name||'Tai_lieu.pdf').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,120).replace(/\.pdf$/i,'')||'Tai_lieu')+'.pdf';
  const result=await transact((s,set)=>sweep(s,n=>{if(n>=3){set(false);return;}s.add({id,name,blob:file,expires:Date.now()+TTL});set(true);}));if(!result)throw Error('Đã có 3 file đang chờ chuyển. Hãy mở hoặc hủy một file trước.');return id;}
 async function read(id){if(!validId(id))return null;return transact((s,set)=>sweep(s,()=>{const q=s.get(id);q.onsuccess=()=>{const v=q.result;set(v&&v.expires>Date.now()&&v.blob instanceof Blob?new File([v.blob],v.name,{type:'application/pdf'}):null);};}));}
 async function remove(id){if(!validId(id))return;await transact((s,set)=>sweep(s,()=>{s.delete(id);set(true);}));}
 async function purge(){await transact((s,set)=>sweep(s,()=>set(true)));}
 g.HDocumentTransfer={targets,validId,validTarget,parse,stage,read,remove,purge,TTL,MAX};
})(globalThis);
