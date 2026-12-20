'use strict';
// V3.6 Scan First. No OCR, AI, network processing or new database schema.
let scanProfile36=storage.get('docscan-scan-profile','normal');
if(!['fast','normal','high'].includes(scanProfile36))scanProfile36='normal';
let autoDeskew36=storage.get('docscan-auto-deskew',true)!==false;
function scanCaptureLimit36(){return {fast:1600,normal:2560,high:3200}[scanProfile36]||2560;}
function angle36(v){return Number.isFinite(v)?Math.max(-12,Math.min(12,Math.round(v*10)/10)):0;}
function normalizeTuning36(t,f){const n=(v,lo,hi,d)=>Number.isFinite(v)?Math.max(lo,Math.min(hi,Math.round(v))):d;t=t||{};return {brightness:n(t.brightness,-50,50,0),contrast:n(t.contrast,-40,80,0),sharpness:n(t.sharpness,0,100,['clear','magic'].includes(f)?20:0),shadow:n(t.shadow,0,100,0),denoise:n(t.denoise,0,100,0),preserveColor:t.preserveColor!==false};}
const preset36=f=>({clear:'magic',shadow:'deshadow',stamp:'signature'}[f]||f);
function paddedCanvas36(im,max,angle){const a=angle36(angle)*Math.PI/180;const w=im.width,h=im.height,cos=Math.abs(Math.cos(a)),sin=Math.abs(Math.sin(a));const W=w*cos+h*sin,H=w*sin+h*cos,k=Math.min(1,max/Math.max(W,H));const c=document.createElement('canvas');c.width=Math.max(1,Math.ceil(W*k));c.height=Math.max(1,Math.ceil(H*k));const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.translate(c.width/2,c.height/2);x.rotate(a);x.drawImage(im,-w*k/2,-h*k/2,w*k,h*k);x.setTransform(1,0,0,1,0,0);return c;}
async function estimateAngle36(src){let c;try{c=canvasImage(await loadImage(src),240);try{return angle36(await workerJob('deskew',c))}catch{return angle36(ScanEngine.estimateDeskew(c.getContext('2d').getImageData(0,0,c.width,c.height).data,c.width,c.height))}}catch{return 0}finally{if(c)c.width=c.height=1;}}
// Always re-render from the perspective-corrected base, not from an already filtered JPEG.
filteredURL=async function(base,f,tuning,angle=0){const t=normalizeTuning36(tuning,f);if(f==='original'&&!angle&&!t.brightness&&!t.contrast&&!t.sharpness&&!t.shadow&&!t.denoise)return base;// Avoid transferring full RGBA frames through the UI for unrotated pages.
if(!angle && typeof OffscreenCanvas==='function' && typeof createImageBitmap==='function'){
 try{
  const blob=await asBlob(base);
  if(blob.type==='image/jpeg'){
   const result=await workerJob('renderJPEG',null,{blob,filter:preset36(f),tuning:t});
   scanJPEGInfo.set(result.blob,{w:result.w,h:result.h});
   return asURL(result.blob);
  }
 }catch(err){console.info('Canvas fallback',err.message);}
}
const im=await loadImage(base);let c=paddedCanvas36(im,3200,angle),x=c.getContext('2d');try{let arr;try{arr=await workerJob('filter',c,{filter:preset36(f),tuning:t})}catch{if(Math.max(c.width,c.height)>2200){const smaller=canvasImage(c,2200);c.width=c.height=1;c=smaller;x=c.getContext('2d');toast('Xử lý dự phòng · đã giữ ảnh nguồn, giảm độ phân giải bản làm rõ.');}arr=ScanEngine.filterWithTuning(x.getImageData(0,0,c.width,c.height).data,c.width,c.height,preset36(f),t)}x.putImageData(new ImageData(arr,c.width,c.height),0,0);return await canvasURL(c,.95)}finally{c.width=c.height=1}};
function recipe36(d=draft){if(!d)return null;return {points:d.points.map(p=>p.slice()),rotation:d.rotation||0,filter:d.filter||'original',fineAngle:angle36(d.fineAngle),tuning:d.tuning?normalizeTuning36(d.tuning,d.filter):null,detection:d.detection||'manual'};}
let history36={undo:[],redo:[]},historyMuted36=0,showOriginal36=false;
function historyUI36(){if(!$('undo36'))return;$('undo36').disabled=!history36.undo.length;$('redo36').disabled=!history36.redo.length;}
function remember36(before){if(!before||!draft||historyMuted36||JSON.stringify(before)===JSON.stringify(recipe36()))return;history36.undo.push(before);if(history36.undo.length>12)history36.undo.shift();history36.redo=[];historyUI36();}
const openDraftBefore36=openDraft;openDraft=async function(...args){history36={undo:[],redo:[]};showOriginal36=false;historyMuted36++;try{return await openDraftBefore36(...args)}finally{historyMuted36--;historyUI36();}};
const renderBefore36=renderReview;renderReview=function(){renderBefore36();if(!draft)return;showOriginal36=false;$('compare36').textContent='Xem ảnh gốc';$('compare36').setAttribute('aria-pressed','false');$('prev36').hidden=editIndex<0;$('next36').hidden=editIndex<0;$('prev36').disabled=editIndex<=0;$('next36').disabled=editIndex<0||editIndex>=active.pages.length-1;historyUI36();};
updateFilter=async function(f){if(!draft)return;const d=draft,before=recipe36();progress('Đang làm rõ tài liệu…');try{const result=await filteredURL(d.base,f,d.tuning,d.fineAngle||0);if(draft!==d)return;d.result=result;d.filter=f;renderReview();remember36(before);}finally{progress('')}};
async function rotateSource36(original,rotation){if(!rotation)return original;const im=await loadImage(original),c=document.createElement('canvas'),swap=rotation%180!==0;c.width=swap?im.height:im.width;c.height=swap?im.width:im.height;const x=c.getContext('2d');try{x.translate(c.width/2,c.height/2);x.rotate(rotation*Math.PI/180);x.drawImage(im,-im.width/2,-im.height/2);return await canvasURL(c,.96)}finally{c.width=c.height=1;}}
async function restoreRecipe36(r){if(!draft)return;const d=draft,original=d.original||d.source;const changedRotation=(d.rotation||0)!==r.rotation,changedGeometry=changedRotation||JSON.stringify(d.points)!==JSON.stringify(r.points);progress('Đang cập nhật ảnh…');try{const source=changedRotation?await rotateSource36(original,r.rotation):d.source;const base=changedGeometry?await warpAsync(source,r.points):d.base;const result=await filteredURL(base,r.filter,r.tuning,r.fineAngle);if(draft!==d)throw Error('Trang đã thay đổi');Object.assign(d,{original,source,base,result,points:r.points.map(p=>p.slice()),rotation:r.rotation,filter:r.filter,fineAngle:r.fineAngle,detection:r.detection});if(r.tuning)d.tuning={...r.tuning};else delete d.tuning;delete d.pendingCorners;renderReview();}finally{progress('')}}
async function undoRedo36(dir){const from=history36[dir],to=history36[dir==='undo'?'redo':'undo'];if(!from.length||!draft)return;const previous=recipe36(),target=from[from.length-1];await restoreRecipe36(target);from.pop();to.push(previous);historyUI36();}
// Modal with live preview of the actual algorithm at 520px, not CSS approximations.
let tuneSession36=null,tuneEpoch36=0,tuneTimer36=null;
function releaseTune36(){tuneEpoch36++;clearTimeout(tuneTimer36);tuneSession36=null;}
const closeTuneBefore36=closeSheet;closeSheet=function(){releaseTune36();return closeTuneBefore36();};
const tuneFields36=[['brightness','Độ sáng',-50,50],['contrast','Tương phản',-40,80],['sharpness','Độ sắc nét',0,100],['shadow','Khử bóng bổ sung',0,100],['denoise','Khử nhiễu',0,100]];
function readTune36(){const t={};for(const [k] of tuneFields36)t[k]=Number($('tune-'+k+'36').value);t.preserveColor=$('preserve36').checked;return t;}
function refreshTunePreview36(){const session=tuneSession36;if(!session)return;const epoch=tuneEpoch36;clearTimeout(tuneTimer36);tuneTimer36=setTimeout(()=>{if(epoch!==tuneEpoch36||!session.image||!$('tunePreview36'))return;let c;try{const t=readTune36(),a=angle36(Number($('angle36').value));c=paddedCanvas36(session.image,520,a);const x=c.getContext('2d'),pix=x.getImageData(0,0,c.width,c.height);const result=ScanEngine.filterWithTuning(pix.data,c.width,c.height,preset36(session.filter),t);const view=$('tunePreview36');view.width=c.width;view.height=c.height;view.getContext('2d').putImageData(new ImageData(result,c.width,c.height),0,0);}catch(e){if($('tunePreviewStatus36'))$('tunePreviewStatus36').textContent='Chưa xem trước được. Có thể áp dụng hoặc thử lại.';}finally{if(c)c.width=c.height=1;}},110);}
async function tuneMenu36(focusAngle=false){if(!draft)return;releaseTune36();const d=draft,t=normalizeTuning36(d.tuning,d.filter);const epoch=tuneEpoch36;tuneSession36={draft:d,filter:d.filter,image:null};sheet(focusAngle?'Căn nghiêng tài liệu':'Tùy chỉnh chất lượng',`<canvas id="tunePreview36" class="tune-preview36" aria-label="Xem trước ảnh"></canvas><p class="muted" id="tunePreviewStatus36">Xem trước thu nhỏ · ảnh xuất xử lý ở độ phân giải cao.</p><div class="tune36"><label for="angle36">Căn nghiêng <output id="angleOut36">${angle36(d.fineAngle)}°</output></label><input type="range" id="angle36" min="-12" max="12" step="0.2" value="${angle36(d.fineAngle)}"><button class="btn" data-action="autoAngle36">Tự tìm góc nghiêng</button>${tuneFields36.map(([k,label,min,max])=>`<label for="tune-${k}36">${label}<output id="out-${k}36">${t[k]}</output></label><input type="range" id="tune-${k}36" min="${min}" max="${max}" step="1" value="${t[k]}">`).join('')}<label class="choice"><input type="checkbox" id="preserve36" ${t.preserveColor?'checked':''}> Bảo vệ màu chữ ký và con dấu</label><div class="two"><button class="btn" data-action="resetTune36">Đặt lại</button><button class="btn primary" data-action="applyTune36">Áp dụng</button></div></div>`);try{const im=await loadImage(d.base);if(epoch===tuneEpoch36&&tuneSession36){tuneSession36.image=im;refreshTunePreview36();if(focusAngle)$('angle36').focus({preventScroll:true});}}catch(e){if(epoch===tuneEpoch36)toast('Không đọc được ảnh xem trước');}}
function tuneOutputs36(){if(!$('angle36'))return;$('angleOut36').textContent=$('angle36').value+'°';for(const [k] of tuneFields36)$('out-'+k+'36').textContent=$('tune-'+k+'36').value;refreshTunePreview36();}
$('sheetBody').addEventListener('input',e=>{if(tuneSession36&&e.target.matches('#angle36,[id^="tune-"],#preserve36'))tuneOutputs36()});
$('sheetBody').addEventListener('change',e=>{if(tuneSession36&&e.target.id==='preserve36')tuneOutputs36()});
async function applyTune36(){if(!draft||!tuneSession36||tuneSession36.draft!==draft)return;const d=draft,before=recipe36(),t=readTune36(),a=angle36(Number($('angle36').value));closeSheet();progress('Đang áp dụng tùy chỉnh…');try{const result=await filteredURL(d.base,d.filter,t,a);if(draft!==d)return;d.result=result;d.tuning=t;d.fineAngle=a;renderReview();remember36(before);}finally{progress('')}}
function profileMenu36(){sheet('Chất lượng chụp',`<p class="notice">${cameraResolution36()} · Camera thực tế quyết định độ phân giải. Chế độ cao tốn RAM hơn. Chọn Camera điện thoại trong menu … nếu cần ảnh gốc sắc nét hơn.</p>${[['fast','Nhanh','Cạnh dài tối đa 1.600px'],['normal','Cân bằng','Cạnh dài tối đa 2.500px'],['high','HD','Cạnh dài tối đa 3.200px · tốn thêm bộ nhớ']].map(([v,n,sub])=>`<label class="choice"><input type="radio" name="profile36" value="${v}" ${scanProfile36===v?'checked':''}><span><strong>${n}</strong><small>${sub}</small></span></label>`).join('')}<label class="choice"><input type="checkbox" id="deskewPref36" ${autoDeskew36?'checked':''}> Tự sửa nghiêng nhẹ khi đủ tin cậy</label><button class="btn primary" data-action="saveProfile36">Lưu cài đặt</button>`);}
const autoBefore36=autoUI;autoUI=function(){autoBefore36();$('hd36').textContent=({fast:'Nhanh',normal:'Chuẩn',high:'HD'})[scanProfile36];};
async function changePage36(step){if(!draft||editIndex<0||!active)return;const doc=active,i=editIndex+step;if(i<0||i>=doc.pages.length)return;await saveDraft(false);if(dbFailed||active!==doc)return;await openDraft(doc.pages[i].source,i,doc.pages[i]);}
function batchMenu36(){if(draft||!active?.pages.length)return;sheet('Làm rõ tất cả trang',`<p class="notice">Áp dụng cùng một bộ lọc, giữ riêng góc cắt và độ nghiêng mỗi trang. Ảnh gốc vẫn được lưu. Điều chỉnh thủ công từng trang sẽ được đặt lại về thông số bộ lọc mặc định.</p><div class="field"><label for="batchPreset36">Bộ lọc</label><select id="batchPreset36">${filterItems.map(f=>`<option value="${f[0]}" ${f[0]===filterDefault?'selected':''}>${f[1]}</option>`).join('')}</select></div><button class="btn primary" data-action="applyBatch36">Áp dụng cho ${active.pages.length} trang</button>`);}
async function applyBatch36(){if(!active?.pages.length||draft)return;const f=$('batchPreset36').value,doc=active;if(!filterItems.some(x=>x[0]===f))throw Error('Bộ lọc không hợp lệ');if(!confirm(`Đổi bộ lọc của ${doc.pages.length} trang? Có thể chỉnh lại từ ảnh gốc.`))return;closeSheet();clearQuickShare();let count=0;try{for(let i=0;i<doc.pages.length;i++){progress(`Đang làm rõ ${i+1}/${doc.pages.length}…`);const p=doc.pages[i],result=await filteredURL(p.base,f,undefined,p.fineAngle||0);const next={...p,result,filter:f};delete next.tuning;doc.pages[i]=next;if(!await persistState()){doc.pages[i]=p;throw Error('Không lưu được trang '+(i+1));}count++;}toast(`Đã làm rõ ${count} trang`);}catch(e){toast(`Đã lưu ${count}/${doc.pages.length} trang. ${e.message}`);}finally{progress('');renderDoc();}}
async function quickSave36(){if(draft||!active?.pages.length)return;const job=getQuickShare();let files=job.files;if(!files){progress('Đang chuẩn bị PDF…');try{files=await job.promise}finally{progress('')}}if(files.length!==1)throw Error('Không tạo được PDF');if(navigator.userActivation&& !navigator.userActivation.isActive){readyShareFiles=files;sheet('Lưu PDF',`<p class="notice">PDF đã sẵn sàng · ${(files[0].size/1048576).toFixed(2)} MB</p><button class="btn primary" data-action="shareDownload0">${icon('download')} Tải PDF</button>`);return;}downloadFile(files[0]);toast('Đã yêu cầu lưu PDF');}
// Keep quick buttons fast, but move advanced export choices into a separate screen.
const renderDocBefore36=renderDoc;renderDoc=function(){renderDocBefore36();if(!active)return;$('exportOther36').disabled=!!draft||!active.pages.length;$('docExport').disabled=!!draft||!active.pages.length;};
const actionBefore36=action;action=async function(a){switch(a){
 case 'quickSave36':return quickSave36();
 case 'compare36':if(draft){if(!$('sheetBack').hidden)closeSheet();showOriginal36=!showOriginal36;setDisplayImage($('reviewImage'),showOriginal36?(draft.original||draft.source):draft.result);$('compare36').textContent=showOriginal36?'Xem bản scan':'Xem ảnh gốc';$('compare36').setAttribute('aria-pressed',String(showOriginal36));}return;
 case 'prev36':return changePage36(-1);case 'next36':return changePage36(1);
 case 'undo36':return undoRedo36('undo');case 'redo36':return undoRedo36('redo');
 case 'adjust36':return tuneMenu36(false);case 'deskew36':return tuneMenu36(true);
 case 'autoAngle36':if(tuneSession36&&draft){const epoch=tuneEpoch36;const v=await estimateAngle36(draft.base);if(epoch!==tuneEpoch36||!$('angle36'))return;$('angle36').value=v;tuneOutputs36();if(!v)toast('Chưa tìm thấy hướng nghiêng đủ tin cậy. Có thể chỉnh tay.');}return;
 case 'resetTune36':if(tuneSession36){const t=normalizeTuning36(null,draft.filter);for(const [k] of tuneFields36)$('tune-'+k+'36').value=t[k];$('preserve36').checked=true;$('angle36').value=0;tuneOutputs36();}return;
 case 'applyTune36':return applyTune36();case 'shadow36':return updateFilter('shadow');
 case 'profile36':return profileMenu36();case 'saveProfile36':{const next=document.querySelector('[name=profile36]:checked').value,changed=next!==scanProfile36;scanProfile36=next;autoDeskew36=$('deskewPref36').checked;storage.set('docscan-scan-profile',next);storage.set('docscan-auto-deskew',autoDeskew36);closeSheet();autoUI();if(changed&&screen==='camera')await startCamera();toast('Đã lưu chất lượng chụp');return;}
 case 'scanSettings':sheet('Cài đặt quét',`<label class="choice"><input id="gridToggle" type="checkbox" ${grid?'checked':''}>Lưới căn chỉnh</label><div class="field"><label for="defaultFilter">Bộ lọc mặc định</label><select id="defaultFilter">${filterItems.map(f=>`<option value="${f[0]}" ${filterDefault===f[0]?'selected':''}>${f[1]}</option>`).join('')}</select></div>`+menu('cropPrefs35','settings','Cách căn chỉnh',quickMode?'Quét liên tiếp, chỉnh sau':'Kiểm tra từng trang')+menu('profile36','camera','Chất lượng chụp','Nhanh / Cân bằng / HD'));return;
 case 'cameraSelect36':return cameraSelect36();case 'cameraApply36':return cameraApply36();case 'zoom36':return cycleZoom36();
 case 'cameraMenu':return compactCameraMenu36();case 'compactAuto36':await actionBefore36('autoToggle');compactCameraMenu36();return;case 'compactQuick36':await actionBefore36('quickToggle');compactCameraMenu36();return;case 'compactFit36':previewFull36=!previewFull36;storage.set('docscan-preview-full',previewFull36);layoutPreview36();compactCameraMenu36();return;case 'compactNative36':closeSheet();return actionBefore36('nativeCapture');
 case 'batchFilter36':return batchMenu36();case 'applyBatch36':return applyBatch36();
 case 'docMenu':sheet('Tùy chọn tài liệu',menu('rename','edit','Đổi tên')+menu('export','download','Xuất khác','PDF riêng, JPG, ZIP, khổ giấy')+menu('batchFilter36','spark','Làm rõ tất cả trang')+menu('backupCurrent','download','Sao lưu tài liệu này')+menu('deleteDoc','trash','Xóa tài liệu'));return;
 case 'reviewMenu':sheet('Tùy chọn ảnh',menu('compare36','images','So sánh ảnh gốc')+menu('adjust36','settings','Tùy chỉnh chất lượng')+menu('resetPage36','reset','Khôi phục toàn ảnh gốc')+menu('retake','camera','Chụp lại hoặc thay ảnh'));return;
 case 'resetPage36':if(draft&&confirm('Khôi phục toàn ảnh gốc? Có thể hoàn tác trước khi lưu.')){closeSheet();const before=recipe36();await restoreRecipe36({points:fullCorners(),rotation:0,filter:'original',tuning:null,fineAngle:0,detection:'manual'});remember36(before);}return;
 case 'applyCrop':case 'rotate':{if(!draft)return;const d=draft,before=recipe36(),snapshot={...d,points:d.points.map(p=>p.slice())};if(a==='applyCrop'&&!validCrop(cropPoints))return actionBefore36(a);historyMuted36++;try{if(a==='applyCrop')d.fineAngle=0;await actionBefore36(a);}catch(e){if(draft===d)Object.assign(d,snapshot);throw e;}finally{historyMuted36--;}remember36(before);return;}
 }return actionBefore36(a);};

