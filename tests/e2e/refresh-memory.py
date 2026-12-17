# Browser UI state recovery with a mock storage adapter. No real IndexedDB or network.
from playwright.sync_api import sync_playwright
from pathlib import Path
import os,re,base64,json
root=Path(__file__).resolve().parents[2];mm=root/'public/mailmerge';cache={}
mock='''export async function saveDraft(data){globalThis.testDraft=structuredClone({...data,version:1,savedAt:Date.now()});} export async function readDraft(){return globalThis.testDraft||null;} export async function deleteDraft(){globalThis.testDraft=null;} export async function pruneDrafts(){}'''
def module(path):
 path=path.resolve()
 if path in cache:return cache[path]
 text=mock if path.name=='recovery.js' else path.read_text();text=re.sub(r"(from\s+|import\s*)(['\"])(\./[^'\"]+\.js)\2",lambda m:m[1]+json.dumps(module(path.parent/m[3])),text);url='data:text/javascript;base64,'+base64.b64encode(text.encode()).decode();cache[path]=url;return url
html=re.sub(r'<script[^>]*>.*?</script>|<link[^>]*>|<meta http-equiv="Content-Security-Policy"[^>]*>','',(mm/'index.html').read_text(),flags=re.S)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox','--disable-dev-shm-usage']);ctx=b.new_context(viewport={'width':1366,'height':850})
 def start(saved=None):
  page=ctx.new_page();page.set_default_timeout(10000);page.set_content(html);page.add_style_tag(content=(mm/'style.css').read_text())
  for f in ['vendor/pdf-lib.min.js','vendor/jszip.min.js','vendor/exceljs.min.js','vendor/fontkit.umd.min.js','legacy/fonts-data.js']:page.add_script_tag(content=(root/'public'/f).read_text())
  if saved:page.evaluate('d=>{if(d.template)d.template.bytes=new Uint8Array(d.template.bytes);globalThis.testDraft=d}',saved)
  page.evaluate('async u=>{await import(u)}',module(mm/'app.js'));page.wait_for_function("document.querySelector('#draftStatus').textContent.length>0");return page
 def saved(page):
  page.wait_for_function("document.querySelector('#draftStatus').textContent.includes('Đã lưu')");return page.evaluate('()=>JSON.parse(JSON.stringify(testDraft,(k,v)=>v instanceof Uint8Array?Array.from(v):v))')
 page=start();page.locator('#data').set_input_files({'name':'test.csv','mimeType':'text/csv','buffer':'HoTen,MaKH\nNguyễn Văn An,KH01\nTrần Bình,KH02'.encode()});d=saved(page);assert d['template'] is None;page.close();page=start(d);page.wait_for_function("document.querySelector('#draftStatus').textContent.includes('Đã khôi phục')");assert page.locator('#dataInfo').inner_text()=='test.csv';print('Partial data restore: PASS (mock storage)',flush=True)
 word=page.evaluate('''async()=>{const z=new JSZip();z.file('[Content_Types].xml','<Types/>');z.file('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Khach hang: </w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p/></w:tc></w:tr></w:tbl><w:sectPr/></w:body></w:document>');return Array.from(await z.generateAsync({type:'uint8array'}))}''')
 page.locator('#template').set_input_files({'name':'plain.docx','mimeType':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','buffer':bytes(word)});page.wait_for_function("document.querySelector('#draftStatus').textContent.includes('Đã lưu') && document.querySelectorAll('#wordPaper .word-paragraph').length===2")
 page.locator('#fieldList button').filter(has_text='MaKH').drag_to(page.locator('#wordPaper .word-paragraph').nth(1),target_position={'x':5,'y':5});assert page.locator('#wordPaper .word-field').count()==1
 page.locator('#fieldList button').filter(has_text='HoTen').drag_to(page.locator('#wordPaper .word-paragraph').nth(0),target_position={'x':30,'y':10});assert page.locator('#wordPaper .word-field').count()==2
 page.locator('#filename').fill('Test_{{MaKH}}');d=saved(page);assert d['filename']=='Test_{{MaKH}}';page.close();page=start(d);page.wait_for_function("document.querySelector('#draftStatus').textContent.includes('Đã khôi phục') && document.querySelectorAll('#wordPaper .word-field').length===2");assert page.locator('#filename').input_value()=='Test_{{MaKH}}';print('Word + blank cell drag + draft restore: PASS (mock storage)',flush=True)
 page.locator('#recoveryCard summary').click();page.locator('#autosave').uncheck();page.wait_for_function("document.querySelector('#draftStatus').textContent.includes('Đã tắt')");assert page.evaluate('testDraft===null');print('Opt-out clears current mock draft: PASS',flush=True)
 b.close()
