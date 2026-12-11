/* HACHIHI usage tracking — shared by PDF Tool and Mail Merge.
 * Static/offline builds default to OFF. The build enables only the same-origin
 * /api/track endpoint for the hosted Vercel build (see tracking-build.mjs).
 */
(function (w) {
  'use strict';
  const DEFAULT_TRACK_URL = '';
  const LOG_FILENAMES = false;
  if (!w.PDFTOOL_TRACK_URL) w.PDFTOOL_TRACK_URL = DEFAULT_TRACK_URL;
  const key = 'pdftool-no-log';
  let memoryUid = '', memorySid = '', visited = false, optedOut = false;
  function id() { return w.crypto?.randomUUID?.() || String(Math.random()).slice(2) + Date.now(); }
  function getId(storageName, name, fallback) {
    try { const s = w[storageName]; let v = s.getItem(name); if (!v) { v = fallback || id(); s.setItem(name, v); } return v; }
    catch { return fallback || id(); }
  }
  function isOptedOut() { try { return optedOut || w.localStorage.getItem(key) === '1'; } catch { return optedOut; } }
  function enabled() { return w.PDFTOOL_TRACK_URL === '/api/track' && !isOptedOut() && w.navigator.doNotTrack !== '1' && w.doNotTrack !== '1' && w.navigator.globalPrivacyControl !== true; }
  const queueKey='pdftool-offline-events-v1', maxAge=24*60*60*1000;
  let offlineQueue=[];
  function readQueue(){try{const q=JSON.parse(w.sessionStorage.getItem(queueKey)||'[]');if(Array.isArray(q))return q.filter(x=>x&&Date.now()-x.at<maxAge).slice(-100);}catch{}return offlineQueue;}
  function saveQueue(q){offlineQueue=q.slice(-100);try{w.sessionStorage.setItem(queueKey,JSON.stringify(offlineQueue));}catch{}}
  function send(event){return w.fetch('/api/track',{method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,body:JSON.stringify(event)});}
  function flush(){if(!enabled()){saveQueue([]);return;}if(w.navigator.onLine===false)return;const q=readQueue();saveQueue([]);for(const item of q){if(item.event?.action==='open_file'&&!LOG_FILENAMES)item.event.detail=fileKind(item.event.detail);send(item.event).catch(()=>{});}}
  w.addEventListener?.('online',flush);
  if(w.navigator.onLine!==false&&enabled())flush();
  function logAction(action, detail) {
    try {
      if (!enabled()) return false;
      memoryUid = getId('localStorage', 'pdftool-uid', memoryUid);
      memorySid = getId('sessionStorage', 'pdftool-sid', memorySid);
      const event={action,detail:action==='open_file'&&!LOG_FILENAMES?fileKind(detail):String(detail ?? '').slice(0,200),uid:memoryUid,sid:memorySid,lang:w.navigator.language||'',screen:w.screen?w.screen.width+'x'+w.screen.height:''};
      if(w.navigator.onLine===false){saveQueue([...readQueue(),{at:Date.now(),event}]);}else send(event).catch(()=>{});
      return true;
    } catch { return false; }
  }
  function visitOnce() {
    if (visited || !enabled()) return;
    try { if (w.sessionStorage.getItem('pdftool-visited') === '1') return; } catch {}
    if (logAction('visit')) { visited = true; try { w.sessionStorage.setItem('pdftool-visited','1'); } catch {} }
  }
  function bindToggle(chk) {
    if (!chk) return;
    chk.checked = isOptedOut();
    chk.addEventListener('change', () => { optedOut = chk.checked; try { w.localStorage.setItem(key,chk.checked?'1':'0'); } catch {} if (chk.checked) saveQueue([]); else {flush();visitOnce();} });
  }
  function fileKind(name) { const ext = String(name||'').split('.').pop().toLowerCase(); return /^(pdf|docx?|xlsx?|xlsm|csv|tsv|png|jpe?g|webp|bmp|gif|tiff?|heic|txt|json|zip|svg)$/.test(ext) ? ext : 'other'; }
  w.PDFToolTracking = {logAction,visitOnce,bindToggle,fileKind,enabled};
})(window);
