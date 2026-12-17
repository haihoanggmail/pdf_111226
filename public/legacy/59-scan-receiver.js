/* Accept an explicitly selected local PDF, never silently replace existing work. */
(function(){'use strict';
 const transfer=window.HDocumentTransfer;if(!transfer)return;
 const inputs={editor:'editor-file-input',main:'file-input',merge:'merge-input',word:'w2d-input',excel:'w2x-input',compress:'tl-input'};
 const actions={editor:"'tab-editor'",main:"'tab-main'",merge:"'tab-merge'",word:"'tab-word'",excel:"'tab-excel'",compress:"toolsSelect('compress')",ocr:"toolsSelect('ocr')"};
 let handling=false;
 function clearHash(){try{history.replaceState(history.state,'',location.pathname+location.search+'#scan-session');}catch{}}
 async function start(){
  const job=transfer.parse(location.hash);if(!job){transfer.purge().catch(()=>{});if(window.PDFTOOL_SCAN_SESSION){const note=document.createElement('div');note.className='scan-receiver';note.textContent='Tab nhận file DocScan độc lập · không tự lưu khi F5. Mở PDF Tool bình thường để dùng phiên đã lưu.';const top=document.querySelector('.hn-topbar');if(top)top.after(note);else document.body.prepend(note);}return;}
  const banner=document.createElement('section');banner.className='scan-receiver';banner.setAttribute('aria-label','Nhận file từ DocScan');
  const text=document.createElement('span');text.setAttribute('role','status');text.textContent='Đang kiểm tra file DocScan…';banner.appendChild(text);
  const take=document.createElement('button');take.type='button';take.textContent='Nhận file';take.disabled=true;banner.appendChild(take);
  const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Hủy';banner.appendChild(cancel);
  const top=document.querySelector('.hn-topbar');if(top)top.after(banner);else document.body.prepend(banner);
  cancel.onclick=async()=>{if(handling)return;try{await transfer.remove(job.id);}catch{}clearHash();banner.remove();};
  let file;
  try{file=await transfer.read(job.id);if(!file){text.textContent='File chuyển tạm không còn hoặc đã hết hạn. Hãy chuyển lại từ DocScan.';return;}text.textContent='DocScan: '+file.name+' → '+transfer.targets[job.tool]+'. Tab này độc lập, không tự lưu khi F5; phiên PDF chính không bị thay đổi.';take.disabled=false;}
  catch(e){text.textContent='Không đọc được kho tạm. Hãy lưu PDF rồi mở thủ công.';}
  take.onclick=async()=>{
   if(handling||!file)return;
   if(job.tool==='ocr'&&file.size>50*1024*1024){text.textContent='OCR giới hạn 50 MiB/file. Hãy nén PDF trước hoặc chuyển lại với chất lượng thấp hơn.';return;}
   if(window.OCRJobGate?.owner()){text.textContent='Đang có tác vụ OCR khác. Hãy đợi hoặc hủy tác vụ đó rồi nhận lại.';return;}
   if(['editor','main'].includes(job.tool)&&!confirm('Nhận PDF từ DocScan vào tab độc lập này? Hãy lưu kết quả trước khi tải lại hoặc đóng tab.'))return;
   handling=true;take.disabled=true;cancel.disabled=true;
   try{
    // Re-read immediately before dispatch; a different tab may have canceled it.
    file=await transfer.read(job.id);if(!file)throw Error('File chuyển đã hết hạn hoặc được hủy.');
    const b=[...document.querySelectorAll('.nav-tabs .tab-btn,.nav-menu .menu-item')].find(el=>(el.getAttribute('onclick')||'').includes(actions[job.tool]));
    if(!b)throw Error('Không tìm thấy công cụ nhận tài liệu.');
    b.click();
    if(job.tool==='ocr'){
      if(!window.OCRWorkspace?.isActive())throw Error('OCR chưa sẵn sàng. Hãy thử lại.');
      await window.OCRWorkspace.addFiles([file]);
    }else{
      if(job.tool==='compress'&&document.getElementById('tl-tool').value!=='compress')throw Error('Công cụ nén đang bận. Hãy thử lại.');
      const input=document.getElementById(inputs[job.tool]);if(!input)throw Error('Không tìm thấy ô nhận file.');
      const dt=new DataTransfer();dt.items.add(file);input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));
    }
    // The existing loader owns validation and reports its own results. Original scan remains intact.
    try{await transfer.remove(job.id);}catch{}clearHash();text.textContent='Đã chuyển file đến công cụ. Kiểm tra kết quả nạp bên dưới; bản scan gốc vẫn được giữ. Tab này không tự lưu khi F5.';take.remove();cancel.textContent='Đóng';cancel.disabled=false;cancel.onclick=()=>banner.remove();
   }catch(e){text.textContent=e.message||'Không chuyển được. Hãy thử lại.';take.disabled=false;cancel.disabled=false;}
   finally{handling=false;}
  };
 }
 if(document.readyState==='complete')start();else window.addEventListener('load',start,{once:true});
})();
