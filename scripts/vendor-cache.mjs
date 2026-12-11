// Cache revision depends only on the bytes of bundled assets; ordinary UI updates reuse the vendor cache.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
export function vendorRevision(out){
 const hash=createHash('sha256');
 function walk(dir){for(const e of readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name,'en'))){const p=join(dir,e.name);if(e.isDirectory())walk(p);else if(e.isFile()){hash.update(relative(out,p).replaceAll('\\','/'));hash.update(readFileSync(p));}}}
 for(const n of ['vendor','lib','fonts'])if(existsSync(join(out,n)))walk(join(out,n));
 return hash.digest('hex').slice(0,16);
}
export function stampVendor(sw,out){return sw.replace("'pdftool-vendor-v2'",`'pdftool-vendor-v2-${vendorRevision(out)}'`);}
