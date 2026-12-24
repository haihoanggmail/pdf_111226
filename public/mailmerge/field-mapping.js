// Adapted from the chief engineer's accent-insensitive matching. Never auto-map ambiguous or partial matches.
import { normKey } from './formatter.js';
const exactKey = (s) =>
  String(s ?? '')
    .normalize('NFC')
    .trim()
    .toLocaleLowerCase('vi');
export function suggestMapping(fields, cols) {
  const mapping = Object.create(null),
    suggestions = Object.create(null);
  for (const field of fields) {
    const exact = cols.filter((c) => exactKey(c) === exactKey(field));
    if (exact.length === 1) {
      mapping[field] = exact[0];
      continue;
    }
    const key = normKey(field);
    if (!key) continue;
    const hits = cols.filter((c) => normKey(c) === key);
    if (hits.length === 1) {
      mapping[field] = hits[0];
      continue;
    }
    const near = hits.length
      ? hits
      : cols.filter((c) => {
          const k = normKey(c);
          return key.length >= 3 && k.length >= 3 && (k.includes(key) || key.includes(k));
        });
    if (near.length) suggestions[field] = near;
  }
  return { mapping, suggestions };
}
