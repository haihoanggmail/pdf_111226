from playwright.sync_api import sync_playwright
from pathlib import Path
import re,base64,json
# Optional: Python Playwright + Chromium. In-memory DOM only, not HTTP/worker/storage E2E.
import os
root=Path(__file__).resolve().parents[2]/'public'; mm=root/'mailmerge'
cache={}
def module(path):
 path=path.resolve()
 if path in cache:return cache[path]
 text=path.read_text(); text=re.sub(r"(from\s+|import\s*)(['\"])(\./[^'\"]+\.js)\2",lambda m:m[1]+json.dumps(module(path.parent/m[3])),text)
 url='data:text/javascript;base64,'+base64.b64encode(text.encode()).decode();cache[path]=url;return url
html=(mm/'index.html').read_text();html=re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>','',html);html=re.sub(r'<script[^>]*>.*?</script>','',html,flags=re.S);html=re.sub(r'<link[^>]*>','',html)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,headless=True,args=['--no-sandbox','--disable-dev-shm-usage']);page=b.new_page();page.set_default_timeout(15000)
 page.set_content(html);page.add_style_tag(content=(mm/'style.css').read_text());dialogs={'accept':True,'count':0}
 def on_dialog(d):
  dialogs['count']+=1
  if dialogs['accept']:d.accept()
  else:d.dismiss()
 page.on('dialog',on_dialog);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 for f in ['vendor/pdf-lib.min.js','vendor/jszip.min.js','vendor/exceljs.min.js','vendor/fontkit.umd.min.js','legacy/fonts-data.js']:
  page.add_script_tag(content=(root/f).read_text())
 page.evaluate('async (u)=>{await import(u)}',module(mm/'app.js'))
 page.wait_for_function("document.querySelector('#draftStatus').textContent.length>0")
 before=page.locator('#theme').inner_text();page.keyboard.press('Control+Alt+m');assert page.locator('#theme').inner_text()!=before;page.keyboard.press('Control+Alt+m');assert page.locator('#theme').inner_text()==before;print('Theme shortcut PASS',flush=True)
 page.locator('#sample').evaluate('(e)=>e.click()');page.wait_for_function("document.querySelector('#notice').textContent.includes('Đã nạp mẫu')")
 # PDF field insert + keyboard undo. Canvas rendering is not exercised in this DOM-only harness.
 assert page.locator('#markers .marker').count()==3
 page.locator('#fieldList button').first.evaluate('(e)=>e.click()')
 page.evaluate("()=>{const c=document.querySelector('#canvas'),r=c.getBoundingClientRect();c.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:r.left+r.width/2,clientY:r.top+r.height/2}))}")
 assert page.locator('#markers .marker').count()==4
 page.keyboard.press('Control+z');assert page.locator('#markers .marker').count()==3
 assert page.locator('#undoFields').is_disabled();print('PDF insert + Ctrl+Z PASS',flush=True)
 page.evaluate("()=>{const c=document.querySelector('#canvas'),r=c.getBoundingClientRect(),dt=new DataTransfer();dt.setData('application/x-hachihi-field','HoTen');c.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt,clientX:r.left+r.width/2,clientY:r.top+r.height/2}));}")
 page.wait_for_function("document.querySelectorAll('#markers .marker').length===4");page.keyboard.press('Control+z');assert page.locator('#markers .marker').count()==3;print('PDF drop event and Undo PASS',flush=True)
 page.locator('#selectFields').evaluate('(e)=>e.click()');page.locator('#alignLeftFields').evaluate('(e)=>e.click()');page.locator('#duplicateFields').evaluate('(e)=>e.click()');assert '3 trường' in page.locator('#selectionCount').inner_text();page.locator('#deleteFields').evaluate('(e)=>e.click()')
 page.locator('#chunk').fill('2');page.locator('#run').click();page.wait_for_function("document.querySelector('#status').textContent.includes('Kết thúc')",timeout=45000);print('PDF merged:',page.locator('#status').inner_text(),flush=True);assert '3/3 thành công' in page.locator('#status').inner_text();assert page.locator('#downloads a').count()==2
 counts=page.evaluate("async()=>{const out=[];for(const a of document.querySelectorAll('#downloads a')){const bytes=await (await fetch(a.href)).arrayBuffer();out.push((await PDFLib.PDFDocument.load(bytes)).getPageCount());}return out;}");assert counts==[2,1],counts;print('actual PDF page counts:',counts,flush=True)
 # second run: simulate ZIP failure during flush; no false success, all rows retriable
 page.locator('#mode').select_option('zip');page.evaluate("()=>{window.originalZip=JSZip.prototype.generateAsync;JSZip.prototype.generateAsync=function(){return Promise.reject(Error('simulated ZIP failure'))}}")
 page.locator('#run').click();page.wait_for_function("document.querySelector('#status').textContent.includes('simulated ZIP failure')",timeout=45000);print('ZIP failed:',page.locator('#status').inner_text(),flush=True);assert '0/3 thành công' in page.locator('#status').inner_text();assert '3 lỗi/chưa xuất' in page.locator('#status').inner_text();assert page.locator('#downloads a').count()==1
 page.evaluate('()=>JSZip.prototype.generateAsync=window.originalZip');page.locator('#retry').click();page.locator('#run').click();page.wait_for_function("document.querySelector('#status').textContent.includes('3/3 thành công')",timeout=45000);print('retry:',page.locator('#status').inner_text(),flush=True)
 assert page.locator('#downloads a').count()==3
 page.locator('#data').set_input_files({'name':'bad.csv','mimeType':'text/csv','buffer':b'\"unterminated'});page.wait_for_function("document.querySelector('#notice').textContent.includes('chưa đóng')");assert '3' in page.locator('#recordLabel').inner_text();print('invalid source preserves existing records',flush=True)
 # Cancel confirmation leaves every result; confirmation revokes all generated links.
 assert page.locator('#downloads a').count()==3
 links=page.locator('#downloads a').evaluate_all('(els)=>els.map(a=>a.href)')
 assert page.locator('#deleteDownloads').is_disabled()
 page.locator('#selectDownloads').check();dialogs['accept']=False
 page.locator('#deleteDownloads').click();assert page.locator('#downloads a').count()==3
 dialogs['accept']=True;page.locator('#deleteDownloads').click();assert page.locator('#downloads a').count()==0
 assert page.locator('#downloadPanel').is_hidden()
 assert page.evaluate("async urls=> (await Promise.all(urls.map(u=>fetch(u).then(()=>false,()=>true)))).every(Boolean)",links)
 print('bulk delete confirmation, cancel and revoked Blob URLs PASS',flush=True)
 # Word plain text, multiple edits, then undo and export DOCX + simplified PDF without acknowledgement.
 word=page.evaluate("""async()=>{const z=new JSZip();z.file('[Content_Types].xml','<Types/>');z.file('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Khach hang: </w:t></w:r></w:p><w:p><w:r><w:t>Ma: </w:t></w:r></w:p><w:sectPr/></w:body></w:document>');return Array.from(await z.generateAsync({type:'uint8array'}));}""")
 page.locator('#template').set_input_files({'name':'plain.docx','mimeType':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','buffer':bytes(word)})
 page.wait_for_function("document.querySelectorAll('#wordPaper .word-paragraph').length===2")
 page.locator('#fieldList button').filter(has_text='HoTen').drag_to(page.locator('#wordPaper .word-paragraph').nth(0),target_position={'x':30,'y':10})
 assert page.locator('#wordPaper .word-field').count()==1;print('Word native drag PASS',flush=True)
 page.locator('#wordPaper .word-paragraph').nth(1).focus();page.locator('#fieldList button').filter(has_text='MaKH').evaluate('(e)=>e.click()')
 assert page.locator('#wordPaper .word-field').count()==2
 page.keyboard.press('Control+z');assert page.locator('#wordPaper .word-field').count()==1
 assert 'Ma: ' in page.locator('#wordPaper .word-paragraph').nth(1).text_content()
 page.locator('#undoFields').click();assert page.locator('#wordPaper .word-field').count()==0
 page.locator('#wordPaper .word-paragraph').nth(0).focus();page.locator('#fieldList button').filter(has_text='HoTen').evaluate('(e)=>e.click()')
 page.locator('#format').select_option('docx');page.locator('#mode').select_option('single');page.locator('#run').click();page.wait_for_function("document.querySelector('#status').textContent.includes('3/3 thành công')",timeout=45000)
 xmls=page.evaluate("""async()=>{let out=[];for(const a of document.querySelectorAll('#downloads a')){const z=await JSZip.loadAsync(await (await fetch(a.href)).arrayBuffer());out.push(await z.file('word/document.xml').async('string'))}return out;}""")
 assert len(xmls)==3 and 'Nguyễn Văn An' in xmls[0] and all('{{' not in x for x in xmls)
 print('Word insert + Ctrl+Z + toolbar undo + DOCX XML PASS',flush=True)
 page.locator('#format').select_option('pdf');page.locator('#mode').select_option('single');before=dialogs['count'];page.locator('#run').click();page.wait_for_function("document.querySelector('#status').textContent.includes('3/3 thành công') && document.querySelectorAll('#downloads a').length===3 && [...document.querySelectorAll('#downloads a')].every(a=>a.download.endsWith('.pdf'))",timeout=45000)
 assert dialogs['count']==before and page.locator('#wordAck').count()==0
 assert page.evaluate("async()=>{for(const a of document.querySelectorAll('#downloads a')){if((await PDFLib.PDFDocument.load(await (await fetch(a.href)).arrayBuffer())).getPageCount()!==1)return false}return true}")
 print('Word -> simplified PDF (3/3), no acknowledgement or extra dialog PASS',flush=True)
 # Verify light/dark CSS tokens and usable controls in a narrow viewport.
 page.evaluate("document.documentElement.dataset.theme='light'")
 page.mouse.move(0,0)
 assert page.locator('#run').evaluate("e=>getComputedStyle(e).backgroundColor")=='rgb(21, 93, 166)'
 assert page.locator('#exportCard').evaluate("e=>getComputedStyle(e).backgroundColor")=='rgb(255, 255, 255)'
 page.set_viewport_size({'width':390,'height':844});page.locator('#deleteDownloads').scroll_into_view_if_needed()
 assert page.locator('#downloadPanel').evaluate('e=>e.getBoundingClientRect().right <= innerWidth+1')
 page.evaluate("document.documentElement.dataset.theme='dark'")
 assert page.locator('#exportCard').evaluate("e=>getComputedStyle(e).backgroundColor")=='rgb(26, 42, 64)'
 print('Light/dark theme and 390px download panel PASS',flush=True)
 print('uncaught errors:',errors,flush=True);assert not errors
 b.close()
