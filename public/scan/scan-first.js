'use strict';
// V3.6 Scan First. No OCR, AI, network processing or new database schema.
let scanProfile36=storage.get('docscan-scan-profile','normal');
if(!['fast','normal','high'].includes(scanProfile36))scanProfile36='normal';
if(scanProfile36==='high')quality='high';
let autoDeskew36=storage.get('docscan-auto-deskew',true)!==false;
function scanCaptureLimit36(){return {fast:1600,normal:2500,high:4096}[scanProfile36]||2500;}
function angle36(v){return Number.isFinite(v)?Math.max(-12,Math.min(12,Math.round(v*10)/10)):0;}
function normalizeTuning36(t,f){const n=(v,lo,hi,d)=>Number.isFinite(v)?Math.max(lo,Math.min(hi,Math.round(v))):d;t=t||{};return {brightness:n(t.brightness,-50,50,0),contrast:n(t.contrast,-40,80,0),sharpness:n(t.sharpness,0,100,['clear','magic'].includes(f)?20:0),shadow:n(t.shadow,0,100,0),denoise:n(t.denoise,0,100,0),preserveColor:t.preserveColor!==false};}
const preset36=f=>({clear:'magic',shadow:'deshadow',stamp:'signature'}[f]||f);
function paddedCanvas36(im,max,angle){const a=angle36(angle)*Math.PI/180;const w=im.width,h=im.height,cos=Math.abs(Math.cos(a)),sin=Math.abs(Math.sin(a));const W=w*cos+h*sin,H=w*sin+h*cos,d=ScanEngine.fitScanSize40(W,H,max),k=Math.min(d.w/W,d.h/H);const c=document.createElement('canvas');c.width=d.w;c.height=d.h;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.translate(c.width/2,c.height/2);x.rotate(a);x.drawImage(im,-w*k/2,-h*k/2,w*k,h*k);x.setTransform(1,0,0,1,0,0);return c;}
async function estimateAngle36(src){let c;try{c=canvasImage(await loadImage(src),240);try{return angle36(await workerJob('deskew',c))}catch{return angle36(ScanEngine.estimateDeskew(c.getContext('2d').getImageData(0,0,c.width,c.height).data,c.width,c.height))}}catch{return 0}finally{if(c)c.width=c.height=1;}}
// Always re-render from the perspective-corrected base, not from an already filtered JPEG.
filteredURL=async function(base,f,tuning,angle=0){
 const t=normalizeTuning36(tuning,f);if(f==='original'&&!angle&&!t.brightness&&!t.contrast&&!t.sharpness&&!t.shadow&&!t.denoise)return base;
 const im=await loadImage(base);let c=null;
 try{
  let arr;const process=()=>workerJob('filter',c,{filter:preset36(f),tuning:t});
  try{c=paddedCanvas36(im,4096,angle);arr=await process()}catch{
   // Retry a lower resolution off the UI thread before the last-resort fallback.
   if(!c||Math.max(c.width,c.height)>3200){if(c)c.width=c.height=1;try{c=paddedCanvas36(im,3200,angle);arr=await process();toast('Thiết bị cần giảm độ phân giải bản làm rõ; ảnh nguồn vẫn được giữ.')}catch{}}
   if(!arr){if(c)c.width=c.height=1;c=paddedCanvas36(im,2200,angle);toast('Xử lý dự phòng · đã giữ ảnh nguồn, giảm độ phân giải bản làm rõ.');arr=ScanEngine.filterWithTuning(c.getContext('2d').getImageData(0,0,c.width,c.height).data,c.width,c.height,preset36(f),t)}
  }
  c.getContext('2d').putImageData(new ImageData(arr,c.width,c.height),0,0);return await canvasURL(c,.96);
 }finally{if(c)c.width=c.height=1}
};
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
function profileMenu36(){sheet('Chất lượng chụp',`<p class="notice">${cameraResolution36()} · Camera thực tế quyết định độ phân giải. HD+ giới hạn 12 MP; thiết bị ít RAM có thể hạ mức này để giữ ổn định. Không phóng to ảnh. Tắt Quét liên tiếp nếu muốn chọn ảnh nét hơn và thử camera chụp ảnh tĩnh. Chọn Camera điện thoại trong menu … nếu cần ảnh gốc sắc nét hơn.</p>${[['fast','Nhanh','Cạnh dài tối đa 1.600px'],['normal','Cân bằng','Cạnh dài tối đa 2.500px'],['high','HD+','Tối đa 4.096px / 12 MP · tốn thêm RAM']].map(([v,n,sub])=>`<label class="choice"><input type="radio" name="profile36" value="${v}" ${scanProfile36===v?'checked':''}><span><strong>${n}</strong><small>${sub}</small></span></label>`).join('')}<label class="choice"><input type="checkbox" id="deskewPref36" ${autoDeskew36?'checked':''}> Tự sửa nghiêng nhẹ khi đủ tin cậy</label><button class="btn primary" data-action="saveProfile36">Lưu cài đặt</button>`);}
const autoBefore36=autoUI;autoUI=function(){autoBefore36();$('hd36').textContent=({fast:'Nhanh',normal:'Chuẩn',high:'HD+'})[scanProfile36];};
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
 case 'profile36':return profileMenu36();case 'saveProfile36':{const next=document.querySelector('[name=profile36]:checked').value,changed=next!==scanProfile36;if(changed&&next==='high')quality='high';else if(changed&&scanProfile36==='high'&&quality==='high')quality='normal';scanProfile36=next;autoDeskew36=$('deskewPref36').checked;storage.set('docscan-scan-profile',next);storage.set('docscan-auto-deskew',autoDeskew36);closeSheet();autoUI();if(changed&&screen==='camera')await startCamera();toast('Đã lưu chất lượng chụp');return;}
 case 'scanSettings':sheet('Cài đặt quét',`<label class="choice"><input id="gridToggle" type="checkbox" ${grid?'checked':''}>Lưới căn chỉnh</label><div class="field"><label for="defaultFilter">Bộ lọc mặc định</label><select id="defaultFilter">${filterItems.map(f=>`<option value="${f[0]}" ${filterDefault===f[0]?'selected':''}>${f[1]}</option>`).join('')}</select></div>`+menu('cropPrefs35','settings','Cách căn chỉnh',quickMode?'Quét liên tiếp, chỉnh sau':'Kiểm tra từng trang')+menu('profile36','camera','Chất lượng chụp','Nhanh / Cân bằng / HD+'));return;
 case 'cameraSelect36':return cameraSelect36();case 'cameraApply36':return cameraApply36();case 'zoom36':return cycleZoom36();
 case 'cameraMenu':return compactCameraMenu36();case 'compactAuto36':await actionBefore36('autoToggle');compactCameraMenu36();return;case 'compactQuick36':await actionBefore36('quickToggle');compactCameraMenu36();return;case 'compactFit36':previewFull36=!previewFull36;storage.set('docscan-preview-full',previewFull36);layoutPreview36();compactCameraMenu36();return;case 'compactNative36':closeSheet();return actionBefore36('nativeCapture');
 case 'batchFilter36':return batchMenu36();case 'applyBatch36':return applyBatch36();
 case 'docMenu':sheet('Tùy chọn tài liệu',menu('rename','edit','Đổi tên')+menu('export','download','Xuất khác','PDF riêng, JPG, ZIP, khổ giấy')+menu('batchFilter36','spark','Làm rõ tất cả trang')+(active?.pages.length>1?menu('duplicateCheck40','images','Kiểm tra ảnh trùng','So khớp ảnh gốc, không tự xóa'):'')+menu('backupCurrent','download','Sao lưu tài liệu này')+menu('deleteDoc','trash','Xóa tài liệu'));return;
 case 'reviewMenu':sheet('Tùy chọn ảnh',menu('compare36','images','So sánh ảnh gốc')+menu('adjust36','settings','Tùy chỉnh chất lượng')+menu('resetPage36','reset','Khôi phục toàn ảnh gốc')+menu('retake','camera','Chụp lại hoặc thay ảnh'));return;
 case 'resetPage36':if(draft&&confirm('Khôi phục toàn ảnh gốc? Có thể hoàn tác trước khi lưu.')){closeSheet();const before=recipe36();await restoreRecipe36({points:fullCorners(),rotation:0,filter:'original',tuning:null,fineAngle:0,detection:'manual'});remember36(before);}return;
 case 'applyCrop':case 'rotate':{if(!draft)return;const d=draft,before=recipe36(),snapshot={...d,points:d.points.map(p=>p.slice())};if(a==='applyCrop'&&!validCrop(cropPoints))return actionBefore36(a);historyMuted36++;try{if(a==='applyCrop')d.fineAngle=0;await actionBefore36(a);}catch(e){if(draft===d)Object.assign(d,snapshot);throw e;}finally{historyMuted36--;}remember36(before);return;}
 }return actionBefore36(a);};

