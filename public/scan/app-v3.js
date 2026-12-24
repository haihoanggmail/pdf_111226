'use strict';
// V3 enhancements: local storage, worker jobs, smart camera and export.
let db=null, dbFailed=false, autoCapture=storage.get('docscan-auto',false), cardMode=false, scanTimer=null, scanEpoch=0, lastQuad=null, stableFrames=0, lastHash='', lastCaptureAt=0, installPrompt=null, booted=false;
let autoArmed=true, replacementFrames=0, captureSignature=null, lastSignature=null;
let previewCanvas36=null, previewFrame36=-1;
let modeEpoch=0, quickMode=storage.get('docscan-quick-mode',true), quickSaving=false;
let worker=null, workerSeq=0, jobs=new Map(), saveChain=Promise.resolve();
const oldAction=action, oldStop=stopCamera, oldStart=startCamera, oldNewDoc=newDoc, oldRenderDocs=renderDocs, oldRenderReview=renderReview, oldExportScreen=exportScreen, oldUpdateExport=updateExport, oldExportFiles=exportFiles;
const $busy=document.createElement('div');$busy.className='busy-indicator';$busy.hidden=true;$busy.setAttribute('role','status');$('app').append($busy);
function progress(msg){$busy.textContent=msg||'';$busy.hidden=!msg;}
function stopWorker(error){if(worker)worker.terminate();worker=null;for(const j of jobs.values()){clearTimeout(j.timer);j.reject(error)}jobs.clear();}
function workerJob(op,c,extra={}){return new Promise((resolve,reject)=>{try{if(!worker){worker=new Worker('image-worker.js?v=4.0.0-pdf310-camera7');worker.onmessage=e=>{const j=jobs.get(e.data.id);if(!j)return;clearTimeout(j.timer);jobs.delete(e.data.id);e.data.error?j.reject(Error(e.data.error)):j.resolve(e.data.result)};worker.onerror=()=>stopWorker(Error('Bộ xử lý ảnh gặp lỗi. Hãy thử lại.'));worker.onmessageerror=()=>stopWorker(Error('Không đọc được kết quả xử lý ảnh.'));}const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data,id=++workerSeq;const timer=setTimeout(()=>stopWorker(Error('Xử lý ảnh quá lâu. Hãy thử lại.')),25000);jobs.set(id,{resolve,reject,timer});worker.postMessage({id,op,data,w:c.width,h:c.height,...extra},[data.buffer]);}catch(e){stopWorker(e);reject(e)}})}
function storageWarning(e){dbFailed=true;refreshLocalStatus();console.warn(e);if(storageBlocked)console.warn('Lưu trữ bị khóa hoặc có tab khác.');$('saveState').textContent='Không lưu được bản nháp. Hãy xuất file ngay.';$('saveState').style.color='var(--danger)';toast('Không lưu được bản nháp. Hãy xuất file để tránh mất dữ liệu.');}
// Schema 2: independent document, page, image and draft records. Atomic commits.
const imageBlobs=new Map(), imageKeys=new Map(), storedKeys=new Set(), fingerprints=new Map();
let revision=0, saveGeneration=0, legacyPending=false, storageBlocked=false;
const imageFields=['source','base','result','original'];
function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open('hachihi-docscan-free-v3',2);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('state'))r.result.createObjectStore('state');if(!r.result.objectStoreNames.contains('records'))r.result.createObjectStore('records')};r.onsuccess=()=>{db=r.result;db.onversionchange=()=>{db.close();db=null;storageWarning(Error('Kho dữ liệu đã thay đổi. Hãy mở lại ứng dụng.'))};resolve()};r.onerror=()=>reject(r.error);r.onblocked=()=>{storageBlocked=true;reject(Error('Hãy đóng các tab DocScan cũ rồi mở lại.'))}})}
function readStore(name,key){return new Promise((resolve,reject)=>{const t=db.transaction(name,'readonly'),o=t.objectStore(name),r=key===undefined?o.getAll():o.get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function asBlob(url){if(!url)return null;if(url.startsWith('idb:')){const r=await readStore('records',url.slice(4));if(!(r?.value instanceof Blob))throw Error('Không tìm thấy ảnh đã lưu');return r.value;}if(imageBlobs.has(url))return imageBlobs.get(url);const response=await fetch(url);if(!response.ok)throw Error('Không đọc được ảnh nguồn');const b=await response.blob();if(url.startsWith('blob:'))imageBlobs.set(url,b);return b;}
function asURL(b){if(typeof b==='string')return b;if(!b)return null;const u=URL.createObjectURL(b);imageBlobs.set(u,b);return u;}
function unpackPage(p){if(!p)return null;const o={...p};for(const k of imageFields)if(o[k])o[k]=asURL(o[k]);return o;}
function pageId(p){return p.pid||(p.pid=id());}
function snapshot(){const copy=p=>({...p,pid:pageId(p),points:p.points.map(q=>q.slice()),...(p.pendingCorners?{pendingCorners:p.pendingCorners.map(q=>q.slice())}:{})});return {docs:docs.filter(d=>d.pages.length||d===active).map(d=>({...d,pages:d.pages.map(copy)})),activeId:active?.id||null,draft:draft?copy(draft):null,editIndex,queue:queue.slice(),cardMode};}
function releaseUnused(){const used=new Set();const mark=p=>{if(p)for(const k of imageFields)if(p[k])used.add(p[k])};for(const d of docs)for(const p of d.pages)mark(p);mark(draft);for(const img of document.querySelectorAll('img')){if(img.getAttribute('src'))used.add(img.src);if(img.dataset.image)used.add(img.dataset.image);}for(const u of imageBlobs.keys())if(!used.has(u)){URL.revokeObjectURL(u);imageBlobs.delete(u);imageKeys.delete(u)}}
async function dbGet(){
 const {keys,all}=await new Promise((resolve,reject)=>{const t=db.transaction('records','readonly'),o=t.objectStore('records');const k=o.getAllKeys(),d=o.getAll(IDBKeyRange.bound('d:','d:\uffff')),p=o.getAll(IDBKeyRange.bound('p:','p:\uffff')),m=o.get('meta'),dr=o.get('draft');t.oncomplete=()=>resolve({keys:k.result,all:[...d.result,...p.result,m.result,dr.result].filter(Boolean)});t.onabort=()=>reject(t.error||Error('Không đọc được kho dữ liệu'))});
 if(!keys.length){const legacy=await readStore('state','workspace');legacyPending=!!legacy;return legacy;}
 const records=new Map(all.map(r=>[r.key,r]));for(const key of keys)storedKeys.add(key);for(const r of all)fingerprints.set(r.key,recordFingerprint(r.value));
 const m=records.get('meta')?.value;if(!m)throw Error('Thiếu chỉ mục lưu trữ');revision=m.revision||0;
 function unpack(p){if(!p)return null;const q={...p};for(const k of imageFields)if(q[k]){const key=q[k];if(!storedKeys.has(key)||!key.startsWith('i:'))throw Error('Thiếu ảnh đã lưu');q[k]='idb:'+key;imageKeys.set(q[k],key)}return q}
 return {...m,normalized:true,docs:m.docIds.map(key=>{const d=records.get(key)?.value;if(!d)throw Error('Thiếu tài liệu');return {...d,pages:d.pageKeys.map(k=>{const r=records.get(k);if(!r)throw Error('Thiếu trang');return unpack(r.value)})}}),draft:unpack(records.get('draft')?.value)};
}
function recordFingerprint(v){return JSON.stringify(v,(_,x)=>typeof File!=='undefined'&&x instanceof File?{name:x.name,size:x.size,lastModified:x.lastModified,type:x.type}:x)}
async function prepareRecords(s){const entries=new Map();async function pack(p){const q={...p};for(const k of imageFields)if(q[k]){const u=q[k];let key=imageKeys.get(u);if(!key){key='i:'+id();imageKeys.set(u,key)}if(!entries.has(key))entries.set(key,{key,value:storedKeys.has(key)?null:await asBlob(u)});q[k]=key;}return q}const docIds=[];for(const d of s.docs){const key='d:'+d.id,pageKeys=[];docIds.push(key);for(const p of d.pages){const pk='p:'+d.id+':'+p.pid;pageKeys.push(pk);entries.set(pk,{key:pk,value:await pack(p)})}const {pages,...rest}=d;entries.set(key,{key,value:{...rest,pageKeys}})}if(s.draft)entries.set('draft',{key:'draft',value:await pack(s.draft)});entries.set('meta',{key:'meta',value:{docIds,activeId:s.activeId,editIndex:s.editIndex,queue:s.queue,cardMode:s.cardMode,revision:revision+1}});return entries;}
function persistState(){if(!db||storageBlocked){if(booted&&!dbFailed)storageWarning(Error('Kho dữ liệu không khả dụng'));return Promise.resolve(false);}const snap=snapshot(),generation=++saveGeneration;saveChain=saveChain.catch(()=>{}).then(async()=>{try{const entries=await prepareRecords(snap);const meta=entries.get('meta').value;const unchanged=!legacyPending&&!dbFailed&&entries.size===storedKeys.size&&[...entries].every(([key,r])=>storedKeys.has(key)&&(key.startsWith('i:')||fingerprints.get(key)===recordFingerprint(key==='meta'?{...meta,revision}:r.value)));if(unchanged)return true;await new Promise((resolve,reject)=>{let t;try{t=db.transaction(['records','state'],'readwrite',{durability:'strict'})}catch{t=db.transaction(['records','state'],'readwrite')}const o=t.objectStore('records'),check=o.get('meta');let conflict=false;check.onsuccess=()=>{if((check.result?.value.revision||0)!==revision){conflict=true;t.abort();return}for(const [key,r] of entries){if(key.startsWith('i:')){if(!storedKeys.has(key))o.put(r,key);}else if(fingerprints.get(key)!==recordFingerprint(r.value)||key==='meta')o.put(r,key)}for(const key of storedKeys)if(!entries.has(key))o.delete(key);if(legacyPending)t.objectStore('state').delete('workspace')};t.oncomplete=resolve;t.onabort=()=>{if(conflict)storageBlocked=true;reject(conflict?Error('Tài liệu đã thay đổi trong tab khác. Hãy xuất file trước khi mở lại.'):t.error||Error('Lưu thất bại'))};t.onerror=()=>{};});revision++;legacyPending=false;storedKeys.clear();fingerprints.clear();for(const [key,r] of entries){storedKeys.add(key);if(!key.startsWith('i:'))fingerprints.set(key,recordFingerprint(r.value));}dbFailed=false;refreshLocalStatus();$('saveState').style.color='';$('saveState').textContent='Đã lưu bản nháp trên thiết bị.';return true;}catch(e){storageWarning(e);return false;}finally{if(generation===saveGeneration)releaseUnused()}});return saveChain;}
function restoreSnapshot(s){docs=(s.docs||[]).map(d=>({...d,pages:d.pages.map(p=>s.normalized?p:unpackPage(p))}));active=docs.find(d=>d.id===s.activeId)||null;draft=s.normalized?s.draft:unpackPage(s.draft);editIndex=Number.isInteger(s.editIndex)?s.editIndex:-1;queue=s.queue||[];cardMode=!!s.cardMode;}
function refreshLocalStatus(){const msg=dbFailed||storageBlocked?'Chưa lưu được · hãy xuất file để tránh mất dữ liệu':!booted?'Đang mở kho tài liệu…':(navigator.onLine?'Tài liệu tự lưu trên thiết bị':'Đang offline · vẫn lưu trên thiết bị');for(const k of ['homeStorage','libraryStorage']){const e=$(k);if(e){e.textContent=msg;e.classList.toggle('error',dbFailed||storageBlocked)}}}
window.addEventListener('online',refreshLocalStatus);window.addEventListener('offline',refreshLocalStatus);
function resumeUI(){const html=draft&&active?`<button class="panel docrow resume" data-action="resumeDraft">${icon('file')}<span class="grow"><strong>Tiếp tục trang đang chỉnh</strong><small>${esc(active.name)} · ${active.pages.length} trang đã lưu</small></span>${icon('next')}</button>`:'';$('resumeDraft').innerHTML=html;$('libraryResume').innerHTML=html;$('docResume').innerHTML=html;refreshLocalStatus()}
renderDocs=function(){oldRenderDocs();resumeUI()};
const oldRenderDoc=renderDoc;renderDoc=function(){cardMode=active?.mode==='card';oldRenderDoc();if(!active)return;resumeUI();const locked=!!draft;for(const el of $('document').querySelectorAll('[data-action=sortToggle],[data-action=rename],[data-action=docMenu],[data-action=import],[data-action=continueScan],[data-page],[data-page-menu],[data-move]'))el.disabled=locked;$('docExport').disabled=locked||!active.pages.length;const n=active.pages.filter(p=>p.needsReview).length;$('docSub').textContent=`${active.pages.length} trang${n?' · '+n+' cần kiểm tra':''} · ${dbFailed?'Chưa lưu đủ':'Lưu trên thiết bị'}`;};
newDoc=function(){const d=oldNewDoc();cardMode=false;d.mode='document';lastHash='';autoArmed=true;lastSignature=null;captureSignature=null;replacementFrames=0;return d};
function safeNew(){return !draft||confirm('Bỏ trang đang chỉnh để bắt đầu tài liệu mới?')}
function reliable(r){return r&&!r.isDefaultFallback&&r.confidence>=.84&&r.metrics.edgeCoverage>=.82&&r.metrics.paperBoundary>=.65&&!r.warnings.includes('cropped_edge')&&r.corners.every(p=>p.x>.025&&p.y>.025&&p.x<.975&&p.y<.975);}
// 3% safety margin on each side. A single scale keeps all four angles intact;
 // stop expanding before the image boundary instead of clamping individual corners.
function expandCorners(r){const cx=r.corners.reduce((a,p)=>a+p.x,0)/4,cy=r.corners.reduce((a,p)=>a+p.y,0)/4;let scale=1.06;for(const p of r.corners){const dx=p.x-cx,dy=p.y-cy;if(dx>0)scale=Math.min(scale,(1-cx)/dx);else if(dx<0)scale=Math.min(scale,-cx/dx);if(dy>0)scale=Math.min(scale,(1-cy)/dy);else if(dy<0)scale=Math.min(scale,-cy/dy);}return r.corners.map(p=>[Math.max(0,Math.min(1,cx+(p.x-cx)*scale)),Math.max(0,Math.min(1,cy+(p.y-cy)*scale))]);}
async function detectImage(img){const c=canvasImage(img,640);try{return await workerJob('detect',c)}catch{return ScanEngine.detectDocumentFromRGBA(c.getContext('2d').getImageData(0,0,c.width,c.height).data,c.width,c.height)}finally{c.width=c.height=1}}
async function warpAsync(src,points,decoded=null){const im=decoded||await loadImage(src);if(points.every((p,i)=>p[0]===fullCorners()[i][0]&&p[1]===fullCorners()[i][1]))return src;const c=canvasImage(im,4096);try{const r=await workerJob('warp',c,{points});const out=document.createElement('canvas');out.width=r.w;out.height=r.h;out.getContext('2d').putImageData(new ImageData(r.data,r.w,r.h),0,0);try{return await canvasURL(out,.96)}finally{out.width=out.height=1}}catch{toast('Chỉnh phối cảnh dự phòng · ảnh gốc vẫn giữ nguyên.');const fallback=await fetch(warp(im,points));return asURL(await fallback.blob())}finally{c.width=c.height=1}}
async function canvasURL(c,q=.94){const b=await new Promise(r=>c.toBlob(r,'image/jpeg',q));if(!b)throw Error('Không mã hóa được ảnh');return asURL(b)}
fromFile=async function(f){await validateImageFile(f);const u=URL.createObjectURL(f);try{const c=canvasImage(await loadImage(u),4096);try{return await canvasURL(c,.97)}finally{c.width=c.height=1}}finally{URL.revokeObjectURL(u)}};
openDraft=async function(src,index=-1,existing=null){ensureDoc();editIndex=index;draft=existing?{...existing,points:existing.points.map(p=>p.slice())}:{source:src,original:src,base:src,result:src,points:fullCorners(),filter:cardMode?'natural':active?.preset==='board'?'shadow':active?.preset==='receipt'?'receipt':filterDefault,rotation:0};show('review');try{await persistState()}catch(e){storageWarning(e)}if(existing)return;const d=draft;progress('Đang nhận diện và làm rõ…');try{const im=await loadImage(src),r=await detectImage(im);d.detection='manual';d.warning=r.warnings?.includes('low_light')?'Ảnh có thể thiếu sáng':r.warnings?.includes('blur')?'Ảnh có thể bị mờ':'';if(reliable(r)){const p=expandCorners(r);if(validCrop(p)){d.base=await warpAsync(src,p);d.points=p;d.detection='detected'}}if(d.detection==='detected'&&!cardMode&&active?.preset!=='board'&&autoDeskew36)d.fineAngle=await estimateAngle36(d.base);await updateFilter(d.filter);try{await persistState()}catch(e){storageWarning(e)}}finally{progress('')}};
renderReview=function(){oldRenderReview();if(!draft)return;document.querySelector('[data-action=retake]').hidden=false;$('reviewStatus').textContent=[['detected','manual-confirmed'].includes(draft.detection)?'Đã căn chỉnh · kiểm tra đủ nội dung':'Kiểm tra đủ nội dung · chỉnh góc nếu cần',draft.warning].filter(Boolean).join(' · ');if(cardMode&&editIndex<0)$('reviewSub').textContent=active.pages.length?'Mặt sau của thẻ':'Mặt trước của thẻ';};
async function filteredURL(base,f){if(f==='original')return base;const im=await loadImage(base),c=canvasImage(im,2800),x=c.getContext('2d');const preset={clear:'magic',shadow:'deshadow'}[f]||f;try{let arr;try{arr=await workerJob('filter',c,{filter:preset})}catch{arr=ScanEngine.applyDocumentFilter(x.getImageData(0,0,c.width,c.height).data,c.width,c.height,preset,{brightness:0,contrast:0,sharpness:f==='clear'?20:0,denoise:0,preserveColor:true})}x.putImageData(new ImageData(arr,c.width,c.height),0,0);return await canvasURL(c)}finally{c.width=c.height=1}}
updateFilter=async function(f){if(!draft)return;const d=draft;progress('Đang xử lý ảnh…');try{const result=await filteredURL(d.base,f);if(draft===d){d.result=result;d.filter=f;renderReview();}}finally{progress('')}};
function quickUI(){const enabled=quickMode&&!cardMode;$('quickBar').hidden=cardMode;$('quickToggle').textContent='Quét liên tiếp: '+(enabled?'Bật':'Tắt');$('quickToggle').setAttribute('aria-pressed',String(enabled));$('quickStatus').textContent=enabled?'Chụp ngay · làm rõ khi Hoàn tất':'Kiểm tra từng ảnh sau chụp';}
// Fast scan: commit the original once, defer all expensive image work until finishing.
function pendingScanCount(doc=active){return doc?.pages.filter(p=>p.pendingScan===true).length||0;}
// At most two accepted photos may be awaiting durable storage. The next shot
// does not wait for disk I/O, but navigation and image processing do.
const FAST_SAVE_LIMIT=2, fastSaves=new Set();
function fastQueueBlocked(){return fastSaves.size>=FAST_SAVE_LIMIT||dbFailed||storageBlocked;}
function fastQueueUI(){
 if(screen!=='camera')return;
 const n=active?.pages.length||0, pending=fastSaves.size;
 $('finishCount36').textContent=dbFailed||storageBlocked?`${n} trang · lỗi lưu`:pending?`${n} trang · đang lưu`:`${n} trang`;
 $('camFinish').setAttribute('aria-label', 'Hoàn tất · '+$('finishCount36').textContent);
 $('shutter').disabled=!stream||!$('video').videoWidth||document.hidden||quickSaving||fastQueueBlocked();
 if(dbFailed||storageBlocked)$('camhint').textContent='Chưa lưu được · Hoàn tất để xuất ảnh';
 else if(pending>=FAST_SAVE_LIMIT)$('camhint').textContent='Đang lưu ảnh · chờ một chút';
}
async function flushFastSaves(){while(fastSaves.size)await Promise.all([...fastSaves]);}
window.addEventListener('beforeunload',e=>{if(fastSaves.size||((dbFailed||storageBlocked)&&pendingScanCount())){e.preventDefault();e.returnValue='';}});
function quickCapture(src){
 const doc=ensureDoc(),raw={pid:id(),source:src,original:src,base:src,result:src,points:fullCorners(),filter:'original',rotation:0,detection:'manual',warning:'Chờ làm rõ sau khi quét',needsReview:true,pendingScan:true,scanFilter:doc.preset==='board'?'shadow':doc.preset==='receipt'?'receipt':filterDefault,scanDeskew:doc.preset!=='board'&&autoDeskew36};
 doc.pages.push(raw);updateCounts();stableFrames=0;lastQuad=null;
 const shutter=$('shutter');shutter.classList.remove('captured36');void shutter.offsetWidth;shutter.classList.add('captured36');
 $('camhint').textContent='Đã chụp · đưa trang tiếp theo vào khung';
 // persistState snapshots synchronously, then serializes atomic IDB transactions.
 // A rejected save leaves the original page in RAM for export/retry.
 let save;try{save=persistState();}catch(e){save=Promise.reject(e);}
 const job=Promise.resolve(save).then(ok=>{
  if(!ok&&!dbFailed)storageWarning(Error('Không lưu được ảnh'));
 }).catch(storageWarning).finally(()=>{
  fastSaves.delete(job);fastQueueUI();
  if(!fastSaves.size&&screen==='camera'&&(dbFailed||storageBlocked))toast('Ảnh còn trong phiên này. Nhấn Hoàn tất để xuất file.');
 });
 fastSaves.add(job);fastQueueUI();return true;
}
async function enhancePendingScan(raw){
 const out={...raw,points:fullCorners(),warning:'',needsReview:true};
 const im=await loadImage(raw.source),r=await detectImage(im),warnings=r.warnings||[];
 const p=reliable(r)?expandCorners(r):null;
 if(p&&validCrop(p)){out.base=await warpAsync(raw.source,p,im);out.points=p;out.detection='detected';}
 out.warning=warnings.includes('low_light')?'Ảnh có thể thiếu sáng':warnings.includes('blur')?'Ảnh có thể bị mờ':warnings.includes('glare')?'Ảnh có thể bị lóa':out.detection!=='detected'?'Chưa chắc mép giấy · giữ toàn ảnh':'';
 out.needsReview=out.detection!=='detected'||warnings.some(w=>['blur','low_light','glare','cropped_edge','high_perspective'].includes(w));
 out.filter=filterItems.some(f=>f[0]===raw.scanFilter)?raw.scanFilter:'clear';
 if(out.detection==='detected'&&raw.scanDeskew)out.fineAngle=await estimateAngle36(out.base);
 out.result=await filteredURL(out.base,out.filter,undefined,out.fineAngle||0);
 delete out.pendingScan;delete out.scanFilter;delete out.scanDeskew;return out;
}
let finishingScan=false;
async function finishPendingScan(doc=active){
 if(finishingScan||!doc||!pendingScanCount(doc))return !pendingScanCount(doc);
 if(dbFailed||storageBlocked)return false;
 finishingScan=true;clearQuickShare();const pending=doc.pages.filter(p=>p.pendingScan===true);let done=0,failed=0;
 try{
  for(const raw of pending){
   if(active!==doc||document.hidden)break;
   const idx=doc.pages.indexOf(raw);if(idx<0)continue;
   progress(`Đang làm rõ ${done+failed+1}/${pending.length} trang…`);
   // Yield once so the progress message is painted before image decoding.
   await new Promise(r=>setTimeout(r,0));
   try{
    const out=await enhancePendingScan(raw);if(active!==doc||doc.pages[idx]!==raw)break;
    doc.pages[idx]=out;
    if(!await persistState()){doc.pages[idx]=raw;break;}
    done++;
   }catch(e){console.warn(e);raw.warning='Chưa làm rõ được · ảnh gốc vẫn còn';failed++;if(!await persistState())break;}
  }
 }finally{finishingScan=false;progress('');if(screen==='document'&&active===doc)renderDoc();}
 if(done||failed)toast(`Đã làm rõ ${done}/${pending.length} trang${pendingScanCount(doc)?' · còn trang chờ xử lý':''}`);
 return pendingScanCount(doc)===0;
}
// Auto-capture only for stable, high-confidence frames. Always review the actual photo.
function scanKind36(doc=active){return doc?.mode==='card'?'card':doc?.preset==='receipt'?'receipt':doc?.preset==='board'?'board':'doc';}
function scanKindLabel36(kind){return {doc:'Tài liệu',card:'CCCD',receipt:'Hóa đơn',board:'Bảng trắng'}[kind]||'Tài liệu';}
function scanHint36(kind=scanKind36()){return kind==='card'?'Đặt '+(active?.pages.length?'mặt sau':'mặt trước')+' thẻ nằm ngang trong khung':kind==='receipt'?'Đưa đủ đầu và cuối hóa đơn vào khung':kind==='board'?'Lấy trọn bốn góc bảng':'Đưa đủ bốn góc giấy vào khung';}
function autoUI(){quickUI();const kind=scanKind36(),label=scanKindLabel36(kind);$('autoBtn').textContent='Tự chụp: '+(autoCapture?'Bật':'Tắt');$('autoBtn').setAttribute('aria-pressed',String(autoCapture));$('camModeLabel').textContent=label;$('camModeSide').hidden=kind!=='card';$('camModeSide').textContent=kind==='card'?(active?.pages.length?'Mặt sau':'Mặt trước'):'';$('camMode').setAttribute('aria-label','Loại quét: '+label+'. Chạm để đổi');$('frame').dataset.scanKind=kind;layoutPreview36();}
function setLiveQuad36(visible){
 const el=$('liveQuad');
 // SVGElement is not HTMLElement: setting .hidden does not reliably reflect the HTML attribute.
 if(visible)el.removeAttribute('hidden');else el.setAttribute('hidden','');
 $('frame').classList.toggle('detected36',visible);
}
stopCamera=function(){scanEpoch++;clearTimeout(scanTimer);previewCanvas36=null;previewFrame36=-1;resetOutline36();setLiveQuad36(false);stableFrames=0;lastQuad=null;captureSignature=null;oldStop()};
function drawLive(r){
 const el=$('liveQuad'),a=previewGeometry36();
 if(!a||!reliable(r)||!quadVisible36(r)){setLiveQuad36(false);return;}
 Object.assign(el.style,{width:a.iw+'px',height:a.ih+'px',left:a.left+'px',top:a.top+'px'});
 el.querySelector('polygon').setAttribute('points',expandCorners(r).map(p=>`${p[0]*1000},${p[1]*1000}`).join(' '));
 setLiveQuad36(true);
}
function hashDist(a,b){return a&&b?a.split('').reduce((n,c,i)=>n+(c!==b[i]),0):64;}
async function scanLoop(epoch){if(epoch!==scanEpoch||screen!=='camera'||!stream)return;try{if(!busy&&!quickSaving&&!document.hidden&&!fastQueueBlocked()&&$('sheetBack').hidden&&$('video').videoWidth&&$('video').readyState>=2&&$('video').currentTime!==previewFrame36){const c=previewCanvas36||(previewCanvas36=document.createElement('canvas'));
const v=$('video'),scale=Math.min(1,(scanProfile36==='fast'?360:480)/Math.max(v.videoWidth,v.videoHeight));const w=Math.max(1,Math.round(v.videoWidth*scale)),h=Math.max(1,Math.round(v.videoHeight*scale));if(c.width!==w||c.height!==h){c.width=w;c.height=h;resetOutline36();stableFrames=0;lastQuad=null;}previewFrame36=v.currentTime;c.getContext('2d',{willReadFrequently:true}).drawImage(v,0,0,w,h);const modeAtStart=modeEpoch,sampled=performance.now();const r=await workerJob('detect',c);if(epoch!==scanEpoch||screen!=='camera'||!stream)return;if(modeAtStart!==modeEpoch||busy||quickSaving||document.hidden||performance.now()-sampled>450||!$('sheetBack').hidden||fastQueueBlocked()){stableFrames=0;lastQuad=null;resetOutline36();setLiveQuad36(false);fastQueueUI();}else{drawLive(r);const good=reliable(r)&&quadVisible36(r)&&!r.warnings.some(w=>['blur','low_light','glare','cropped_edge','high_perspective'].includes(w));const p=r.corners.map(p=>[p.x,p.y]);const stable=lastQuad&&p.every((q,i)=>Math.hypot(q[0]-lastQuad[i][0],q[1]-lastQuad[i][1])<.018);stableFrames=good?(stable?stableFrames+1:1):0;lastQuad=p;const changed=frameSignatureDistance(lastSignature,r.signature);if(!autoArmed){if(!reliable(r)||changed>.055||(!stable&&changed>.02)){if(++replacementFrames>=2){autoArmed=true;stableFrames=0;}}else replacementFrames=0;}const duplicate=!autoArmed;const hint=good?(duplicate&&autoCapture?'Đưa trang tiếp theo vào khung':autoCapture?'Giữ yên điện thoại':'Đã nhận diện · Nhấn chụp'):(r.warnings.includes('low_light')?'Thiếu sáng · Bật đèn nếu cần':r.warnings.includes('blur')?'Giữ chắc tay để ảnh rõ hơn':r.warnings.includes('glare')?'Nghiêng nhẹ để tránh lóa':r.warnings.includes('high_perspective')?'Giữ camera song song với giấy':scanHint36());$('camhint').textContent=hint;if(autoCapture&&good&&stableFrames>=4&&outlineSteady36()&&!duplicate&&Date.now()-lastCaptureAt>1800&&!busy&&!fastQueueBlocked()&&$('sheetBack').hidden){busy=true;captureSignature=r.signature;lastHash=r.hash;lastCaptureAt=Date.now();try{await capture()}catch(e){toast(e.message)}finally{busy=false}}}}else if(epoch===scanEpoch&&(document.hidden||!$('sheetBack').hidden||fastQueueBlocked()||!outline36.lastGood||performance.now()-outline36.lastGood>500)){stableFrames=0;lastQuad=null;resetOutline36();setLiveQuad36(false);}}catch(e){if(epoch===scanEpoch){stableFrames=0;lastQuad=null;resetOutline36();setLiveQuad36(false);$('camhint').textContent='Có thể chụp thủ công hoặc chọn ảnh';}}if(epoch===scanEpoch&&screen==='camera')scanTimer=setTimeout(()=>scanLoop(epoch),180);}
startCamera=async function(){if(active?.mode==='card'&&active.pages.length>=2){show('document');toast('Đã đủ hai mặt thẻ');return}cardMode=active?.mode==='card';autoUI();await oldStart();if(stream&&screen==='camera'){autoUI();scanLoop(++scanEpoch)}};
const oldCapture=capture;capture=async function(){
 if(quickSaving)return true;if(fastQueueBlocked()){fastQueueUI();return true;}if(cardMode&&active?.pages.length>=2){show('document');return}
 if(draft){toast('Hãy lưu hoặc hủy trang đang chỉnh trước.');show('review');return}
 const v=$('video');if(!stream||!v.videoWidth){toast('Camera chưa sẵn sàng');return}
 const fast=quickMode&&!cardMode,token=camToken,capturedDoc=active,c=document.createElement('canvas');quickSaving=true;modeEpoch++;resetOutline36();setLiveQuad36(false);$('shutter').disabled=true;
 try{
  // Fast mode uses the current frame, never waits for still-photo or full-page enhancement.
  if(!fast)await waitSteady36(v);
  if(!stream||!v.videoWidth||token!==camToken)return;
  const d=ScanEngine.fitScanSize40(v.videoWidth,v.videoHeight,scanCaptureLimit36());
  c.width=d.w;c.height=d.h;c.getContext('2d').drawImage(v,0,0,c.width,c.height);
  if(!fast){await chooseSharpFrame40(c,v,token);if(token!==camToken||!stream)return;await upgradeWithPhoto36(c,v);}
  const src=await canvasURL(c,scanProfile36==='high'?.97:fast?.94:.96);
  // If the user backgrounds the camera AFTER the frame was drawn, keep a fast shot in its original document.
  if(screen!=='camera'||active!==capturedDoc||(!fast&&token!==camToken)){URL.revokeObjectURL(src);imageBlobs.delete(src);toast('Ảnh chưa được thêm. Hãy chụp lại.');return true;}
  // Signature is needed for automatic capture only. Never reuse a stale signature.
  if(autoCapture){const tiny=canvasImage(c,360);try{lastSignature=captureSignature||frameSignature(tiny.getContext('2d').getImageData(0,0,tiny.width,tiny.height).data,tiny.width,tiny.height);}finally{tiny.width=tiny.height=1;}}
  captureSignature=null;autoArmed=false;replacementFrames=0;lastCaptureAt=Date.now();
  if(fast)return quickCapture(src);await openDraft(src);
 }finally{c.width=c.height=1;quickSaving=false;fastQueueUI();}
};
saveDraft=async function(next){if(!draft)return;const wasEditing=editIndex>=0;const page=draft;page.needsReview=false;delete page.pendingCorners;delete page.pendingScan;delete page.scanFilter;delete page.scanDeskew;pageId(page);if(cardMode&&!wasEditing&&active.pages.length>=2){toast('Đã đủ hai mặt thẻ');return}if(wasEditing)active.pages[editIndex]=page;else active.pages.push(page);draft=null;editIndex=-1;if(cardMode&&active.pages.length>=2){queue=[];next=false;}const ok=await persistState();if(!ok){show('document');toast('Trang còn trong phiên này. Hãy xuất file ngay.');return}if(await nextQueued())return;if(next&&!wasEditing)await startCamera();else show('document');};
let pendingNewImport=false;const oldReceive=receiveFiles;receiveFiles=async function(files){if(!pendingNewImport&&cardMode)files=files.slice(0,Math.max(0,2-(active?.pages.length||0)));if(!files.length){toast('Đã đủ hai mặt thẻ');return}if(busy){for(let i=0;i<150&&busy;i++)await new Promise(r=>setTimeout(r,50));if(busy){toast('Đang xử lý. Hãy chọn lại ảnh.');return}}busy=true;try{if(pendingNewImport){pendingNewImport=false;newDoc()}await oldReceive(files);await persistState()}finally{busy=false}};
// ZIP store format (no compression; JPEG/PDF already compressed).
const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=i&1?0xedb88320^(i>>>1):i>>>1;return i>>>0});
function crc32(a){let c=0xffffffff;for(const b of a)c=crcTable[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0;}
async function zipFiles(files,name){if(files.length>65535)throw Error('Quá nhiều file ZIP');const chunks=[],central=[];let offset=0,cs=0;for(const f of files){const n=new TextEncoder().encode(f.name),b=f,crc=await crcBlob(b);if(b.size>0xffffffff||offset+b.size>0xffffffff)throw Error('ZIP quá lớn');const h=new Uint8Array(30+n.length),v=new DataView(h.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint32(14,crc,true);v.setUint32(18,b.size,true);v.setUint32(22,b.size,true);v.setUint16(26,n.length,true);h.set(n,30);const ch=new Uint8Array(46+n.length),d=new DataView(ch.buffer);d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint32(16,crc,true);d.setUint32(20,b.size,true);d.setUint32(24,b.size,true);d.setUint16(28,n.length,true);d.setUint32(42,offset,true);ch.set(n,46);chunks.push(h,b);central.push(ch);offset+=h.length+b.size;cs+=ch.length;}const end=new Uint8Array(22),d=new DataView(end.buffer);d.setUint32(0,0x06054b50,true);d.setUint16(8,files.length,true);d.setUint16(10,files.length,true);d.setUint32(12,cs,true);d.setUint32(16,offset,true);return new File([...chunks,...central,end],name+'.zip',{type:'application/zip'});}
const BACKUP_LIMIT=250*1024*1024;
async function crcBlob(blob){let c=0xffffffff;for(let i=0;i<blob.size;i+=1048576){const b=new Uint8Array(await blob.slice(i,i+1048576).arrayBuffer());for(const v of b)c=crcTable[(c^v)&255]^(c>>>8)}return(c^0xffffffff)>>>0}
async function readZip(file){if(file.size>BACKUP_LIMIT)throw Error('Bản sao vượt 250 MB');const out=new Map();let i=0;while(i+4<=file.size){const header=new DataView(await file.slice(i,i+30).arrayBuffer()),sig=header.getUint32(0,true);if(sig===0x02014b50)break;if(sig!==0x04034b50||header.byteLength<30)throw Error('ZIP lỗi');const flags=header.getUint16(6,true),method=header.getUint16(8,true),crc=header.getUint32(14,true),size=header.getUint32(18,true),raw=header.getUint32(22,true),n=header.getUint16(26,true),x=header.getUint16(28,true);if(method!==0||(flags&~0x800)||raw!==size||n>128||out.size>=16000)throw Error('ZIP không hợp lệ');const start=i+30+n+x;if(start+size>file.size)throw Error('ZIP lỗi');const name=new TextDecoder().decode(await file.slice(i+30,i+30+n).arrayBuffer());if(!/^(docscan\.json|images\/\d+\.jpg)$/.test(name)||out.has(name))throw Error('Tên file sao lưu không hợp lệ');const b=file.slice(start,start+size,name.endsWith('.jpg')?'image/jpeg':'application/json');if(await crcBlob(b)!==crc)throw Error('ZIP lỗi CRC');out.set(name,b);i=start+size;}const end=new DataView(await file.slice(-22).arrayBuffer());if(end.byteLength!==22||end.getUint32(0,true)!==0x06054b50||end.getUint16(10,true)!==out.size||end.getUint32(16,true)!==i||end.getUint32(12,true)+i!==file.size-22)throw Error('ZIP thiếu chỉ mục hoặc bị cắt');return out;}
async function cardPDF(name,doc=active,hd=quality==='high'){if(doc.pages.length!==2)throw Error('Cần đủ hai mặt thẻ');const c=document.createElement('canvas');const size=ScanEngine.fitScanSize40(hd?2480:1654,hd?3508:2339,3508);c.width=size.w;c.height=size.h;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);const maxW=c.width*85.6/210,maxH=c.height*53.98/297;for(let i=0;i<2;i++){const im=await loadImage(doc.pages[i].result),rot=im.height>im.width;const r=rot?im.height/im.width:im.width/im.height;const w=Math.min(maxW,maxH*r),h=w/r;const xx=(c.width-w)/2,yy=c.height*(i?0.45:0.16);if(rot){x.save();x.translate(xx+w/2,yy+h/2);x.rotate(Math.PI/2);x.drawImage(im,-h/2,-w/2,h,w);x.restore()}else x.drawImage(im,xx,yy,w,h)}const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',hd?.97:.95)),bytes=new Uint8Array(await blob.arrayBuffer());const f=new File([pdfBlob([{w:c.width,h:c.height,bytes}], 'auto')],name+'.pdf',{type:'application/pdf'});c.width=c.height=1;return f;}
exportScreen=function(){oldExportScreen();if(!active?.pages.length)return;const card=$('cardChoice');card.hidden=active.mode!=='card'||active.pages.length!==2;$('zipExport').checked=false;document.querySelector(`[name=format][value=${card.hidden?'merge':'card'}]`).checked=true;updateExport()};
updateExport=function(){oldUpdateExport();const mode=document.querySelector('[name=format]:checked').value;if(mode==='card')$('downloadBtn').innerHTML=icon('download')+' Tải PDF hai mặt';$('zipExport').disabled=!['separate','jpg'].includes(mode);if($('zipExport').checked&&!$('zipExport').disabled)$('downloadBtn').innerHTML=icon('download')+' Tải ZIP';};
$('zipExport').addEventListener('change',updateExport);
exportFiles=async function(){const mode=document.querySelector('[name=format]:checked').value,name=($('filename').value.trim()||'Tai_lieu').replace(/[\\/:*?"<>|]/g,'_').replace(/\.(pdf|jpg|zip)$/i,'');progress('Đang tạo file…');try{if(mode==='card')return [await cardPDF(name)];const fs=await oldExportFiles();return $('zipExport').checked&&['separate','jpg'].includes(mode)?[await zipFiles(fs,name)]:fs}finally{progress('')}};
async function backup(single=false){progress('Đang tạo bản sao lưu…');try{const s=snapshot(),files=[],seen=new Map();if(single){if(!active)throw Error('Chưa có tài liệu');s.docs=s.docs.filter(d=>d.id===active.id);}async function page(p){if(!p)return null;const q={...p};for(const k of ['source','base','result','original'])if(q[k]){const url=q[k];if(!seen.has(url)){const n='images/'+seen.size+'.jpg';seen.set(url,n);files.push(new File([await asBlob(url)],n,{type:'image/jpeg'}))}q[k]=seen.get(url)}return q}const packedDocs=[];for(const d of s.docs){const pages=[];for(const p of d.pages)pages.push(await page(p));packedDocs.push({...d,pages})}const meta={version:1,docs:packedDocs,activeId:s.activeId,draft:await page(s.draft),editIndex:s.editIndex,cardMode:s.cardMode};files.unshift(new File([JSON.stringify(meta)],'docscan.json',{type:'application/json'}));const total=files.reduce((n,f)=>n+f.size+76+2*new TextEncoder().encode(f.name).length,22);if(files.length>16000||files[0].size>16*1024*1024||s.docs.length>2000||s.docs.reduce((n,d)=>n+d.pages.length,0)>10000)throw Error('Bản sao vượt giới hạn số file hoặc chỉ mục. Hãy sao lưu từng tài liệu.');if(total>BACKUP_LIMIT)throw Error('Kho tài liệu vượt 250 MB. Hãy sao lưu theo từng tài liệu hoặc xuất PDF trước.');downloadFile(await zipFiles(files,'HACHIHI_DocScan_Backup'));toast('Đã tạo bản sao lưu')}finally{progress('')}}
async function restoreBackup(file){const z=await readZip(file);if(!z.has('docscan.json'))throw Error('Không phải bản sao DocScan');if(z.get('docscan.json').size>16*1024*1024)throw Error('Chỉ mục sao lưu quá lớn');const m=JSON.parse(await z.get('docscan.json').text());if(m.version!==1||!Array.isArray(m.docs)||m.docs.length>2000||m.docs.reduce((n,d)=>n+(Array.isArray(d?.pages)?d.pages.length:10001),0)>10000)throw Error('Bản sao không hợp lệ');for(const [name,b] of z)if(name!=='docscan.json')await validateImageFile(b);const urls=new Map();function page(p){if(!p||!Array.isArray(p.points)||p.points.length!==4||!p.points.every(q=>Array.isArray(q)&&q.length===2&&q.every(v=>Number.isFinite(v)&&v>=0&&v<=1)))throw Error('Trang không hợp lệ');if(!validCrop(p.points))throw Error('Góc trang không hợp lệ');const q={pid:id(),...(p.pendingScan===true?{pendingScan:true,scanFilter:filterItems.some(f=>f[0]===p.scanFilter)?p.scanFilter:'clear',scanDeskew:p.scanDeskew===true}:{}),points:p.points.map(q=>q.slice()),filter:['original','natural','clear','bw','gray','shadow','signature','stamp','receipt','deshadow','magic'].includes(p.filter)?p.filter:'natural',rotation:[0,90,180,270].includes(p.rotation)?p.rotation:0,needsReview:!!p.needsReview,warning:String(p.warning||'').slice(0,200),detection:p.detection==='detected'?'detected':p.detection==='manual-confirmed'?'manual-confirmed':'manual',fineAngle:angle36(p.fineAngle),...(p.tuning?{tuning:normalizeTuning36(p.tuning,p.filter)}:{})};for(const k of ['source','base','result','original'])if(p[k]){q[k]=p[k];if(!/^images\/\d+\.jpg$/.test(q[k])||!z.has(q[k]))throw Error('Thiếu ảnh trong bản sao');if(!urls.has(q[k]))urls.set(q[k],asURL(z.get(q[k])));q[k]=urls.get(q[k])}if(!q.source||!q.base||!q.result)throw Error('Thiếu dữ liệu trang');if(Array.isArray(p.pendingCorners)&&p.pendingCorners.length===4&&p.pendingCorners.every(a=>Array.isArray(a)&&a.length===2&&a.every(v=>Number.isFinite(v)&&v>=0&&v<=1))&&validCrop(p.pendingCorners)){q.pendingCorners=p.pendingCorners.map(a=>a.slice());q.needsReview=true;}return q}const incoming=m.docs.map(d=>{if(!Array.isArray(d.pages))throw Error('Dữ liệu không hợp lệ');return {id:id(),name:String(d.name||'Tài liệu phục hồi').slice(0,100),mode:d.mode==='card'?'card':'document',...(d.mode!=='card'&&['board','receipt'].includes(d.preset)?{preset:d.preset}:{}),pages:d.pages.map(page)}});if(m.draft){const idx=m.docs.findIndex(d=>d.id===m.activeId);if(idx>=0){const p=page(m.draft);if(m.editIndex>=0&&m.editIndex<incoming[idx].pages.length)incoming[idx].pages[m.editIndex]=p;else incoming[idx].pages.push(p);}}docs.unshift(...incoming);const saved=await persistState();show('library');toast(saved?'Đã phục hồi '+incoming.length+' tài liệu':'Đã mở bản sao trong phiên này, chưa lưu được. Hãy xuất file.');}
const replaceInput=document.createElement('input');replaceInput.type='file';replaceInput.accept='image/*';replaceInput.hidden=true;document.body.append(replaceInput);replaceInput.onchange=async()=>{const f=replaceInput.files[0];replaceInput.value='';if(!f||!draft||editIndex<0)return;for(let i=0;busy&&i<100;i++)await new Promise(r=>setTimeout(r,50));if(busy){toast('Đang lưu. Hãy thử lại.');return;}const idx=editIndex;busy=true;try{const src=await fromFile(f);await openDraft(src,idx,null);await persistState()}catch(e){toast(e.message)}finally{busy=false}};
const restoreInput=document.createElement('input');restoreInput.type='file';restoreInput.accept='.zip';restoreInput.hidden=true;document.body.append(restoreInput);restoreInput.onchange=async()=>{const f=restoreInput.files[0];restoreInput.value='';if(!f)return;if(busy){toast('Đang xử lý. Hãy thử lại.');return}busy=true;try{progress('Đang phục hồi…');await restoreBackup(f)}catch(e){toast(e.message)}finally{busy=false;releaseUnused();progress('')}};
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});window.addEventListener('appinstalled',()=>{installPrompt=null;toast('Đã cài ứng dụng')});
action=async function(a){if(!booted)return;switch(a){case 'quickToggle':quickMode=!quickMode;storage.set('docscan-quick-mode',quickMode);stableFrames=0;quickUI();return;case 'reviewMenu':if(editIndex>=0){sheet('Tùy chọn ảnh',menu('originalFilter','images','Xem ảnh chưa lọc')+menu('crop','scan','Chỉnh vùng giấy')+menu('retake','camera','Thay ảnh trang này'));return;}break;case 'retake':if(editIndex>=0){sheet('Thay ảnh trang '+(editIndex+1),'<p class="notice">Trang cũ vẫn giữ nguyên cho đến khi nhấn Lưu thay đổi.</p>'+menu('replaceNative','camera','Chụp lại bằng camera máy')+menu('replaceImport','images','Chọn ảnh thay thế'));return;}break;case 'replaceNative':case 'replaceImport':if(editIndex<0||!draft)return;closeSheet();if(a==='replaceNative')replaceInput.setAttribute('capture','environment');else replaceInput.removeAttribute('capture');replaceInput.click();return;case 'document':if(draft){await action('resumeDraft');return;}break;case 'homeMore':sheet('Tùy chọn quét',menu('newImport','images','Chọn ảnh','Nhập một hoặc nhiều ảnh có sẵn')+menu('nativeNew','camera','Camera máy','Chụp bằng camera gốc điện thoại'));return;
case 'scanModeMenu':stableFrames=0;sheet('Chọn loại quét',menu('modeDocument','file','Quét tài liệu'+(!cardMode?' · Đang chọn':''),'Hợp đồng, giấy tờ, hóa đơn nhiều trang')+menu('modeCard','scan','CCCD / thẻ'+(cardMode?' · Đang chọn':''),'Quét hai mặt, ghép vào một trang A4'));return;
case 'modeDocument':case 'modeCard':{const want=a==='modeCard';if(want===cardMode){closeSheet();return;}if((active?.pages.length||draft)&&!confirm('Đổi loại quét sẽ bắt đầu tài liệu mới. Các trang đã lưu vẫn được giữ. Tiếp tục?'))return;closeSheet();if(!active||active.pages.length||draft)newDoc();active.mode=want?'card':'document';delete active.preset;active.name=want?'CCCD '+defaultName().replace('Tài liệu ',''):defaultName();cardMode=want;modeEpoch++;lastHash='';lastQuad=null;stableFrames=0;lastCaptureAt=0;autoArmed=true;lastSignature=null;replacementFrames=0;autoUI();updateCounts();$('camhint').textContent=want?'Đưa mặt trước thẻ vào khung':'Đưa đủ bốn góc giấy vào khung';return;}
case 'newScan':if(!safeNew())return;break;case 'newImport':case 'nativeNew':if(!safeNew())return;closeSheet();pendingNewImport=true;$(a==='nativeNew'?'captureInput':'fileInput').click();return;case 'import':case 'nativeCapture':pendingNewImport=false;break;case 'saveDone':if(cardMode&&active.pages.length===0&&editIndex<0){await saveDraft(true);return;}break;case 'cardScan':if(!safeNew())return;newDoc();active.mode='card';cardMode=true;active.name='CCCD '+defaultName().replace('Tài liệu ','');startCamera();return;case 'autoToggle':autoCapture=!autoCapture;storage.set('docscan-auto',autoCapture);stableFrames=0;autoUI();return;case 'continueScan':if(draft){if(!confirm('Bỏ trang đang chỉnh để quét trang mới?'))return;draft=null;editIndex=-1;queue=[]}break;case 'resumeDraft':if(draft?.pendingCorners)openCrop();else show('review');return;case 'backupMenu':{const est=await navigator.storage?.estimate?.().catch(()=>null);const info=est?.quota?`<p class="notice">Dung lượng trình duyệt đang dùng: ${(est.usage/1048576).toFixed(1)} MB / ${(est.quota/1048576).toFixed(0)} MB (ước tính).</p>`:'';sheet('Lưu trữ & sao lưu',info+menu('backup','download','Sao lưu ZIP','Tất cả tài liệu và ảnh nguồn')+menu('restore','folder','Phục hồi ZIP','Thêm tài liệu từ bản sao')+menu('persist','shield','Yêu cầu lưu trữ bền vững','Tùy trình duyệt hỗ trợ'));return;}case 'backup':await backup();return;case 'backupCurrent':await backup(true);return;case 'restore':restoreInput.click();return;case 'persist':{const ok=await navigator.storage?.persist?.();toast(ok?'Đã cấp lưu trữ bền vững':'Trình duyệt chưa cấp quyền');return;}case 'install':if(installPrompt){const p=installPrompt;installPrompt=null;await p.prompt();return}sheet('Cài đặt ứng dụng','<p>Android: mở menu Chrome → Cài đặt ứng dụng hoặc Thêm vào màn hình chính.</p><p>iPhone: mở Safari → Chia sẻ → Thêm vào MH chính.</p><p>Ứng dụng hỗ trợ offline sau khi tải đủ tài nguyên lần đầu. Camera cần HTTPS.</p>');return;case 'feedback':sheet('Gửi phản hồi','<p>Không đính kèm ảnh tài liệu hoặc dữ liệu cá nhân nhạy cảm.</p><a class="btn primary" href="https://forms.gle/Ba8PnMNAZ7yhskwt7" target="_blank" rel="noopener noreferrer">Mở biểu mẫu phản hồi</a>');return;}return oldAction(a)};
// Save corner changes as a recoverable draft only after confirmation (or completed pointer action).
$('cropOverlay').addEventListener('pointerup',()=>{if(draft&&screen==='crop'&&validCrop(cropPoints)){draft.pendingCorners=cropPoints.map(p=>p.slice());persistState().catch(storageWarning)}});
const oldOpenCrop=openCrop;openCrop=function(){oldOpenCrop();if(draft.pendingCorners){cropPoints=draft.pendingCorners.map(p=>p.slice());requestAnimationFrame(drawCrop)}};
// Remove stale pending corner metadata once applied or cancelled.
const actionWithV3=action;action=async function(a){const result=await actionWithV3(a);if((a==='applyCrop'||a==='cancelCrop')&&draft&&screen==='review')delete draft.pendingCorners;return result};
async function bootV3(){progress('Đang mở ứng dụng…');try{await openDB();const s=await dbGet();if(s)restoreSnapshot(s);if(legacyPending){await persistState()}if(!dbFailed)$('saveState').textContent='Lưu tự động trên thiết bị.'}catch(e){storageBlocked=true;storageWarning(e)}finally{booted=true;show('home');autoUI();refreshLocalStatus();progress('')}if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(reg=>{checkOffline34();if(reg.waiting)toast('Có phiên bản mới. Lưu tài liệu rồi đóng các tab Scan để cập nhật.');reg.addEventListener('updatefound',()=>{const w=reg.installing;w?.addEventListener('statechange',()=>{if(w.state==='installed'&&reg.active)toast('Có phiên bản mới. Lưu tài liệu rồi đóng các tab Scan để cập nhật.')})})}).catch(e=>console.warn('PWA:',e));}

// V4.0.0-pdf310-camera7: prepare the current document only; invoke native share from a user gesture.
let quickShareJob=null, shareWarmTimer=null, readyShareFiles=null;
const shareName=n=>(String(n||'Tai_lieu').trim().replace(/[\\/:*?"<>|]/g,'_').replace(/\.(pdf|jpg|zip)$/i,'')||'Tai_lieu');
function quickShareKey(doc=active){return doc&&JSON.stringify([doc.id,doc.name,doc.mode,scanProfile36,pdfTargetBytes36(),doc.pages.map(p=>[p.pid,p.result,p.filter])]);}
function canShareFiles(files){try{return typeof navigator.share==='function'&&typeof navigator.canShare==='function'&&navigator.canShare({files})}catch{return false}}
function clearQuickShare(){clearTimeout(shareWarmTimer);quickShareJob=null;}
async function buildQuickShare(doc,valid){
 const name=shareName(doc.name);
 if(doc.mode==='card'&&doc.pages.length===2)return [await cardPDF(name,doc,scanProfile36==='high')];
 const images=[];
 for(const p of doc.pages){
  if(!valid())throw Error('Tài liệu đã thay đổi.');
  if(!valid())throw Error('Tài liệu đã thay đổi.');
 }
 const enc=await encodePages36(doc.pages.map(p=>({src:p.result,bw:p.filter==='bw'})),scanProfile36==='high'?[4096,.96]:[2200,.85],pdfTargetBytes36(),true);images.push(...enc.arr);
 if(!valid())throw Error('Tài liệu đã thay đổi.');
 return [new File([pdfBlob(images,'a4')],name+'.pdf',{type:'application/pdf'})];
}
function getQuickShare(){
 const key=quickShareKey();if(!active?.pages.length||draft)throw Error('Hãy lưu các trang trước khi chia sẻ.');
 if(quickShareJob?.key===key)return quickShareJob;
 const doc={id:active.id,name:active.name,mode:active.mode,pages:active.pages.map(p=>({pid:p.pid,result:p.result,filter:p.filter}))};
 const job={key,files:null,promise:null};quickShareJob=job;
 job.promise=buildQuickShare(doc,()=>quickShareJob===job&&quickShareKey()===key&&!draft).then(files=>{if(quickShareJob!==job||quickShareKey()!==key||draft)throw Error('Tài liệu đã thay đổi.');job.files=files;return files;},err=>{if(quickShareJob===job)quickShareJob=null;throw err});
 job.promise.catch(()=>{});return job;
}
function warmQuickShare(){
 clearTimeout(shareWarmTimer);
 if(quickShareJob&&quickShareJob.key!==quickShareKey())quickShareJob=null;
 if(screen!=='document'||draft||!active?.pages.length||active.pages.length>12||pendingScanCount())return;
 shareWarmTimer=setTimeout(()=>{if(screen==='document'&&!draft&&active?.pages.length&&active.pages.length<=12&&!pendingScanCount())try{getQuickShare()}catch{}},180);
}
const renderDocBeforeShare=renderDoc;renderDoc=function(){renderDocBeforeShare();$('docShare').disabled=!!draft||!active?.pages.length;warmQuickShare();};
const showBeforeShare=show;show=function(name){if(!['document','export'].includes(name))clearQuickShare();readyShareFiles=null;return showBeforeShare(name);};
function preparedShareSheet(files,why=''){
 readyShareFiles=files;const supported=canShareFiles(files);
 const total=files.reduce((n,f)=>n+f.size,0);
 sheet('Chia sẻ tài liệu',`<p class="notice">${esc(why||(supported?'File đã sẵn sàng. Chọn ứng dụng nhận file.':'Trình duyệt không hỗ trợ chia sẻ trực tiếp loại file này. Hãy tải về rồi gửi từ ứng dụng khác.'))}</p><p class="muted">${files.length} file · ${(total/1048576).toFixed(2)} MB</p>${supported?'<button class="btn primary" data-action="shareReady">'+icon('share')+' Chia sẻ ngay</button>':''}${files.map((f,i)=>`<button class="btn" data-action="shareDownload${i}">${icon('download')} Tải ${esc(f.name)}</button>`).join('')}`);
}
async function nativeShare(files){
 if(!canShareFiles(files)){preparedShareSheet(files);return;}
 try{await navigator.share({files});}catch(e){if(e.name==='AbortError')return;preparedShareSheet(files,'Chưa thể mở menu chia sẻ. Thử lại hoặc tải file về.');}
}
async function quickShare(){
 const job=getQuickShare();if(job.files){await nativeShare(job.files);return;}
 progress('Đang chuẩn bị PDF để chia sẻ…');let files;try{files=await job.promise;}finally{progress('');}
 if(navigator.userActivation?.isActive)await nativeShare(files);else preparedShareSheet(files);
}
const shareOldExport=doExport;doExport=async function(share=false){
 if(!share)return shareOldExport(false);
 const mode=document.querySelector('[name=format]:checked').value;
 const defaultMode=active?.mode==='card'&&active.pages.length===2?'card':'merge';
 if(mode===defaultMode&&quality===(scanProfile36==='high'?'high':'normal')&&$('paper').value==='a4'&&shareName($('filename').value)===shareName(active.name))return quickShare();
 const files=await exportFiles();if(navigator.userActivation?.isActive)await nativeShare(files);else preparedShareSheet(files);
};
const actionBeforeShare=action;action=async function(a){
 if(a==='quickShare'){await quickShare();return;}
 if(a==='shareReady'){if(readyShareFiles)await nativeShare(readyShareFiles);return;}
 if(/^shareDownload\d+$/.test(a)){const f=readyShareFiles?.[Number(a.slice(13))];if(f)downloadFile(f);return;}
 if(a==='docMenu'){sheet('Tùy chọn tài liệu',menu('rename','edit','Đổi tên')+menu('export','download','Lưu / Xuất')+menu('quickShare','share','Chia sẻ PDF')+menu('backupCurrent','download','Sao lưu tài liệu này')+menu('deleteDoc','trash','Xóa tài liệu'));return;}
 return actionBeforeShare(a);
};
const closeBeforeShare=closeSheet;closeSheet=function(){readyShareFiles=null;return closeBeforeShare();};
// V3.4: on-demand image reads, bounded thumbnails and safer import.
async function validateImageFile(f){
 if(!f||f.size<12||f.size>35*1024*1024)throw Error('Ảnh không hợp lệ hoặc vượt 35 MB');
 // Read headers, not decoded pixels. JPEG headers can contain multiple metadata segments.
 const b=new Uint8Array(await f.slice(0,Math.min(f.size,2*1024*1024)).arrayBuffer());const d=new DataView(b.buffer);let w=0,h=0;
 if(b[0]===255&&b[1]===216){let i=2;while(i+4<b.length){if(b[i++]!==255)break;while(b[i]===255)i++;const m=b[i++];if(m===217||m===218)break;if(m===1||(m>=208&&m<=215))continue;if(i+2>b.length)break;const len=d.getUint16(i);if(len<2||i+len>b.length)break;if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(m)&&len>=7){h=d.getUint16(i+3);w=d.getUint16(i+5);break;}i+=len;}}
 else if(b.length>=24&&d.getUint32(0)===0x89504e47&&d.getUint32(4)===0x0d0a1a0a&&d.getUint32(12)===0x49484452){w=d.getUint32(16);h=d.getUint32(20);}
 else if(b.length>=30&&d.getUint32(0)===0x52494646&&d.getUint32(8)===0x57454250){const kind=d.getUint32(12);if(kind===0x56503858){w=1+b[24]+256*b[25]+65536*b[26];h=1+b[27]+256*b[28]+65536*b[29]}else if(kind===0x56503820&&b[23]===157&&b[24]===1&&b[25]===42){w=d.getUint16(26,true)&16383;h=d.getUint16(28,true)&16383}else if(kind===0x5650384c&&b[20]===47){const bits=d.getUint32(21,true);w=(bits&16383)+1;h=((bits>>>14)&16383)+1;}}
 if(!w||!h)throw Error('Ảnh chưa được hỗ trợ. Hãy chọn JPG, PNG hoặc WebP (HEIC: chuyển sang JPG).');
 if(w>12000||h>12000||w*h>32000000)throw Error('Ảnh vượt 32 megapixel. Hãy giảm kích thước ảnh trước khi nhập.');return {w,h};
}
function frameSignature(rgba,w,h){return ScanEngine.frameSignature(rgba,w,h)}
function frameSignatureDistance(a,b){if(!a||!b||a.length!==b.length)return 0;let s=0;for(let i=0;i<a.length;i++)s+=Math.abs(a[i]-b[i]);return s/(a.length*255)}
let imageRequest=0;const displayURLs=new WeakMap();
function setDisplayImage(el,ref){if(el.dataset.displayRef===ref&&el.getAttribute('src'))return;el.dataset.displayRef=ref||'';const token=String(++imageRequest);el.dataset.imageToken=token;const prev=displayURLs.get(el);if(prev){URL.revokeObjectURL(prev);displayURLs.delete(el)}el.removeAttribute('src');if(!ref)return;if(!ref.startsWith('idb:')){el.src=ref;return}asBlob(ref).then(b=>{if(el.dataset.imageToken!==token||!el.isConnected)return;const url=URL.createObjectURL(b);displayURLs.set(el,url);el.src=url;}).catch(e=>{if(el.dataset.imageToken===token){el.alt='Không đọc được ảnh đã lưu';console.warn(e)}})}
const pendingThumbs=[];let thumbnailRunning=false;
const thumbObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){thumbObserver.unobserve(e.target);pendingThumbs.push(e.target)}drainThumbs()},{rootMargin:'100px'}):null;
function watchThumbs(){for(const el of document.querySelectorAll('img[data-image]:not([data-watched])')){el.dataset.watched='1';if(thumbObserver)thumbObserver.observe(el);else pendingThumbs.push(el)}drainThumbs()}
async function drainThumbs(){if(thumbnailRunning)return;thumbnailRunning=true;try{while(pendingThumbs.length){const el=pendingThumbs.shift();if(!el.isConnected||!el.dataset.image||!el.getClientRects().length)continue;const ref=el.dataset.image;try{const im=await loadImage(ref);if(!el.isConnected)continue;const c=canvasImage(im,300);try{el.src=c.toDataURL('image/jpeg',.72)}finally{c.width=c.height=1}}catch(e){el.alt='Không đọc được ảnh';console.warn(e)}await new Promise(r=>setTimeout(r,0))}}finally{thumbnailRunning=false}}
new MutationObserver(watchThumbs).observe($('app'),{childList:true,subtree:true});
// Once no operation depends on a transient Blob URL, keep only durable record references.
let compactTimer;function compactWhenIdle(){clearTimeout(compactTimer);const generation=saveGeneration;compactTimer=setTimeout(()=>{if(dbFailed||storageBlocked||generation!==saveGeneration)return;if(busy||quickSaving||fastSaves.size||thumbnailRunning||jobs.size||quickShareJob){if(screen==='camera'||screen==='home'||screen==='library')compactWhenIdle();return}function replace(p){if(p)for(const k of imageFields){const u=p[k],key=imageKeys.get(u);if(key&&storedKeys.has(key)){p[k]='idb:'+key;imageKeys.set(p[k],key)}}}for(const d of docs)for(const p of d.pages)replace(p);replace(draft);for(const el of document.querySelectorAll('[data-image]')){const key=imageKeys.get(el.dataset.image);if(key&&storedKeys.has(key))el.dataset.image='idb:'+key}releaseUnused();for(const [u,key] of imageKeys)if(u.startsWith('idb:')&&!storedKeys.has(key))imageKeys.delete(u);},350)}
const persistBeforeCompact=persistState;let persistAsked36=false;function askPersist36(){if(persistAsked36)return;persistAsked36=true;try{navigator.storage?.persist?.().then(g=>{try{storage.set('docscan-persist-granted',String(!!g))}catch(e){}}).catch(()=>{})}catch(e){}}
persistState=function(){return persistBeforeCompact().then(ok=>{if(ok){compactWhenIdle();askPersist36()}return ok})};
// Clear hidden full-size image elements after leaving edit mode.
const showBefore34=show;show=function(name){const result=showBefore34(name);if(name!=='review'){const el=$('reviewImage'),u=displayURLs.get(el);if(u)URL.revokeObjectURL(u);displayURLs.delete(el);el.dataset.imageToken='';el.removeAttribute('src')}if(name!=='crop'){const el=$('cropImage'),u=displayURLs.get(el);if(u)URL.revokeObjectURL(u);displayURLs.delete(el);el.dataset.imageToken='';el.removeAttribute('src')}compactWhenIdle();watchThumbs();return result};
const resumeBefore34=resumeUI;resumeUI=function(){resumeBefore34();if(!draft&&active?.pages.length){const html=`<button class="panel docrow resume" data-action="document">${icon('file')}<span class="grow"><strong>Tiếp tục tài liệu</strong><small>${esc(active.name)} · ${active.pages.length} trang</small></span>${icon('next')}</button>`;$('resumeDraft').innerHTML=html;}};
// Offline readiness is true only when this version's entire asset cache is present.
let offlineReady=false;const refreshBefore34=refreshLocalStatus;refreshLocalStatus=function(){refreshBefore34();const el=$('homeStorage');if(el&&!dbFailed&&!storageBlocked&&booted)el.textContent+=(offlineReady?' · Sẵn sàng offline':navigator.onLine?' · Đang kiểm tra offline':' · Chưa xác nhận cache offline')};
async function checkOffline34(){try{if(!navigator.serviceWorker?.controller||!('caches'in window))return;const reg=await navigator.serviceWorker.getRegistration(location.href);if(!reg||reg.scope!==new URL('./',location.href).href)return;const scope=reg.scope,name='hachihi-docscan:'+scope+':4.0.0-pdf310-camera7';if(!(await caches.has(name)))return;const cache=await caches.open(name);const files=['./','./index.html','./gioi-thieu.html','./engine.js?v=4.0.0-pdf310-camera7','./app-v3.js?v=4.0.0-pdf310-camera7','./tools-v35.js?v=4.0.0-pdf310-camera7','./scan-first.js?v=4.0.0-pdf310-camera7','./image-worker.js?v=4.0.0-pdf310-camera7','./integration.js?v=4.0.0-pdf310-camera7','../shared/document-transfer.js','./manifest.json','./icons/icon-192.png','./icons/icon-512.png','./icons/apple-touch-icon.png','./icons/maskable-512.png'];offlineReady=(await Promise.all(files.map(f=>cache.match(new URL(f,scope))))).every(Boolean);refreshLocalStatus()}catch(e){console.warn('Kiểm tra offline:',e)}}
if(navigator.serviceWorker)navigator.serviceWorker.addEventListener('controllerchange',checkOffline34);
// Explicit blue-white reset, independent of other cached theme choices.
const actionBefore34=action;action=async function(a){if(a==='blueTheme'){applyTheme('blue');toast('Đã chọn HACHIHI Blue & White');return;}return actionBefore34(a)};
