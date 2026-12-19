export const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export const list=(items,fn)=>items.map(fn).join('');
export const button=(text,key,i='',on=null,cls='')=>`<button type="button" data-act="${key}" data-i="${i}" class="${cls}" ${on===null?'':`aria-pressed="${on}"`}>${esc(text)}</button>`;
export const small=(text,key,i='')=>button(text,key,i,null,'text');
export const fact=(key,value,missing='')=>value||missing?`<div class="fact"><small>${esc(key)}</small>${esc(value||missing)}</div>`:'';
export const title=(t)=>esc(t||'Untitled');
export function warnings(entries){
  return entries.length?`<details class="warning"><summary>${entries.length} source ${entries.length===1?'warning':'warnings'}</summary>
    ${list(entries,w=>`<p>${esc(w.message||w)}</p>`)}${small('Edit source','source')}</details>`:'';
}

export function field(label,name,value='',opts){
  value=value??'';
  const values=opts&&[...new Set([...(value?[value]:[]),...opts])];
  const control=values?`<select name="${name}">${values.map(v=>`<option value="${esc(v)}" ${value===v?'selected':''}>${esc(v||'Choose…')}</option>`).join('')}</select>`:
    `<input name="${name}" maxlength="1000" value="${esc(value)}">`;
  return `<label>${esc(label)}${control}</label>`;
}
