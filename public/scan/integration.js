/* DocScan bridge. This file runs only in /scan/, never in PDF Editor. */
(function(){'use strict';
 const key='pdftool-theme', originalApply=applyTheme;
 const polarity=()=>['emerald','black'].includes(currentTheme())?'dark':'light';
 let syncing=false;
 applyTheme=function(t){originalApply(t);if(!syncing){try{localStorage.setItem(key,polarity());}catch{}}};
 function sync(t){if(!['light','dark'].includes(t)||t===polarity())return;syncing=true;try{applyTheme(t==='dark'?'black':'blue');}finally{syncing=false;}}
 try{sync(localStorage.getItem(key)||(systemMedia.matches?'dark':'light'));}catch{}
 window.addEventListener('storage',e=>{if(e.key===key)sync(e.newValue);});
 function toggle(){applyTheme(polarity()==='dark'?'blue':'black');}
 // Theme is usable even while an export or image operation is busy.
 document.addEventListener('click',e=>{if(e.target.closest('[data-action="themeToggle"]')){e.preventDefault();e.stopImmediatePropagation();toggle();}},true);
 window.addEventListener('keydown',e=>{if(e.isComposing||e.repeat||!e.ctrlKey||!e.shiftKey||e.altKey||e.metaKey)return;if(e.code!=='F8'&&e.key!=='F8'&&e.keyCode!==119)return;e.preventDefault();e.stopImmediatePropagation();toggle();},true);
 // Do not keep a hardware camera active when another module or browser tab is used.
 window.addEventListener('pagehide',()=>{if(screen==='camera')stopCamera();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&screen==='camera'){stopCamera();$('camempty').hidden=false;$('camTitle').textContent='Camera đã tạm dừng';$('camDesc').textContent='Nhấn Mở camera để tiếp tục.';}});
 const before=action;action=async function(a){if(a!=='transferPDF'&&a!=='cancelTransferPDF')return before(a);
  if(a==='cancelTransferPDF'){const pending=$('sheetBody').querySelector('[data-transfer-id]')?.dataset.transferId;if(pending)await HDocumentTransfer.remove(pending);closeSheet();return;}
  if(!active?.pages.length||draft)throw Error('Hãy lưu các trang đã quét trước khi chuyển.');
  if(!globalThis.HDocumentTransfer)throw Error('Chưa tải được chức năng chuyển. Hãy lưu PDF rồi mở ở PDF Tool.');
  progress('Đang chuẩn bị PDF để chuyển…');let id;
  try{const files=await getQuickShare().promise;if(files.length!==1)throw Error('Không tạo được một PDF.');id=await HDocumentTransfer.stage(files[0]);}
  finally{progress('');}
  const tools=Object.entries(HDocumentTransfer.targets).map(([t,label])=>`<a href="../#scan-transfer=${id}&amp;tool=${t}" target="_blank" rel="noopener">${label} ↗</a>`).join('');
  sheet('Chuyển sang PDF Tool',`<p class="notice">Bản PDF gộp dùng cấu hình chia sẻ nhanh. Mở công cụ trong tab mới và xác nhận nhận file. Bản nháp không bị xóa. Chuyển tạm có hạn 30 phút.</p><div class="transfer-tools" data-transfer-id="${id}">${tools}</div><button class="btn wide" data-action="cancelTransferPDF">Hủy / xóa file chuyển tạm</button>`);
 };
 const scanAction=action, scanRenderDoc=renderDoc;
 renderDoc=function(){scanRenderDoc();const n=pendingScanCount(),btn=$('finishPendingScan');btn.hidden=!n;btn.disabled=!!draft||finishingScan;btn.textContent=`Làm rõ ${n} trang đang chờ`;};
 action=async function(a){
  if(a==='finishPendingScan'){await finishPendingScan();return;}
  const wasCamera=screen==='camera';
  if(wasCamera&&['document','cameraBack'].includes(a)){
   await scanAction(a);if(screen==='document'&&!draft)await finishPendingScan();return;
  }
  if(['quickSave36','quickShare','export','transferPDF','download','share'].includes(a)&&pendingScanCount()&&!draft){
   const ok=await finishPendingScan();
   if(!ok&&!confirm('Một số trang chưa làm rõ. Xuất bằng ảnh gốc của các trang đó?'))return;
  }
  return scanAction(a);
 };
 globalThis.HDocumentTransfer?.purge().catch(()=>{});
})();
