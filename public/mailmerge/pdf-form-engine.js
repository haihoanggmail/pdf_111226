// Adapted from chief engineer's PDF Form engine. Strict validation prevents silent bad records.
import { normKey, isTruthy } from './formatter.js';
export function matchOption(options, value) {
  if (options.includes(value)) return value;
  const key = normKey(value),
    hits = key ? options.filter((o) => normKey(o) === key) : [];
  if (hits.length === 1) return hits[0];
  throw Error(hits.length ? 'Có nhiều lựa chọn trùng sau khi bỏ dấu' : 'Giá trị không có trong danh sách lựa chọn');
}
export async function fillForm(form, row, mapping, getFont, { flatten = true } = {}) {
  const L = globalThis.PDFLib;
  let changed = false;
  for (const [field, col] of Object.entries(mapping)) {
    if (!col) continue;
    const f = form.getField(field),
      v = String(row[col] ?? '');
    try {
      if (f instanceof L.PDFTextField) f.setText(v);
      else if (f instanceof L.PDFCheckBox) {
        if (isTruthy(v)) f.check();
        else if (
          ['', '0', 'false', 'no', 'n', 'khong', 'chua', 'unchecked'].includes(normKey(v)) &&
          (!v.trim() || normKey(v))
        )
          f.uncheck();
        else throw Error('Giá trị checkbox không hợp lệ');
      } else if (f instanceof L.PDFDropdown || f instanceof L.PDFOptionList || f instanceof L.PDFRadioGroup) {
        if (v.trim()) f.select(matchOption(f.getOptions(), v));
        else f.clear();
      } else throw Error('Loại trường không hỗ trợ');
      changed = true;
    } catch (e) {
      throw Error('Trường ' + field + ': ' + e.message);
    }
  }
  if (changed) form.updateFieldAppearances(await getFont());
  if (flatten && form.getFields().length) form.flatten({ updateFieldAppearances: false });
}

// Non-mutating validation for preflight. Keep rules in sync with fillForm.
export function validateForm(form,row,mapping){const L=globalThis.PDFLib;
 for(const [field,col] of Object.entries(mapping)){if(!col)continue;const f=form.getField(field),v=String(row[col]??'');try{
  if(f instanceof L.PDFTextField){const max=f.getMaxLength();if(max!==undefined&&v.length>max)throw Error('Vượt số ký tự tối đa '+max);}
  else if(f instanceof L.PDFCheckBox){if(!isTruthy(v)&&!['','0','false','no','n','khong','chua','unchecked'].includes(normKey(v)))throw Error('Giá trị checkbox không hợp lệ');if(v.trim()&&!normKey(v)&&!isTruthy(v))throw Error('Giá trị checkbox không hợp lệ');}
  else if(f instanceof L.PDFDropdown||f instanceof L.PDFOptionList||f instanceof L.PDFRadioGroup){if(v.trim())matchOption(f.getOptions(),v);}
  else throw Error('Loại trường không hỗ trợ');
 }catch(e){throw Error('Trường '+field+': '+e.message);}}
}
