// Versioned, scope-isolated cache. An update waits for existing app tabs to close.
const PREFIX='hachihi-docscan:'+self.registration.scope+':';
const CACHE=PREFIX+'3.7.1-pdf310-camera4';
const ASSETS=['./','./index.html','./gioi-thieu.html','./engine.js?v=3.7.1-pdf310-camera4','./app-v3.js?v=3.7.1-pdf310-camera4','./tools-v35.js?v=3.7.1-pdf310-camera4','./scan-first.js?v=3.7.1-pdf310-camera4','./image-worker.js?v=3.7.1-pdf310-camera4','./integration.js?v=3.7.1-pdf310-camera4','../shared/document-transfer.js','./manifest.json','./icons/icon-192.png','./icons/icon-512.png','./icons/apple-touch-icon.png','./icons/maskable-512.png'];
const urls=new Set(ASSETS.map(a=>new URL(a,self.registration.scope).href));
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(a=>new Request(new URL(a,self.registration.scope),{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return; if(!r.url.startsWith(self.registration.scope)){if(r.url===new URL('../shared/document-transfer.js',self.registration.scope).href)e.respondWith(caches.open(CACHE).then(async c=>(await c.match(r))||fetch(r)));return;}
 if(r.mode==='navigate'){const u=new URL(r.url),scope=new URL(self.registration.scope);let path=u.pathname.slice(scope.pathname.length);if(!['','index.html','gioi-thieu.html'].includes(path))return;const asset=path==='gioi-thieu.html'?'./gioi-thieu.html':'./index.html';e.respondWith(caches.open(CACHE).then(async c=>(await c.match(asset))||fetch(r)));return;}
 if(urls.has(r.url))e.respondWith(caches.open(CACHE).then(async c=>(await c.match(r))||fetch(r)));
});
