from pathlib import Path
from playwright.sync_api import sync_playwright
from bs4 import BeautifulSoup
import mimetypes,re,json
p=Path(__file__).resolve().parents[1]/'dist'
s=p/'huong-dan-hachihi-pdf-tool.html'
soup=BeautifulSoup(s.read_text(),'html.parser'); ids=[e['id'] for e in soup.select('[id]')]; assert len(ids)==len(set(ids)); assert all(a['href'][1:] in ids for a in soup.select('a[href^="#"]')); print('PASS links',len(set(a['data-topic'] for a in soup.select('[data-topic]'))))
nav=(p/'legacy/navigation.js').read_text(); topics=json.loads(re.search(r'var HELP_TOPICS = (\{[^\n]+\});',nav)[1]);assert all(i in ids for i in topics.values()); print('PASS context map',len(topics))
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
 for width in [1440,390]:
  page=browser.new_page(viewport={'width':width,'height':850}); errs=[];page.on('pageerror',lambda e:errs.append(str(e)))
  page.set_content(s.read_text(),wait_until='load'); q=page.locator('#guide-search'); assert q.is_visible(); assert page.locator('article .chapter').count()==19
  for query,expected in [('xoa trang','#xoa-trang'),('xóa trang','#xoa-trang'),('3-5',None),('Tôi muốn giảm dung lượng PDF','#muc-11-p02'),('Tôi muốn in hợp đồng hàng loạt','#muc-14'),('Tôi muốn lấy chữ từ ảnh chụp','#muc-09'),('Tôi muốn sửa chữ trong PDF','#muc-06-p01'),('Tôi muốn nối nhiều file thành một','#muc-04'),('Tôi muốn chuyển PDF sang Excel','#muc-08'),('zzzznonexistent',None)]:
   q.fill(query); a=page.locator('#results a'); print(width,query,a.count(),a.first.get_attribute('href') if a.count() else '-');
   if query.startswith('zzzz'): assert a.count()==0
   else: assert a.count()>0
   if expected: assert a.first.get_attribute('href')==expected,(query,a.first.get_attribute('href'))
  q.fill('xoa trang'); page.locator('#results a').first.click(); assert page.evaluate('location.hash')=='#xoa-trang';assert q.input_value()=='xoa trang'; assert page.locator('#results mark').count()>0
  initial=page.locator('html').get_attribute('data-theme');page.locator('#theme').click(); assert page.locator('html').get_attribute('data-theme')!=initial;page.keyboard.press('Control+Shift+F8');assert page.locator('html').get_attribute('data-theme')==initial
  page.keyboard.press('Control+k');assert q.evaluate('(el)=>el===document.activeElement');page.locator('#show-toc').click(); assert q.input_value()==''
  page.locator('#toc-shell').evaluate('(el)=>el.open=true');page.locator('#expand').click();assert page.locator('#toc-shell details:not([open])').count()==0;page.locator('#collapse').click();assert page.locator('#toc-shell details[open]').count()==0
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');assert not errs,errs
  page.close();print('PASS viewport',width)
 # Test actual navigation script using existing HTML + small switchTab adapter; no PDF engine or HTTP.
 page=browser.new_page(viewport={'width':1440,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 html=BeautifulSoup((p/'index.html').read_text(),'html.parser')
 for x in html.select('script,link,meta[http-equiv]'):x.decompose()
 page.set_content(str(html));page.add_style_tag(content=(p/'src/styles/legacy.css').read_text());page.add_style_tag(content=(p/'src/styles/navigation.css').read_text());page.add_style_tag(content=(p/'src/styles/ui-theme.css').read_text())
 page.evaluate("""()=>{for(const id of ['sign','form','redact']){const d=document.createElement('div');d.id='tab-'+id;d.className='tab-content';d.innerHTML='<div class=card-title>Test</div>';document.body.append(d)}window.switchTab=(id,btn)=>{document.querySelectorAll('.tab-content,.nav-tabs .tab-btn,.nav-menu .menu-item').forEach(e=>e.classList.remove('active'));document.getElementById(id).classList.add('active');if(btn)btn.classList.add('active')};window.toolsSelect=name=>{document.getElementById('tl-tool').value=name};}""")
 page.add_script_tag(content=nav);page.wait_for_selector('#hnav');
 def href():return page.locator('#hnav .hn-context-help').get_attribute('href')
 assert href().endswith('#muc-03'),href()
 for id,anchor in topics.items():
  if id=='mailmerge':continue
  b=page.locator('.hn-tool[data-id="'+id+'"]');assert b.count()==1,id;b.evaluate('(e)=>e.click()');page.wait_for_timeout(75);assert href().endswith('#'+anchor),(id,href());print('PASS context',id)
 page.evaluate("()=>{switchTab('tab-tools');document.getElementById('tl-tool').value='compress';document.getElementById('tl-tool').dispatchEvent(new Event('change'))}");page.wait_for_timeout(100);assert href().endswith('#muc-11-p02');
 page.evaluate("()=>{switchTab('tab-editor');document.documentElement.dataset.theme='dark'}");page.wait_for_timeout(100);assert page.locator('#tab-editor .hn-inline-help').get_attribute('href').endswith('#muc-06');assert page.locator('#editor-empty > h2').evaluate('e=>getComputedStyle(e).color')=='rgb(237, 242, 247)';assert page.locator('#editor-empty > p').evaluate('e=>getComputedStyle(e).color')=='rgb(177, 190, 206)';assert not errors,errors
 print('PASS editor empty dark text, direct tool selector, contextual links (DOM adapter)');browser.close()
