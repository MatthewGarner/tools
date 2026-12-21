import {figureNames} from '../assets/figure-views.js';
import {links,revision} from './document.js';
import {esc,number} from './text.js';

// Compare what was actually read, including external lenses and prose.
// A revision marker flags drift. It is never permission to edit a model.
const mark=data=>revision({source:JSON.stringify(data)});
export function readingPlan(doc){
 const edges=links(doc.figures);
 const sections=doc.figures.map((f,i)=>{
  const {tool,source,heading='',body='',caption='',view,level,target,from,id}=f;
  const label=heading.trim()||source.match(/^title\s*:\s*(.+)$/im)?.[1]?.split(' //')[0]||'Figure '+number(i);
  return {id,tool,label,stamp:mark([tool,source,heading,body,caption,view,level,target,from])};
 });
 const {title='',subtitle='',lead='',closing=''}=doc;
 const edition=mark([title,subtitle,lead,sections.map(s=>[s.id,s.stamp]),closing]);
 return {title,edition,sections,edges};
}

export function contentsList(plan,feedback){
 const {sections,edges}=plan;
 const notes=feedback?'<button type="button" data-notes hidden>Leave feedback</button>':'';
 const list=`<ol>${sections.map(({label,tool},i)=>{
  const incoming=edges.filter(e=>e.to===i);
  const state=incoming.some(e=>e.status==='missing')?'Missing source':incoming.some(e=>e.status==='review')?'Source changed':'';
  const joined=incoming.some(e=>e.from===i-1);
  return `<li${joined?' class="joined"':''}><a href="#section${i}" data-jump="${i}">
   <span class="brief-num">${number(i)}</span><span>${esc(label)}${state?'<em>'+state+'</em>':''}</span>
   <span class="brief-tool">${esc(figureNames[tool]??tool)}</span><span aria-hidden="true">↘</span></a></li>`;
 }).join('')}</ol>`;
 // Long indexes must not bury the opening argument. Never hide a
 // missing or stale connection behind a closed disclosure.
 const fold=sections.length>4&&edges.every(e=>e.status==='reviewed');
 return `<nav class="brief-index" id="contents" tabindex="-1" aria-label="In this document">
 ${fold?`<div class="brief-line">${notes}</div><details><summary><span>Contents <span>${sections.length} sections</span></span></summary>${list}</details>`:
  `<div class="brief-line"><strong>In this document</strong>${notes}</div>${list}`}</nav>`;
}

export function sectionNav(plan,i,feedback){
 const refs=plan.edges.flatMap(e=>{
  if(e.from!==i&&e.to!==i)return [];
  const upstream=e.to===i,k=upstream?e.from:e.to;
  if(k==null)return ['<span>Missing source · '+esc(e.id)+'</span>'];
  const label=(upstream?'Builds on ':'Informs ')+number(k);
  const status=e.status==='review'?' · review pending':'';
  return [`<a href="#section${k}" data-jump="${k}" aria-label="${label} · ${esc(plan.sections[k].label)}${status}">${label}${status}</a>`];
 });
 return `<div class="brief-links${plan.edges.some(e=>e.to===i)?' related':''}"><a href="#contents" data-jump="contents">↑ Contents</a>
 ${refs.join('')}${feedback?'<button type="button" data-notes="'+i+'" hidden>+ Note</button>':''}</div>`;
}
