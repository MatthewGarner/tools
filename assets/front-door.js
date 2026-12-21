/* The front door's returning strip: "Pick up where you left off". It reads the same stores and
   applies the same organisation as the catalogue's Your work shelf (assets/your-work.js), but lists
   only what the visitor chose to keep: saved copies, drafts and anything pinned. Premortem and most
   Lab pages store a workspace the moment they load, and nothing marks one as edited, so an unpinned
   workspace is not offered as work to pick up. At most three, plus any favourites. With nothing stored the section stays hidden and takes no space. It deliberately
   does not import the work library, the work actions or the template editor: opening, renaming and
   removing work stay in Your work. Text only; storage values never reach innerHTML. */
import {findFigures, filterCatalog, normaliseText, searchHref, toolHref, TYPES} from './suite-catalog.js';
import {findExamples} from './decision-examples.js';
import {scope,store} from './recent-ui.js';
import {RECENT_TOOLS,recentRoute} from './recent-store.js';
import {readNativeWork} from './work-store.js';
import {decorateWork,workId} from './work-metadata.js';
import {encodeHash} from './series.js';
import {readFavourites} from './catalogue-favourites.js';

const strip=document.querySelector('[data-door-resume]');
if(strip){
  const list=strip.querySelector('[data-door-work]'),favBox=strip.querySelector('[data-door-favourites]'),favLinks=strip.querySelector('[data-door-favourite-links]');
  const titles=Object.fromEntries(filterCatalog().map(t=>[t.id,[t.method,toolHref(t,location.hostname)]]));
  const LIMIT=3;
  const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;return node;};
  const day=ms=>ms?new Date(ms).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):'';

  function readWork(){
    let copies=[],native=[];
    try{copies=store().list().map(r=>{const key=`mg:recent:v1:${scope}:${r.id}`;return {...r,key,id:workId(key),kind:'copy',toolName:RECENT_TOOLS[scope][r.tool],href:recentRoute(scope,r.tool,location.pathname)+'#'+r.hash};});}catch{}
    try{native=readNativeWork(localStorage,{scope,pathname:location.pathname}).records;}catch{}
    try{return decorateWork(localStorage,[...copies,...native]).records.filter(r=>!r.archived&&(r.kind!=='workspace'||r.pinned)).slice(0,LIMIT);}catch{return [];}
  }
  // Items that carry model state (a named save, a Fermi estimate) need the portable hash, exactly as Your work builds it.
  async function link(record){
    let href=record.href;
    if(record.state){try{href+='#'+await encodeHash(record.state);}catch{}}
    const a=el('a');a.href=href;
    a.append(el('span',(record.pinned?'★ ':'')+record.name,'door-name'),el('span',[record.toolName,{copy:'Saved copy',draft:'Current draft',workspace:'Workspace',baseline:'Baseline'}[record.kind],day(record.savedAt)].filter(Boolean).join(' · '),'door-line'));
    const item=el('li');item.append(a);return item;
  }
  function favourites(){
    try{return [...readFavourites(localStorage,Object.keys(titles))].map(id=>[id,...titles[id]]);}catch{return [];}
  }
  let revision=0;
  async function refresh(){
    const mine=++revision,items=await Promise.all(readWork().map(link)),favs=favourites();
    if(mine!==revision)return;
    list.replaceChildren(...items);list.hidden=!items.length;
    favLinks.replaceChildren();
    favs.forEach(([,title,href],i)=>{if(i)favLinks.append(', ');const a=el('a',title);a.href=href;favLinks.append(a);});
    favBox.hidden=!favs.length;
    strip.hidden=!items.length&&!favs.length;
    strip.dataset.ready='';   // the first read has finished: a hidden strip now means nothing is stored
  }
  addEventListener('storage',refresh);addEventListener('pageshow',refresh);
  refresh();
}

// Give the home search the same index as Browse all. Keep problem text in
// the page, even on submit. Only the chosen control travels to a tool.
const finder = document.querySelector('.finder');
const input = finder.querySelector('input');
input.disabled = false;
const results = document.querySelector('.matches');
const list = results.querySelector('ul');
const clear = finder.querySelector('button');
const library = document.querySelector('.catalogue-library');

function showMatches() {
  const q = input.value.trim();
  results.hidden = clear.hidden = !q;
  document.querySelector('.door').classList.toggle('searching', !!q);
  list.replaceChildren();
  if (!q) return;
  const entries = filterCatalog({q});
  const exact = tool => [tool.title,tool.method].some(label => normaliseText(label) === normaliseText(q));
  entries.sort((a,b) => Number(exact(b))-Number(exact(a)));
  function add(href, name, detail, kind) {
    const link = document.createElement('a');
    link.href = href;
    for(const [tag,text] of [['strong',name],['span',detail],['small',kind]]) {
      const part = document.createElement(tag);
      part.textContent = text;
      link.append(part);
    }
    list.appendChild(document.createElement('li')).append(link);
  }
  if (normaliseText(q).split(/\s+/).every(part => normaliseText(library.textContent+' diagrams gallery DSL Markdown').includes(part)))
    add(library.href,'Volvelle','Draw and export figures for your notes.','Library');
  const figures=findFigures(q);
  const cases=findExamples(q);
  const multi=cases.find(item=>item.href==='/decisions/');
  if(multi)add(multi.href,multi.title,multi.detail,'Decision');
  const figure=f=>add(f.href,f.title,f.detail,f.href.startsWith('/volvelle/')?'Volvelle figure':'Figure');
  for(const f of figures.filter(exact))figure(f);
  for(const tool of entries) {
    const href = searchHref(tool,q,location.hostname);
    const detail = tool.id === 'product:tree'
      ? href.includes('focus=compare') ? 'Compare uncertain outcomes by adjusting a value in the tree.' : 'Draw a decision tree by editing its source.'
      : tool.description;
    add(href,tool.method,detail,tool.figure ? 'Figure' : TYPES[tool.type]);
  }
  for(const f of figures.filter(item=>!exact(item)))figure(f);
  for(const item of cases)if(item!==multi&&!figures.some(f=>f.href===item.href))add(item.href,item.title,item.detail,'Decision');
  const n = list.children.length;
  results.querySelector('[role=status]').textContent = n ? n+' '+(n===1?'result':'results') : 'No matches. Try a shorter phrase or browse all tools.';
}
input.addEventListener('input',showMatches);
finder.addEventListener('submit',event=>{
  event.preventDefault();
  if (list.childElementCount === 1) list.querySelector('a').click();
  else list.querySelector('a')?.focus();
});
finder.addEventListener('reset',()=>{
  input.value='';
  showMatches();
  input.focus();
});
addEventListener('pageshow',showMatches);
