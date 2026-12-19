import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {trackingEnabled,configureTracking} from '../scripts/tracking-build.mjs';
const source=fs.readFileSync(new URL('../public/legacy/03-tracking.js',import.meta.url),'utf8');
const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
const localStorage=storage(),sessionStorage=storage(),requests=[];let n=0;
function browser(on=true,extra={}){const w={PDFTOOL_TRACK_URL:on?'/api/track':'',localStorage,sessionStorage,navigator:{language:'vi-VN'},screen:{width:1920,height:1080},crypto:{randomUUID:()=>`id-${++n}`},fetch:(url,opts)=>{requests.push({url,body:JSON.parse(opts.body)});return Promise.resolve({ok:true});},...extra};vm.runInNewContext(source,{window:w});return w;}
let w=browser(false);w.PDFToolTracking.visitOnce();assert.equal(requests.length,0);
w=browser();w.PDFToolTracking.visitOnce();w.PDFToolTracking.logAction('view','editor');const w2=browser();w2.PDFToolTracking.visitOnce();w2.PDFToolTracking.logAction('view','mailmerge');assert.equal(requests.length,3);assert.equal(requests[0].body.uid,requests[2].body.uid);assert.equal(requests[0].body.sid,requests[2].body.sid);assert.equal(w2.PDFToolTracking.fileKind('Khach hang rieng tu.XLSX'),'xlsx');
localStorage.setItem('pdftool-no-log','1');w2.PDFToolTracking.logAction('view','mailmerge');assert.equal(requests.length,3);localStorage.setItem('pdftool-no-log','0');browser(true,{navigator:{doNotTrack:'1'}}).PDFToolTracking.logAction('view','x');browser(true,{navigator:{globalPrivacyControl:true}}).PDFToolTracking.logAction('view','x');assert.equal(requests.length,3);
const broken={getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}};w=browser(true,{localStorage:broken,sessionStorage:broken});w.PDFToolTracking.logAction('view','x');w.PDFToolTracking.logAction('view','y');assert.equal(requests.at(-1).body.uid,requests.at(-2).body.uid);assert.equal(requests.at(-1).body.sid,requests.at(-2).body.sid);
// Queue only when known offline, then flush on the browser online event.
let onlineHandler;const before=requests.length;const offline=browser(true,{navigator:{language:'vi-VN',onLine:false},addEventListener:(event,fn)=>{if(event==='online')onlineHandler=fn;}});offline.PDFToolTracking.logAction('view','mailmerge');assert.equal(requests.length,before);offline.navigator.onLine=true;onlineHandler();assert.equal(requests.length,before+1);assert.equal(requests.at(-1).body.detail,'mailmerge');
assert.equal(trackingEnabled({}),false);assert.equal(trackingEnabled({VERCEL:'1'}),true);assert.equal(trackingEnabled({APPS_SCRIPT_URL:'https://example.com'}),true);assert.equal(trackingEnabled({VERCEL:'1',PDFTOOL_TRACKING:'0'}),false);
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'track-test-'));try{fs.mkdirSync(path.join(tmp,'legacy'));const f=path.join(tmp,'legacy','03-tracking.js');fs.writeFileSync(f,source);configureTracking(tmp,{VERCEL:'1'});assert.match(fs.readFileSync(f,'utf8'),/const DEFAULT_TRACK_URL = '\/api\/track'/);configureTracking(tmp,{PDFTOOL_TRACKING:'0'});assert.match(fs.readFileSync(f,'utf8'),/const DEFAULT_TRACK_URL = ''/);}finally{fs.rmSync(tmp,{recursive:true,force:true});}
w=browser();w.PDFToolTracking.logAction('open_file','Private Name.pdf');assert.equal(requests.at(-1).body.detail,'pdf');
console.log('PASS browser tracking, shared session, opt-out, DNT/GPC, blocked storage, Vercel/offline configuration');
// API integration with mock GAS, never contacts the real spreadsheet.
for(const k of ['KV_REST_API_URL','KV_REST_API_TOKEN','UPSTASH_REDIS_REST_URL','UPSTASH_REDIS_REST_TOKEN','APPS_SCRIPT_URL','APPS_SCRIPT_KEY'])delete process.env[k];
const {default:handler}=await import('../api/track.js');
const {ACTIONS}=await import('../api/_store.js');const events=['mailmerge_load_data','mailmerge_load_template','mailmerge_sample','mailmerge_export_start','mailmerge_export_finish','mailmerge_export_cancel','mailmerge_export_error'];
const gs=fs.readFileSync(new URL('../apps-script/Code.gs',import.meta.url),'utf8');for(const a of events){assert(ACTIONS.has(a));assert(gs.includes(`'${a}'`));}
async function post(body){const req={method:'POST',headers:{'x-forwarded-for':'127.0.0.1','x-vercel-ip-country':'VN','x-vercel-ip-city':'Ho%20Chi%20Minh','user-agent':'test'},body};let result={};const res={status(n){result.status=n;return this;},json(x){result.body=x;return this;}};await handler(req,res);return result;}
assert.equal((await post({action:'view'})).status,202);process.env.APPS_SCRIPT_URL='https://example.invalid/exec';process.env.APPS_SCRIPT_KEY='test-secret';let forwarded;
globalThis.fetch=async(url,opts)=>{assert.equal(url,process.env.APPS_SCRIPT_URL);forwarded=Object.fromEntries(opts.body);return {ok:true,status:200,text:async()=>'{"ok":true}'};};
let r=await post({action:'mailmerge_export_finish',detail:'source=pdf;format=pdf;mode=merged;rows=150;ok=149;errors=1;fatal=0;name=Secret;rows=Private',uid:'uid',sid:'sid'});assert.equal(r.status,200);assert.equal(r.body.sinks.googleSheets,true);assert.equal(forwarded.key,'test-secret');assert.equal(forwarded.visitorId,'uid');assert.equal(forwarded.city,'Ho Chi Minh');assert.equal(forwarded.detail,'source=pdf;format=pdf;mode=merged;rows=150;ok=149;errors=1;fatal=0');
await post({action:'view',detail:'private customer name'});assert.equal(forwarded.detail,'');await post({action:'edit_pdf',detail:'private data'});assert.equal(forwarded.detail,'');await post({action:'view',detail:'mailmerge'});assert.equal(forwarded.detail,'mailmerge');
delete process.env.PDFTOOL_LOG_FILENAMES;await post({action:'open_file',detail:'Biên bản bàn giao – Nguyễn Văn An.pdf'});assert.equal(forwarded.detail,'pdf');process.env.PDFTOOL_LOG_FILENAMES='1';await post({action:'open_file',detail:'Biên bản bàn giao – Nguyễn Văn An.pdf'});assert.equal(forwarded.detail,'Biên bản bàn giao – Nguyễn Văn An.pdf');
await post({action:'open_file',detail:'=1+2.pdf'});assert.equal(forwarded.detail,"'=1+2.pdf");
await post({action:'open_file',detail:'x'.repeat(240)+'.pdf'});assert.equal(forwarded.detail.length,200);
await post({action:'mailmerge_load_template',detail:'type=pdf;name=private.pdf;pages=1'});assert.equal(forwarded.detail,'type=pdf;pages=1');assert.equal((await post({action:'invalid'})).status,400);
globalThis.fetch=async()=>({ok:true,status:200,text:async()=>'{"ok":false,"error":"unauthorized"}'});r=await post({action:'view'});assert.equal(r.status,502);assert.equal(r.body.sinks.googleSheets,false);assert.equal(r.body.stored,false);
console.log('PASS API → mock Apps Script, action list, secret, privacy filter, missing configuration and failure reporting');
