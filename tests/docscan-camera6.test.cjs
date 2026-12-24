// Hardware-independent regression for SVG visibility, geometry, mode switching and live loop.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=n=>fs.readFileSync(path.join(__dirname,'../public/scan',n),'utf8');
const app=read('app-v3.js'),sf=read('scan-first.js'),html=read('index.html');
const between=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return s.slice(i,j);};
const elements=new Map();
function el(id){
 const attrs=new Map(id==='liveQuad'?[['hidden','']]:[]),classes=new Set();
 return {attrs,classes,dataset:{},style:{setProperty(k,v){this[k]=v;}},hidden:id==='sheetBack',
  setAttribute(k,v){attrs.set(k,String(v))},removeAttribute(k){attrs.delete(k)},hasAttribute(k){return attrs.has(k)},
  classList:{toggle(k,v){v?classes.add(k):classes.delete(k);return v}},querySelector(){return $('polygon')}};
}
function $(id){if(!elements.has(id))elements.set(id,el(id));return elements.get(id);}
const original={mode:'document',name:'old',pages:[]};let docs=[original],conf=true,menuHTML='',captures=0,time=1000;
let geo={w:400,h:850,iw:400,ih:710,t:45,b:54,left:0,top:70,fill:false};
const fixture={isDefaultFallback:false,confidence:.98,metrics:{edgeCoverage:.96,paperBoundary:.95},warnings:[],corners:[{x:.15,y:.15},{x:.85,y:.15},{x:.85,y:.85},{x:.15,y:.85}],hash:'hash',signature:[1,2]};
const ctx={console,Math,Date,performance:{now:()=>time},$: $,active:original,cardMode:false,screen:'camera',stream:{},draft:null,busy:false,quickSaving:false,
 autoCapture:false,autoArmed:true,replacementFrames:0,lastSignature:null,captureSignature:null,lastHash:'',lastCaptureAt:0,lastQuad:null,stableFrames:0,scanProfile36:'normal',modeEpoch:0,scanEpoch:1,previewCanvas36:null,previewFrame36:-1,
 document:{hidden:false,createElement:()=>({width:0,height:0,getContext:()=>({drawImage(){}})})},
 setTimeout(){return 17;},clearTimeout(){},scanTimer:0,stopCamera(){},oldStop(){},quickUI(){},fastQueueUI(){},fastQueueBlocked(){return false},
 previewGeometry36:()=>geo,confirm:()=>conf,closeSheet:()=>{$('sheetBack').hidden=true},sheet:(title,body)=>{menuHTML=body;$('sheetBack').hidden=false},menu:(action,icon,label)=>action+' '+label+' ',
 defaultName:()=> 'Tài liệu 2026-12-23',newDoc:()=>{ctx.active={mode:'document',pages:[]};docs.unshift(ctx.active);ctx.draft=null;return ctx.active},
 updateCounts(){},frameSignatureDistance:()=>0,workerJob:async()=>fixture,toast(){},capture:async()=>{captures++;ctx.autoArmed=false;},action(){}};
