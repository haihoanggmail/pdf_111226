import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, basename, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
// Check exact spelling even on Windows. Manifest lists the original runtime files, not hashes, so later edits remain possible.
export function checkSource(root=ROOT){
 const manifest=JSON.parse(readFileSync(resolve(root,'source-manifest.json'),'utf8'));
 const missing=[];
 for(const file of manifest.required){
  try{let p=root;for(const part of file.split('/')){if(!readdirSync(p).includes(part))throw Error('missing or case mismatch');p=resolve(p,part);}if(!statSync(p).isFile()||!statSync(p).size)throw Error('missing/empty');}
  catch{missing.push(file);}
 }
 if(missing.length)throw Error(`Thiếu ${missing.length} file (hoặc sai chữ hoa/thường) — hãy upload đúng cấu trúc source:\n- ${missing.join('\n- ')}`);
 return manifest.required.length;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{console.log(`Source preflight: PASS (${checkSource()} file bắt buộc).`);}catch(e){console.error(e.message);process.exitCode=1;}
}
