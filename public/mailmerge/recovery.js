// Same-origin IndexedDB drafts per tab, seven-day expiry on read; no server.
const DB='hachihi-smartmerge-draft-v1', STORE='draft', LEGACY='current', TTL=7*86400000;
let KEY=LEGACY;try{let id=sessionStorage.getItem('hachihi-merge-tab');if(!id){id=crypto.randomUUID();sessionStorage.setItem('hachihi-merge-tab',id);}KEY='tab:'+id;}catch{}
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>{req.result.createObjectStore(STORE);};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Bộ nhớ cục bộ đang bị khóa ở tab khác'));});}
async function operation(mode,fn){const db=await openDB();try{return await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,mode),req=fn(tx.objectStore(STORE));tx.oncomplete=()=>resolve(req.result);tx.onerror=tx.onabort=()=>reject(tx.error||Error('Không thể lưu phiên'));});}finally{db.close();}}
export async function saveDraft(data){return operation('readwrite',s=>s.put({...data,version:1,savedAt:Date.now()},KEY));}
export async function deleteDraft(){return operation('readwrite',s=>s.delete(KEY));}
export async function readDraft(allowLegacy=false){const read=async key=>{const d=await operation('readonly',s=>s.get(key));if(!d)return null;if(d.version!==1||!Number.isFinite(d.savedAt)||Date.now()-d.savedAt>TTL){await operation('readwrite',s=>s.delete(key));return null;}return d;};return await read(KEY)||(allowLegacy&&KEY!==LEGACY?await read(LEGACY):null);}
export async function pruneDrafts(){return operation('readwrite',s=>{const r=s.openCursor();r.onsuccess=()=>{const c=r.result;if(c){if(!Number.isFinite(c.value?.savedAt)||Date.now()-c.value.savedAt>TTL)c.delete();c.continue();}};return r;});}
