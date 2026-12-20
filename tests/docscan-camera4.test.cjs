// Hardware-independent tests of the actual queue and camera negotiation functions.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=n=>fs.readFileSync(path.join(__dirname,'../public/scan',n),'utf8');
const app=read('app-v3.js'),sf=read('scan-first.js'),html=read('index.html');
const section=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)+a.length));
const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
 const els=new Map(), saves=[], snapshots=[], notes=[];let page=0;
 const ctx={Set,Promise,Error,console,screen:'camera',stream:{},document:{hidden:false},window:{addEventListener(){}},active:{pages:[]},storageBlocked:false,dbFailed:false,quickSaving:false,stableFrames:0,lastQuad:null,filterDefault:'clear',autoDeskew36:true,
  $:k=>{if(!els.has(k))els.set(k,{videoWidth:1280,setAttribute(){},classList:{remove(){},add(){}}});return els.get(k);},
  ensureDoc:()=>ctx.active,id:()=>String(++page),fullCorners:()=>[[0,0],[1,0],[1,1],[0,1]],updateCounts(){},toast:s=>notes.push(s),storageWarning(){ctx.dbFailed=true;},persistState(){snapshots.push(ctx.active.pages.map(p=>p.source));return new Promise(r=>saves.push(r));}};
 vm.createContext(ctx);vm.runInContext(section(app,'function pendingScanCount','async function enhancePendingScan'),ctx);
 const count=()=>vm.runInContext('fastSaves.size',ctx);
 const blocked=()=>vm.runInContext('fastQueueBlocked()',ctx);
 for(let i=0;i<50;i+=2){
  assert.equal(ctx.quickCapture('photo'+i),true);assert.equal(blocked(),false);
  assert.equal(ctx.quickCapture('photo'+(i+1)),true);assert.equal(count(),2);assert.equal(blocked(),true);
  assert.equal(ctx.$('shutter').disabled,true);assert.match(ctx.$('finishCount36').textContent,/đang lưu/);
  const flush=ctx.flushFastSaves();let done=false;flush.then(()=>done=true);
  saves.shift()(true);await tick();assert.equal(count(),1);assert.equal(done,false);
  saves.shift()(true);await flush;assert.equal(count(),0);assert.equal(blocked(),false);
 }
 assert.equal(ctx.active.pages.length,50);assert.equal(snapshots.length,50);
 assert.deepEqual(snapshots.at(-1),Array.from({length:50},(_,i)=>'photo'+i));
 assert.equal(ctx.$('finishCount36').textContent,'50 trang');
 ctx.quickCapture('unsaved');saves.shift()(false);await ctx.flushFastSaves();
 assert.equal(ctx.active.pages.at(-1).source,'unsaved');assert.equal(blocked(),true);assert.match(ctx.$('finishCount36').textContent,/lỗi lưu/);
 assert.equal(ctx.$('shutter').disabled,true);
 console.log('PASS 50 photos: ordered original snapshots, max two pending, flush and failed save retains image');
 let calls=[], mobile=false, portrait=false, responses=[], toasts=[];
 const c={camToken:3,screen:'camera',scanProfile36:'normal',window:{isSecureContext:true},document:{},matchMedia:q=>({matches:q.includes('coarse')?mobile:portrait}),toast:s=>toasts.push(s),navigator:{mediaDevices:{async getUserMedia(opts){calls.push(opts);const r=responses.shift();if(r instanceof Error)throw r;return r;}}}};
 vm.createContext(c);vm.runInContext(section(sf,"let chosenCamera36=''","async function cameraSelect36"),c);
 const err=name=>Object.assign(new Error(name),{name});const stream={yes:true};
 responses=[err('OverconstrainedError'),stream];assert.equal(await c.openCameraStream36(3),stream);assert.equal(calls.length,2);assert.equal(calls[0].video.facingMode,undefined);assert.equal(calls[1].video,true);
 calls=[];responses=[err('NotAllowedError'),stream];await assert.rejects(()=>c.openCameraStream36(3),/NotAllowedError/);assert.equal(calls.length,1);
 calls=[];mobile=true;portrait=true;responses=[stream];await c.openCameraStream36(3);assert.equal(calls[0].video.facingMode.ideal,'environment');assert.equal(calls[0].video.width.ideal,1920);assert.equal(calls[0].video.height.ideal,2560);
 calls=[];vm.runInContext("chosenCamera36='usb'",c);responses=[err('NotFoundError'),err('NotFoundError'),stream];await c.openCameraStream36(3);assert.equal(calls[0].video.deviceId.exact,'usb');assert.equal(calls[1].video.deviceId.exact,'usb');assert.equal(calls[2].video.deviceId,undefined);assert.equal(toasts.length,1);
 calls=[];await assert.rejects(()=>c.openCameraStream36(2),/hủy/);assert.equal(calls.length,0);
 c.document.permissionsPolicy={allowsFeature:()=>false};assert.match(c.cameraError36(err('NotAllowedError')),/trang scan|Trang nhúng/);
 console.log('PASS desktop, portrait camera hints, safe fallback, denial no retry, stale token and iframe diagnostic');
 vm.runInContext(section(sf,'function zoomLevels36','function syncZoom36'),c);
 assert.deepEqual(Array.from(c.zoomLevels36({getCapabilities:()=>({zoom:{min:1,max:3,step:.1}})})),[1,2,3]);
 assert.deepEqual(Array.from(c.zoomLevels36({getCapabilities:()=>({})})),[]);
 assert.deepEqual(Array.from(c.zoomLevels36({getCapabilities:()=>({zoom:{min:1,max:1}})})),[]);
 assert.match(html,/id="zoomBtn36"/);assert.match(html,/await flushFastSaves\(\)/);assert.match(sf,/navigator\.userActivation\?\.isActive/);assert.match(sf,/lock\.release\(\)/);
 console.log('PASS supported-only zoom plus fullscreen gesture and wake-lock guards (static checks)');
})().catch(e=>{console.error(e);process.exitCode=1;});
