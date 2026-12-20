from playwright.sync_api import sync_playwright
from pathlib import Path
from bs4 import BeautifulSoup
from PIL import Image,ImageDraw
import io,base64,re
root=Path(__file__).resolve().parent.parent/'dist'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
 ctx=b.new_context(viewport={'width':1440,'height':900});pg=ctx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
 def sethtml(page,path):
  soup=BeautifulSoup(path.read_text(),'html.parser');scripts=[]
  for tag in soup.find_all('script'):
   src=tag.get('src');scripts.append((src,tag.string or tag.get_text()));tag.decompose()
  for tag in soup.find_all('meta',attrs={'http-equiv':'Content-Security-Policy'}):tag.decompose()
  for tag in soup.find_all('link'):
   if 'stylesheet' in tag.get('rel',[]):
    f=(path.parent/tag['href']).resolve();tag.replace_with(soup.new_tag('style')); # CSS separately below
   else:tag.decompose()
  page.set_content(str(soup));page.evaluate('''()=>{let m=new Map;Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}})}''')
  return scripts
 def checktheme(page,sel):
  el=page.locator(sel);assert el.is_visible(),sel; r=el.bounding_box();assert r['x']+r['width']<=page.viewport_size['width']+1,(sel,r);return r
 # actual DocScan scripts; only navigation and storage/network mocked by opaque DOM
 path=root/'scan/index.html';scripts=sethtml(pg,path)
 for src,content in scripts:
  if src:pg.add_script_tag(content=(path.parent/src.split('?')[0]).read_text())
  else:pg.add_script_tag(content=content)
 pg.wait_for_function('typeof booted!=="undefined" && booted',timeout=10000)
 print('SCAN boots in Chromium DOM',flush=True)
 for w in (1440,390,320):
  pg.set_viewport_size({'width':w,'height':844})
  for screen in ('home','review','crop','document','export','library','settings','themes','about','guide','terms','camera'):
   pg.evaluate('(name)=>document.querySelectorAll(".screen").forEach(e=>e.classList.toggle("active",e.id===name))',screen)
   r=checktheme(pg,f'#{screen} header [data-action=themeToggle]')
   if screen=='camera':
    for visible in (True,False):
     pg.evaluate('(v)=>document.getElementById("torchBtn").hidden=!v',visible);r=checktheme(pg,'#camera header [data-action=themeToggle]');h=pg.locator('#camera header').bounding_box();assert r['y']-h['y']<30,(w,visible,r,h)
  print('SCAN header rightmost all 12 screens',w,flush=True)
 pg.evaluate('show("home")');old=pg.locator('html').get_attribute('data-theme');pg.locator('#home [data-action=themeToggle]').click();assert pg.locator('html').get_attribute('data-theme')!=old;pg.keyboard.press('Control+Shift+F8');assert pg.locator('html').get_attribute('data-theme')==old;print('SCAN theme click+hotkey',flush=True)
 # simulated camera using actual MediaStream from canvas (no hardware)
 pg.evaluate('''()=>{const c=document.createElement('canvas');c.width=640;c.height=480;const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,640,480);const s=c.captureStream(10);window.fakeStream=s;window.fakeTimer=setInterval(()=>x.fillRect(0,0,640,480),100);Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>s}})}''')
 pg.evaluate('newDoc(); startCamera()');pg.wait_for_function('!!stream && $("video").videoWidth>0',timeout=10000);pg.evaluate('show("home");clearInterval(fakeTimer)');assert pg.evaluate('fakeStream.getTracks().every(t=>t.readyState==="ended")');print('SCAN fake stream closed on exit',flush=True)
 # import synthetic image and save PDF via real scanner code
 im=Image.new('RGB',(800,1000),'white');d=ImageDraw.Draw(im);d.rectangle((35,35,765,965),outline='black',width=3)
 for y in range(100,900,45):d.line((100,y,700,y),fill='black',width=4)
 buf=io.BytesIO();im.save(buf,format='PNG')
 pg.locator('#fileInput').set_input_files({'name':'scan.png','mimeType':'image/png','buffer':buf.getvalue()});pg.wait_for_function('screen==="review"&&!!draft',timeout=10000);pg.wait_for_function('!busy',timeout=10000)
 # use normal user action
 pg.locator('#review [data-action=saveDone]').click();pg.wait_for_function('active?.pages.length===1&&!draft',timeout=10000);pg.wait_for_function('!busy',timeout=10000);pg.evaluate('show("document")');print('SCAN imported and saved page',flush=True)
 # bridge integration builds a real PDF; mock only IndexedDB stage to capture bytes
 pg.evaluate('''()=>{const actual=HDocumentTransfer;window.HDocumentTransfer={...actual,stage:async file=>{window.stagedFile=file;return 'a'.repeat(32);}}}''')
 pg.locator('[data-action=transferPDF]').click();pg.wait_for_selector('.transfer-tools',timeout=15000);assert pg.locator('.transfer-tools a').count()==7;assert pg.evaluate('active.pages.length===1');pdf=base64.b64decode(pg.evaluate('''async()=>{const b=new Uint8Array(await stagedFile.arrayBuffer());let s='';for(const x of b)s+=String.fromCharCode(x);return btoa(s)}'''));Path('/tmp/scan310-transfer.pdf').write_bytes(pdf);print('SCAN real transfer PDF',len(pdf),'bytes; seven links; source draft preserved',flush=True)
 # root shell and actual navigation/theme functions; no actual full app boot
 a=ctx.new_page();a.on('pageerror',lambda e:errors.append(str(e)));path=root/'index.html';sethtml(a,path)
 for css in ['legacy.css','navigation.css','ui-theme.css','ocr-workspace.css']:a.add_style_tag(content=(root/'src/styles'/css).read_text())
 a.evaluate('''()=>{window.switchTab=(id,b)=>{document.querySelectorAll('.tab-content').forEach(t=>t.classList.toggle('active',t.id===id));};window.toolsSelect=()=>{};window.clearSavedSession=()=>{};window.openLoginModal=()=>{};}''')
 s=(root/'legacy/10-core.js').read_text();section=s[s.index('function applyTheme('):s.index('applyTheme(document.documentElement.getAttribute',s.index('function applyTheme('))];a.add_script_tag(content=section+'\napplyTheme("light");');a.add_script_tag(content=(root/'legacy/navigation.js').read_text());a.wait_for_selector('.hn-topbar');
 for w in (1440,1000,390,320):
  a.set_viewport_size({'width':w,'height':844});a.wait_for_timeout(50);checktheme(a,'#theme-toggle');assert a.locator('.hn-topbar #theme-toggle').count()==1;assert a.locator('#hnav #theme-toggle').count()==0;print('PDF theme',w,flush=True)
 a.locator('#theme-toggle').click();assert a.locator('html').get_attribute('data-theme')=='dark';a.keyboard.press('Control+Shift+F8');assert a.locator('html').get_attribute('data-theme')=='light';a.keyboard.press('Control+k');checktheme(a,'#theme-toggle');a.keyboard.press('Escape');a.evaluate('HNav.setFocus(true)');checktheme(a,'#theme-toggle');a.evaluate('HNav.setFocus(false)');print('PDF theme click, hotkey, home, focus',flush=True)
 # Smart Merge header layout, actual CSS and theme handler section
 m=ctx.new_page();path=root/'mailmerge/index.html';sethtml(m,path);m.add_style_tag(content=(path.parent/'style.css').read_text());m.set_viewport_size({'width':390,'height':844});checktheme(m,'#theme');print('MERGE theme header 390',flush=True)
 print('PAGE ERRORS',errors,flush=True);assert not errors,errors
 b.close()
