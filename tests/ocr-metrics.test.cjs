// Chỉ số chất lượng OCR + công cụ chấm điểm (scripts/lib/ocr-metrics.mjs, scripts/eval-ocr.mjs)
const { ROOT, ok, done } = require('./helpers.cjs');
const path = require('path'), fs = require('fs'), os = require('os');
(async () => {
    const M = await import(path.join(ROOT, 'scripts/lib/ocr-metrics.mjs'));
    const E = await import(path.join(ROOT, 'scripts/eval-ocr.mjs'));
    const near = (a, b) => Math.abs(a - b) < 1e-9;

    ok(M.editDistance(Array.from('kitten'), Array.from('sitting')) === 3 && M.editDistance([], Array.from('abc')) === 3 && M.editDistance(Array.from('abc'), []) === 3, 'khoảng cách chỉnh sửa Levenshtein: kitten/sitting = 3, chuỗi rỗng');
    ok(M.cer('Hóa đơn', 'Hóa đơn') === 0 && near(M.cer('abcd', 'abxd'), 0.25), 'CER: giống hệt = 0; 1 ký tự sai trên 4 = 25%');
    ok(M.cer('Việt', 'Việt'.normalize('NFD')) === 0, 'chuỗi NFC và NFD của cùng một chữ không bị tính là lỗi');
    ok(M.cer('a b\nc', 'a   b c') === 0, 'khác cách ngắt dòng/khoảng trắng không bị phạt');
    ok(near(M.wer('một hai ba bốn', 'một hai bar bốn'), 0.25) && M.wer('', '') === 0 && M.wer('', 'x') === 1, 'WER: 1 từ sai trên 4 = 25%; tham chiếu rỗng');
    ok(M.stripDiacritics('Đường Nguyễn Thị Minh Khai') === 'Duong Nguyen Thi Minh Khai', 'bỏ dấu tiếng Việt (kể cả đ/Đ)');
    ok(M.cerNoDiacritics('Việt Nam', 'Viet Nam') === 0 && M.cer('Việt Nam', 'Viet Nam') > 0, 'CER* bỏ qua lỗi thuần túy do mất dấu');
    ok(JSON.stringify(M.numbers('Tổng 1.250.000đ, pi 3,14; ngày 07/12/2026.')) === '["1.250.000","3,14","07","12","2026"]', 'tách số: giữ dấu chấm/phẩy giữa các chữ số, bỏ dấu câu ở cuối');
    let n = M.numberScore('thu 1.250.000 và 500 và 500', 'thu 1.25O.000 và 500');
    ok(n.total === 3 && n.missing.join() === '1.250.000,500' && near(n.recall, 1 / 3) && near(n.precision, 1 / 3) && n.extra.join() === '1.25,000', 'số: thiếu 1.250.000 (đọc sai) và một số 500 (đa tập); chữ O chen giữa còn sinh thêm 2 "số" rác (1.25, 000) làm precision giảm');
    n = M.numberScore('không có số', 'cũng không');
    ok(n.f1 === 0 || n.total === 0, 'văn bản không có số: không chia cho 0');
    ok(M.numberScore('', 'có 12 số lạ').extra.join() === '12', 'số thừa (OCR bịa ra) được liệt kê');

    const json = { pages: [{ segments: [
        { text: 'Tổng cộng', x0: 100, y0: 200, x1: 300, y1: 230 }, { text: 'Hóa đơn', x0: 100, y0: 150, x1: 300, y1: 180 },
        { text: '1.250.000', x0: 320, y0: 202, x1: 500, y1: 232 }, { text: 'Trang hai', x0: 50, y0: 50, x1: 200, y1: 80 }] },
        { segments: [{ text: 'Hết', x0: 10, y0: 10, x1: 60, y1: 40 }] }] };
    ok(M.resultToText(json) === 'Trang hai\nHóa đơn\nTổng cộng 1.250.000\n\nHết', 'JSON -> văn bản theo thứ tự đọc: sắp theo hàng, cùng hàng nối theo x, ngăn cách trang');

    const rows = E.evaluate(path.join(ROOT, 'eval/samples'));
    ok(rows.length >= 1 && rows[0].name === 'mau-hoa-don' && rows[0].cer < 0.05 && rows[0].num.missing.join() === '1.250.000', 'chấm mẫu minh họa: CER thấp, bắt đúng số bị đọc sai (1.25O.000)');
    const sum = E.summarize(rows);
    ok(sum.samples === rows.length && sum.numF1 < 1, 'tổng hợp trung bình');
    const base = JSON.parse(fs.readFileSync(path.join(ROOT, 'eval/baseline.json'), 'utf8'));
    ok(E.check(sum, base).length === 0, 'mốc mẫu hiện tại: đạt');
    ok(E.check(sum, { maxCer: 0.001 }).length === 1 && E.check(sum, { minNumF1: 0.99 }).length === 1 && E.check({ cer: 0, wer: 0.5, numF1: 1 }, { maxWer: 0.3 }).length === 1, '--check phát hiện đúng từng loại tụt chất lượng (CER, WER, F1 số)');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ev-'));
    fs.mkdirSync(path.join(tmp, 'a')); fs.writeFileSync(path.join(tmp, 'a/truth.txt'), 'xin chào 123');
    fs.mkdirSync(path.join(tmp, 'b')); fs.writeFileSync(path.join(tmp, 'b/result.txt'), 'không có truth');
    fs.mkdirSync(path.join(tmp, 'c')); fs.writeFileSync(path.join(tmp, 'c/truth.txt'), 'abc'); fs.writeFileSync(path.join(tmp, 'c/result.txt'), 'abc');
    const r2 = E.evaluate(tmp);
    ok(r2.length === 2 && r2[0].error && /result/.test(r2[0].error) && r2[1].cer === 0, 'mẫu thiếu result báo lỗi rõ; thư mục không có truth.txt bị bỏ qua; mẫu đúng hoàn toàn: CER 0');
    ok(E.summarize(r2).samples === 1, 'mẫu lỗi không làm lệch trung bình');
    fs.rmSync(tmp, { recursive: true, force: true });
    done();
})().catch(e => { console.error(e); ok(false, 'ngoại lệ: ' + (e && e.stack || e)); done(); });
