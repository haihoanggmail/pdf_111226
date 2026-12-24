const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
require('../public/scan/engine.js');const E=globalThis.ScanEngine;
const read=n=>fs.readFileSync(path.join(__dirname,'../public/scan',n),'utf8');
const sf=read('scan-first.js'),app=read('app-v3.js'),html=read('index.html');
function between(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return s.slice(i,j);}
for(const [w,h,max] of [[6000,4000,4096],[4096,4096,4096],[1000,750,4096],[1600,900,1600],[2500,1875,2500],[4096,2896,4096]]){
 const r=E.fitScanSize40(w,h,max,12000000);assert.ok(r.w<=w&&r.h<=h&&Math.max(r.w,r.h)<=max&&r.w*r.h<=12000000);
 if(w===1000)assert.deepEqual([r.w,r.h],[1000,750]);if(w===4096&&h===2896)assert.deepEqual([r.w,r.h],[4096,2896]);
}
assert.ok(E.fitScanSize40(6000,4000,4096,8000000).w*E.fitScanSize40(6000,4000,4096,8000000).h<=8000000);assert.throws(()=>E.fitScanSize40(0,100));
console.log('PASS HD+ geometry, no upscaling, 12MP / low-memory caps');

const make=(w,h,blur=0,light=0)=>{
 const a=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,ink=y%15<3&&x%17<10,v=(ink?42:234)+light;a[i]=a[i+1]=a[i+2]=v;a[i+3]=255;}
 if(!blur)return a;const out=new Uint8ClampedArray(a);
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){let v=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)v+=a[((y+dy)*w+x+dx)*4];const i=(y*w+x)*4;out[i]=out[i+1]=out[i+2]=v/9;}return out;
};
const q1=E.frameQuality40(make(240,320,1),240,320),q2=E.frameQuality40(make(240,320),240,320);
assert.ok(q2.sharpness>q1.sharpness);
assert.ok(E.betterFrame40(q1,q1,q2),'same document sharper frame selected');
assert.equal(E.betterFrame40(q2,q2,q1),false);
assert.equal(E.betterFrame40(q1,q1,{...q2,signature:new Uint8Array(q2.signature.length).fill(10)}),false);
assert.equal(E.betterFrame40(q1,q1,{...q2,brightness:q1.brightness+20}),false);
console.log('PASS sharp-frame comparator: sharper accepted, changed page / exposure / worse frame rejected');

// Test conservative color handling preserving hue and leaving source unmodified.
const w=260,h=340,d=new Uint8ClampedArray(w*h*4);
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const i=(y*w+x)*4,shade=x<100?.4:1,red=x>20&&x<60&&y>80&&y<135,blue=x>140&&x<170&&y>160&&y<210;
 const v=red?[225,48,61]:blue?[42,75,222]:[245*shade,245*shade,245*shade];
 d[i]=v[0];d[i+1]=v[1];d[i+2]=v[2];d[i+3]=255;
}
const copy=new Uint8ClampedArray(d),get=(a,x,y)=>Array.from(a.slice((y*w+x)*4,(y*w+x)*4+3));
for(const f of ['magic','signature','receipt']){
 const res=E.filterWithTuning(d,w,h,f,{preserveColor:true,sharpness:20});
 const red=get(res,39,105),blue=get(res,155,184);
 assert.ok(red[0]>red[1]+70&&red[0]>red[2]+50);assert.ok(blue[2]>blue[0]+70&&blue[2]>blue[1]+50);
 assert.deepEqual(d,copy);
}
console.log('PASS shadowed red and blue ink retained in 3 presets; source untouched');

// Small constructed JPEG header, including SOF + SOS; test orientation / profile rejection.
function header(w,h,components=3,extra=[]){
 const f=[255,216,...extra,255,192,0,17,8,h>>8,h&255,w>>8,w&255,components,1,17,0,2,17,0,3,17,0,255,218,0,12,3,1,0,2,0,3,0,0,63,0,255,217];
 return new Uint8Array(f);
}
assert.deepEqual(E.jpegHeader40(header(400,300)),{w:400,h:300});
assert.equal(E.jpegHeader40(header(400,300,1)),null);
assert.equal(E.jpegHeader40(header(400,300,3,[255,225,0,4,0,0])),null);
assert.equal(E.jpegHeader40(header(400,300,3,[255,226,0,4,0,0])),null);
assert.equal(E.jpegHeader40(header(400,300).slice(0,17)),null);
console.log('PASS conservative JPEG header: valid RGB only, metadata and truncated headers rejected');

