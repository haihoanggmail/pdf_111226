import { readFileSync, writeFileSync, readdirSync, lstatSync, existsSync } from 'node:fs';
import { join, basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
// The exact vendored browser library works in Node too; no npm dependency needed.
export async function packageSource(outDir='dist'){
 const old=globalThis.JSZip;let JSZip;
 try{vm.runInThisContext(readFileSync('public/vendor/jszip.min.js','utf8'),{filename:'jszip.min.js'});JSZip=globalThis.JSZip;}
 finally{if(old===undefined)delete globalThis.JSZip;else globalThis.JSZip=old;}
 if(typeof JSZip!=='function')throw Error('Không nạp được JSZip đóng gói');
 const roots=['.github','api','apps-script','docs','eval','public','scripts','src','tests','.env.example','.gitignore','CHANGELOG.md','Code.gs','CONTRIBUTING.md','HANDOVER.md','LICENSE','MERGE_NOTES.md','README.md','SECURITY.md','THIRD-PARTY-NOTICES.md','copy-vendor.mjs','env.example','index.html','metadata.json','package.json','package-lock.json','render.yaml','vercel.json','vite.config.js','download','source-manifest.json'];
 const zip=new JSZip();
 function add(p){if(!existsSync(p))return;const s=lstatSync(p),n=basename(p);if(s.isSymbolicLink()||['node_modules','.git','dist','source.zip'].includes(n)||(/^\.env(?:\.|$)/.test(n)&&n!=='.env.example')||/\.(pem|key|p12)$/i.test(n))return;if(s.isDirectory()){for(const c of readdirSync(p).sort())add(join(p,c));}else if(s.isFile())zip.file('pdftool2-main/'+p.replaceAll('\\','/'),readFileSync(p));}
 for(const p of roots)add(p);
 writeFileSync(join(outDir,'source.zip'),await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:6}}));
 writeFileSync(join(outDir,'LICENSE'),readFileSync('LICENSE'));
 console.log('Source archive: '+join(outDir,'source.zip'));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await packageSource();