vm.createContext(ctx);
vm.runInContext(between(app,'function reliable(r)','async function detectImage'),ctx);
vm.runInContext(between(app,'function scanKind36','function hashDist'),ctx);
vm.runInContext(between(sf,'let outline36=','// Camera-first preview'),ctx);
vm.runInContext(between(sf,'function guideGeometry36','function compactCameraMenu36'),ctx);
vm.runInContext(between(sf,'function quadVisible36','// Try native camera'),ctx);
vm.runInContext(sf.slice(sf.indexOf('function scanModeMenu36()')),ctx);
vm.runInContext(between(app,'async function scanLoop','startCamera=async function'),ctx);
// 1. Real SVG attributes, not HTMLElement .hidden. green overlay follows correct full-frame coordinate mapping.
assert.equal($('liveQuad').hasAttribute('hidden'),true);
ctx.drawLive(fixture);
assert.equal($('liveQuad').hasAttribute('hidden'),false);
assert.equal($('frame').classes.has('detected36'),true);
assert.equal($('liveQuad').style.left,'0px');assert.equal($('liveQuad').style.top,'70px');
const shown=$('polygon').attrs.get('points').split(/[ ,]+/).map(Number);assert.ok(shown.every((v,i)=>Math.abs(v-[129,129,871,129,871,871,129,871][i])<1e-6));
time+=400;ctx.drawLive({...fixture,isDefaultFallback:true});assert.equal($('liveQuad').hasAttribute('hidden'),true);assert.equal($('frame').classes.has('detected36'),false);
console.log('PASS green SVG shown, follows real frame, hidden after failed detection; guide restored');
// 2. Four distinct ratios, safe area containment on portrait and landscape.
for(const g of [geo,{w:900,h:400,iw:712,ih:400,t:42,b:50,left:94,top:0,fill:false},{w:390,h:760,iw:550,ih:760,t:45,b:52,left:-80,top:0,fill:true}]){
 for(const [k,ratio] of Object.entries({doc:210/297,card:85.6/53.98,receipt:.40,board:16/9})){
  const b=ctx.guideGeometry36(g,k);assert.ok(Math.abs(b.width/b.height-ratio)<.001);
  assert.ok(b.left>=Math.max(0,g.left)&&b.top>=Math.max(g.t,g.top));
  assert.ok(b.left+b.width<=Math.min(g.w,g.left+g.iw)+1e-6);
  assert.ok(b.top+b.height<=Math.min(g.h-g.b,g.top+g.ih)+1e-6);
 }
}
console.log('PASS all 4 guide ratios on portrait, landscape and cropped preview');
// 3. Menu and mode semantics, old pages kept and cancel safe.
ctx.scanModeMenu36();for(const a of ['modeDocument','modeCard','modeReceipt36','modeBoard35'])assert.ok(menuHTML.includes(a));
ctx.switchScanKind36('card');assert.equal(ctx.active.mode,'card');assert.equal($('frame').dataset.scanKind,'card');assert.equal($('camModeLabel').textContent,'CCCD');
ctx.active.pages.push({source:'kept'});const saved=ctx.active;conf=false;ctx.scanModeMenu36();ctx.switchScanKind36('receipt');assert.equal(ctx.active,saved);
conf=true;ctx.switchScanKind36('receipt');assert.notEqual(ctx.active,saved);assert.equal(saved.pages[0].source,'kept');assert.equal(ctx.active.preset,'receipt');assert.equal($('frame').dataset.scanKind,'receipt');
ctx.switchScanKind36('board');assert.equal(ctx.active.preset,'board');ctx.switchScanKind36('doc');assert.equal(ctx.active.preset,undefined);assert.equal($('frame').dataset.scanKind,'doc');
assert.match(app,/scanFilter:doc\.preset==='board'\?'shadow':doc\.preset==='receipt'\?'receipt'/);
assert.match(app,/\['board','receipt'\]\.includes\(d\.preset\)/);
console.log('PASS 4 selectable types, correct labels, cancel protects pages, receipt filter and backup compatibility');
// Test actual 3.9.2 detector on four synthetic shapes (not a device-camera performance claim).
require('../public/scan/engine.js');
for(const [kind,w,h,cw,ch] of [['card',340,360,250,158],['receipt',340,360,105,262],['board',360,300,290,163],['doc',340,360,200,283]]){
 const x0=Math.floor((w-cw)/2),y0=Math.floor((h-ch)/2),pixels=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4,on=x>=x0&&x<x0+cw&&y>=y0&&y<y0+ch;
  let v=on?245:63;if(on&&x>x0+12&&x<x0+cw-12&&y>y0+12&&y<y0+ch-12&&y%16<2&&x%10<8)v=55;
  pixels[i]=pixels[i+1]=pixels[i+2]=v;pixels[i+3]=255;
 }
 const r=globalThis.ScanEngine.detectDocumentFromRGBA(pixels,w,h);assert.ok(ctx.reliable(r),kind);
}
console.log('PASS actual 3.9.2 detector on four synthetic scan types');
// 4. Fresh frames show outline even with auto shutter OFF; auto capture still requires 4 stable frames.
(async()=>{
 const v=$('video');Object.assign(v,{videoWidth:400,videoHeight:710,readyState:2,currentTime:1});ctx.resetOutline36();ctx.previewFrame36=-1;
 await ctx.scanLoop(1);assert.equal($('liveQuad').hasAttribute('hidden'),false);assert.equal(captures,0);
 ctx.autoCapture=true;ctx.resetOutline36();ctx.stableFrames=0;ctx.lastQuad=null;
 for(let i=1;i<=4;i++){time+=220;v.currentTime+=.22;await ctx.scanLoop(1);assert.equal(captures,i===4?1:0);}
 $('sheetBack').hidden=false;time+=550;await ctx.scanLoop(1);assert.equal($('liveQuad').hasAttribute('hidden'),true);
 console.log('PASS live loop displays outline in manual mode and only auto-shoots after stable fresh frames');
 assert.match(html,/id="liveQuad"[^>]*hidden/);assert.match(html,/#liveQuad\[hidden\]\{display:none!important\}/);
})().catch(e=>{console.error(e);process.exitCode=1;});