(async()=>{
 // Execute actual encoder in VM using a simulated rasterizer and JPEG encoder.
 let encoded=[],sizes=new Map();const blob=new Blob([header(400,300)],{type:'image/jpeg'});sizes.set('jpg',{w:400,h:300});
 const ctx={ScanEngine:E,Blob,loadImage:async src=>({width:sizes.get(src).w,height:sizes.get(src).h}),asBlob:async()=>blob,
  canvasImage:(im,edge)=>{const g=E.fitScanSize40(im.width,im.height,edge,12000000);return {width:g.w,height:g.h,toBlob(cb,type,q){encoded.push({w:g.w,h:g.h,q});cb(new Blob([new Uint8Array(Math.ceil(g.w*g.h*q*.2))],{type:'image/jpeg'}))}};},
  packBW36:async c=>new Uint8Array(Math.ceil(c.width*c.height/20)),CompressionStream:class{}};
 vm.createContext(ctx);vm.runInContext(between(html,'async function jpegPass40','async function exportFiles()'),ctx);
 const p=await ctx.encodePages36([{src:'jpg'}],[4096,.96],0,true);assert.equal(p.arr[0].blob,blob);assert.equal(encoded.length,0);
 sizes.set('big',{w:2200,h:1650});const target=570000;const fitted=await ctx.encodePages36([{src:'big'}],[2200,.85],target,true);
 assert.equal(fitted.over,false);assert.equal(fitted.arr[0].w,2200);assert.ok(fitted.size<=target,'quality reduced first with full dimensions');
 const reduced=await ctx.encodePages36([{src:'big'}],[2200,.85],100000,true);assert.equal(reduced.over,false);assert.ok(reduced.arr[0].w<2200);
 const bw=await ctx.encodePages36([{src:'big',bw:true}],[2200,.85],60000,true);assert.equal(bw.over,false);assert.ok(bw.arr[0].w<2200&&bw.arr[0].bw);
 const tooSmall=await ctx.encodePages36([{src:'big'}],[2200,.85],100,true);assert.equal(tooSmall.over,true);
 console.log('PASS export: no re-encode HD JPEG, quality-first target, downsample fallback, BW target, impossible target flagged');
 const dedup={};vm.createContext(dedup);vm.runInContext(between(sf,'async function exactDuplicateGroups40','async function duplicateCheck40'),dedup);
 const pages=[{source:'a'},{source:'b'},{source:'a'},{source:'c'},{source:'b'}];const groups=await dedup.exactDuplicateGroups40(pages,async x=>x);
 assert.equal(JSON.stringify(groups),'[[1,3],[2,5]]');assert.equal(pages.length,5);
 assert.match(app,/if\(!fast\)\{await chooseSharpFrame40/);assert.match(sf,/high:4096/);
 console.log('PASS explicit duplicate check with original order preserved, quick shutter skips burst');
})().catch(e=>{console.error(e);process.exitCode=1});

// The safety margin is exactly 3% per side when space permits, without changing
// the perspective angles. The same expansion drives both SVG and automatic crop.
const cropCtx={};vm.createContext(cropCtx);vm.runInContext(between(app,'function expandCorners','async function detectImage'),cropCtx);
const corners=[{x:.14,y:.21},{x:.83,y:.17},{x:.87,y:.81},{x:.09,y:.88}];
for(const c of [corners,[{x:.002,y:.10},{x:.91,y:.03},{x:.93,y:.91},{x:.07,y:.94}]]){
 const q=cropCtx.expandCorners({corners:c});const scales=[];
 for(let i=0;i<4;i++){
  const k=(i+1)%4,dx=c[k].x-c[i].x,dy=c[k].y-c[i].y;
  const ex=q[k][0]-q[i][0],ey=q[k][1]-q[i][1];
  assert.ok(Math.abs(dx*ey-dy*ex)<1e-8,'all edge slopes retained');
  scales.push(Math.hypot(ex,ey)/Math.hypot(dx,dy));assert.ok(q[i].every(v=>v>=0&&v<=1));
 }
 assert.ok(scales.every(v=>v>=1-1e-9&&v<=1.06+1e-9));assert.ok(scales.every(v=>Math.abs(v-scales[0])<1e-8));
 if(c===corners)assert.ok(Math.abs(scales[0]-1.06)<1e-8);
}
assert.match(app,/expandCorners\(r\)\.map\(p=>/);assert.match(app,/const p=reliable\(r\)\?expandCorners\(r\):null/);
console.log('PASS safety margin: same visual/crop coordinates, 3% each side, edge-limited without distortion');
