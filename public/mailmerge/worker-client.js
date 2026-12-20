// Worker initialization failure falls back to the same local engine; per-record errors are not silently retried.
export async function createPDFWorker(bytes) {
  if (typeof Worker !== 'function') return null;
  let w;
  try {
    w = new Worker(new URL('./pdf.worker.js', import.meta.url));
  } catch {
    return null;
  }
  let seq = 0,
    dead = false;
  const pending = new Map();
  const close = (err = Error('Worker đã đóng')) => {
    dead = true;
    w.terminate();
    for (const p of pending.values()) {
      clearTimeout(p.timer);
      p.reject(err);
    }
    pending.clear();
  };
  w.onmessage = ({ data: m }) => {
    const p = pending.get(m.id);
    if (!p) return;
    pending.delete(m.id);
    clearTimeout(p.timer);
    m.ok ? p.resolve(m.bytes) : p.reject(Error(m.error));
  };
  w.onerror = () => close(Error('Không chạy được worker PDF'));
  w.onmessageerror = () => close(Error('Dữ liệu worker không hợp lệ'));
  function call(m, timeout) {
    return new Promise((resolve, reject) => {
      if (dead) return reject(Error('Worker PDF đã dừng'));
      const id = ++seq;
      const timer = setTimeout(() => close(Error('Xử lý PDF quá thời gian')), timeout);
      pending.set(id, { resolve, reject, timer });
      try {
        w.postMessage({ ...m, id });
      } catch (e) {
        close(e);
      }
    });
  }
  try {
    await call({ type: 'init', bytes }, 15000);
  } catch {
    close();
    return null;
  }
  return {
    merge: (row, positions, mapping, options) => call({ type: 'merge', row, positions, mapping, options }, 120000),
    close,
  };
}
