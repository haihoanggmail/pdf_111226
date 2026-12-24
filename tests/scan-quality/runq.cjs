const fs=require('fs'),path=require('path');
const [,, dir, tag, sharp]=process.argv;const meta=JSON.parse(fs.readFileSync('meta.json'));
globalThis.ScanEngine=undefined;require(path.resolve(dir,'engine.js'));const E=globalThis.ScanEngine;
for(const c of meta.cases){const b=fs.readFileSync(c+'.rgba');const d=new Uint8ClampedArray(b.buffer,b.byteOffset,b.length);
 const t={sharpness:Number(sharp),contrast:0,brightness:0,shadow:0,denoise:0,preserveColor:true};
 const out=E.filterWithTuning(new Uint8ClampedArray(d),meta.W,meta.H,'magic',t);fs.writeFileSync(`out_${tag}_${c}.rgba`,Buffer.from(out.buffer,out.byteOffset,out.length))}
