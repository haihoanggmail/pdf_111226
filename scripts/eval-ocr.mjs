// Chấm điểm chất lượng OCR trên bộ mẫu có đáp án.
//   node scripts/eval-ocr.mjs [thư-mục-mẫu=eval/samples] [--check] [--json]
// Mỗi mẫu là một thư mục: truth.txt (văn bản đúng, gõ tay) + result.json (xuất bằng nút "Xuất JSON" ở màn hình rà soát,
// CHƯA sửa gì) hoặc result.txt. Xem eval/README.md.  --check: so với eval/baseline.json, trả mã 1 nếu chất lượng tụt.
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { score, resultToText } from './lib/ocr-metrics.mjs';

export function evaluate(dir) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const d = join(dir, name);
    if (!statSync(d).isDirectory() || !existsSync(join(d, 'truth.txt'))) continue;
    const truth = readFileSync(join(d, 'truth.txt'), 'utf8');
    let hyp = null;
    if (existsSync(join(d, 'result.json'))) hyp = resultToText(JSON.parse(readFileSync(join(d, 'result.json'), 'utf8')));
    else if (existsSync(join(d, 'result.txt'))) hyp = readFileSync(join(d, 'result.txt'), 'utf8');
    if (hyp == null) { out.push({ name, error: 'thiếu result.json / result.txt' }); continue; }
    out.push({ name, ...score(truth, hyp) });
  }
  return out;
}
export function summarize(rows) {
  const ok = rows.filter(r => !r.error);
  const avg = f => ok.length ? ok.reduce((n, r) => n + f(r), 0) / ok.length : 0;
  return { samples: ok.length, cer: avg(r => r.cer), cerNoDia: avg(r => r.cerNoDia), wer: avg(r => r.wer), numF1: avg(r => r.num.f1) };
}
// baseline: { maxCer, maxWer, minNumF1 } — chỉ cần một trong các khóa
export function check(sum, baseline) {
  const e = [];
  if (baseline.maxCer != null && sum.cer > baseline.maxCer) e.push('CER ' + pct(sum.cer) + ' > ' + pct(baseline.maxCer));
  if (baseline.maxWer != null && sum.wer > baseline.maxWer) e.push('WER ' + pct(sum.wer) + ' > ' + pct(baseline.maxWer));
  if (baseline.minNumF1 != null && sum.numF1 < baseline.minNumF1) e.push('F1 số ' + pct(sum.numF1) + ' < ' + pct(baseline.minNumF1));
  return e;
}
const pct = x => (x * 100).toFixed(1) + '%';

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), dir = args.find(a => !a.startsWith('--')) || 'eval/samples';
  if (!existsSync(dir)) { console.error('Không thấy thư mục mẫu: ' + dir); process.exit(2); }
  const rows = evaluate(dir), sum = summarize(rows);
  if (args.includes('--json')) console.log(JSON.stringify({ rows, sum }, null, 2));
  else {
    console.log('Mẫu'.padEnd(28) + 'CER'.padStart(8) + 'CER*'.padStart(8) + 'WER'.padStart(8) + 'F1 số'.padStart(8) + '  số thiếu');
    rows.forEach(r => console.log(r.error ? r.name.padEnd(28) + '  ' + r.error : r.name.padEnd(28) + pct(r.cer).padStart(8) + pct(r.cerNoDia).padStart(8) + pct(r.wer).padStart(8) + pct(r.num.f1).padStart(8) + '  ' + (r.num.missing.slice(0, 5).join(' ') || '-')));
    console.log('-'.repeat(70) + '\nTrung bình (' + sum.samples + ' mẫu)'.padEnd(18) + pct(sum.cer).padStart(8) + pct(sum.cerNoDia).padStart(8) + pct(sum.wer).padStart(8) + pct(sum.numF1).padStart(8) + '\n(CER* = bỏ qua dấu tiếng Việt)');
  }
  if (args.includes('--check')) {
    const bf = join(dir, '..', 'baseline.json');
    if (!existsSync(bf)) { console.error('Thiếu ' + bf); process.exit(2); }
    const errs = check(sum, JSON.parse(readFileSync(bf, 'utf8')));
    if (errs.length) { console.error('CHẤT LƯỢNG TỤT SO VỚI MỐC: ' + errs.join('; ')); process.exit(1); }
    console.log('Đạt mốc chất lượng.');
  }
}
