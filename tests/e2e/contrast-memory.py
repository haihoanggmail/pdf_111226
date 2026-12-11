# UI-only contrast test in Chromium. Actual HTML/CSS, sample conversion card with runtime theme tokens.
from playwright.sync_api import sync_playwright
from pathlib import Path
import os,re
root=Path(__file__).resolve().parents[2]
html=(root/'index.html').read_text();html=re.sub(r'<script[^>]*>.*?</script>|<link[^>]*>|<meta http-equiv="Content-Security-Policy"[^>]*>','',html,flags=re.S)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox']);page=b.new_page();page.set_content(html)
 for f in ['legacy','ux','word-ribbon','auth','mobile','a11y','navigation','ui-theme']:page.add_style_tag(content=(root/'src/styles'/f'{f}.css').read_text())
 page.evaluate('''()=>{const row=document.createElement('div');row.id='contrastTest';row.style.cssText='background:var(--ui-surface,#fff);color:var(--ui-text,#172c46)';row.textContent='Tên file PDF';document.querySelector('#w2x-list').append(row);document.documentElement.dataset.theme='dark';}''')
 def contrast(id):
  return page.locator('#'+id).evaluate('''e=>{const s=getComputedStyle(e),L=x=>{let a=x.match(/\\d+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*a[0]+.7152*a[1]+.0722*a[2]};const a=L(s.color),b=L(s.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)}''')
 ids=['w2x-mode','w2x-num','w2x-ocr-lang','w2x-ocr-dpi','w2d-mode','w2d-ocr-lang','w2d-ocr-dpi','contrastTest'];dark={i:round(contrast(i),2) for i in ids};assert min(dark.values())>=4.5,dark;print('Dark contrast ratios',dark,flush=True)
 page.evaluate("document.documentElement.dataset.theme='light'");light={i:round(contrast(i),2) for i in ids};assert min(light.values())>=4.5,light;print('Light contrast ratios',light,flush=True);b.close()
