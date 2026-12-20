// No npm dependencies: use shipped browser assets and native ES modules.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { checkPdfjs } from './check-pdfjs.mjs';
import { stampVendor } from './vendor-cache.mjs';
import { configureSite } from './site-config.mjs';
import { check, checkProduct } from './check-release.mjs';
import { checkSource } from './check-source.mjs';
import { configureTracking } from './tracking-build.mjs';
//import { packageSource } from './package-source.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
process.chdir(root);
const tmp=resolve(root,'.dist-build-tmp');
const walk=(dir)=>readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(resolve(dir,e.name)):[resolve(dir,e.name)]).sort();
const posix=p=>p.split(sep).join('/');
const read=f=>readFileSync(f,'utf8');
try{
 console.log(`Source preflight: PASS (${checkSource(root)} file bắt buộc).`);
 console.log('PDF.js guard: PASS '+checkPdfjs(root));
 const releaseErrors=[...check({root}),...checkProduct({root})];if(releaseErrors.length)throw Error(releaseErrors.join('\n'));
 rmSync(tmp,{recursive:true,force:true});mkdirSync(tmp,{recursive:true});
 cpSync('public',tmp,{recursive:true}); cpSync('src',resolve(tmp,'src'),{recursive:true});
 // Traverse static imports in source order. Move only side-effect CSS imports into HTML;
 // browser cannot execute a raw CSS import as JavaScript. Source files remain unchanged for Vite.
 const visited=new Set(), styles=new Set();
 const cssImport=/^\s*import\s*(['"])([^'"\n]+\.css)\1\s*;?[^\S\n]*$/gm;
 const imports=/^\s*import\s+(?:(?:[^'"\n]+?)\s+from\s+)?(['"])([^'"\n]+)\1\s*;?/gm;
 function visit(file){
  if(visited.has(file))return;visited.add(file);
  const src=read(file);
  for(const m of src.matchAll(imports)){
   const spec=m[2];if(!spec.startsWith('.'))throw Error('Static build không hỗ trợ bare import: '+spec+' trong '+file);
   const dep=resolve(dirname(file),spec);if(!dep.startsWith(tmp+sep)||!existsSync(dep))throw Error('Thiếu import '+spec+' trong '+file);
   if(dep.endsWith('.css'))styles.add(posix(relative(tmp,dep)));else visit(dep);
  }
  writeFileSync(file,src.replace(cssImport,''));
 }
 visit(resolve(tmp,'src/main.js'));
 let html=read('index.html');if(!html.includes('</head>'))throw Error('Thiếu </head>');
 html=html.replace('</head>',[...styles].map(p=>`    <link rel="stylesheet" href="./${p}">`).join('\n')+'\n</head>');
 writeFileSync(resolve(tmp,'index.html'),html);
 // An empty manifest explicitly indicates CDN fallback, rather than a 404 on every visit.
 if(!existsSync(resolve(tmp,'offline-manifest.json')))writeFileSync(resolve(tmp,'offline-manifest.json'),'{}\n');
 configureTracking(tmp); configureSite(tmp);
 const hash=createHash('sha256');for(const f of walk(tmp)){hash.update(posix(relative(tmp,f)));hash.update(readFileSync(f));}
 const stamp=hash.digest('hex').slice(0,16);
 const sw=resolve(tmp,'sw.js');
 const staticFiles=walk(resolve(tmp,'src')).map(f=>'./'+posix(relative(tmp,f)));
 writeFileSync(sw,stampVendor(read(sw),tmp).replaceAll('__BUILD__',stamp).replace('/* STATIC_BUILD_FILES */',staticFiles.map(s=>JSON.stringify(s)+',').join('\n  ')));
 // Source archive and license must be available before the new dist is published.
// await packageSource(tmp);
 rmSync('dist',{recursive:true,force:true});renameSync(tmp,'dist');
 console.log(`Static build PASS: ${walk('dist').length} files, ${styles.size} CSS imports, build ${stamp}.`);
}catch(e){rmSync(tmp,{recursive:true,force:true});console.error(e.stack||e);process.exitCode=1;}
