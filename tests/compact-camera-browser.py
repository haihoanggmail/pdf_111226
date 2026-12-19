# DOM integration with actual Chromium canvas frames; durable storage mocked explicitly.
from playwright.sync_api import sync_playwright
from pathlib import Path
from bs4 import BeautifulSoup
import time
root=Path(__file__).resolve().parent.parent/'dist'/'scan'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':390,'height':844}); errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 soup=BeautifulSoup((root/'index.html').read_text(),'html.parser'); scripts=[]
 for tag in soup.find_all('script'):
  scripts.append((tag.get('src'),tag.string or tag.get_text()));tag.decompose()
 for tag in soup.find_all('meta',attrs={'http-equiv':'Content-Security-Policy'}):tag.decompose()
 for tag in soup.find_all('link'):tag.decompose()
 page.set_content(str(soup));page.evaluate('''()=>{let m=new Map;Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}})}''')
 for src,content in scripts:page.add_script_tag(content=(root/src.split('?')[0]).read_text() if src else content)
 page.wait_for_function('booted',timeout=10000)
 page.evaluate('''()=>{dbFailed=false;storageBlocked=false;window.saved=[];persistState=async()=>{saved.push(active?.pages.map(p=>({pid:p.pid,pending:p.pendingScan===true,source:p.source,result:p.result})));return true};window.stats={steady:0,photo:0,enhance:0,captureMs:[]};const realCapture=capture;capture=async(...a)=>{const t=performance.now();try{return await realCapture(...a)}finally{stats.captureMs.push(Math.round(performance.now()-t))}};const steady=waitSteady36,photo=upgradeWithPhoto36,enhance=enhancePendingScan;waitSteady36=async(...a)=>{stats.steady++;return steady(...a)};upgradeWithPhoto36=async(...a)=>{stats.photo++;return photo(...a)};enhancePendingScan=async(...a)=>{stats.enhance++;return enhance(...a)};const c=document.createElement('canvas');c.width=720;c.height=1280;const x=c.getContext('2d');let n=0;const draw=()=>{x.fillStyle='#333';x.fillRect(0,0,720,1280);x.fillStyle='white';x.fillRect(100,80,520,1000);x.fillStyle='#222';x.font='28px sans-serif';x.fillText('Test page '+n,160,130);for(let i=0;i<18;i++)x.fillRect(160,170+i*35,440-(i%4)*50,4);n++};draw();const s=c.captureStream(10);window.fakeStream=s;window.fakeTimer=setInterval(draw,100);Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>s}});quickMode=true;autoCapture=false;newDoc();startCamera()}''')
 page.wait_for_function('!!stream && $("video").videoWidth>0 && !$("shutter").disabled',timeout=10000)
 # Portrait camera geometry, settings and viewport utilization.
 for w,h in [(320,568),(390,844),(412,700),(430,932)]:
  page.set_viewport_size({'width':w,'height':h});page.wait_for_timeout(100)
  result=page.evaluate("""()=>{const r=id=>$(id).getBoundingClientRect();const f=r('finder'),header=document.querySelector('#camera .camtop').getBoundingClientRect(),foot=document.querySelector('#camera .camcontrols').getBoundingClientRect(),theme=document.querySelector('#camera [data-action=themeToggle]').getBoundingClientRect();return {preview:f.height,screen:r('camera').height,head:header.height,foot:foot.height,themeRight:theme.right,fit:getComputedStyle($('video')).objectFit,frame:r('frame').width,frameLeft:r('frame').left}}""")
  assert result['preview']/result['screen']>.72,(w,h,result)
  assert result['head']<65 and result['foot']<95 and result['themeRight']<=w+1,(w,h,result)
  assert result['fit']=='cover' and result['frame']<=w and result['frameLeft']>=0,(w,h,result)
  assert not page.locator('#autoBtn').is_visible() and not page.locator('#quickBar').is_visible()
  page.evaluate('$("torchBtn").hidden=false')
  boxes=[page.locator(sel).bounding_box() for sel in ['#camera [data-action=cameraBack]','#camMode','#torchBtn','#camera [data-action=cameraMenu]','#camera [data-action=themeToggle]']]
  assert all(boxes[i]['x']+boxes[i]['width']<=boxes[i+1]['x']+1 for i in range(4)),boxes
  assert boxes[-1]['x']+boxes[-1]['width']<=w and max(z['y'] for z in boxes)-min(z['y'] for z in boxes)<3,boxes
  page.evaluate('$("torchBtn").hidden=true')
  print('PASS camera viewport',w,h,result,flush=True)
 page.locator('#camera [data-action=cameraMenu]').click();assert page.get_by_text('Camera đang cấp 720 × 1280 px',exact=False).is_visible()
 page.locator('[data-action=compactFit36]').click();assert page.evaluate('getComputedStyle($("video")).objectFit')=='contain'
 page.locator('[data-action=compactFit36]').click();assert page.evaluate('getComputedStyle($("video")).objectFit')=='cover'
 page.locator('[data-action=compactAuto36]').click();assert page.evaluate('autoCapture')
 page.locator('[data-action=compactAuto36]').click();assert not page.evaluate('autoCapture')
 page.locator('[data-action=compactQuick36]').click();assert not page.evaluate('quickMode')
 page.locator('[data-action=compactQuick36]').click();assert page.evaluate('quickMode')
 assert page.locator('[data-action=compactNative36]').is_visible()
 page.keyboard.press('Escape');print('PASS menu resolution, fit, auto, quick toggles and native camera entry',flush=True)
 times=[]
 for i in range(3):
  t=time.perf_counter();page.locator('#shutter').click();page.wait_for_function(f'active.pages.length==={i+1}&&!busy&&!quickSaving',timeout=10000);times.append(round((time.perf_counter()-t)*1000))
 assert page.evaluate('stats.steady===0&&stats.photo===0&&stats.enhance===0&&pendingScanCount()===3')
 assert page.evaluate('saved.some(s=>s?.length===3&&s.every(p=>p.pending&&p.source===p.result))')
 ids=page.evaluate('active.pages.map(p=>p.pid)'); print('PASS 3 quick captures; no waitSteady/takePhoto/enhancement; DOM click+mock storage ms:',times,'capture function ms:',page.evaluate('stats.captureMs'),flush=True)
 page.locator('#camFinish').click();page.wait_for_function('screen==="document"&&!busy&&!finishingScan',timeout=60000)
 assert page.evaluate('pendingScanCount()===0&&stats.enhance===3&&fakeStream.getTracks().every(t=>t.readyState==="ended")')
 assert page.evaluate('active.pages.map(p=>p.pid)')==ids
 assert page.evaluate('active.pages.every(p=>p.source&&p.result&&p.original===p.source)')
 print('PASS finish processes all pages in order; preserves original; closes camera',flush=True)
 # Simulate one failed enhancement and confirm original remains, then retry.
 page.evaluate('''()=>{const q=active.pages[0];q.pendingScan=true;q.scanFilter='original';q.scanDeskew=false;q.result=q.source;q.base=q.source;q.filter='original';const other=enhancePendingScan;window.savedEnhancer=other;enhancePendingScan=async()=>{throw Error('test failure')};renderDoc()}''')
 page.locator('#finishPendingScan').click();page.wait_for_function('!busy&&!finishingScan');assert page.evaluate('pendingScanCount()===1&&active.pages[0].result===active.pages[0].source');assert page.locator('#finishPendingScan').is_visible()
 page.evaluate('()=>{enhancePendingScan=savedEnhancer}');page.locator('#finishPendingScan').click();page.wait_for_function('!busy&&!finishingScan');assert page.evaluate('pendingScanCount()===0');print('PASS failed enhancement retains raw + retry',flush=True)
 assert not errors,errors
 page.evaluate('clearInterval(fakeTimer)');b.close()
