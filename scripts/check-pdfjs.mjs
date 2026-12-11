// Dependency-free validation of the shipped PDF.js supply chain.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
export function checkPdfjs(root='.') {
 const read=p=>readFileSync(resolve(root,p),'utf8');
 const ver=read('scripts/copy-vendor.mjs').match(/const PDFJS_VERSION = '([\d.]+)'/ )?.[1];
 if(!ver || Number(ver.split('.')[0])<5) throw Error('PDF.js: unsupported version');
 const api=read('public/vendor/pdf.min.js');
 const worker=read('public/vendor/pdf.worker.min.js');
 const apiVersion=api.match(/apiVersion:\s*["']([\d.]+)["']/)?.[1];
 const workerVersion=worker.match(/pdfjsVersion\s*=\s*([\d.]+)/)?.[1];
 if(apiVersion!==ver||workerVersion!==ver)throw Error(`PDF.js version mismatch: expected ${ver}; API ${apiVersion}, worker ${workerVersion}`);
 const dir=`public/vendor/pdfjs/${ver}/wasm`;
 for(const name of ['jbig2.wasm','openjpeg.wasm','qcms_bg.wasm']){
  const b=readFileSync(resolve(root,dir,name));
  if(!WebAssembly.validate(b))throw Error('PDF.js invalid WASM: '+name);
 }
 for(const name of ['LICENSE_JBIG2','LICENSE_OPENJPEG','LICENSE_PDFJS_JBIG2','LICENSE_PDFJS_OPENJPEG','LICENSE_PDFJS_QCMS','LICENSE_QCMS'])if(!read(`${dir}/${name}`).trim())throw Error('PDF.js missing license: '+name);
 if(!read('public/vendor/LICENSE-pdfjs.txt').trim())throw Error('PDF.js missing license');
 if(readdirSync(resolve(root,'public/vendor/pdfjs')).some(n=>n!==ver))throw Error('PDF.js stale WASM directory');
 for(const [file,need] of Object.entries({
  'index.html':['pdf.min.js','wasm'], 'src/main.js':['wasm'], 'public/legacy/10-core.js':['pdf.worker.min.js'], 'public/sw.js':['pdf.min.js','pdf.worker.min.js'], 'public/mailmerge/index.html':['pdf.min.js'], 'public/mailmerge/app.js':['pdf.worker.min.js','wasm']
 })){
  const s=read(file);
  for(const item of need)if(!s.includes(item==='wasm'?`vendor/pdfjs/${ver}/wasm/`:`vendor/${item}?v=${ver}`))throw Error('PDF.js missing versioned reference: '+file+' '+item);
  for(const m of s.matchAll(/vendor\/pdf(?:\.worker)?\.min\.js(?:\?v=([\d.]+))?/g))if(m[1]!==ver)throw Error('PDF.js stale JS reference in '+file+': '+m[0]);
  for(const m of s.matchAll(/vendor\/pdfjs\/([^/]+)\/wasm\//g))if(m[1]!==ver)throw Error('PDF.js stale WASM reference in '+file);
 }
 const manifest=JSON.parse(read('source-manifest.json'));
 if(manifest.required.some(p=>p.startsWith('public/vendor/pdfjs/')&&!p.startsWith(`public/vendor/pdfjs/${ver}/`)))throw Error('PDF.js stale source manifest');
 return ver;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){try{console.log('PDF.js guard: PASS '+checkPdfjs());}catch(e){console.error(e.message);process.exitCode=1;}}
