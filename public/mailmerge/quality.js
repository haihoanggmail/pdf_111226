// Pure checks shared by preview/export. No telemetry or storage.
export function checkPlan({type, fields, cols, mapping, positions, pages, rows, filename, nameForRow}) {
  const errors=[], warnings=[], known=new Set(cols), names=new Set();
  const required=new Set();
  for(const f of fields){const c=mapping[f];if(c&&known.has(c))required.add(c);else (type==='word'?errors:warnings).push(`Chưa ghép trường: ${f}`);}
  for(const p of positions){const page=pages[p.page];if(!known.has(p.col))errors.push(`Không có cột: ${p.col}`);else required.add(p.col);
    if(!page||page.rotation%360||![p.x,p.y,p.width,p.size].every(Number.isFinite)||p.x<0||p.y<0||p.width<=0||p.size<5||p.size>100||p.x>=page.crop.width||p.y+p.size*1.2>page.crop.height)errors.push(`Vị trí không hợp lệ: ${p.col}`);
  }
  if(!rows.length)errors.push('Chưa chọn dòng dữ liệu.');
  if(!required.size)errors.push('Chưa chèn hoặc ghép trường dữ liệu.');
  for(const match of String(filename).matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)){const c=match[1].trim();if(c!=='STT'&&!known.has(c))errors.push(`Tên file dùng cột không tồn tại: ${c}`);}
  let blank=0,duplicates=0; const examples=[];
  for(const r of rows){const missing=[...required].filter(c=>!String(r.values[c]??'').trim());if(missing.length){blank++;if(examples.length<5)examples.push(`Dòng Excel ${r.id}: trống ${missing.join(', ')}`);}
    const name=nameForRow(r).toLocaleLowerCase('vi');if(names.has(name))duplicates++;names.add(name);}
  if(blank)warnings.push(`${blank} dòng có trường trống (có thể hợp lệ).`,...examples);
  if(duplicates)warnings.push(`${duplicates} tên file trùng; khi xuất sẽ tự thêm số thứ tự.`);
  return {errors,warnings,blank,duplicates,total:rows.length};
}
export function batchLimits(value, defaultCount=100){const n=Number(value);return Number.isInteger(n)&&n>=1&&n<=1000?n:defaultCount;}
// Use a map to avoid quadratic collision checks; preserve unique names including existing suffixes.
export function uniqueFilename(base, extension, used, counters){let name=base+'.'+extension,key=base.toLocaleLowerCase('vi'),i=counters.get(key)||2;while(used.has(name.toLocaleLowerCase('vi')))name=base+'_'+i+++'.'+extension;counters.set(key,i);used.add(name.toLocaleLowerCase('vi'));return name;}

// Count success only when the corresponding downloadable file has been published.
export function createBatchLedger(rows) {
  const remaining=new Set(rows.map(r=>r.id)), failed=new Map();
  let published=0;
  return {
    publish(ids){for(const id of ids){if(remaining.delete(id)){failed.delete(id);published++;}}},
    fail(id,message){if(remaining.has(id))failed.set(id,String(message));},
    finish(reason){if(reason)for(const id of remaining)if(!failed.has(id))failed.set(id,String(reason));return [...failed].map(([id,message])=>({id,message}));},
    get published(){return published;},get failed(){return failed.size;},get remaining(){return remaining.size;}
  };
}
// Move PDF fields only on their common page. Respect the existing crop bounds.
export function alignPositions(positions, crop, axis){
  if(positions.length<2||!positions.every(p=>p.page===positions[0].page))return false;
  if(!['x','y'].includes(axis))return false;
  const value=Math.min(...positions.map(p=>p[axis]));
  if(!Number.isFinite(value)||value<0)return false;
  if(positions.some(p=>axis==='x'?value>=crop.width:value+p.size*1.2>crop.height))return false;
  for(const p of positions)p[axis]=value;
  return true;
}
export function duplicatePositions(positions,crop){
  return positions.map(p=>({...p,x:Math.min(Math.max(0,crop.width-1),p.x+8),y:Math.min(Math.max(0,crop.height-p.size*1.2),p.y+8)}));
}