// ---- V3.7: capture quality helpers ---------------------------------------------------------
// Best effort only: every call is guarded because support differs by browser and device.
let photoOff36=false,smooth36=null;
async function tuneTrack36(s){try{photoOff36=false;const t=s.getVideoTracks()[0],cap=t?.getCapabilities?.()||{},adv={};
 if(cap.focusMode?.includes('continuous'))adv.focusMode='continuous';
 if(cap.exposureMode?.includes('continuous'))adv.exposureMode='continuous';
 if(cap.whiteBalanceMode?.includes('continuous'))adv.whiteBalanceMode='continuous';
 if(Object.keys(adv).length)await t.applyConstraints({advanced:[adv]});}catch(e){}}
function focusRing36(x,y){const f=$('finder'),d=document.createElement('div');d.style.cssText='position:absolute;pointer-events:none;width:58px;height:58px;border:2px solid #fff;border-radius:50%;box-shadow:0 0 0 1px rgba(0,0,0,.35);transform:translate(-50%,-50%);transition:opacity .4s;z-index:5;left:'+x+'px;top:'+y+'px';f.appendChild(d);setTimeout(()=>{d.style.opacity='0'},500);setTimeout(()=>d.remove(),950);}
// Convert a tap on the preview to 0..1 coordinates inside the camera frame (honours object-fit).
function tapToVideo36(cx,cy){const v=$('video'),r=v.getBoundingClientRect(),vw=v.videoWidth,vh=v.videoHeight;if(!vw||!vh||!r.width||!r.height)return null;
 const cover=getComputedStyle(v).objectFit==='cover',sc=(cover?Math.max:Math.min)(r.width/vw,r.height/vh),w=vw*sc,h=vh*sc,ox=r.left+(r.width-w)/2,oy=r.top+(r.height-h)/2,x=(cx-ox)/w,y=(cy-oy)/h;
 return x<0||x>1||y<0||y>1?null:{x,y};}
