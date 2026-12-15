const paths={
 down:'m6 9 6 6 6-6',right:'m9 6 6 6-6 6',left:'m15 6-6 6 6 6',
 undo:'M9 5 4 10l5 5M4 10h10a5 5 0 0 1 0 10h-4',redo:'m15 5 5 5-5 5m5-5H10a5 5 0 0 0 0 10h4',
 share:'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m3 4a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',play:'M6 4v16l14-8z',
 tune:'M3 7h4m4 0h10M3 17h11m4 0h3M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 branch:'M5 20V4m0 9 6-6h8m-4-4 4 4-4 4M5 10l7 7h7m-4-4 4 4-4 4',
 wave:'M2 18h3c3 0 4-13 7-13s4 13 7 13h3',field:'M3 6h10M8 12h12M5 18h9M3 4v4m5 2v4m-3 2v4',
 list:'M8 6h13M8 12h13M8 18h13M3 6h1m-1 6h1m-1 6h1',flag:'M5 21V5c5-5 9 4 15-1v10c-6 5-10-4-15 1',
 history:'M3 11a9 9 0 1 1 2 7M3 4v7h6m3-4v5l3 2',moon:'M21 13a9 9 0 0 1-10-10 9 9 0 1 0 10 10z',
 sun:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
 code:'m7 6-6 6 6 6m10-12 6 6-6 6M14 4l-4 16',calendar:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4',
 plus:'M12 4v16M4 12h16',minus:'M4 12h16',close:'m5 5 14 14M5 19 19 5',arrow:'M3 12h17m-6-6 6 6-6 6',
 check:'m4 12 5 5L20 6',save:'M5 3h14v18l-7-5-7 5z',info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.2',
 edit:'M4 16 17 3l4 4L8 20l-5 1zm10-10 4 4',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2',
 route:'M4 17V7m0 5h12a4 4 0 0 0 0-8h-1m-3 17h5a4 4 0 0 0 0-8m-5 5-3 3 3 3',
 search:'M16 10a6 6 0 1 1-12 0 6 6 0 1 1 12 0m-2 5 6 6',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3',layers:'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5'
};
export const icon=(name,size=18)=>`<svg xmlns="http://www.w3.org/2000/svg" class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
export const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
export const button=(action,html,cls='',attrs='')=>`<button type="button" data-action="${esc(action)}" class="${cls}" ${attrs}>${html}</button>`;
export const ib=(cmd,name,title,attrs='')=>button(cmd,icon(name),'square',`aria-label="${esc(title)}" title="${esc(title)}" ${attrs}`);
export const option=(value,label,selected)=>`<option value="${esc(value)}" ${String(selected)===String(value)?'selected':''}>${esc(label)}</option>`;
export const field=(name,label,value,attrs='')=>`<label>${esc(label)}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
export const form=(name,label,body,submit='')=>`<form data-form="${name}"><div class="split modalTitle"><h2 id="fcHeading">${esc(label)}</h2>${ib('close','close','Close')}</div>${body}<div role="alert" class="fcError"></div>${submit?`<div class="bottom">${button('close','Cancel')}<button class="solid">${submit}</button></div>`:''}</form>`;
export function row(cmd,title,detail='',iconName='right'){
  return button(cmd,`<span>${esc(title)}${detail?`<small>${esc(detail)}</small>`:''}</span>${icon(iconName)}`,'row');
}
