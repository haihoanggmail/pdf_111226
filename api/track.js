// POST /api/track  { action, detail, uid, sid, lang, screen }
// Chạy ở phía server nên link Google Apps Script nằm trong biến môi trường Vercel (APPS_SCRIPT_URL), không lộ ra trình duyệt.
// IP, quốc gia, thành phố, User-Agent được lấy từ header của request (Vercel tự thêm).
import { storeReady, pipeline, ACTIONS, dayKey } from './_store.js';

// Simple in-memory rate limiter per IP / UID (max 60 requests / minute)
const rateMap = new Map();
function isRateLimited(key) {
  const now = Date.now();
  const win = 60 * 1000;
  const max = 60;
  let entry = rateMap.get(key);
  if (!entry || now - entry.reset > win) {
    entry = { count: 1, reset: now };
    rateMap.set(key, entry);
    // Cleanup old entries
    if (rateMap.size > 5000) {
      for (const [k, v] of rateMap.entries()) {
        if (now - v.reset > win) rateMap.delete(k);
      }
    }
    return false;
  }
  entry.count++;
  return entry.count > max;
}

// Làm sạch chuỗi: bỏ ký tự điều khiển, cắt độ dài
const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const safeDecode = (v) => { try { return decodeURIComponent(String(v ?? '')); } catch { return String(v ?? ''); } };
const header = (req, k) => { const v = req.headers[k]; return Array.isArray(v) ? v[0] : v; };

function getClientIp(req) {
  const xff = String(header(req, 'x-forwarded-for') || '').split(',')[0].trim();
  return xff || String(header(req, 'x-real-ip') || '') || req.socket?.remoteAddress || 'unknown';
}

// open_file may contain a filename; keep it as text, never a spreadsheet formula.
function safeDetail(action, value) {
  const v = clean(value, 200);
  if (action === 'open_file') {
    // Default to metadata only; named files require explicit deployment opt-in.
    if(process.env.PDFTOOL_LOG_FILENAMES!=='1'){const ext=v.split('.').pop().toLowerCase();return /^(pdf|docx?|xlsx?|xlsm|csv|tsv|png|jpe?g|webp|bmp|gif|tiff?|heic|txt|json|zip|svg)$/.test(ext)?ext:'other';}
    // Preserve the filename, but neutralize formula injection before forwarding.
    return /^[=+\-@]/.test(v) ? "'" + v.slice(0, 199) : v;
  }
  if (action.startsWith('mailmerge_')) {
    const allowed = {type:/^(xlsx|xlsm|csv|tsv|other|word|pdf)$/,source:/^(word|pdf)$/,format:/^(docx|pdf)$/,mode:/^(merged|zip|single)$/,rows:/^\d{1,9}$/,cols:/^\d{1,9}$/,fields:/^\d{1,9}$/,pages:/^\d{1,9}$/,ok:/^\d{1,9}$/,errors:/^\d{1,9}$/,fatal:/^[01]$/};
    return v.split(';').filter(part => { const [k,val,...rest] = part.split('='); return !rest.length && Object.hasOwn(allowed,k) && allowed[k].test(val || ''); }).join(';');
  }
  if (action === 'view') return /^(organize|merge|compare|editor|about|word|excel|tools|sign|form|redact|stamp|batch|mailmerge|convert|compress|split|security)$/.test(v) ? v : '';
  return ''; // no arbitrary text from other actions
}

async function forwardToAppsScript(rec) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
  try {
    const form = new URLSearchParams(rec);
    if (process.env.APPS_SCRIPT_KEY) form.set('key', process.env.APPS_SCRIPT_KEY);
    const r = await fetch(process.env.APPS_SCRIPT_URL, { method: 'POST', body: form, redirect: 'follow', signal: ctl.signal });
    const txt = await r.text();
    let j;
    try { j = JSON.parse(txt); }
    catch { throw new Error('Apps Script trả về dữ liệu không phải JSON (kiểm tra URL và quyền truy cập)'); }
    if (!r.ok || !j.ok) throw new Error('Apps Script HTTP ' + r.status + ': ' + 'not ok');
  } finally { clearTimeout(t); }
}

async function countInRedis(action, uid) {
  const d = dayKey(), dayHash = `pdftool:actions:${d}`, dayUsers = `pdftool:users:${d}`, TTL = 60 * 60 * 24 * 400;
  const cmds = [['HINCRBY', 'pdftool:actions', action, 1], ['HINCRBY', dayHash, action, 1], ['EXPIRE', dayHash, TTL]];
  if (uid) cmds.push(['PFADD', 'pdftool:users', uid], ['PFADD', dayUsers, uid], ['EXPIRE', dayUsers, TTL]);
  await pipeline(cmds);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  const ip = getClientIp(req);
  if (isRateLimited(ip)) return res.status(429).json({ ok: false, error: 'Quá nhiều yêu cầu, vui lòng thử lại sau.' });

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  b = b || {};
  const action = String(b.action || ''), uid = clean(b.uid, 64);
  if (!ACTIONS.has(action)) return res.status(400).json({ ok: false, error: 'action không hợp lệ' });

  // Bản ghi gửi sang Google Sheet (thứ tự cột do Apps Script quyết định)
  const rec = {
    action,
    detail: safeDetail(action, b.detail),
    ip: clean(ip, 64),
    country: clean(header(req, 'x-vercel-ip-country'), 8),
    city: clean(safeDecode(header(req, 'x-vercel-ip-city')), 80),
    visitorId: uid,
    sessionId: clean(b.sid, 64),
    userAgent: clean(header(req, 'user-agent'), 300),
    lang: clean(b.lang, 20),
    screen: clean(b.screen, 20),
  };

  const jobs = [], names = [];
  if (process.env.APPS_SCRIPT_URL) { names.push('googleSheets'); jobs.push(forwardToAppsScript(rec)); }
  if (storeReady()) { names.push('redis'); jobs.push(countInRedis(action, uid)); }
  if (!jobs.length) return res.status(202).json({ ok: true, stored: false });

  const results = await Promise.allSettled(jobs);
  results.forEach((r) => { if (r.status === 'rejected') console.error('[track]', r.reason?.message || r.reason); });
  const failed = results.some((r) => r.status === 'rejected');
  const sinks = Object.fromEntries(results.map((r,i)=>[names[i],r.status==='fulfilled']));
  res.status(failed ? 502 : 200).json({ ok: !failed, stored: results.some(r=>r.status==='fulfilled'), sinks });
}