$('finder').addEventListener('click',async e=>{if(e.target.closest('button')||!stream)return;const fr=$('finder').getBoundingClientRect();focusRing36(e.clientX-fr.left,e.clientY-fr.top);
 try{const t=stream.getVideoTracks()[0],cap=t?.getCapabilities?.()||{},pt=tapToVideo36(e.clientX,e.clientY),adv={};
  adv.focusMode=cap.focusMode?.includes('single-shot')?'single-shot':'continuous';
  if(cap.exposureMode?.includes('single-shot'))adv.exposureMode='single-shot';
  if(pt)adv.pointsOfInterest=[pt];
  try{await t.applyConstraints({advanced:[adv]});}catch(err){delete adv.pointsOfInterest;await t.applyConstraints({advanced:[adv]});}
  setTimeout(()=>{if(stream)tuneTrack36(stream)},1500);}catch(err){}});
// Wait (at most ~380 ms) until the preview is steady, so a shaky hand does not give a blurred page.
// The auto-capture path already waits for stable frames, so it skips this.
async function waitSteady36(v,maxMs=175){try{if(typeof stableFrames!=='undefined'&&stableFrames>=3)return;
 const w=48,h=Math.max(8,Math.round(w*v.videoHeight/v.videoWidth)),c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});let prev=null;const t0=performance.now();
 while(performance.now()-t0<maxMs){x.drawImage(v,0,0,w,h);const d=x.getImageData(0,0,w,h).data;
  if(prev){let s=0,n=0;for(let i=1;i<d.length;i+=16){s+=Math.abs(d[i]-prev[i]);n++}if(s/n<2.2)return;}
  prev=d;await new Promise(r=>setTimeout(r,45));}}catch(e){}}
