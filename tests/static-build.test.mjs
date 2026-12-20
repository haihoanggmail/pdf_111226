import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, mkdtempSync, cpSync, rmSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { checkSource } from '../scripts/check-source.mjs';
const root=resolve(fileURLToPath(new URL('..',import.meta.url)));process.chdir(root);
const src=JSON.parse(readFileSync('source-manifest.json','utf8'));
assert.equal(checkSource(root),src.required.length);
// Run the actual build in a disposable clean checkout, not in the user's source tree.
const tmp=mkdtempSync(join(tmpdir(),'hachihi-build-'));
try{
 for(const f of ['public','src','scripts','api','docs','apps-script','.github','tests','eval','index.html','package.json','package-lock.json','source-manifest.json','LICENSE','Code.gs','vercel.json','vite.config.js','CHANGELOG.md','README.md','SECURITY.md','CONTRIBUTING.md'])if(existsSync(f))cpSync(f,join(tmp,f),{recursive:true});
 const run=(env={})=>spawnSync(process.execPath,['scripts/build-static.mjs'],{cwd:tmp,env:{...process.env,VERCEL:'1',PDFTOOL_TRACKING:'1',VERCEL_GIT_REPO_OWNER:'test-owner',VERCEL_GIT_REPO_SLUG:'test-repo',PDFTOOL_ISSUE_REPOSITORY:'https://github.com/test-owner/test-repo',...env},encoding:'utf8',timeout:60000});
 const result=run();assert.equal(result.status,0,result.stdout+result.stderr);
 assert.match(result.stdout,/PDF.js guard: PASS/);
 const dist=join(tmp,'dist'),html=readFileSync(join(dist,'index.html'),'utf8');
 assert.match(html,/name="issue-repository" content="https:\/\/github.com\/test-owner\/test-repo"/);
 assert.match(readFileSync(join(dist,'sw.js'),'utf8'),/pdftool-vendor-v2-[a-f0-9]{16}/);
 for(const f of ['ux','word-ribbon','auth','mobile','a11y','legacy','form','redact','sign']){assert(html.includes(`./src/styles/${f}.css`));assert(existsSync(join(dist,`src/styles/${f}.css`)));}
 for(const f of ['src/main.js','src/features/sign.js','src/features/form.js','src/features/redact.js'])assert(!/^\s*import\s*['"][^'"\n]+\.css['"]/m.test(readFileSync(join(dist,f),'utf8')));
 assert.match(readFileSync(join(dist,'legacy/03-tracking.js'),'utf8'),/const DEFAULT_TRACK_URL = '\/api\/track'/);
 assert(!readFileSync(join(dist,'sw.js'),'utf8').includes("const BUILD = '__BUILD__'"));assert(readFileSync(join(dist,'sw.js'),'utf8').includes('./src/features/sign.js'));
 for(const f of ['source.zip','LICENSE','huong-dan-hachihi-pdf-tool.html','mailmerge/index.html','mailmerge/pdf.worker.js'])assert(existsSync(join(dist,f)),f);
 const disabled=run({PDFTOOL_TRACKING:'0'});assert.equal(disabled.status,0,disabled.stdout+disabled.stderr);assert.match(readFileSync(join(dist,'legacy/03-tracking.js'),'utf8'),/const DEFAULT_TRACK_URL = ''/);
 const missing=join(tmp,'src/styles/ux.css');renameSync(missing,missing+'.bak');const bad=run();assert.notEqual(bad.status,0);assert.match(bad.stderr,/src\/styles\/ux\.css/);assert(existsSync(join(dist,'index.html')));
 console.log('PASS clean dependency-free static build, 9 CSS links, module transformation, tracking ON/OFF, SW cache, source archive, and missing-file rejection');
}finally{rmSync(tmp,{recursive:true,force:true});}
