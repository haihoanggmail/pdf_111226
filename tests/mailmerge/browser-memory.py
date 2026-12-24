from playwright.sync_api import sync_playwright
from pathlib import Path
from bs4 import BeautifulSoup
import io,zipfile,base64,re,json
from docx import Document
from openpyxl import Workbook
root=Path(__file__).resolve().parents[2]/'public';merge=root/'mailmerge';cache={}
def mod(f):
 f=f.resolve()
 if f in cache:return cache[f]
 s=f.read_text();s=re.sub(r"(\bfrom\s*['\"])(\./[^'\"]+)(['\"])",lambda m:m[1]+mod(f.parent/m[2])+m[3],s)
 u='data:text/javascript;base64,'+base64.b64encode(s.encode()).decode();cache[f]=u;return u
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage']);page=b.new_page(viewport={'width':1366,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 html=BeautifulSoup((merge/'index.html').read_text(),'html.parser')
 for t in html.select('script,link,meta[http-equiv]'):t.decompose()
 page.set_content(str(html));page.add_style_tag(content=(merge/'style.css').read_text())
 for f in ['vendor/pdf-lib.min.js','vendor/jszip.min.js','vendor/exceljs.min.js','vendor/fontkit.umd.min.js','legacy/fonts-data.js']:page.add_script_tag(content=(root/f).read_text())
 # No HTTP access; use actual module sources, not a DOM mock. PDF viewer itself is not tested here.
 page.evaluate('(u)=>import(u)',mod(merge/'app.js'))
 wb=Workbook();ws=wb.active;ws.append(['Họ tên','Mã KH']);ws.append(['Nguyễn Văn An','KH01']);ws.append(['Trần Minh Bình','KH02']);buf=io.BytesIO();wb.save(buf)
 doc=Document();doc.add_paragraph('Khách hàng: CHON_TEN');doc.add_paragraph('Mã: ');t=doc.add_table(rows=1,cols=2);t.cell(0,0).text='Địa chỉ';t.cell(0,1).text='';buf2=io.BytesIO();doc.save(buf2)
 page.set_input_files('#data',{'name':'test.xlsx','mimeType':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','buffer':buf.getvalue()});page.wait_for_function("document.querySelector('#count').textContent.includes('2/2')");page.set_input_files('#template',{'name':'test.docx','mimeType':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','buffer':buf2.getvalue()});page.wait_for_selector('.word-paragraph');print('fields',page.locator('#fieldList button').all_text_contents(),flush=True)
 page.locator('.word-paragraph').first.evaluate('e=>{const t=e.querySelector("span").firstChild;const r=document.createRange();r.setStart(t,12);r.setEnd(t,t.length);getSelection().removeAllRanges();getSelection().addRange(r);e.dispatchEvent(new PointerEvent("pointerup",{bubbles:true}));}');page.get_by_role('button',name='+ Họ tên',exact=True).click();page.wait_for_selector('.word-field');print('word1',page.locator('.word-paragraph').first.text_content(),flush=True)
 page.locator('.word-paragraph').nth(1).click();page.get_by_role('button',name='+ Mã KH',exact=True).click();print('word2',page.locator('.word-paragraph').nth(1).text_content(),flush=True);assert page.locator('.word-field').count()==2
 page.locator('.word-paragraph').nth(3).click();page.get_by_role('button',name='+ Mã KH',exact=True).click();assert page.locator('.word-field').count()==3;print('PASS insert into empty table cell',flush=True);page.locator('.word-field').first.click();page.locator('.word-field').nth(1).click(modifiers=['Control']);print('selected',page.locator('#selectionCount').text_content(),flush=True);assert '2' in page.locator('#selectionCount').text_content();page.fill('#fmtSize','16');page.locator('#fmtSize').press('Tab');page.click('#fmtBold');
 page.click('#designMode');page.wait_for_function("document.querySelector('#wordPaper').textContent.includes('Nguyễn Văn An')");print('PASS Word preview values',flush=True);page.click('#designMode');page.wait_for_selector('.word-field');
 page.evaluate("()=>{window.__outputs=[];const old=URL.createObjectURL;URL.createObjectURL=function(b){window.__outputs.push(b);return old.call(URL,b)}}")
 page.click('#run');page.wait_for_function("document.querySelector('#status').textContent.includes('Kết thúc')",timeout=12000);print('status',page.locator('#status').text_content(),flush=True);assert '2/2' in page.locator('#status').text_content()
 arr=page.evaluate('async()=>Array.from(new Uint8Array(await window.__outputs.at(-1).arrayBuffer()))');z=zipfile.ZipFile(io.BytesIO(bytes(arr)));files=z.namelist();print('outputs',files,flush=True);out=zipfile.ZipFile(io.BytesIO(z.read(files[0])));xml=out.read('word/document.xml').decode();assert 'Nguyễn Văn An' in xml and 'KH01' in xml and xml.count('w:val="32"')>=2;print('PASS actual DOCX merge, insertion, multi formatting, two outputs',flush=True)
 page.evaluate("document.querySelector('#dataCard').open=false;window.scrollTo(0,0)");# Optional screenshot: page.screenshot(path='merge-ui.png',full_page=False)
 # PDF UI interaction with actual PDF-lib engine; viewer rendering is not tested in this no-HTTP harness.
 page.locator('#sourceFiles').evaluate('(e)=>{e.open=true;e.querySelector("details").open=true}');page.click('#sample');page.wait_for_function("document.querySelector('#templateInfo').textContent.includes('.pdf')");page.wait_for_selector('.marker');print('markers',page.locator('.marker').count(),flush=True)
 # Marker selection simulated via actual pointer event (canvas has no rendered PDF in this test).
 page.locator('.marker').first.evaluate("e=>{e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,ctrlKey:true,pointerId:1}));}");page.locator('.marker').nth(1).evaluate("e=>{e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,ctrlKey:true,pointerId:1}));}");assert '2' in page.locator('#selectionCount').text_content();page.fill('#fmtSize','15');page.locator('#fmtSize').press('Tab');page.click('#run');page.wait_for_function("document.querySelector('#status').textContent.includes('Kết thúc')",timeout=15000);print('PDF status',page.locator('#status').text_content(),flush=True);assert '3/3' in page.locator('#status').text_content();print('PASS PDF field multi-selection, format, local export',flush=True)
 print('pageerrors',errors,flush=True);assert not errors;b.close()
