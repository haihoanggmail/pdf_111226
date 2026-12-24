const assert=require('node:assert/strict');
require('../public/scan/engine.js'); const E=globalThis.ScanEngine;
const W=320,H=360, q=[[49,38],[272,52],[283,310],[38,323]];
function inside(x,y){let plus=null;for(let i=0;i<4;i++){let a=q[i],b=q[(i+1)%4],k=(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]);if(plus===null)plus=k>=0;else if(plus!==(k>=0))return false;}return true;}
function picture(mode){const cor={white:[[70,70,70],[241,241,241]],cream:[[167,176,237],[227,227,159]],light:[[207,208,210],[246,245,242]],dark:[[190,190,190],[45,45,45]],shadow:[[66,80,90],[245,244,232]],inner:[[70,80,90],[245,245,245]]};let d=new Uint8ClampedArray(W*H*4);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let k=(y*W+x)*4,rgb;if(cor[mode]){let inq=inside(x,y);rgb=cor[mode][inq?1:0].slice();if(inq&&x>77&&x<246&&y>83&&y<280&&y%19<2&&x%12<9)rgb=mode==='dark'?[205,205,205]:[40,40,40];if(mode==='shadow'&&inq)rgb=rgb.map(v=>v*(1-.42*x/W));if(mode==='inner'&&inq&&(x===80||x===240||y===90||y===275))rgb=[35,35,35];}else{rgb=mode==='grid'?(x%40<3||y%40<3?[40,40,40]:[135,135,135]):mode==='blank'?[155,155,155]:[70+x*.32,80+x*.32,90+x*.32];}for(let j=0;j<3;j++)d[k+j]=rgb[j];d[k+3]=255;}return d;}
function result(E,mode){let d=picture(mode),t=performance.now(),r=E.detectDocumentFromRGBA(d,W,H),dt=performance.now()-t;let rel=!r.isDefaultFallback&&r.confidence>=.84&&r.metrics.edgeCoverage>=.82&&r.metrics.paperBoundary>=.65&&!r.warnings.includes('cropped_edge')&&r.corners.every(p=>p.x>.025&&p.y>.025&&p.x<.975&&p.y<.975);let e=Math.min(...[0,1,2,3].map(n=>r.corners.reduce((s,p,i)=>s+Math.hypot(p.x*W-q[(i+n)%4][0],p.y*H-q[(i+n)%4][1]),0)/4));return {rel,e:+e.toFixed(1),ms:+dt.toFixed(1),confidence:+r.confidence.toFixed(2)};}
const positives=['white','cream','light','dark','shadow','inner'], negatives=['grid','blank','gradient'];
for(const m of positives){const r=result(E,m);assert.ok(r.rel,m+' reliable');assert.ok(r.e<5,m+' corner error '+r.e);console.log('PASS detector',m,r.e+' px');}
for(const m of negatives){const r=result(E,m);assert.equal(r.rel,false,m+' false positive');console.log('PASS detector rejects',m);}
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../public/scan/scan-first.js'),'utf8');
let t=100,seen=[];
const ctx={performance:{now:()=>t},reliable:r=>r&&r.ok,quadVisible36:()=>true,drawLive:r=>seen.push(r)};
vm.createContext(ctx);
vm.runInContext(source.slice(source.indexOf('let outline36='),source.indexOf('// Camera-first preview')),ctx);
const good={ok:true,corners:[{x:.1,y:.1},{x:.8,y:.1},{x:.8,y:.9},{x:.1,y:.9}],warnings:[]};
for(let i=0;i<4;i++){t+=220;ctx.drawLive(good);}
assert.equal(ctx.outlineSteady36(),true);t+=100;ctx.drawLive({ok:false});
assert.equal(ctx.outlineSteady36(),false);assert.equal(seen.at(-1).ok,true); // visual only
t+=220;ctx.drawLive({ok:false});assert.equal(seen.at(-1).ok,false);
ctx.resetOutline36();assert.equal(ctx.outlineSteady36(),false);
console.log('PASS overlay hold, raw-only stability, timeout, reset');
