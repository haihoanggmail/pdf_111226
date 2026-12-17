import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, cpSync, mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkPdfjs } from '../scripts/check-pdfjs.mjs';
import { issueRepository, configureSite } from '../scripts/site-config.mjs';
import { vendorRevision, stampVendor } from '../scripts/vendor-cache.mjs';
const version=checkPdfjs();assert.equal(version,'6.2.108');
const root=mkdtempSync(join(tmpdir(),'hch-stable-'));
try {
 for(const p of ['public','src','scripts','source-manifest.json','index.html'])cpSync(p,join(root,p),{recursive:true});
 const alter=(p,fn,pattern)=>{const f=join(root,p),old=readFileSync(f);try{writeFileSync(f,fn(old));assert.throws(()=>checkPdfjs(root),pattern);}finally{writeFileSync(f,old);}};
 alter('public/vendor/pdf.worker.min.js',b=>b.toString().replace('pdfjsVersion = '+version,'pdfjsVersion = 5.0.0'),/version mismatch/);
 alter('public/vendor/pdfjs/'+version+'/wasm/jbig2.wasm',b=>Buffer.from([0,97,115,109,0,0,0,0]),/invalid WASM/);
 alter('public/mailmerge/app.js',b=>b.toString().replaceAll(version,'5.0.0'),/missing versioned reference/);
 alter('source-manifest.json',b=>b.toString().replaceAll(version,'5.0.0'),/stale source manifest/);
 assert.equal(checkPdfjs(root),version);
 const a=vendorRevision(join(root,'public'));writeFileSync(join(root,'public/vendor/test.tmp'),'new bytes');const b=vendorRevision(join(root,'public'));assert.notEqual(a,b);rmSync(join(root,'public/vendor/test.tmp'));assert.equal(vendorRevision(join(root,'public')),a);assert.match(stampVendor("'pdftool-vendor-v2'",join(root,'public')),/pdftool-vendor-v2-[a-f0-9]{16}/);
 assert.equal(issueRepository({VERCEL_GIT_REPO_OWNER:'owner',VERCEL_GIT_REPO_SLUG:'repo'}),'https://github.com/owner/repo');
 assert.equal(issueRepository({GITHUB_REPOSITORY:'owner/repo'}),'https://github.com/owner/repo');
 assert.equal(issueRepository({PDFTOOL_ISSUE_REPOSITORY:'https://github.com/a/b/'}),'https://github.com/a/b');
 assert.equal(issueRepository({PDFTOOL_ISSUE_REPOSITORY:'https://example.com/a/b'}),'');
 assert.equal(issueRepository({PDFTOOL_ISSUE_REPOSITORY:'https://github.com/a/b?token=secret'}),'');
 configureSite(root,{GITHUB_REPOSITORY:'owner/repo'});assert.match(readFileSync(join(root,'index.html'),'utf8'),/name="issue-repository" content="https:\/\/github.com\/owner\/repo"/);
 const v=JSON.parse(readFileSync('vercel.json','utf8'));const h=v.headers.find(x=>x.source==='/(.*)').headers;assert(h.some(x=>x.key==='X-Content-Type-Options'&&x.value==='nosniff'));assert(!h.some(x=>/^Cross-Origin-(Opener|Embedder)/.test(x.key)));assert.equal(v.installCommand,'');
 console.log('PASS vendor guard: worker mismatch, corrupt WASM, stale Mail Merge/manifest; cache revision; safe diagnostics repository; Vercel security headers');
} finally{rmSync(root,{recursive:true,force:true});}
