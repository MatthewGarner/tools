import {icon as ic,symbol,illustration} from './art.js';
import {catalog} from './catalog.js';
import {additions,allFigures,figureMatches,lessonURL} from './gallery-index.js';

const $=q=>document.querySelector(q), all=q=>[...document.querySelectorAll(q)];
const mast=$('#mast'),page=$('#page'),modal=$('#modal');
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const num=n=>String(n+1).padStart(2,'0');
const b=(label,code,cls='',attr='')=>`<button type="button" data-do="${code}" class="${cls}" ${attr}>${label}</button>`;
const toolBtn=(name,code,label,cls='')=>b(ic(name,18),code,'square '+cls,`aria-label="${label}" title="${label}"`);
const small=t=>`<small>${t}</small>`;
const row=(...args)=>`<div class="row">${args.join('')}</div>`;
const spread=(a,c)=>`<div class="spread">${a}${c}</div>`;
const toggle=(t,cmd,on)=>b(t,cmd,'',`aria-pressed="${on}"`);
const key='volvelle:studio:1';
let works=[],notice;
try{works=JSON.parse(sessionStorage.getItem(key)||'[]')}catch{}
function msg(text){
 clearTimeout(notice);
 const toast=$('#toast');toast.textContent=text;
 notice=setTimeout(()=>toast.textContent='',3500);
}
const title=f=>f.source.match(/^title\s*:\s*(.+)$/im)?.[1]?.split(' //')[0]||catalog[f.tool].name;
const docTitle=d=>d.brief?d.title:title(d.figures[0]);
const appearance=$('.mg-appearance');
const reset=$('[data-mg-theme-reset]');
function header(mode,doc){
 return `<div class="top">
 <div class="suite-trail"><a href="/" class="suite-home">Tools</a><a class="logo" href="#gallery" aria-label="Volvelle gallery">${symbol}Volvelle</a><a class="suite-by" href="https://www.matthewgarner.me/">by Matthew Garner</a></div>
 <nav aria-label="Library"><a href="#gallery" class="${mode==='gallery'?'active':''}">Gallery</a>
 <a href="#drafts" class="${mode==='drafts'?'active':''}">Drafts${works.length?' <sup>'+works.length+'</sup>':''}</a></nav>
 <div class="tools">
 ${doc?row(b(ic('code')+' <span>Export</span>','export','outline','aria-label="Export"'),mode==='edit'?b(ic('book')+' Read','read','primary'):b(ic('edit')+' Edit','edit','primary')):
 row('<a class="link guide" href="./guide.html">'+ic('code')+' Language guide</a>',b(ic('upload')+' Import','import','primary'))}</div>
 </div>`;
}
const groups={'All figures':allFigures,Explore:['why','map','wardley','loop','influence','evidence','hypotheses','intervention','stock','behaviour','capability','causal','worlds'],Decide:['paths','tree','bets','frontier','boundary','decision','regret','cascade','matrix','options'],Plan:['roadmap','timeline','case','network','critical','fan','allocation','sequence'],Estimate:['fermi','metrics','scenarios','sensitivity','distribution','histogram','forecast','calibration','waterfall']};
// Returning from a lesson should restore this gallery entry, without putting
// the search in the URL or applying it to a new visit.
const previous=history.state?.figureSearch;
let group=Object.hasOwn(groups,previous?.group)?previous.group:'All figures';
let query=typeof previous?.query==='string'?previous.query:'';
function search(){
 let count=0;
 const cards=all('.tiles .plate');
 cards.forEach((card,i)=>{
  const matches=figureMatches(groups[group][i],query);
  card.hidden=!matches;
  if(matches)count++;
 });
 const empty=$('.no-result');
 empty.hidden=count>0;
 $('.found').textContent=!count?'No matching figures in '+group+'.':query?count+(count===1?' figure':' figures')+' found.':'';
}
function setupSearch(){
 $('.tiles').onclick=event=>{
  if(event.target.closest('a'))history.replaceState({...history.state,figureSearch:{group,query}},'');
 };
 const field=$('#find-figure');
 field.value=query;
 field.oninput=()=>{query=field.value;search()};
 field.onkeydown=e=>{
  if(e.isComposing)return;
  if(e.key==='Escape'){field.value=query='';search()}
  if(e.key==='Enter'){
   const first=$('.tiles .plate:not([hidden]) .sample');
   if(first){e.preventDefault();first.click()}
  }
 };
 $('.no-result button').onclick=()=>{field.value=query='';filter('All figures');search();field.focus()};
 if(query)search();
}
function tiles(){
 return groups[group].map(k=>{
  const t=catalog[k],i=allFigures.indexOf(k);
  const [name,question,colour,calculation]=t?[t.name,t.question,k]:additions[k];
  const standalone=!t&&!calculation;
  return `<div class="plate ${colour}">
   <a class="sample" href="${lessonURL(k)}" aria-label="${name} · Language guide">
    <span class="print">${small('Fig. '+num(i)+' &nbsp; / &nbsp; Language guide')}${illustration(k)}</span>
    <span class="sampletext"><span class="sample-name">${name} ${ic('arrow',22)}</span><span class="sample-question">${question}</span></span>
   </a>
   ${standalone?`<a class="link" href="./diagrams.html#${k}" aria-label="Style and export · ${name}">${ic('tune',16)} Style and export</a>`:''}
   ${t?b(ic('book',16)+' Use in a document','briefWith:'+k,'link',`aria-label="Use in a document · ${name}"`):''}
  </div>`;
 }).join('');
}
function gallery(){
 return `<div class="volvelle">
 <aside class="index">
 <h1 class="index-title">Figure gallery</h1>
 <div class="finder" role="search">
 <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg>
 <input id="find-figure" type="search" aria-label="Find a figure" placeholder="Find a figure" autocomplete="off" spellcheck="false">
 <span class="found" role="status"></span>
 </div>
 <div class="categories" role="group" aria-label="Filter diagrams">${Object.entries(groups).map(([name,list])=>toggle(`${name} <span>${list.length}</span>`,'filter:'+name,group===name)).join('')}</div>
 <div class="extensions"><a class="link getting-started" href="./notes.html">Getting started</a><a class="link learn" href="./guide.html">Language guide</a><a class="link" href="/decisions/">Decisions in Tools</a>${b('Sample document','example','link')}</div>
 </aside>
 <div class="no-result" hidden><h2>No matching figures</h2><p>Try a shorter search or choose another category.</p><button type="button" class="outline">Show all figures</button></div>
 <div class="tiles">${tiles()}</div></div>
 <div class="foot"> <div class="edition"><a href="./wheel.html" class="link">Why Volvelle?</a></div>${b(ic('code')+' Work with the DSL','guide','link')}<a href="./REFERENCE.md">Library reference ↗</a></div>`;
}
function drafts(){
 return `<div class="shelf">${small('Volvelle')}${spread('<h1>Drafts</h1>',b(ic('grid')+' Browse figures','gallery','primary'))}
 <p>Documents and figure drafts stay in this tab. Choose Export to save a snapshot in <a href="/explore/#recent-work">Your work</a> or download a file.</p>
 ${works.map((d,i)=>`<div class="draft">
 ${b(`<span class="thumb ${d.figures[0].tool}">${illustration(d.figures[0].tool)}</span><span>${small(d.brief?'Document · '+d.figures.length+(d.figures.length===1?' figure':' figures'):'Figure · '+catalog[d.figures[0].tool].name)}<strong>${esc(docTitle(d))}</strong></span>`,'resume:'+i)}
 ${row(b('Read','readDraft:'+i,'link'),toolBtn('copy','duplicate:'+i,'Duplicate draft'),toolBtn('trash','removeDraft:'+i,'Remove draft'))}</div>`).join('')||'<p>Choose “Use in a document” in the gallery or import a figure to start a draft.</p>'}</div>`;
}
// Back may restore an editor frozen before a later tab-local revision.
window.addEventListener('pageshow',e=>{
 if(e.persisted)try{if((sessionStorage.getItem(key)||'[]')!==JSON.stringify(works))location.reload()}catch{}
});

export {$,all,modal,esc,num,b,toolBtn,small,row,spread,toggle,key,works,msg,title,docTitle};
export function displayPage(mode,doc,content){
 document.body.dataset.mode=mode;
 document.title=(doc?docTitle(doc):mode==='drafts'?'Drafts':'Figure gallery')+' · Volvelle';
 mast.innerHTML=header(mode,doc);
 $('.tools').prepend(appearance);
 page.innerHTML=mode==='gallery'?gallery():mode==='drafts'?drafts():content;
 if(mode==='gallery')setupSearch();
 $('.foot')?.prepend(reset);
}
export function filter(name){
 if(name===group)return;
 group=name;
 for(const button of all('.categories button'))button.setAttribute('aria-pressed',String(button.dataset.do==='filter:'+name));
 $('.tiles').innerHTML=tiles();search();
}
