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
 waterfall:['Waterfall chart','Why did the result differ from our forecast?','why'],
 distribution:['Probability distribution','How likely is each outcome?','map'],
 fan:['Fan chart','How wide could the forecast range become?','why'],
 regret:['Regret matrix','Which option limits the worst shortfall?','paths'],
 calibration:['Calibration plot','How often do our 70% forecasts come true?','roadmap'],
 sensitivity:['Sensitivity chart','Which assumption moves our result most?','paths'],
 forecast:['Forecast record','How did our forecasts turn out?','why'],
 evidence:['Evidence map','What supports or challenges this claim?','why'],
 stock:['Stock and flow','How do inflows and outflows change the balance?','map'],
 behaviour:['Behaviour over time','When did the trend change direction?','roadmap'],
 intervention:['Intervention map','How could this change help or backfire?','why'],
 hypotheses:['Competing hypotheses','Which explanations fit the evidence?','paths'],
 critical:['Critical path','Which tasks set the earliest finish?','map'],
 metrics:['Metric tree','How do individual measures add up?','map','metrics.html'],
 decision:['Linked decision','Would fresh evidence change our choice?','paths','metric-decision.html']
};
const allFigures=[...ids,...Object.keys(additions)];
const groups={'All figures':allFigures,Explore:['why','map','wardley','loop','influence','evidence','hypotheses','intervention','stock','behaviour'],Decide:['paths','tree','bets','frontier','boundary','decision','regret'],Plan:['roadmap','timeline','case','network','critical','fan'],Estimate:['fermi','metrics','scenarios','sensitivity','distribution','forecast','calibration','waterfall']};
let group='All figures',query='';
const synonyms={
  regret:'maximin minimax downside',distribution:'risk chance probability',fan:'uncertainty forecast prediction intervals',calibration:'forecast probability accuracy',
  map:'risk assumptions priority',tree:'expected value probability outcome cost',wardley:'strategy evolution value chain',bets:'invest allocate funding risk',case:'decision record memo approve',paths:'conditional if then plan',
  timeline:'dates delivery schedule',metrics:'kpi driver formula',decision:'calculation compare assumptions',loop:'feedback cause effect',frontier:'pareto tradeoff risk return',boundary:'threshold break even',
  sensitivity:'tornado what if',forecast:'brier predictions',network:'dependencies prerequisites',fermi:'market size',waterfall:'bridge difference variance',
  stock:'balance stock flow',behaviour:'behavior trends change over time',critical:'longest path dependencies schedule',hypotheses:'explanations evidence',intervention:'leverage impact'
};
const clean=t=>t.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
function search(){
 const words=clean(query).split(' ');
 let count=0;
 const cards=all('.tiles .plate');
 cards.forEach((card,i)=>{
  const k=groups[group][i],t=catalog[k];
  const text=clean((t?[t.name,t.question,t.caption,t.label]:additions[k].slice(0,2)).join(' ')+' '+(synonyms[k]||''));
  const matches=words.every(w=>text.includes(w));
  card.hidden=!matches;
  if(matches)count++;
 });
 const empty=$('.no-result');
 empty.hidden=count>0;
 $('.found').textContent=!count?'No matching figures in '+group+'.':query?count+(count===1?' figure':' figures')+' found.':'';
}
function setupSearch(){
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
  const [name,question,colour,url]=t?[t.name,t.question,k]:additions[k];
  const href=t?'#'+k:'./'+(url||'diagrams.html#'+k);
  return `<div class="plate ${colour}">
   <a class="sample" href="${href}" aria-label="${name} · ${t?'Open in Tools':'Open diagram'}">
    <span class="print">${small('Fig. '+num(i)+' &nbsp; / &nbsp; '+(t?'Open in Tools':'Diagram'))}${illustration(k)}</span>
    <span class="sampletext"><span class="sample-name">${name} ${ic('out',22)}</span><span class="sample-question">${question}</span></span>
   </a>
   ${t?b(ic('book',16)+' Use in a brief','briefWith:'+k,'link',`aria-label="Use in a brief · ${name}"`):''}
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
 <div class="extensions"><a class="link learn" href="./guide.html">DSL guide</a><a class="link" href="./notes.html">Markdown</a><a class="link" href="./examples.html">Worked decisions</a>${b('Sample brief','example','link')}</div>
 </aside>
 <div class="no-result" hidden><h2>No matching figures</h2><p>Try a shorter search or choose another category.</p><button type="button" class="outline">Show all figures</button></div>
 <div class="tiles">${tiles()}</div></div>
 <div class="foot"> <div class="edition"><a href="/">${ic('back',16)} Tools</a><a href="./wheel.html" class="link">Why Volvelle?</a></div>${b(ic('code')+' Work with the DSL','guide','link')}<a href="./REFERENCE.md">Library reference ↗</a></div>`;
}
function drafts(){
 return `<div class="shelf">${small('Volvelle')}${spread('<h1>My work</h1>',b(ic('grid')+' Browse figures','gallery','primary'))}
 <p>Briefs and figure drafts stay in this tab. Export a Volvelle file to keep a copy.</p>
 ${works.map((d,i)=>`<div class="draft">
 ${b(`<span class="thumb ${d.figures[0].tool}">${illustration(d.figures[0].tool)}</span><span>${small(d.brief?'Brief · '+d.figures.length+(d.figures.length===1?' figure':' figures'):'Figure · '+catalog[d.figures[0].tool].name)}<strong>${esc(docTitle(d))}</strong></span>`,'resume:'+i)}
 ${row(b('Read','readDraft:'+i,'link'),toolBtn('copy','duplicate:'+i,'Duplicate draft'),toolBtn('trash','removeDraft:'+i,'Remove draft'))}</div>`).join('')||'<p>Choose “Use in a brief” in the gallery or import a figure to start a draft.</p>'}</div>`;
}
// Back may restore an editor frozen before a later tab-local revision.
window.addEventListener('pageshow',e=>{
 if(e.persisted)try{if((sessionStorage.getItem(key)||'[]')!==JSON.stringify(works))location.reload()}catch{}
});

export {$,all,modal,esc,num,b,toolBtn,small,row,spread,toggle,key,works,msg,title,docTitle};
export function displayPage(mode,doc,content){
 document.body.dataset.mode=mode;
 document.title=(doc?docTitle(doc):mode==='drafts'?'My work':'Figure gallery')+' · Volvelle';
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
