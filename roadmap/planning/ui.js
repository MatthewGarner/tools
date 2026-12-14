const lines={
  grid:'M3 5h11v3H3zM9 11h12v3H9zM5 17h11v3H5z',
  spot:'M3 4h18v16H3z M14 4v16 M14 11h7',
  tune:'M3 7h4m4 0h10M3 17h10m4 0h4 M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  board:'M3 4h18v16H3z M3 9h18 M9 9v11 M15 9v11',
  list:'M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5',
  history:'M3 12a9 9 0 1 0 2-6L3 8 M3 3v5h5 M12 7v5l4 2',
  branch:'M6 3v11a5 5 0 0 0 5 5h9m-4-4 4 4-4 4M6 11l5-5h9m-4-4 4 4-4 4',
  arrow:'M4 12h16m-6-6 6 6-6 6', back:'M20 12H4m6 6-6-6 6-6', right:'m9 6 6 6-6 6', down:'m6 9 6 6 6-6',
  present:'M4 4h16v13H4zM12 17v4M8 21h8M10 8l5 2.5L10 13z',
  play:'M7 4l12 8-12 8z', plus:'M5 12h14M12 5v14',undo:'M4 9h10a6 6 0 0 1 0 12H9 M9 4 4 9l5 5',
  redo:'M20 9H10a6 6 0 0 0 0 12h5 M15 4l5 5-5 5',close:'M5 5l14 14M19 5 5 19',
  share:'M9 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0M21 19a3 3 0 1 1-6 0 3 3 0 0 1 6 0M9 11l6-5M9 13l6 5',
  theme:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 3v18a9 9 0 0 0 0-18Z',
  pin:'M8 3h8v3l-1 1v4l4 4v1H5v-1l4-4V7L8 6zM12 16v6',lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3',
  alert:'M12 3 2 21h20zM12 9v5m0 3v.3',check:'m4 12 5 5L20 6',code:'m7 7-5 5 5 5m10 0 5-5-5-5M14 4 10 20',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2', x:'M7 7l10 10M7 17 17 7',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',flag:'M5 22V4c6-5 9 4 15 0v11c-6 4-9-5-15 0',
  edit:'M5 15 17 3l4 4L9 19l-6 2zM14 6l4 4',
  users:'M15 21v-2a6 6 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M16 4a4 4 0 0 1 0 7m1 3q5 1 5 7',
  reset:'M4 12a8 8 0 1 0 2-5L4 9M4 3v6h6',copy:'M8 8h12v13H8z M4 16V3h11', menu:'M5 12h.1M12 12h.1M19 12h.1',
  book:'M12 7C9 5 6 4 2 5v14c4-1 7 0 10 2 3-2 6-3 10-2V5c-4-1-7 0-10 2v14'
};
export const icon=(name,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name==='menu'?3.6:1.75}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${lines[name]}"/></svg>`;
export const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
export const btn=(a,text,c='',attrs='')=>`<button type="button" class="${c}" data-do="${esc(a)}" ${attrs}>${text}</button>`;
export const ib=(a,i,title,c='',attrs='')=>btn(a,icon(i),'icon '+c,`title="${esc(title)}" aria-label="${esc(title)}" ${attrs}`);
export const option=(value,label,current,disabled=false)=>`<option value="${esc(value)}" ${String(value)===String(current)?'selected':''} ${disabled?'disabled':''}>${esc(label)}</option>`;
export const select=(id,label,options,c='')=>`<label class="field ${c}"><span>${esc(label)}</span><select name="${id}" id="${id}">${options}</select></label>`;
export const plural=(n,noun)=>n+' '+noun+(n===1?'':'s');
export const avatar=name=>`<span class="avatar">${esc(name.trim().split(/\s+/).map(w=>w[0]).join('').slice(0,2))}</span>`;
export const smallTitle=(label)=>`<h3 class="eyebrow">${esc(label)}</h3>`;
