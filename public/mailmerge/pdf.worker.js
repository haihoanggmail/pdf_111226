/* Dedicated worker: local data only, no fetch of user files. */
self.window = self;
importScripts('../vendor/pdf-lib.min.js', '../vendor/fontkit.umd.min.js', '../legacy/fonts-data.js');
const engine = import('./engine.js');
let template;
self.onmessage = async ({ data: m }) => {
  try {
    const E = await engine;
    if (m.type === 'init') {
      template = m.bytes;
      self.postMessage({ id: m.id, ok: true });
      return;
    }
    if (m.type !== 'merge' || !template) throw Error('Worker chưa có mẫu PDF');
    const bytes = await E.mergePDF(template, m.row, m.positions, m.mapping, m.options);
    self.postMessage({ id: m.id, ok: true, bytes }, [bytes.buffer]);
  } catch (e) {
    self.postMessage({ id: m.id, ok: false, error: e?.message || String(e) });
  }
};
