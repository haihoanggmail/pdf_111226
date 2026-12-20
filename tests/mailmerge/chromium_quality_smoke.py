from playwright.sync_api import sync_playwright
from pathlib import Path
import re,json
root=Path(__file__).resolve().parents[2]/'public'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(accept_downloads=True,viewport={'width':1366,'height':768});errs=[];page.on('pageerror',lambda e:errs.append(str(e)));page.on('dialog',lambda d:d.accept())
 html=(root/'mailmerge/index.html').read_text();html=re.sub(r'<script\b[^>]*>.*?</script>','',html,flags=re.S);html=re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]+>','',html)
 page.set_content(html);page.add_style_tag(content=(root/'mailmerge/style.css').read_text())
 for f in ['vendor/pdf-lib.min.js','vendor/jszip.min.js','vendor/exceljs.min.js','vendor/fontkit.umd.min.js','legacy/fonts-data.js']:
  page.add_script_tag(content=(root/f).read_text())
 mods={}
 def mod(name):
  if name in mods:return mods[name]
  s=(root/'mailmerge'/name).read_text()
  s=re.sub(r"(from\s+['\"])\./([^'\"]+)(['\"])",lambda m:m.group(1)+mod(m.group(2))+m.group(3),s)
  u=page.evaluate("s=>URL.createObjectURL(new Blob([s],{type:'text/javascript'}))",s);mods[name]=u;return u
 url=mod('app.js');page.evaluate('u=>import(u)',url)
 page.evaluate('''async()=>{const zip=new JSZip();zip.file('word/document.xml',`<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Xin {{Name}}</w:t></w:r></w:p><w:sectPr/></w:body></w:document>`);const bytes=await zip.generateAsync({type:'uint8array'});for(const [id,f] of [['data',new File(['Name,ID\\nAn,001\\nBình,002'],'test.csv')],['template',new File([bytes],'test.docx')]]){const dt=new DataTransfer();dt.items.add(f);document.getElementById(id).files=dt.files;document.getElementById(id).dispatchEvent(new Event('change',{bubbles:true}));await new Promise(r=>setTimeout(r,300));}}''')
 page.wait_for_function("!document.getElementById('exportCard').hidden",timeout=8000)
 page.locator('#checkPlan').click();page.wait_for_function("document.getElementById('checkResult').textContent.includes('2 tài liệu')",timeout=5000)
 print('PLAN',page.locator('#checkResult').inner_text())
 page.locator('#chunk').fill('1');page.locator('#run').click();page.wait_for_function("document.getElementById('status').textContent.includes('2/2 thành công')",timeout=10000)
 print('EXPORT',page.locator('#status').inner_text(),page.locator('#downloads a').count());assert page.locator('#downloads a').count()==2
 for i,val in enumerate(['An','Bình']):
  xml=page.locator('#downloads a').nth(i).evaluate('''async a=>{const z=await JSZip.loadAsync(await (await fetch(a.href)).arrayBuffer());const name=Object.keys(z.files)[0];const doc=await JSZip.loadAsync(await z.file(name).async('uint8array'));return doc.file('word/document.xml').async('string')}''');assert val in xml,xml
 r=page.evaluate('''async u=>{const E=await import(u);const doc=await PDFLib.PDFDocument.create();doc.addPage([300,300]);const bytes=await doc.save();const pos=[{page:0,col:'N',font:'roboto',bold:false,size:12,x:10,y:10,width:40,color:'#000000',align:'left',fit:'error'}];return E.checkPDFRows(bytes,[{id:2,values:{N:'An'}},{id:3,values:{N:'Rất dài '.repeat(100)}}],pos,{})}''',mods['engine.js']);print('PDF CHECK',r);assert r['totalErrors']==1 and r['checked']==2
 r=page.evaluate('''async u=>{const E=await import(u);const z=new JSZip();z.file('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>{{Name}}</w:t></w:r></w:p></w:body></w:document>');const bytes=await E.mergeWord(await z.generateAsync({type:'uint8array'}),{Name:'Dòng 1\\nDòng 2\\tB'});return (await JSZip.loadAsync(bytes)).file('word/document.xml').async('string')}''',mods['engine.js']);assert '<w:br' in r and '<w:tab' in r,r;print('MULTILINE DOCX PASS');print('PAGEERROR',errs);assert not errs,errs
 b.close()