// ---- V3.7: capture quality helpers ---------------------------------------------------------
// Best effort only: every call is guarded because support differs by browser and device.
let photoOff36=false;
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
async function waitSteady36(v,maxMs=320){try{if(typeof stableFrames!=='undefined'&&stableFrames>=3)return;
 const w=48,h=Math.max(8,Math.round(w*v.videoHeight/v.videoWidth)),c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});let prev=null;const t0=performance.now();
 while(performance.now()-t0<maxMs){x.drawImage(v,0,0,w,h);const d=x.getImageData(0,0,w,h).data;
  if(prev){let s=0,n=0;for(let i=1;i<d.length;i+=16){s+=Math.abs(d[i]-prev[i]);n++}if(s/n<2.2)return;}
  prev=d;await new Promise(r=>setTimeout(r,70));}}catch(e){}}
// Use the camera's still-photo pipeline (Chrome on Android) only when it can add detail. It is skipped when
// the video frame already reaches the profile limit, has a short timeout, and switches itself off for the
// rest of the session after any failure, mismatch or slow answer, so continuous scanning never waits for it.
function sampleQuality40(source,w,h){
 const d=ScanEngine.fitScanSize40(w,h,360),c=document.createElement('canvas');c.width=d.w;c.height=d.h;
 try{const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(source,0,0,d.w,d.h);return ScanEngine.frameQuality40(x.getImageData(0,0,d.w,d.h).data,d.w,d.h)}finally{c.width=c.height=1}
}
async function chooseSharpFrame40(c,v,token){
 // Manual single-page only. Keep the first full-size frame, try at most 2 fresh frames / 150 ms.
 if(scanProfile36==='fast'||captureSignature||document.hidden)return;
 try{
  const ref=sampleQuality40(c,c.width,c.height);let best=ref,prevTime=v.currentTime;
  for(let i=0;i<2;i++){
   await new Promise(r=>setTimeout(r,65));
   if(token!==camToken||!stream||document.hidden||!v.videoWidth||v.readyState<2)break;
   if(v.currentTime===prevTime)continue;prevTime=v.currentTime;
   if(Math.abs(v.videoWidth/v.videoHeight-c.width/c.height)>.02)break;
   const candidate=sampleQuality40(v,v.videoWidth,v.videoHeight);
   if(ScanEngine.betterFrame40(ref,best,candidate)){c.getContext('2d').drawImage(v,0,0,c.width,c.height);best=candidate;}
  }
 }catch(e){console.info('Smart frame skipped:',e?.message);}
}
async function upgradeWithPhoto36(c,v){const token=camToken;if(photoOff36||!('ImageCapture'in window)||!stream)return;
 const limit=scanCaptureLimit36();if(Math.max(c.width,c.height)>=limit*.97)return;
 const t0=performance.now();
 try{const track=stream.getVideoTracks()[0];if(!track||track.readyState!=='live'){photoOff36=true;return}
  const blob=await Promise.race([new ImageCapture(track).takePhoto(),new Promise((_,rej)=>setTimeout(()=>rej(Error('timeout')),1200))]);
  if(!blob||!/^image\//.test(blob.type)){photoOff36=true;return}const bmp=await createImageBitmap(blob);
  try{const vw=v.videoWidth,vh=v.videoHeight;if(!vw||!vh){return}
   if(Math.abs((bmp.width/bmp.height)/(vw/vh)-1)>.03||bmp.width*bmp.height<vw*vh*1.25){photoOff36=true;return}
   const d=ScanEngine.fitScanSize40(bmp.width,bmp.height,limit),W=d.w,H=d.h;
   if(W*H<=c.width*c.height){photoOff36=true;return}
   if(token!==camToken||!stream||document.hidden)return;
   const videoQ=sampleQuality40(c,c.width,c.height),photoQ=sampleQuality40(bmp,bmp.width,bmp.height);
   // Higher pixel count alone is not proof of a sharper shot; reject changed/blurrier still photos.
   if(ScanEngine.frameDistance40(videoQ,photoQ)>.05||photoQ.sharpness<videoQ.sharpness*.85||Math.abs(photoQ.brightness-videoQ.brightness)>18)return;
   c.width=W;c.height=H;c.getContext('2d').drawImage(bmp,0,0,W,H);
  }finally{if(bmp.close)bmp.close();}
  if(performance.now()-t0>1000)photoOff36=true;
 }catch(e){photoOff36=true;console.info('takePhoto off:',e&&e.message)}}
// Smooth only the displayed outline. Held outlines never authorize cropping or auto-capture.
let outline36={quad:null,raw:null,record:null,last:0,lastGood:0,steady:0};
function resetOutline36(){outline36={quad:null,raw:null,record:null,last:0,lastGood:0,steady:0};}
function outlineSteady36(){return outline36.steady>=600&&performance.now()-outline36.lastGood<350;}
const drawLiveRaw36=drawLive;
drawLive=function(r){
 const now=performance.now(),o=outline36,dt=o.last?now-o.last:0;o.last=now;
 if(!reliable(r)){
  o.steady=0;o.raw=null;
  if(o.record&&now-o.lastGood<=180)return drawLiveRaw36({...o.record,corners:o.quad});
  resetOutline36();return drawLiveRaw36(r);
 }
 const cur=r.corners,copy=cur.map(p=>({x:p.x,y:p.y}));
 const delta=(a,b)=>a&&b?Math.max(...a.map((p,i)=>Math.hypot(p.x-b[i].x,p.y-b[i].y))):Infinity;
 const rawMove=delta(cur,o.raw),shift=delta(cur,o.quad);
 const good=!r.warnings.some(w=>['blur','low_light','glare','cropped_edge','high_perspective'].includes(w))&&quadVisible36(r);
 o.steady=good&&rawMove<.018&&dt>0&&dt<=500?Math.min(1000,o.steady+dt):0;
 if(!o.quad||shift>.035)o.quad=copy;
 else{const alpha=shift<.001?0:Math.min(.94,.48+shift*10);o.quad=cur.map((p,i)=>({x:o.quad[i].x+(p.x-o.quad[i].x)*alpha,y:o.quad[i].y+(p.y-o.quad[i].y)*alpha}));}
 o.raw=copy;o.record=r;o.lastGood=now;
 return drawLiveRaw36({...r,corners:o.quad});
};

// Camera-first preview. Cover is visual only: full source frame remains in saved photos.
let previewFull36=storage.get('docscan-preview-full',false)===true;
function cameraResolution36(){const v=$('video');return v.videoWidth&&v.videoHeight?`Camera đang cấp ${v.videoWidth} × ${v.videoHeight} px`:'Camera chưa cấp khung hình';}
function previewGeometry36(){const f=$('finder'),v=$('video'),w=f.clientWidth,h=f.clientHeight,vw=v.videoWidth,vh=v.videoHeight;if(!w||!h||!vw||!vh)return null;
 const fill=!previewFull36&&((w>=h)===(vw>=vh));const k=(fill?Math.max:Math.min)(w/vw,h/vh),iw=vw*k,ih=vh*k;
 const fr=f.getBoundingClientRect(),top=$('camera').querySelector('.camtop'),bottom=$('camera').querySelector('.camcontrols');
 const overlay=getComputedStyle(top).position==='absolute';const t=overlay?Math.max(0,top.getBoundingClientRect().bottom-fr.top):0,b=overlay?Math.max(0,fr.bottom-bottom.getBoundingClientRect().top):0;
 return {fill,w,h,iw,ih,t,b,left:(w-iw)/2,top:(h-ih)/2};}
// Fit the guide to the visible camera area, not to the whole device. It is only a guide;
// perspective correction still uses the detected page on the full-resolution original.
function guideGeometry36(a,kind){
 const x1=Math.max(0,a.left),x2=Math.min(a.w,a.left+a.iw),y1=Math.max(a.t,a.top),y2=Math.min(a.h-a.b,a.top+a.ih);
 const w=Math.max(0,x2-x1),h=Math.max(0,y2-y1),pad=Math.max(0,Math.min(14,w*.045,h*.045));
 const aw=Math.max(0,w-2*pad),ah=Math.max(0,h-2*pad);
 const ratio={doc:210/297,card:85.6/53.98,receipt:.40,board:16/9}[kind]||210/297;
 const width=Math.min(aw,ah*ratio),height=width/ratio;
 return {left:x1+(w-width)/2,top:y1+(h-height)/2,width,height};
}
function layoutPreview36(){const f=$('finder'),g=$('frame'),a=previewGeometry36();if(!a)return;
 f.classList.toggle('fill-preview',a.fill);f.style.setProperty('--cam-bottom',a.b+'px');
 const kind=scanKind36(),box=guideGeometry36(a,kind);g.dataset.scanKind=kind;
 Object.assign(g.style,Object.fromEntries(Object.entries(box).map(([k,v])=>[k,v+'px'])));
 // Geometry may change from rotation, fullscreen or zoom. Align any fresh overlay again.
 if(outline36.record&&outline36.quad&&performance.now()-outline36.lastGood<=180&&screen==='camera'&&!busy&&!quickSaving&&$('sheetBack').hidden)drawLiveRaw36({...outline36.record,corners:outline36.quad});
 else setLiveQuad36(false);
}
function compactCameraMenu36(){sheet('Tùy chọn camera',`<p class="notice">${cameraResolution36()} · Phủ khung chỉ thay đổi xem trước, ảnh lưu vẫn giữ toàn bộ khung camera.</p>`+
 menu('install','download','Cài ra màn hình chính','Mở như ứng dụng, không có thanh địa chỉ thông thường')+
 menu('compactNative36','camera','Camera điện thoại','Dùng ứng dụng camera gốc khi cần ảnh rõ hơn')+
 menu('cameraSelect36','camera','Chọn camera','Đổi camera trước, sau hoặc webcam máy tính')+
 menu('compactAuto36','camera','Tự chụp: '+(autoCapture?'Bật':'Tắt'))+
 (!cardMode?menu('compactQuick36','scan','Quét liên tiếp: '+(quickMode?'Bật':'Tắt'),'Làm rõ sau khi nhấn Hoàn tất'):'')+
 menu('profile36','settings','Chất lượng chụp',({fast:'Nhanh',normal:'Cân bằng',high:'HD+'})[scanProfile36])+
 menu('compactFit36','images','Xem trước: '+(previewFull36?'Toàn ảnh':'Phủ khung'),'Đổi cách hiển thị, không đổi ảnh lưu')+
 `<label class="choice"><input id="gridToggle" type="checkbox" ${grid?'checked':''}>Lưới căn chỉnh 3 × 3</label>`);}
$('video').addEventListener('loadedmetadata',layoutPreview36);$('video').addEventListener('resize',layoutPreview36);
if(typeof ResizeObserver==='function')new ResizeObserver(layoutPreview36).observe($('finder'));else window.addEventListener('resize',layoutPreview36);

function quadVisible36(r){const a=previewGeometry36();if(!a)return false;return expandCorners(r).every(p=>{const x=p[0]*a.iw+a.left,y=p[1]*a.ih+a.top;return x>=0&&x<=a.w&&y>=a.t&&y<=a.h-a.b;});}

// Try native camera constraints in order; never retry a denied permission or busy device.
let chosenCamera36='';
function mobileCamera36(){return typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches;}
async function openCameraStream36(token){
 const md=navigator.mediaDevices;
 if(!md?.getUserMedia)throw Error('Cần mở bằng HTTPS hoặc localhost.');
 const mobile=mobileCamera36(),portrait=mobile&&matchMedia('(orientation: portrait)').matches;
 const long=scanProfile36==='high'?4096:scanProfile36==='fast'?1600:2560;
 const short=scanProfile36==='high'?3072:scanProfile36==='fast'?1200:1920;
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
 if(token!==camToken)return;stableFrames=0;lastQuad=null;modeEpoch++;resetOutline36();setLiveQuad36(false);syncZoom36();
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

// Do not carry an auto-capture lock across tab switches or display rotations.
document.addEventListener('visibilitychange',()=>{modeEpoch++;stableFrames=0;lastQuad=null;resetOutline36();setLiveQuad36(false);});
window.addEventListener('orientationchange',()=>{modeEpoch++;stableFrames=0;lastQuad=null;resetOutline36();setLiveQuad36(false);});

// Camera6 scan-type menu. Never repurpose a document containing existing pages or a draft.
function scanModeMenu36(){
 stableFrames=0;lastQuad=null;modeEpoch++;resetOutline36();setLiveQuad36(false);
 const kind=scanKind36(),chosen=k=>k===kind?' · Đang chọn':'';
 sheet('Chọn loại quét',
  menu('modeDocument','file','Tài liệu'+chosen('doc'),'Hợp đồng, giấy tờ nhiều trang')+
  menu('modeCard','scan','CCCD / thẻ'+chosen('card'),'Ngang, hai mặt ghép trên A4')+
  menu('modeReceipt36','file','Hóa đơn'+chosen('receipt'),'Giấy dài, hẹp, chữ nhỏ')+
  menu('modeBoard35','board','Bảng trắng'+chosen('board'),'Khung ngang rộng'));
}
function switchScanKind36(kind){
 if(!['doc','card','receipt','board'].includes(kind))return;
 if(active&&scanKind36()===kind){closeSheet();return;}
 if((active?.pages.length||draft)&&!confirm('Đổi loại quét sẽ tạo tài liệu mới. Các trang đã lưu vẫn được giữ.'+(draft?' Trang chưa lưu sẽ bị bỏ.':'')+' Tiếp tục?'))return;
 closeSheet();if(!active||active.pages.length||draft)newDoc();
 active.mode=kind==='card'?'card':'document';cardMode=kind==='card';delete active.preset;
 if(kind==='receipt'||kind==='board')active.preset=kind;
 active.name=kind==='doc'?defaultName():scanKindLabel36(kind)+' '+defaultName().replace('Tài liệu ','');
 modeEpoch++;previewFrame36=-1;lastHash='';lastQuad=null;stableFrames=0;lastCaptureAt=0;autoArmed=true;lastSignature=null;captureSignature=null;replacementFrames=0;resetOutline36();setLiveQuad36(false);
 autoUI();updateCounts();$('camhint').textContent=scanHint36(kind);
}
// Check *exact* original-image duplicates only; similar forms can legitimately be different.
async function exactDuplicateGroups40(pages,digest){
 const groups=new Map();
 for(let i=0;i<pages.length;i++){const hash=await digest(pages[i].source);if(!groups.has(hash))groups.set(hash,[]);groups.get(hash).push(i+1);}
 return [...groups.values()].filter(g=>g.length>1);
}
async function duplicateCheck40(){
 if(!active?.pages.length||draft)return;
 if(!globalThis.crypto?.subtle){toast('Trình duyệt chưa hỗ trợ kiểm tra ảnh trùng.');return;}
 const doc=active,pages=doc.pages.slice();progress('Đang kiểm tra ảnh gốc…');
 try{
  const groups=await exactDuplicateGroups40(pages,async src=>{const b=await asBlob(src);const digest=await crypto.subtle.digest('SHA-256',await b.arrayBuffer());return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');});
  if(active!==doc||doc.pages.length!==pages.length||pages.some((p,i)=>doc.pages[i]!==p))return;
  sheet('Kiểm tra ảnh trùng',groups.length?'<p class="notice">Ảnh gốc trùng hoàn toàn về nội dung file. Không có trang nào tự bị xóa.</p>'+groups.map(g=>'<p>Trang '+g.join(', ')+'</p>').join('')+'<p>Kiểm tra lại rồi xóa trang dư nếu cần trong Tài liệu.</p>':'<p>Không có file ảnh gốc trùng hoàn toàn. Các ảnh chụp gần giống nhau nhưng khác dữ liệu có thể không được phát hiện.</p>');
 }catch(e){toast('Chưa kiểm tra được ảnh trùng. Hãy thử lại.');}finally{progress('')}
}
const actionBeforeCamera6=action;
action=async function(a){
 if(a==='scanModeMenu')return scanModeMenu36();
 if(a==='duplicateCheck40')return duplicateCheck40();
 const kind={modeDocument:'doc',modeCard:'card',modeReceipt36:'receipt',modeBoard35:'board'}[a];
 if(kind)return switchScanKind36(kind);
 return actionBeforeCamera6(a);
};
