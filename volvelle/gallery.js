import {icon as ic,symbol,illustration} from './art.js';
import {catalog,ids} from './catalog.js';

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
 <a class="logo" href="#gallery" aria-label="Volvelle gallery">${symbol}Volvelle</a>
 <nav aria-label="Library"><a href="#gallery" class="${mode==='gallery'?'active':''}">Gallery</a>
 <a href="#drafts" class="${mode==='drafts'?'active':''}">My work${works.length?' <sup>'+works.length+'</sup>':''}</a></nav>
 <div class="tools">
 ${doc?row(b(ic('code')+' <span>Export</span>','export','outline','aria-label="Export"'),mode==='edit'?b(ic('book')+' Read','read','primary'):b(ic('edit')+' Edit','edit','primary')):
 row('<a class="link guide" href="./guide.html">'+ic('code')+' DSL guide</a>',b(ic('upload')+' Import','import','primary'))}</div>
 </div>`;
}
// Static miniatures keep the gallery independent of calculation engines.
const additions={
 loop:['Causal loop','Does a change build on itself or push back?','map'],
 fermi:['Fermi estimate','How many people might ride on Saturday?','paths'],
 frontier:['Trade-off frontier','Which options give more for less?','roadmap'],
 boundary:['Decision boundary','When would a different option win?','paths'],
 network:['Dependency network','What has to happen before we start?','why'],
 influence:['Influence diagram','What will we know before deciding?','roadmap'],
 scenarios:['Scenario comparison','What could change the baseline?','map'],
 sensitivity:['Sensitivity chart','Which assumption moves our result most?','paths'],
 forecast:['Forecast record','How did our forecasts turn out?','why'],
 evidence:['Evidence map','What supports or challenges this claim?','why'],
 metrics:['Metric tree','How do individual measures add up?','map','metrics.html'],
 decision:['Linked decision','Would fresh evidence change our choice?','paths','metric-decision.html']
};
const allFigures=[...ids,...Object.keys(additions)];
const groups={'All figures':allFigures,Explore:['why','map','wardley','loop','influence','evidence'],Decide:['paths','tree','bets','frontier','boundary','decision'],Plan:['roadmap','timeline','case','network'],Estimate:['fermi','metrics','scenarios','sensitivity','forecast']};
let group='All figures';
function tiles(){
 return groups[group].map(k=>{
  const t=catalog[k],i=allFigures.indexOf(k);
  if(!t){
   const [name,question,colour,url]=additions[k];
   return `<a class="sample ${colour}" href="./${url||'diagrams.html#'+k}"><span class="print">${small('Fig. '+num(i)+' &nbsp; / &nbsp; Preview')}${illustration(k)}</span>
   <span class="sampletext"><span class="sample-name">${name} ${ic('out',22)}</span><span class="sample-question">${question}</span></span></a>`;
  }
  return b(`<span class="print">${small('Fig. '+num(i)+' &nbsp; / &nbsp; '+t.label)}${illustration(k)}</span>
   <span class="sampletext"><span class="sample-name">${t.name} ${ic('out',22)}</span><span class="sample-question">${t.question}</span></span>`,'start:'+k,'sample '+k);
 }).join('');
}
function gallery(){
 return `<div class="volvelle">
 <aside class="index"><div class="edition"><a href="/">${ic('back',16)} Tools</a><a href="./wheel.html" class="link">Why Volvelle?</a></div>
 <h1>Visual <em>thinking.</em></h1><p>Draw a diagram in plain text. Take it into your notes or link several figures in a brief.</p>
 ${b('Read a strategy brief '+ic('arrow'),'example','link mobile-example')}
 <div class="categories" role="group" aria-label="Filter diagrams">${Object.entries(groups).map(([name,list])=>toggle(`${name} <span>${list.length}</span>`,'filter:'+name,group===name)).join('')}</div>
 <div class="extensions"><a class="link learn" href="./guide.html">Learn the DSL ${ic('arrow')}</a><a class="link" href="./notes.html">Use in your notes ${ic('arrow')}</a><a class="link" href="./examples.html">Worked decisions ${ic('arrow')}</a></div>
 <section class="example">${small('A working example')}
 <h3>Should we read together?</h3>
 <p>See all four figures in Lantern’s strategy for the next quarter.</p>
 ${b('Read the brief '+ic('arrow'),'example','link')}</section>
 </aside>
 <div class="tiles">${tiles()}</div></div>
 <div class="foot">${b(ic('code')+' Work with the DSL','guide','link')}<a href="./REFERENCE.md">Library reference ↗</a></div>`;
}
function drafts(){
 return `<div class="shelf">${small('Your workspace')}${spread('<h1>My work</h1>',b(ic('plus')+' New figure','gallery','primary'))}
 <p>Drafts stay in this browser tab. Export the Volvelle file to keep a copy.</p>
 ${works.map((d,i)=>`<div class="draft">
 ${b(`<span class="thumb ${d.figures[0].tool}">${illustration(d.figures[0].tool)}</span><span>${small(d.brief?d.figures.length+' figures · Brief':catalog[d.figures[0].tool].name)}<strong>${esc(docTitle(d))}</strong></span>`,'resume:'+i)}
 ${row(b('Read','readDraft:'+i,'link'),toolBtn('copy','duplicate:'+i,'Duplicate draft'),toolBtn('trash','removeDraft:'+i,'Remove draft'))}</div>`).join('')||'<p>No drafts yet. Start with a gallery figure or import a model.</p>'}</div>`;
}
// Back may restore an editor frozen before a later tab-local revision.
window.addEventListener('pageshow',e=>{
 if(e.persisted)try{if((sessionStorage.getItem(key)||'[]')!==JSON.stringify(works))location.reload()}catch{}
});

export {$,all,modal,esc,num,b,toolBtn,small,row,spread,toggle,key,works,msg,title,docTitle};
export function displayPage(mode,doc,content){
 document.body.dataset.mode=mode;
 document.title=(doc?docTitle(doc):mode==='drafts'?'My work':'Visual thinking')+' · Volvelle';
 mast.innerHTML=header(mode,doc);
 $('.tools').prepend(appearance);
 page.innerHTML=mode==='gallery'?gallery():mode==='drafts'?drafts():content;
 $('.foot')?.prepend(reset);
}
export function filter(name){
 if(name===group)return;
 group=name;
 for(const button of all('.categories button'))button.setAttribute('aria-pressed',String(button.dataset.do==='filter:'+name));
 $('.tiles').innerHTML=tiles();
}