// Use the camera's still-photo pipeline (Chrome on Android) only when it can add detail. It is skipped when
// the video frame already reaches the profile limit, has a short timeout, and switches itself off for the
// rest of the session after any failure, mismatch or slow answer, so continuous scanning never waits for it.
async function upgradeWithPhoto36(c,v){if(photoOff36||!('ImageCapture'in window)||!stream)return;
 const limit=scanCaptureLimit36();if(Math.max(c.width,c.height)>=limit*.97)return;
 const t0=performance.now();
 try{const track=stream.getVideoTracks()[0];if(!track||track.readyState!=='live'){photoOff36=true;return}
  const blob=await Promise.race([new ImageCapture(track).takePhoto(),new Promise((_,rej)=>setTimeout(()=>rej(Error('timeout')),1200))]);
  if(!blob||!/^image\//.test(blob.type)){photoOff36=true;return}const bmp=await createImageBitmap(blob);
  try{const vw=v.videoWidth,vh=v.videoHeight;if(!vw||!vh){return}
   if(Math.abs((bmp.width/bmp.height)/(vw/vh)-1)>.03||bmp.width*bmp.height<vw*vh*1.25){photoOff36=true;return}
   const k=Math.min(1,limit/Math.max(bmp.width,bmp.height)),W=Math.round(bmp.width*k),H=Math.round(bmp.height*k);
   if(W*H<=c.width*c.height){photoOff36=true;return}
   c.width=W;c.height=H;c.getContext('2d').drawImage(bmp,0,0,W,H);
  }finally{if(bmp.close)bmp.close();}
  if(performance.now()-t0>1000)photoOff36=true;
 }catch(e){photoOff36=true;console.info('takePhoto off:',e&&e.message)}}
// Smooth the live paper outline so it does not jitter while the phone moves; a big jump snaps at once.
const drawLiveRaw36=drawLive;
drawLive=function(r){if(!reliable(r)){smooth36=null;return drawLiveRaw36(r)}
 const cur=r.corners;
 if(smooth36&&cur.every((p,i)=>Math.hypot(p.x-smooth36[i].x,p.y-smooth36[i].y)<.08))smooth36=cur.map((p,i)=>({x:smooth36[i].x+(p.x-smooth36[i].x)*.45,y:smooth36[i].y+(p.y-smooth36[i].y)*.45}));
 else smooth36=cur.map(p=>({x:p.x,y:p.y}));
 return drawLiveRaw36({...r,corners:smooth36});};

// Camera-first preview. Cover is visual only: full source frame remains in saved photos.
let previewFull36=storage.get('docscan-preview-full',false)===true;
function cameraResolution36(){const v=$('video');return v.videoWidth&&v.videoHeight?`Camera đang cấp ${v.videoWidth} × ${v.videoHeight} px`:'Camera chưa cấp khung hình';}
function previewGeometry36(){const f=$('finder'),v=$('video'),w=f.clientWidth,h=f.clientHeight,vw=v.videoWidth,vh=v.videoHeight;if(!w||!h||!vw||!vh)return null;
 const fill=!previewFull36&&((w>=h)===(vw>=vh));const k=(fill?Math.max:Math.min)(w/vw,h/vh),iw=vw*k,ih=vh*k;
 const fr=f.getBoundingClientRect(),top=$('camera').querySelector('.camtop'),bottom=$('camera').querySelector('.camcontrols');
 const overlay=getComputedStyle(top).position==='absolute';const t=overlay?Math.max(0,top.getBoundingClientRect().bottom-fr.top):0,b=overlay?Math.max(0,fr.bottom-bottom.getBoundingClientRect().top):0;
 return {fill,w,h,iw,ih,t,b,left:(w-iw)/2,top:(h-ih)/2};}
function layoutPreview36(){const f=$('finder'),g=$('frame'),a=previewGeometry36();if(!a)return;
 f.classList.toggle('fill-preview',a.fill);f.style.setProperty('--cam-bottom',a.b+'px');
 const x1=Math.max(0,a.left),x2=Math.min(a.w,a.left+a.iw),y1=Math.max(a.t,a.top),y2=Math.min(a.h-a.b,a.top+a.ih);
 const pad=Math.max(0,Math.min(10,(x2-x1)*.03,(y2-y1)*.03));
 Object.assign(g.style,{left:(x1+pad)+'px',top:(y1+pad)+'px',width:Math.max(0,x2-x1-2*pad)+'px',height:Math.max(0,y2-y1-2*pad)+'px'});
}
function compactCameraMenu36(){sheet('Tùy chọn camera',`<p class="notice">${cameraResolution36()} · Phủ khung chỉ thay đổi xem trước, ảnh lưu vẫn giữ toàn bộ khung camera.</p>`+
 menu('install','download','Cài ra màn hình chính','Mở như ứng dụng, không có thanh địa chỉ thông thường')+
 menu('compactNative36','camera','Camera điện thoại','Dùng ứng dụng camera gốc khi cần ảnh rõ hơn')+
 menu('cameraSelect36','camera','Chọn camera','Đổi camera trước, sau hoặc webcam máy tính')+
 menu('compactAuto36','camera','Tự chụp: '+(autoCapture?'Bật':'Tắt'))+
 (!cardMode?menu('compactQuick36','scan','Quét liên tiếp: '+(quickMode?'Bật':'Tắt'),'Làm rõ sau khi nhấn Hoàn tất'):'')+
 menu('profile36','settings','Chất lượng chụp',({fast:'Nhanh',normal:'Cân bằng',high:'HD'})[scanProfile36])+
 menu('compactFit36','images','Xem trước: '+(previewFull36?'Toàn ảnh':'Phủ khung'),'Đổi cách hiển thị, không đổi ảnh lưu')+
 `<label class="choice"><input id="gridToggle" type="checkbox" ${grid?'checked':''}>Lưới căn chỉnh 3 × 3</label>`);}
$('video').addEventListener('loadedmetadata',layoutPreview36);$('video').addEventListener('resize',layoutPreview36);
if(typeof ResizeObserver==='function')new ResizeObserver(layoutPreview36).observe($('finder'));else window.addEventListener('resize',layoutPreview36);

function quadVisible36(r){const a=previewGeometry36();if(!a)return false;return r.corners.every(p=>{const x=p.x*a.iw+a.left,y=p.y*a.ih+a.top;return x>=0&&x<=a.w&&y>=a.t&&y<=a.h-a.b;});}

// Try native camera constraints in order; never retry a denied permission or busy device.
let chosenCamera36='';
function mobileCamera36(){return typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches;}
async function openCameraStream36(token){
 const md=navigator.mediaDevices;
 if(!md?.getUserMedia)throw Error('Cần mở bằng HTTPS hoặc localhost.');
 const mobile=mobileCamera36(),portrait=mobile&&matchMedia('(orientation: portrait)').matches;
 const long=scanProfile36==='high'?3840:scanProfile36==='fast'?1600:2560;
 const short=scanProfile36==='high'?2880:scanProfile36==='fast'?1200:1920;
 const quality={width:{ideal:portrait?short:long},height:{ideal:portrait?long:short},frameRate:{ideal:30}};
 const preference=mobile?{facingMode:{ideal:'environment'}}:{};
 const attempts=chosenCamera36?[{...quality,deviceId:{exact:chosenCamera36}},{deviceId:{exact:chosenCamera36}},{...quality,...preference},true]:[{...quality,...preference},true];
 let last;
 for(const video of attempts){
  if(token!==camToken||screen!=='camera')throw Error('Đã hủy mở camera');
  try{
   const s=await md.getUserMedia({video,audio:false});
   if(token===camToken&&screen==='camera'&&chosenCamera36&&!video.deviceId){chosenCamera36='';toast('Camera đã chọn không khả dụng; đang dùng camera mặc định.');}
   return s;
  }catch(e){last=e;if(!['OverconstrainedError','NotFoundError','TypeError','ConstraintNotSatisfiedError','DevicesNotFoundError'].includes(e.name))throw e;}
 }
 throw last;
}
function cameraError36(e){
 if(!window.isSecureContext)return 'Camera cần HTTPS. Hãy mở trực tiếp https://pdf.hachihi.com/scan/.';
 const policy=document.permissionsPolicy||document.featurePolicy;
 try{if(policy?.allowsFeature&&!policy.allowsFeature('camera'))return 'Trang nhúng không cho phép camera. Hãy mở trực tiếp https://pdf.hachihi.com/scan/.';}catch{}
 return ({NotAllowedError:'Hãy cấp quyền camera trong thanh địa chỉ trình duyệt và kiểm tra quyền camera của hệ điều hành.',SecurityError:'Trình duyệt chặn camera. Hãy kiểm tra quyền và mở trực tiếp trang scan.',NotReadableError:'Camera có thể đang được ứng dụng khác sử dụng. Hãy đóng ứng dụng đó rồi thử lại.',NotFoundError:'Không tìm thấy camera. Kiểm tra kết nối webcam hoặc chọn ảnh.',OverconstrainedError:'Camera không hỗ trợ cấu hình này. Hãy chọn camera khác.'})[e.name]||'Không mở được camera. Hãy thử chọn camera khác hoặc nhập ảnh có sẵn.';
}
async function cameraSelect36(){
 let list=[];try{list=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput'&&d.deviceId);}catch{}
 if(screen!=='camera')return;
 const current=chosenCamera36||stream?.getVideoTracks()[0]?.getSettings?.().deviceId||'';
 sheet('Chọn camera',`<div class="field"><label for="cameraDevice36">Thiết bị</label><select id="cameraDevice36"><option value="">Tự động</option>${list.map((d,i)=>`<option value="${esc(d.deviceId)}" ${d.deviceId===current?'selected':''}>${esc(d.label||'Camera '+(i+1))}</option>`).join('')}</select></div>${list.length?'':'<p class="notice">Cần cấp quyền camera để hiển thị danh sách thiết bị.</p>'}<button class="btn primary" data-action="cameraApply36">Mở camera</button>`);
}
async function cameraApply36(){chosenCamera36=$('cameraDevice36').value;closeSheet();await startCamera();}
function zoomLevels36(track){
 const bounds=track?.getCapabilities?.().zoom;
 if(!bounds||!Number.isFinite(bounds.min)||!Number.isFinite(bounds.max)||bounds.max<=bounds.min)return [];
 return [1,2,3].filter(v=>v>=bounds.min&&v<=bounds.max&&(!bounds.step||Math.abs((v-bounds.min)/bounds.step-Math.round((v-bounds.min)/bounds.step))<.01));
}
function syncZoom36(){
 const track=stream?.getVideoTracks()[0],btn=$('zoomBtn36');
 try{const levels=zoomLevels36(track),value=track?.getSettings?.().zoom;btn.hidden=levels.length<2||!Number.isFinite(value);btn.textContent=Number.isFinite(value)?(Math.round(value*10)/10)+'×':'1×';}catch{btn.hidden=true;}
}
async function cycleZoom36(){
 const track=stream?.getVideoTracks()[0],token=camToken;try{
 const levels=zoomLevels36(track),now=track?.getSettings?.().zoom;if(levels.length<2||!Number.isFinite(now))return;
 const next=levels.find(v=>v>now+.01)??levels[0];
 await track.applyConstraints({advanced:[{zoom:next}]});
 if(token!==camToken)return;stableFrames=0;lastQuad=null;modeEpoch++;syncZoom36();
 if(Math.abs((track.getSettings?.().zoom??-1)-next)>.1)toast('Camera không đổi được mức zoom.');
 }catch{toast('Camera không hỗ trợ mức zoom này.');syncZoom36();}
}
// Wake Lock only while a real camera stream is active; avoid retaining stale locks.
let wake36=null;
function releaseWake36(){const old=wake36;wake36=null;if(old)Promise.resolve(old.release()).catch(()=>{});}
async function keepAwake36(token){
 if(!navigator.wakeLock?.request||document.hidden||!stream||wake36)return;
 try{const lock=await navigator.wakeLock.request('screen');
 if(token!==camToken||screen!=='camera'||!stream||document.hidden||wake36){await lock.release();return;}
 wake36=lock;lock.addEventListener('release',()=>{if(wake36===lock)wake36=null;});
 }catch{}
}
$('video').addEventListener('loadedmetadata',()=>{if(stream&&$('finder').classList.contains('live'))fastQueueUI();});
const stopBeforeCamera4=stopCamera;
stopCamera=function(){releaseWake36();$('zoomBtn36').hidden=true;return stopBeforeCamera4();};
// The fullscreen API still requires a real user gesture, including automatic entry.
(function(){const btn=$('cameraFull36'),root=document.documentElement;let owned=false,pending=false,autoTried=false;
 const current=()=>document.fullscreenElement||document.webkitFullscreenElement;
 const sync=()=>{const on=current()===root&&owned;root.classList.toggle('scan-fullscreen',on);btn.innerHTML=icon(on?'shrink36':'expand36');btn.title=on?'Thoát toàn màn hình':'Toàn màn hình';btn.setAttribute('aria-label',btn.title);btn.setAttribute('aria-pressed',String(on));requestAnimationFrame(layoutPreview36);};
 const leave=()=>{if(current()!==root||!owned)return;const exit=document.exitFullscreen||document.webkitExitFullscreen;try{Promise.resolve(exit?.call(document)).catch(()=>{});}catch{} };
 const fallback=()=>{sheet('Mở camera rộng hơn','<p>Trình duyệt không cho bật toàn màn hình. Cài DocScan ra màn hình chính để mở như ứng dụng riêng, không có thanh địa chỉ thông thường.</p>'+menu('install','download','Cài đặt ứng dụng','Android: menu trình duyệt · iPhone: Safari → Chia sẻ')+'<button class="btn wide" data-action="closeSheet">Đóng</button>');};
 async function enter(manual){
  if(screen!=='camera'||pending||current())return;
  const request=root.requestFullscreen||root.webkitRequestFullscreen;
  if(!request||document.fullscreenEnabled===false){if(manual)fallback();return;}
  pending=true;owned=true;try{await request.call(root);if(screen!=='camera')leave();sync();}catch{owned=false;sync();if(manual&&screen==='camera')fallback();}finally{pending=false;}
 }
 document.addEventListener('fullscreenchange',()=>{if(!current())owned=false;if(screen!=='camera')leave();sync();});
 document.addEventListener('webkitfullscreenchange',()=>{if(!current())owned=false;if(screen!=='camera')leave();sync();});
 btn.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(screen!=='camera'||pending)return;if(current()===root&&owned){leave();return;}void enter(true);});
 const originalShow=show;show=function(name){if(name!=='camera'){leave();autoTried=false;}const result=originalShow(name);requestAnimationFrame(layoutPreview36);return result;};
 const startBeforeCamera4=startCamera;
 startCamera=async function(){
  const started=startBeforeCamera4();
  if(screen==='camera'&&!autoTried&&mobileCamera36()&&navigator.userActivation?.isActive&&!matchMedia('(display-mode: standalone)').matches&&!navigator.standalone){autoTried=true;void enter(false);}
  const token=camToken;await started;
  if(token===camToken&&screen==='camera'&&stream){syncZoom36();fastQueueUI();void keepAwake36(token);}
 };
 window.addEventListener('pagehide',()=>{leave();releaseWake36();});
 sync();
})();
