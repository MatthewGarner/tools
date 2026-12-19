import {plan} from './ripple.js';
import {visit,remember,consume,destination} from '../assets/atlas-link.js';
import {nativeFigure,nativeEdit,sameModel,changedLines} from './transfer.js';
import {advancedSettings} from './design.js';
import {comparable} from './comparison.js';
import {snapStore} from '../assets/snapshots.js';
import {workToken} from '../assets/work-reference.js';
import {check,readDocument,render,setView,toolState,connect,disconnect,cleanDraft,links,choices,adopt,estimate} from './api.js';
import {mountMap} from './map-studio.js';
import {createEditor as timeline} from '/timeline/editor.js';
import {createEditor as tree} from '/tree/editor.js';
import {createEditor as wardley} from '/wardley/editor.js';
import {createEditor as bets} from '/bets/editor.js';
import {createEditor as caseEditor} from '/case/editor.js';
import '/tree/face-house.js';
import '/bets/face-house.js';
import '/wardley/face-house.js';
import {mount,newState} from './path-reader.js';
import {authorFor,receiptImage} from './path-author.js';
import {starterFor} from '/paths/starter.js';
import {publish,embed} from './portable.js';
import {readingPlan,contentsList,sectionNav} from './brief.js';
import {mountBrief} from './brief-reader.js';
import {compose} from './compose.js';
import {showFeedback,unhandled,annotate,forgetFeedback} from './feedback-inbox.js';
import {icon as ic,symbol,illustration} from './art.js';
import {catalog,ids,lanternIds,example,specimen,guide} from './catalog.js';
import {fromState,inspect,views,trial,compare,setting,fence,today,markdown} from './library.js';
import {SCHEMES} from '/assets/schemes.js';
import {PRESET_NAMES} from '/map/zones.js';
import {questions,flatten,reviseItem} from './controls.js';
import {childLineFor} from '/why/edit-targets.js';
import {SOLUTION_STATUSES,ASSUMPTION_STATUSES} from '/why/parse.js';
import {encodeHash,decodeHash} from '/assets/series.js';
import {assistantBrief} from '/assets/assistant-brief.js';
import {themeColors,measure,download,svgToCanvas,slugify} from '/assets/app-common.js';
import {loadChapterFonts,embedChapterFonts} from '/assets/chapter-font-loader.js';
import {loadHouseFont,embedHouseFont} from '/assets/house-font.js';
import {createEditor as why} from '/why/editor.js';
import {createEditor as paths} from '/paths/editor.js';
import {createEditor as roadmap} from '/roadmap/editor.js';
import {createEditor as map} from '/map/editor.js';
import '/why/face-house.js';
import '/paths/face-house.js';
import '/map/face-house.js';
const editors={why,map,paths,roadmap,tree,wardley,timeline,bets,case:caseEditor};
// WebKit caches SVG widths by text and font. Before the faces are installed
// that would pin a fallback width even after a redraw, clipping narrow labels.
let figureMeasure=estimate;
const fonts=Promise.all([loadChapterFonts(),loadHouseFont()]).then(()=>document.fonts.ready).then(()=>{figureMeasure=measure});
const $=q=>document.querySelector(q), all=q=>[...document.querySelectorAll(q)];
const mast=$('#mast'),page=$('#page'),modal=$('#modal');
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const num=n=>String(n+1).padStart(2,'0');
const cap=t=>t.charAt(0).toUpperCase()+t.slice(1);
const b=(label,code,cls='',attr='')=>`<button type="button" data-do="${code}" class="${cls}" ${attr}>${label}</button>`;
const toolBtn=(name,code,label,cls='')=>b(ic(name,18),code,'square '+cls,`aria-label="${label}" title="${label}"`);
const small=t=>`<small>${t}</small>`;
const row=(...args)=>`<div class="row">${args.join('')}</div>`;
const spread=(a,c)=>`<div class="spread">${a}${c}</div>`;
const toggle=(t,cmd,on)=>b(t,cmd,'',`aria-pressed="${on}"`);
const select=(options,v,attr)=>`<select ${attr}>${Object.entries(options).map(([key,label])=>`<option value="${esc(key)}" ${key===String(v)?'selected':''}>${esc(label)}</option>`).join('')}</select>`;
const input=(text,key,opts='')=>`<input data-key="${key}" value="${esc(text)}" ${opts}>`;
const tools=Object.fromEntries(ids.map(id=>[id,catalog[id].toolName]));
const key='atlas:studio:1';
let works=[],doc,idx=0,mode='gallery',tab='dsl',timer,notice;
const editorsByFigure=new WeakMap();
let trials=new WeakMap(),diagrams=new WeakSet();
try{works=JSON.parse(sessionStorage.getItem(key)||'[]')}catch{}
function msg(text){
 clearTimeout(notice);
 const toast=$('#toast');toast.textContent=text;
 notice=setTimeout(()=>toast.textContent='',3500);
}
function save(){
 try{sessionStorage.setItem(key,JSON.stringify(works));return true}
 catch{msg('Tab storage unavailable. Download this draft to keep your changes.');return false}
}
const current=()=>doc.figures[idx];
const title=f=>f.source.match(/^title\s*:\s*(.+)$/im)?.[1]?.split(' //')[0]||catalog[f.tool].name;
const docTitle=d=>d.brief?d.title:title(d.figures[0]);
const asOf=today();
function newWork(figures,opts={},view='edit'){
 const id=crypto.randomUUID();
 works.unshift({title:'Untitled strategy',subtitle:'Product strategy',lead:'',closing:'',brief:false,...opts,id,figures});
 save(); idx=0;navigate(view,id);
}
function navigate(to,id=doc?.id){
 modal.close();
 const hash='#'+to+(['edit','read','present'].includes(to)?'/'+id:'');
 if(hash===location.hash)route();else location.hash=hash;
}
async function route(){
 const [to,id,hash,token]=location.hash.slice(1).split('/');
 if(to==='from'){
  history.replaceState(null,'',location.pathname+location.search);
  try{return await receive(id,hash,token)}
  catch{msg('Couldn’t open that figure. Import its source or model link.')}
 }
 if(to==='lantern'||ids.includes(to)||to==='open'){
  history.replaceState(null,'',location.pathname+location.search);
  if(to==='lantern')return command('example');
  if(to!=='open')return command('start:'+to);
  try{
   const {figures,meta}=cleanDraft(await decodeHash(id||''));
   return newWork(figures,meta,'read');
  }catch{msg('This Atlas link is incomplete. Try importing the source.')}
 }
 const next=works.find(w=>w.id===id);
 if(doc!==next){idx=0;expanded=false;tab='dsl';trials=new WeakMap();diagrams=new WeakSet();}
 doc=next;
 mode=next&&['edit','read','present'].includes(to)?to:to==='drafts'?'drafts':'gallery';
 if(doc)idx=Math.min(idx,doc.figures.length-1);
 modal.close();display();window.scrollTo(0,0);
}
const applied=new WeakMap();
let proposal;
async function openNative(f,copy){
 const trip=visit(doc,idx);
 const hash=await encodeHash(toolState(nativeFigure(f)));
 if(hash.length>24000)throw Error('This model is too large for a link. Copy the DSL instead.');
 if(!destination(works,trip))throw Error('The figure changed. Open it again.');
 const native='/'+f.tool+'/';
 if(copy){
  const link=document.createElement('a');link.target='_blank';link.rel='noopener';
  link.href=native+'#'+hash;
  return link.click();
 }
 if(!save())return;
 try{remember(trip)}catch{throw Error('Tab storage unavailable. Open a separate copy instead.')}
 location.assign(native+'?atlas='+trip.id+'#'+hash);
}

function lens(f){
 const state=toolState(f);
 if(f.tool==='timeline')return state.view==='forecast'?
  ['Forecast',state.level&&state.level+'%',state.target!=null&&Math.abs(state.target)<=100000000&&new Date(state.target*86400000).toISOString().slice(0,10)].filter(Boolean).join(' · '):'Timeline';
 return views[f.tool][state.v]||'';
}
function reviewNative(before,next){
 const {line,removed,added}=changedLines(before.source,next.source);
 const lines=(rows,tag,sign)=>rows.map(s=>`<${tag}>${sign} ${esc(s)}</${tag}>`).join('');
 const message=doc.brief?'Only this figure will change. The rest of your brief stays as written.':'Review the changes before updating your figure.';
 const diagnostics=check(next,{today:asOf}).warnings;
 proposal={before,next};
 openDialog('Changes from '+tools[next.tool],`<p>${message}</p>
 ${lens(before)!==lens(next)?`<p class="lens">${esc(lens(before))} → <strong>${esc(lens(next))}</strong></p>`:''}
 ${removed.length||added.length?`<small>Source · line ${line}</small><pre>${lines(removed,'del','−')}${lines(added,'ins','+')}</pre>`:''}
 ${diagnostics.length?`<details class="alerts"><summary>Source warnings (${diagnostics.length})</summary>${diagnostics.map(d=>'<p>'+esc(d)+'</p>').join('')}</details>`:''}
 ${row(b('Apply changes','applyNative','primary'),b('Keep original','close','outline'),b('Save as new figure','forkNative','link'))}`,'native-review');
}

function asNew(f){
 newWork([{heading:'',caption:'',body:'',...separate(f)}]);
}
async function receive(tool,hash,id){
 if(!ids.includes(tool)||!hash||hash.length>24000)throw Error('Invalid figure link.');
 const incoming=fromState(tool,await decodeHash(hash));
 const dest=destination(works,consume(id,tool));
 if(!dest){
  if(id)msg('The original is unavailable or changed. Opened a new figure.');
  return asNew(incoming);
 }
 doc=dest.doc;idx=dest.index;mode='edit';tab='dsl';expanded=false;
 history.replaceState(null,'',location.pathname+location.search+'#edit/'+doc.id);
 display();focusFigure();
 const next=nativeEdit(dest.figure,incoming);
 if(!sameModel(next,dest.figure))reviewNative(dest.figure,next);
}
function setLens(f,next){
 for(const key of ['view','target','level'])if(next[key]===undefined)delete f[key];else f[key]=next[key];
}
function applyNative(f){
 if(proposal?.before!==f)return;
 const {next}=proposal;
 applied.set(f,{old:{...f},next});
 modal.close();
 setLens(f,next);write(f,next.source);save();update();
 msg('Figure updated. Use Undo to restore the original.');
}
function undo(f){
 const change=applied.get(f);
 if(change&&sameModel(f,change.next)){
  if(f.source!==change.old.source)editor(f).instance.undo();
  setLens(f,change.old);applied.delete(f);save();
 }else if(!editor(f).instance.undo())msg('No earlier source edit');
 update();
}

const light=()=>document.documentElement.dataset.theme==='light';
const appearance=$('.mg-appearance');
const reset=$('[data-mg-theme-reset]');
function header(){
 return `<div class="top">
 <a class="logo" href="#gallery">${symbol}Atlas</a>
 <nav aria-label="Library"><a href="#gallery" class="${mode==='gallery'?'active':''}">Gallery</a>
 <a href="#drafts" class="${mode==='drafts'?'active':''}">My work${works.length?' <sup>'+works.length+'</sup>':''}</a></nav>
 <div class="tools">
 ${doc?row(b(ic('code')+' <span>Export</span>','export','outline','aria-label="Export"'),mode==='edit'?b(ic('book')+' Read','read','primary'):b(ic('edit')+' Edit','edit','primary')):
 row(b(ic('code')+' DSL guide','guide','link guide'),b(ic('upload')+' Import','import','primary'))}</div>
 </div>`;
}
const groups={'All figures':ids,Explore:['why','map','wardley'],Decide:['paths','tree','bets'],Plan:['roadmap','timeline','case']};
let group='All figures';
function gallery(){
 return `<div class="atlas">
 <aside class="index"><div class="edition"><a href="/">${ic('back',16)} Tools</a>${small('Field guide &nbsp; / &nbsp; Vol. 01')}</div>
 <h1>Product <em>thinking.</em></h1><p>Choose a figure. Write in plain text. Explore the decisions behind the work.</p>
 ${b('Read a strategy brief '+ic('arrow'),'example','link mobile-example')}
 <div class="categories">${Object.entries(groups).map(([name,list])=>toggle(`<span>${list.length}</span> ${name} ${ic('out',15)}`,'filter:'+name,group===name)).join('')}</div>
 <section class="example">${small('A working example')}
 <h3>Should we read together?</h3>
 <p>See all four figures in Lantern’s strategy for the next quarter.</p>
 ${b('Read the brief '+ic('arrow'),'example','link')}</section>
 </aside>
 <div class="tiles">${groups[group].map(k=>{const t=catalog[k],i=ids.indexOf(k);return b(`<div class="print ${k}">${spread(small('Fig. '+num(i)+' &nbsp; / &nbsp; '+t.label),'<span class="jump">'+ic('out',21)+'</span>')}${illustration(k)}</div>
 <div class="sampletext"><h2>${t.name}</h2><p>${t.question}</p></div>`,'start:'+k,'sample')}).join('')}</div></div>
 <div class="foot">${b(ic('code')+' Work with the DSL','guide','link')}<a href="./REFERENCE.md">Library reference ↗</a></div>`;
}
function drafts(){
 return `<div class="shelf">${small('Your workspace')}${spread('<h1>My work</h1>',b(ic('plus')+' New figure','gallery','primary'))}
 <p>Drafts stay in this browser tab. Export the Atlas file to keep a copy.</p>
 ${works.map((d,i)=>`<div class="draft">
 ${b(`<span class="thumb ${d.figures[0].tool}">${illustration(d.figures[0].tool)}</span><span>${small(d.brief?d.figures.length+' figures · Brief':catalog[d.figures[0].tool].name)}<strong>${esc(docTitle(d))}</strong></span>`,'resume:'+i)}
 ${row(b('Read','readDraft:'+i,'link'),toolBtn('copy','duplicate:'+i,'Duplicate draft'),toolBtn('trash','removeDraft:'+i,'Remove draft'))}</div>`).join('')||'<p>No drafts yet. Start with a gallery figure or import a model.</p>'}</div>`;
}
function openDialog(name,content,style=''){
 modal.className=style;
 modal.innerHTML=spread('<h2>'+esc(name)+'</h2>',toolBtn('close','close','Close'))+content+'<p class="bad" id="issue" role="alert"></p>';
 modal.setAttribute('aria-label',name);
 if(!modal.open)modal.showModal();
}
function chooser(){
 openDialog('Add a figure',`<p>Start from a gallery example or add a copy of a figure you’ve already written.</p>
 <div class="options">${ids.map(k=>b(`<span class="thumb ${k}">${illustration(k)}</span>${catalog[k].name}${ic('plus')}`,'append:'+k)).join('')}</div>
 ${b(ic('code')+' Add from source or link','appendSource','link')}
 ${works.map((d,j)=>d.figures.map((v,k)=>b(esc(title(v))+' '+ic('plus'),'clone:'+j+'-'+k,'option')).join('')).join('')}`);
}
function imports(how='import'){
 const replacing=how==='replace',tool=doc?current().tool:'paths';
 openDialog(replacing?'Update this figure':'Import a figure',`<p>Paste DSL, Markdown, an Atlas link or a link from the original tool. Links are decoded here. A source update is undoable.</p>
 <form id="incoming" data-how="${how}">
 <label>Language for plain text${select(tools,tool,'name="tool" '+(replacing?'disabled':''))}</label>
 <textarea id="raw" name="source" rows="10" placeholder="Paste source or a tool link…" aria-label="Import source" spellcheck="false"></textarea>
 ${spread(`<label class="loadfile">${ic('upload')} Choose file<input type="file" id="file" accept=".txt,.dsl,.md,.json"></label>`,`<button class="primary">${replacing?'Apply to figure':'Import'} ${ic('arrow')}</button>`)}
 </form>${how==='import'?'<p class="quiet">You can also reopen a complete .atlas.json file or Atlas Markdown brief.</p>':''}`);
}
function append(f){
 if(!doc.brief)makeBrief();
 compositionUndo.delete(doc);
 doc.figures.push(f);save();idx=doc.figures.length-1;tab='dsl';modal.close();display();focusFigure();
}
function makeBrief(){
 doc.brief=true;
 doc.title=title(current());
 if(!current().heading)current().heading=catalog[current().tool].question;
 save();
}
modal.addEventListener('submit',async e=>{
 if(e.target.id!=='incoming')return;
 e.preventDefault();
 const raw=$('#raw').value,how=e.target.dataset.how;
 try{
   const {figures,meta}=await readDocument(raw,e.target.querySelector('select').value);
   if(how==='import')return newWork(figures,meta);
   if(figures.length!==1)throw Error('Choose one figure at a time.');
   const f=figures[0];
   if(how==='replace'){
     if(f.tool!==current().tool)throw Error('This source belongs to '+tools[f.tool]+'. Import it as a new figure.');
     for(const k of ['view','level','target'])if(f[k]!==undefined)current()[k]=f[k];else if(f.view)delete current()[k];
     diagrams.add(current());trials.delete(current());
     modal.close();write(current(),f.source);update();save();return;
   }
   const fresh={heading:'',body:'',caption:'',...f};
   if(how==='append')append(separate(fresh));else newWork([fresh]);
 }catch(err){$('#issue').textContent=err.message}
});

// Keep a CodeMirror instance per figure. Reattaching the editor preserves selection and history.
function editor(f){
 let unit=editorsByFigure.get(f);
 if(!unit){
  const host=document.createElement('div');host.className='code';
  const instance=editors[f.tool]({parent:host,doc:f.source,onChange(){
   f.source=instance.getText();
   // Raw edits, including those made by an assistant, may change dependencies.
   // Reveal the authored rendering and discard answers for the previous model.
   diagrams.add(f);trials.delete(f);
   save();clearTimeout(timer);
   timer=setTimeout(()=>{if(doc&&mode==='edit'&&current()===f)update()},115);
  }});
  instance.view.contentDOM.setAttribute('aria-label',tools[f.tool]+' source');
  unit={host,instance};editorsByFigure.set(f,unit);
 }
 return unit;
}
function write(f,t){
 if(f.source!==t)editor(f).instance.setText(t,'input.complete');
}
function setup(){
 const node=$('#editor');
 if(!node)return;
 const {instance,host}=editor(current());
 node.append(host);
 instance.setHorizons?.(inspect(current()).m.horizons);
 instance.view.requestMeasure();
}
function contents(f,m){
 const fields=(index,field)=>`data-point="${index}" data-field="${field}"`;
 const menu=(options,v,i,field)=>select(Object.fromEntries(options.map(s=>[s,cap(s)||'Not started'])),v||'',fields(i,field));
 if(f.tool==='paths')return m.decisions.map((t,i)=>`<details><summary>Decision · ${esc(t.name)}</summary>
 ${Object.entries(questions).map(([key,name])=>`<label>${name}${input(t[key]||'',key,fields(i,key))}</label>`).join('')}</details>`).join('');
 if(f.tool==='why')return `<details><summary>Tree labels & statuses</summary>
 ${flatten(m.outcomes).map((node,i)=>`<label>${cap(node.kind)}${input(node.label,'label',fields(i,'label'))}
 ${node.status?menu(node.kind==='solution'?SOLUTION_STATUSES:ASSUMPTION_STATUSES,node.status,i,'status'):''}</label>`).join('')}</details>`;
 if(f.tool==='roadmap')return `<details><summary>Work status</summary>
 ${m.items.map((t,i)=>`<label>${esc(t.title)}${menu(['','doing','blocked','risk','done'],t.status,i,'status')}</label>`).join('')}</details>`;
 return `<details open><summary>Point positions</summary>${m.items.map((t,i)=>`<label>${esc(t.label)}<span class="coords">${['x','y'].map(k=>`<span>${k}</span><input type="number" min="0" max="100" step="any" ${fields(i,k)} aria-label="${esc(t.label)} ${k}" value="${t[k]??''}">`).join('')}</span></label>`).join('')}</details>`;
}
// Selection is local to this editing session. Only an explicit save writes
// the original tool's snapshot store. An export never reads this store.
const selections=new WeakMap();
function baselines(tool){
 if(!comparable.includes(tool))return [];
 const list=snapStore(tool+'-snaps').load();
 return Array.isArray(list)?list.filter(v=>typeof v?.src==='string'&&typeof v.label==='string'):[];
}
function baseline(f){
 const selected=selections.get(f);
 if(!selected||mode!=='edit')return null;
 const row=baselines(f.tool).find(r=>workToken(r)===selected);
 return row?{label:row.label,source:row.src}:null;
}
function snapshotPanel(f){
 if(!comparable.includes(f.tool))return '';
 const rows=baselines(f.tool);
 const options={'':'Current source',...Object.fromEntries(rows.map(r=>[workToken(r),r.label]))};
 return `<details class="baseline" ${baseline(f)||inspect(f).view==='review'?'open':''}><summary>Compare with a baseline</summary>
  <label>${tools[f.tool]} snapshots${select(options,selections.get(f),'id="baseline"')}</label>
  ${b('Save current baseline','baseline','link')}
  <p>Shared with ${tools[f.tool]} on this device. Only the editor shows comparisons. Exports keep the current source.</p></details>`;
}
function selectBaseline(f,token){
 if(token)selections.set(f,token);else selections.delete(f);
 diagrams.add(f);update();$('#form').innerHTML=form(f);
}
function saveBaseline(f){
 const list=baselines(f.tool);
 if(list.length>=20)throw Error('Manage baselines in '+tools[f.tool]+' before saving another.');
 const row={label:new Date().toISOString().slice(0,19).replace('T',' ')+' UTC · '+title(f).slice(0,48),src:f.source};
 const token=workToken(row);
 if(!list.some(v=>workToken(v)===token))snapStore(f.tool+'-snaps').save([...list,row]);
 if(!baselines(f.tool).some(v=>workToken(v)===token))throw Error('Unable to save the baseline on this device.');
 selectBaseline(f,token);
}
function form(f){
 const inspection=inspect(nativeFigure(f)),{m,view,p}=inspection;
 let layout='';
 const isExtension=!lanternIds.includes(f.tool);
 if(f.tool==='map'){
  layout=`<label>Map preset${select({'':'Custom axes',...Object.fromEntries(PRESET_NAMES.map(k=>[k,cap(k)]))},m.preset||'','data-setting="preset"')}</label>`;
 }else if(Object.keys(views[f.tool]).length>1){
  layout=`<label>Figure view${select(views[f.tool],view,'data-setting="layout"')}</label>`;
 }
 const text=(key,name)=>`<label>${name}${input(key==='date'?m.dateStr??m.date:key==='today'&&f.tool==='timeline'?f.source.match(/^today\s*:\s*([0-9-]+)/im)?.[1]||'':m[key]??'',key,'data-setting="'+key+'"')}</label>`;
 if(f.tool==='timeline'){
  layout+=text('today','Evaluate on · YYYY-MM-DD');
  if(view==='forecast'){
   const levels=[50,60,70,75,80,85,90,95];
   layout+=`<label>Target date<input type="date" data-setting="target" value="${new Date(p.target*86400000).toISOString().slice(0,10)}"></label>
    <label>Confidence${select(Object.fromEntries(levels.map(l=>[l,l+'%'])),p.level,'data-setting="level"')}</label>`;
  }
 }
 if(f.tool==='case')layout+=text('question','Question')+text('headline','Headline')+text('decision','Decision')+text('owner','Owner');
 if(f.tool==='tree')layout+=text('currency','Currency');
 if(f.tool==='bets')layout+=text('unit','Unit');
 if(['case','timeline'].includes(f.tool))layout+='<label>Typography'+select({'Chapter':'Chapter','DM Sans':'DM Sans'},m.font==='dm-sans'?'DM Sans':m.font==='chapter'?'Chapter':m.font,'data-setting="font"')+'</label>';
 const colors=Object.keys(SCHEMES);
 return `<div class="settings">
 ${text('title','Title')}${layout}${snapshotPanel(f)}
 ${f.tool==='roadmap'?text('headline','Headline')+'<label>Typography'+select({'Chapter':'Chapter','DM Sans':'DM Sans'},m.font,'data-setting="font"')+'</label>':''}
 ${f.tool==='paths'?text('today','Evaluate on · YYYY-MM-DD'):''}
 ${f.tool==='roadmap'?text('date','Date')+text('wip','Work in progress limit')+`<label>Register grouping${select({lane:'Lane',outcome:'Outcome',status:'Status',owner:'Owner'},m.group,'data-setting="group"')}</label>`:''}
 ${advancedSettings(f,inspection)}
 <h4>Palette</h4><div class="palettes">${colors.map(n=>{
  const [paper,ink,accent]=SCHEMES[n][light()?0:1];
  return toggle(`<span style="background:${paper}"><i style="background:${accent}"></i><i style="background:${ink}"></i></span>${cap(n)}`,'palette:'+n,(m.palette||'house')===n)
 }).join('')}</div>
 <details><summary>Custom colours</summary>${text('accent','Accent')+text('paper','Paper')+text('ink','Ink')}<p>Use six-digit hex values. Blank uses the palette.</p></details>
 ${isExtension?'<p>'+guide[f.tool]+'</p>':contents(f,m)}
  <p class="quiet">Settings edit the DSL. ${f.tool==='why'?'The Why view travels with the Markdown block and Atlas file. ':''}Use Source for the full syntax.</p>
 </div>`;
}
function status(f){
 const w=check(f,{today:asOf,baseline:baseline(f)}).warnings;
 return w.length?`<details class="alerts"><summary>${w.length} source warning${w.length===1?'':'s'}</summary>${w.map(t=>'<p>'+esc(t)+'</p>').join('')}</details>`:
  `<div class="ok">${ic('saved',15)} No source warnings</div>`;
}
function margin(){
 const f=current(),t=catalog[f.tool];
 return `<aside id="margin">
 ${b(ic("up")+" Back to figure","jump","mobile link")}
 ${spread(b('Edit in '+t.toolName+' '+ic('arrow',15),'tool','link native-edit','title="Review changes on return to Atlas"'),row(toolBtn('undo','undo','Undo source edit'),toolBtn('expand','wide','Expand source')))}
 <div class="switch">${toggle(ic('code')+' Source','tab:dsl',tab==='dsl')+toggle(ic('tune')+' Design','tab:design',tab==='design')+toggle(ic('list')+' Outline','tab:order',tab==='order')}</div>
 ${tab==='order'?outline():`<div id="editor" ${tab!=='dsl'?'hidden':''}></div>
 <div id="form">${tab==='design'?form(f):''}</div>
 <div id="status">${status(f)}</div>
 <div class="source-actions">
 ${b(ic('copy',15)+' Copy DSL','copy','link')+b(ic('upload',15)+' Import','replace','link')+b('Guide '+ic('code',15),'guide','link')}
 </div>
 <details class="agent"><summary>Write with an assistant</summary>
 <p>Copy the grammar and current source. Paste the revised block via Import. No data is sent from Atlas.</p>
 ${b('Copy assistant brief','agent','outline')}
 </details>
 ${f.tool==='paths'?b(ic('plus')+' Start a new plan','ownPlan','link'):''}
 <p class="quiet">Choose Edit in ${t.toolName} for all its controls. Return with ← Atlas to review changes. Only source and figure settings travel.</p>
 ${b('Open a separate copy '+ic('out',15),'toolCopy','link')}`}
 </aside>`;
}
function related(f,k){
 if(!f.from)return '';
 return `<div class="related">Builds on ${links(doc.figures).filter(e=>e.to===k).map(e=>
  e.from==null?'Missing figure · '+esc(e.id):b(esc(title(doc.figures[e.from]))+(e.status==='review'?' · review change':'')+' '+ic('out',14),mode==='edit'?'review:'+e.from+','+k:'follow:'+e.from,'link')
 ).join('')}</div>`;
}
function references(){
 if(!doc.brief||doc.figures.length<2)return '';
 const edges=links(doc.figures),list=edges.filter(e=>e.to===idx);
 const candidates=doc.figures.flatMap((f,i)=>{
  if(i===idx||list.some(e=>e.from===i))return [];
  try{connect(doc.figures,i,idx);return [[i,num(i)+' · '+title(f)]]}catch{return []}
 });
 return `<div class="references">${small('Builds on')}
 ${list.map(e=>spread(e.from==null?'Missing · '+esc(e.id):b(esc(title(doc.figures[e.from]))+(e.status==='review'?' · Review change':' ↗'),'review:'+e.from+','+idx,'link'),toolBtn('close','unlink:'+e.id,'Disconnect'))).join('')}
 ${candidates.length?`<label>Connect a figure${select({'':'Choose a figure…',...Object.fromEntries(candidates)},'','id="connect"')}</label>`:''}
 <p class="quiet">A change to a connected source prompts a review. Your work stays as written until you apply an edit.</p></div>`;
}
function review(from,to){
 const a=doc.figures[from],f=doc.figures[to];
 const existing=links(doc.figures).find(e=>e.from===from&&e.to===to);
 const handoff=choices(a,f);
 const options=entries=>Object.fromEntries(entries.map((v,k)=>[k,v]));
 const labels=handoff?.values.length&&handoff.targets.length;
 openDialog(existing?'Review connection':'Connect figures',`<p>${esc(title(f))} builds on <strong>${esc(title(a))}</strong>.</p>
 ${existing?.status==='review'?'<p>The earlier source has changed since the last review.</p>':''}
 <pre>${esc(a.source)}</pre>
 ${labels?`<h4>${handoff.label}</h4>
 <label>From ${tools[a.tool]}${select(options(handoff.values),0,'id="give"')}</label>
 <label>Replace in ${tools[f.tool]}${select(options(handoff.targets),0,'id="take"')}</label>
 ${b('Apply wording and connect','accept:'+from+','+to+',apply','primary')}`:''}
 <p>${a.tool==='paths'&&f.tool==='roadmap'?'Use the Roadmap action in Paths to create a separate delivery outcome. ':''}Keep the current wording to track changes without copying anything.</p>
 ${row(b(existing?'Mark reviewed':'Connect only','accept:'+from+','+to,'outline'),b('View source','follow:'+from,'link'))}`,'review');
}
function accept(from,to,apply){
 const linked=connect(doc.figures,from,to),parent=doc.figures[from],child=doc.figures[to];
 const next=apply?adopt(parent,child,Number($('#give').value),Number($('#take').value)):child.source;
 parent.id=linked[from].id;child.from=linked[to].from;
 write(child,next);idx=to;tab='order';save();modal.close();display();focusFigure(narrow());
}
function separate(f){const {from,id,...copy}=f;return copy}
function outline(){
 return `<div class="outline-list">${doc.brief?briefActions():''}${doc.figures.map((v,k)=>`<div class="outline-entry ${k===idx?'here':''}">
 ${b(small(num(k))+'<span>'+esc(title(v))+'</span>','select:'+k)}
 ${row(k?toolBtn('up','earlier:'+k,'Move figure earlier'):'',k<doc.figures.length-1?toolBtn('down','later:'+k,'Move figure later'):'',doc.figures.length>1?toolBtn('trash','detach:'+k,'Remove from brief'):'')}
 </div>`).join('')}
 ${b(ic('plus')+' Add figure','add','outline')}${references()}
 ${doc.brief?b('Copy selected figure to My work','extract','link'):''}
 ${doc.brief?b('Present as slides '+ic('play'),'present','link'):b('Make a strategy brief','brief','link')}
 </div>`;
}
function context(width){
 return {width:Math.max(310,Math.round(width)),theme:light()?'light':'dark',dark:!light(),colors:themeColors(),measure:figureMeasure,today:asOf};
}
const trialsFor=f=>trials.get(f)||new Map();
const hasInteraction=f=>f.tool==='roadmap'&&trial(f,trialsFor(f),asOf).questions.some(q=>!q.fixed&&!q.disabled);
function canvas(f,n){
 try{
  const target=$('#plot'+n),width=target?.clientWidth||800;
  const {svg}=render(f,{...context(width),prefix:'figure-'+n,baseline:baseline(f)});
  return `<div class="native">${svg}</div>`;
 }catch(e){return '<p class="bad">'+esc(e.message||'Review this figure in source.')+'</p>'}
}
function scenario(f,n){
 const {questions,items,active,branches,index}=compare(f,trialsFor(f),asOf);
 trials.set(f,active);
 const choices=['won','lost'];
 const fork=branches.length?`<div class="fork">
  <strong>${esc(questions[index].name)}</strong>
  ${questions[index].evidence?`<p>${esc(questions[index].evidence)}</p>`:''}
  <div class="branches">
  ${branches.map(({value,opens,enters})=>{
   const labels=[...opens.map(t=>'Next question · '+t),...enters];
   const selected=active.get(questions[index].id)===value;
   return b(`<small>${cap(value)} ${selected?ic('saved',14):''}</small>
   ${(labels.length?labels:['No additional work enters the plan']).map(s=>'<span>'+esc(s)+'</span>').join('')}`,
   'answer:'+n+','+index+','+value,'branch',`aria-pressed="${selected}"`);
  }).join('')}</div>
 </div>`:'';
 const changed=items.filter(t=>t.before!==t.after).length;
 return `<div class="trial">${spread(small('Explore the decision'),active.size?b(ic('undo',15)+' Reset answers','clear:'+n,'link'):'')}
 ${questions.map((q,j)=>`<div class="question">
 <div><h4>${esc(q.name)}</h4>${q.assumption?small('Planning assumption · '+esc(q.assumption)):''}</div>
 ${q.fixed?small('Recorded · '+esc(q.fixed)):q.disabled?small(q.reason):
 `<div class="toggle">${['',...choices].map(v=>toggle(v?cap(v):'Open','answer:'+n+','+j+','+v,(active.get(q.id)||'')===v)).join('')}</div>`}
 </div>`).join('')}
 ${fork}
 <div class="impact" aria-live="polite"><div class="verdict">${active.size?`<em>${changed}</em> ${changed===1?'item changes':'items change'} under these answers.`:'Try an answer to see what changes.'}</div>
 ${items.map(t=>`<div class="impactrow ${t.before!==t.after?'changed':''}">
 <span>${esc(t.period)}</span><strong>${esc(t.name)}</strong>
 <div>${t.before!==t.after?'<del>'+esc(t.before)+'</del> '+ic('arrow',14):''}${esc(t.after)}</div></div>`).join('')}</div>
 <p class="quiet">Temporary answers stay here. The source and exports keep the authored plan.</p></div>`;
}
// The reader and editor have separate experiments. Only the source, author
// prose and chosen published view travel between them.
const session=new WeakMap();
function pathsFor(f,authoring=mode==='edit'){
 let entry=session.get(f);
 if(!entry||entry.source!==f.source){
  const initial=newState();
  if(f.view!=='ripple')initial.page='figures';
  const before=entry?.author;
  const model=plan(f.source,asOf);
  if(before){
   initial.page=before.page;
   if(entry.model.m.style!==model.m.style)initial.page='figures';
   initial.focus=before.focus;initial.evidence=before.evidence;
   if(entry.source.replace(/^style\s*:.*\n?/gmi,'')===f.source.replace(/^style\s*:.*\n?/gmi,'')){
    initial.answers=before.answers;initial.wants=before.wants;
   }
  }
  entry={source:f.source,model,author:initial,reader:newState()};
  session.set(f,entry);
 }
 return {model:entry.model,s:authoring?entry.author:entry.reader};
}
const mapSessions=new WeakMap();
function mapSurface(host,f,n){
 const edit=mode==='edit';
 let parts=mapSessions.get(f);
 if(!parts){parts={edit:{},read:{}};mapSessions.set(f,parts)}
 host.innerHTML=`<div class="figurebar">${row(small('Fig. '+num(n)),edit?b('Map '+ic('edit',14),'editFig:'+n,'figure-name'):'Map')}
 ${toolBtn('expand','enlarge:'+n,'View full figure')}</div><div class="map-surface"></div>`;
 mountMap(host.lastElementChild,f.source,{edit,context:context(host.clientWidth),state:edit?parts.edit:parts.read,message:msg,
  dialog(title,markup){openDialog(title,markup,'mp-dialog');return modal},
  write(text){if(idx!==n)activate(n,false,false);write(f,text);update()},
  line(k){sourceLine(f,n,k)}
 });
}
function sourceLine(f,n,k){
 activate(n,true);
 const view=editor(f).instance.view;
 const line=view.state.doc.line(Math.min(view.state.doc.lines,k+1));
 view.dispatch({selection:{anchor:line.from,head:line.to},scrollIntoView:true});
 view.focus();
}
function publishImage(f,ctx){return render(f,{...ctx,prefix:'export'}).svg}
function pathsSurface(host,f,n){
 const editing=mode==='edit',ctx=context(host.clientWidth);
 const {model,s}=pathsFor(f);
 const label=f.view==='ripple'?'Ripple':views.paths[model.m.style]||views.paths[inspect(f).view];
 const title=b('Paths '+ic('edit',15),'editFig:'+n,'link');
 host.innerHTML=(editing?`<div class="path-head">${row(small('Fig. '+num(n)),title)}${row(
  editing?b('Publish · '+label,'publishing:'+n,'link'):'',
  toolBtn('expand','enlarge:'+n,'View published figure'))}</div>`:'')+'<div class="p-surface"></div>';
 const surface=host.lastElementChild;
 const activateEditor=()=>{if(idx!==n)activate(n,false,false)};
 const api={
  figure:f,model,message:msg,
  dialog(title,markup){openDialog(title,markup,'p-dialog');return modal},
  line(k){sourceLine(f,n,k)},
  write(text){
   activateEditor();write(f,text);update();
  },
  draw(top,focus){
   draw(n);
   if(top)host.scrollIntoView({block:'start'});
   if(focus!=null)host.querySelectorAll('[data-path-select=accept]')[focus]?.focus({preventScroll:true});
  },
  create(source){
   const derived={tool:'roadmap',source,caption:'',body:'',heading:'Delivery outcome'};
   if(!doc.brief)return newWork([derived]);
   const next=connect([...doc.figures,derived],n,doc.figures.length);
   f.id=next[n].id;append(next.at(-1));
  },
  async image(r,kind){
   try{
    await fonts;
    const close=kind.startsWith('receipt');
    const svg=receiptImage(r,close,context(900));
    deliverImage(embedHouseFont(svg),slugify(r.d.name,'decision')+(close?'-close-out':'-agenda'),kind.endsWith('Png'));
   }catch(err){msg(err.message||'This receipt is unavailable.')}
  }
 };
 const options={context:ctx,closed:!editing&&!s.open,
  author:editing?authorFor(api):null,poster:!editing&&f.view!=='ripple'?publishImage(f,ctx):null};
 mount(surface,model,s,options);
}
function publishing(n){
 const f=doc.figures[n],layout=views.paths[inspect(f).view];
 openDialog('Publish a figure',`<p>Choose the opening figure for the brief, SVG and PNG. The published plan excludes temporary answers.</p>
 <div class="switch">${toggle('Ripple','poster:'+n+',ripple',f.view==='ripple')+toggle(layout,'poster:'+n+',native',f.view!=='ripple')}</div>
 <div class="p-proof">${publishImage(f,context(820))}</div>
 ${row(b('Save SVG','saveSvg:'+n,'outline'),b('Save PNG','savePng:'+n,'outline'),b('Copy PNG','copyImage:'+n,'link'))}
 <h4>Interactive HTML</h4><p>Download one HTML file or copy a self-contained embed. Both include the full plan source and work offline.</p>
 ${row(b('Open article preview ↗','article:'+n,'link'),b('Copy embed','embed:'+n,'outline'),b('Save HTML','portable:'+n,'primary'))}`,'p-dialog');
}
async function exportInteractive(n,cmd){
 const f=doc.figures[n];
 if(cmd==='article'){
  const link=document.createElement('a');link.target='_blank';link.rel='noopener';
  link.href='./article.html#'+await encodeHash({source:f.source,day:asOf,caption:f.caption});
  return link.click();
 }
 const review=cmd==='reviewHTML',full=cmd==='briefHTML'||review;
 await fonts;
 const html=await publish(structuredClone(full?fileContent(doc):f),{today:asOf,dark:!light(),measure,review});
 if(cmd==='embed')return copy(embed(html,title(f)),'Interactive embed');
 download(slugify(full?docTitle(doc):title(f),'atlas')+(review?'-review':'')+'.html',new Blob([html],{type:'text/html'}));
 if(modal.open){$('#issue').className='ok';$('#issue').textContent='HTML file prepared'}
}

// The same native line operations back the margin and the figure. Ambiguous
// titles cannot identify a Roadmap line. The margin keeps every row reachable.
function bindCards(target,f,n){
 if(mode!=='edit'||!['why','roadmap'].includes(f.tool))return;
 const tree=f.tool==='why',m=inspect(f).m,nodes=tree?flatten(m.outcomes):m.items;
 const cards=target.querySelectorAll(tree?'g[data-causal-node]':'g[data-item-title]');
 for(const card of cards){
  const indices=nodes.flatMap((node,i)=>(tree?node.srcLine===+card.dataset.causalNode:node.title===card.dataset.itemTitle)?[i]:[]);
  if(indices.length!==1)continue;
  const i=indices[0],label=nodes[i].label||nodes[i].title;
  card.setAttribute('role','button');card.setAttribute('tabindex','0');
  card.setAttribute('aria-label','Edit '+label);
  card.classList.add('edit-card');
  // Native posters leave text inert. In a narrow Why outline, assumptions
  // contain only text and sit on top of the solution's larger background.
  if(tree){
   const {x,y,width,height}=card.getBBox();
   const hit=document.createElementNS('http://www.w3.org/2000/svg','rect');
   for(const [key,value] of Object.entries({x,y,width,height,fill:'transparent'}))hit.setAttribute(key,value);
   card.prepend(hit);
  }
  card.onclick=e=>{e.stopPropagation();editCard(f,n,i)};
  card.onkeydown=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();e.stopPropagation();editCard(f,n,i)}};
 }
}
function editCard(f,n,i){
 if(idx!==n)activate(n,false,false);
 const tree=f.tool==='why',m=inspect(f).m,node=(tree?flatten(m.outcomes):m.items)[i];
 const states=tree?(node.kind==='solution'?SOLUTION_STATUSES:node.kind==='assumption'?ASSUMPTION_STATUSES:null):['','doing','risk','blocked','done'];
 const child=tree&&childLineFor(f.source,node.srcLine);
 const field=tree?'label':'title';
 openDialog(tree?cap(node.kind):'Roadmap item',`<form class="card-form">
 <label>${cap(field)}${input(node[field],field)}</label>
 ${states?`<label>Status${select(Object.fromEntries(states.map(s=>[s,cap(s)||'Not started'])),node.status||'','data-key="status"')}</label>`:''}
 ${tree?'':`<label>Lane${input(node.lane,'lane')}</label><label>Note${input(node.note,'note')}</label>`}
 ${row(b('Source '+ic('code'),'line:'+node.srcLine,'link'),child?b('Add '+({outcome:'opportunity',opportunity:'solution',solution:'assumption'})[node.kind],'child:'+node.srcLine,'outline'):'','<button class="primary">Apply</button>')}
 </form>`);
 const form=modal.querySelector('form');
 form.onsubmit=e=>{
  e.preventDefault();
  try{
   let source=f.source;
   for(const el of form.querySelectorAll('[data-key]')){
    const key=el.dataset.key;
    if((node[key]??'')!==el.value)source=reviseItem({...f,source},i,key,el.value);
   }
   write(f,source);modal.close();update();
  }catch(err){$('#issue').textContent=err.message}
 };
}
function draw(n){
 const f=doc.figures[n],target=$('#plot'+n);
 if(!target)return;
 if(f.tool==='map')return mapSurface(target,f,n);
 if(f.tool==='paths')return pathsSurface(target,f,n);
 const fork=hasInteraction(f),exploring=fork&&!diagrams.has(f);
 const label=esc(catalog[f.tool].name);
 const name=mode==='edit'&&doc.brief?b(label+ic('edit',14),'editFig:'+n,'figure-name','title="Edit this figure"'):label;
 target.innerHTML=`<div class="figurebar">${row(small('Fig. '+num(n)),name)}
 ${row(fork?`<div class="toggle">${toggle(ic('fork',15)+' Explore','explore:'+n,exploring)+toggle('Figure','figure:'+n,!exploring)}</div>`:'',toolBtn('expand','enlarge:'+n,'View full figure'))}</div>
 ${exploring?scenario(f,n):canvas(f,n)}`;
 if(!exploring)bindCards(target,f,n);
}
function refreshForm(){
 const node=$('#form');
 const open=new Set([...node.querySelectorAll('details[open] > summary')].map(s=>s.textContent));
 node.innerHTML=form(current());
 for(const s of node.querySelectorAll('details > summary'))if(open.has(s.textContent))s.parentElement.open=true;
}
function update(keepFields=false){
 if(!doc)return;
 draw(idx);
 if($('#status'))$('#status').innerHTML=status(current());
 if(doc.brief)for(const [k,item] of doc.figures.entries()){
  const ref=$('#section'+k+' .related');
  if(ref)ref.outerHTML=related(item,k);
 }
 if(tab==='order'&&$('#margin'))$('#margin').outerHTML=margin();
 if(doc.brief)refreshActions();
 if(!keepFields&&$('#form')&&tab==='design'&&!$('#form').contains(document.activeElement))refreshForm();
 if($('#crumb'))$('#crumb').textContent=docTitle(doc);
 if($('#name'+idx))$('#name'+idx).textContent=title(current());
 if($('#editor')&&current().tool==='roadmap')editor(current()).instance.setHorizons(inspect(current()).m.horizons);
}
function prose(text,field,placeholder,cls='',k=-1){
 if(mode!=='edit'){
  const tag=cls==='h1'||cls==='h2'?cls:'div';
  return text?`<${tag} class="${cls}">${esc(text)}</${tag}>`:'';
 }
 return `<textarea rows="1" class="prose ${cls}" aria-label="${placeholder}" data-prose="${field}" data-n="${k}" placeholder="${placeholder}">${esc(text)}</textarea>`;
}
const notesByDraft=new WeakMap(),compositionUndo=new WeakMap();
function briefActions(){
 const n=unhandled(doc),pending=links(doc.figures).filter(e=>e.status!=='reviewed').length;
 return `<div class="brief-actions">${b('Shape the brief','compose')}${b('Review'+(pending?' · '+pending+' link'+(pending===1?'':'s'):'')+(n?' · '+n+' open':''),'feedback')}
 ${compositionUndo.has(doc)?b('Undo composition','undoCompose'):''}</div>`;
}
function refreshActions(){
 for(const el of all('.brief-actions'))el.outerHTML=briefActions();
 if(mode==='edit'&&doc.brief)annotate(doc,$('.document'));
}
function applyComposition({sections,...opening}){
 const active=current();
 const {title,subtitle,lead,closing}=doc;
 const original=doc.figures.map(f=>({f,heading:f.heading,body:f.body,caption:f.caption}));
 // Keep the original objects with their editors, history and link identities.
 // Only the prose and presentation order belong to this undo operation.
 compositionUndo.set(doc,()=>{
  Object.assign(doc,{title,subtitle,lead,closing});
  doc.figures=original.map(({f,...prose})=>Object.assign(f,prose));
 });
 Object.assign(doc,opening);
 doc.figures=sections.map(({index,...prose})=>Object.assign(doc.figures[index],prose));
 idx=doc.figures.indexOf(active);
 save();modal.close();display();
}
function panel(f,k,plan){
 const editing=mode==='edit',story=doc.brief;
 return `<section class="piece ${editing&&k===idx?'selected':''}" id="section${k}" tabindex="-1">
 ${story?prose(f.heading,'heading','Section heading','h2',k)+prose(f.body,'body','Write the argument around this figure…','bodytext',k):''}
 ${story&&editing?related(f,k):''}<figure><div id="plot${k}" class="plot"></div>
 <figcaption>${prose(f.caption,'caption','Add a takeaway…','caption',k)}</figcaption></figure>
 ${plan?sectionNav(plan,k,true):''}
 ${editing?spread(b(k===idx?'Editing '+catalog[f.tool].toolName+' source':ic('edit',15)+' Edit this figure','editFig:'+k,'link'),
 row(b('Save SVG','saveSvg:'+k,'link'),b('Save PNG','savePng:'+k,'link'))):''}
 </section>`;
}
function paper(plan){
 const edit=mode==='edit',story=doc.brief;
 return `<article class="paper ${story?'document':'standalone'}">
 ${story?`<div class="dochead">
 ${prose(doc.subtitle,'subtitle','Organisation / Period','kicker')}
 ${prose(doc.title,'title','Strategy title','h1')}
 ${prose(doc.lead,'lead','What decision do you want to make?','bodytext lead')}
 ${edit?briefActions():contentsList(plan,true)}
 </div>`:edit?'':`<h1>${esc(title(current()))}</h1>`}
 ${doc.figures.map((f,k)=>panel(f,k,plan)).join('')}
 ${story?prose(doc.closing,'closing','Decision, owner and next review…','bodytext closing'):''}
 ${edit?b(ic('plus')+(story?' Add figure':' Build a brief from this figure'),story?'add':'brief','insert'):''}
 </article>`;
}
function toolbar(){
 return `<div class="docbar">
 ${row(doc.brief?small(doc.figures.length+(doc.figures.length===1?' figure':' figures')):b(ic('back')+' My work','drafts','link'),'<span class="slash">/</span>',`<strong id="crumb">${esc(docTitle(doc))}</strong>`)}
 ${row(mode==='edit'?b(ic('code',15)+' Source','editFig:'+idx,'mobile link'):'',doc.brief?b(ic('play',15)+' Present','present','link'):mode==='edit'?b(ic('stack')+' Make a brief','brief','link'):'',
   mode==='edit'&&doc.brief?b(ic('plus')+' Add figure','add','outline'):'',
   mode==='read'?b('Print','print','outline'):'')}
 </div>`;
}
function present(){
 const f=current();
 return `<div class="show">
 ${spread(b(ic('left')+' Return to brief','read','link'),small(num(idx)+' / '+num(doc.figures.length-1)))}
 <section><div>${small(esc(doc.title))}<h1>${esc(f.heading||title(f))}</h1><p>${esc(f.body)}</p></div>
 <figure><div id="plot${idx}" class="plot"></div><figcaption class="caption">${esc(f.caption)}</figcaption></figure></section>
 <div class="pager">${toolBtn('left','prev','Previous slide')}${doc.figures.map((_,k)=>toggle(num(k),'slide:'+k,k===idx)).join('')}${toolBtn('right','next','Next slide')}</div></div>`;
}

let expanded=false;
const fileContent=d=>({format:'atlas/1',...d});
function sizeText(el){el.style.height='0';el.style.height=(el.scrollHeight+3)+'px'}
function redraw(){
 all('.prose').forEach(sizeText);
 all('.plot').forEach(p=>draw(Number(p.id.slice(4))));
 if($('#editor'))editor(current()).instance.view.requestMeasure();
}
function display(){
 clearTimeout(timer);
 document.body.dataset.mode=mode;
 document.title=(doc?docTitle(doc):mode==='drafts'?'My work':'Product figures')+' · Atlas';
 mast.innerHTML=header();
 $('.tools').prepend(appearance);
 $('.foot')?.prepend(reset);
 const plan=mode==='read'&&doc.brief?readingPlan(doc):null;
 page.innerHTML=mode==='gallery'?gallery():mode==='drafts'?drafts():mode==='present'?present():
  toolbar()+`<div class="workspace ${mode} ${expanded&&mode==='edit'?'wide':''}">${paper(plan)}${mode==='edit'?margin():''}</div>`;
 if(plan){
  if(!notesByDraft.has(doc))notesByDraft.set(doc,{author:'',notes:[]});
  mountBrief($('.paper'),plan,notesByDraft.get(doc));
 }
 if(mode==='edit'&&doc.brief)annotate(doc,$('.document'));
 setup();redraw();
}
const narrow=()=>matchMedia('(max-width: 900px)').matches;
function focusFigure(jump=false){
 const target=jump&&narrow()?$('#margin'):$('#section'+idx);
 target?.scrollIntoView({block:'start'});
}
function panelTab(next){
 tab=next;
 if(tab==='design'){diagrams.add(current());draw(idx)}
 $('#margin').outerHTML=margin();
 setup();
}
function activate(k,toSource=false,scroll=true){
 idx=k;
 $('.docbar .mobile').dataset.do='editFig:'+idx;
 all('.piece').forEach((p,i)=>{
  p.classList.toggle('selected',i===idx);
  const btn=p.querySelector('.piece > .spread [data-do^="editFig:"]');
  if(btn)btn.innerHTML=i===idx?'Editing '+tools[current().tool]+' source':ic('edit',15)+' Edit this figure';
 });
 panelTab(toSource?'dsl':tab);
 if(scroll)focusFigure(toSource);
 if(scroll&&toSource&&!narrow())editor(current()).instance.view.focus();
}
function revise(key,value){
 const f=current();
 if (key==='layout'){
  const next=setView(f,value);
  if(f.tool==='paths')pathsFor(f).s.page='figures';
  setLens(f,next);
  write(f,next.source);save();
 }else if(key==='level'||key==='target'){
  if(value)f[key]=key==='target'?Date.parse(value)/86400000:Number(value);
  else delete f[key];
  save();
 }else write(f,setting(f.source,key,value,f.tool));
 diagrams.add(f);
 // Blur fires change before the next field receives focus. Keep that field mounted.
 clearTimeout(timer);
 update(true);
 if(['palette','layout','level','target','preset'].includes(key))refreshForm();
}
function editValue(el){
 const f=current();
 try{
  write(f,reviseItem(f,+el.dataset.point,el.dataset.field,el.value));
  update();
 }catch(err){msg(err.message);$('#form').innerHTML=form(f)}
}
async function copy(text,label){
 try{await navigator.clipboard.writeText(text);if(modal.open){$('#issue').className='ok';$('#issue').textContent=label+' copied'}else msg(label+' copied')}
 catch{
  openDialog('Copy '+label,'<textarea readonly rows="12" aria-label="Text to copy">'+esc(text)+'</textarea>');
  modal.querySelector('textarea').select();
 }
}
function exportsDialog(){
 const option=(name,cmd)=>b(name+ic(cmd.startsWith('copy')?'copy':'download'),cmd,'option');
 openDialog('Export',`<p>Figure ${num(idx)} · ${esc(title(current()))}</p>
 ${option('Copy raw DSL','copy')+option('Download source · .dsl','downloadDsl')}
 ${option('Vector image · .svg','saveSvg:'+idx)+option('Image · .png','savePng:'+idx)}
 ${current().tool==='paths'?b('Choose opening view '+ic('out'),'publishing:'+idx,'option'):''}
 ${option('Standalone figure · .html','portable:'+idx)+b('Copy offline embed '+ic('copy'),'embed:'+idx,'option')}
 <p>${doc.brief?'Entire brief':'Figure with settings'}</p>
 ${option('Copy Atlas link','copyLink')+option('Copy Markdown with DSL','copyMd')+option('Save editable Atlas file · .json','downloadDoc')}
 ${doc.brief?option('Offline strategy brief · .html','briefHTML')+option('Review copy with feedback · .html','reviewHTML'):''}
 <p class="quiet">Links, Markdown, HTML and embeds contain the source. Trial answers stay private. Use the Atlas file to keep all settings and prose.</p>`);
}
async function saveImage(k,png){
 const f=doc.figures[k],name=slugify(title(f),f.tool);
 await fonts;
 const raw=publishImage(f,context(1200));
 const svg=embedChapterFonts(raw);
 return deliverImage(svg,name,png);
}
function deliverImage(svg,name,png){
 if(!png)return download(name+'.svg',new Blob([svg],{type:'image/svg+xml'}));
 svgToCanvas(svg,canvas=>canvas.toBlob(blob=>blob?download(name+'.png',blob):msg('Could not create the image. Try SVG.')),()=>msg('Could not create the image. Try SVG.'));
}

function language(tool){
 const f=doc&&current().tool===tool?current():specimen(tool);
 openDialog('DSL guide',`<div class="switch">${ids.map(id=>toggle(tools[id],'guide:'+id,id===tool)).join('')}</div>
 <p>${guide[tool]}</p>
 <pre>${esc(fence(f))}</pre>
 ${row(b(ic('copy')+' Copy block','block:'+tool,'outline'),b('Copy assistant brief','agent:'+tool,'primary'))}
 <p>The brief includes the grammar and the model above. Revise the text with an assistant, then import the returned block.</p>
 <h4>From the repository</h4><pre>node atlas/atlas.mjs ${tool} &lt; figure.dsl
node atlas/atlas.mjs ${tool} --describe
node atlas/atlas.mjs ${tool} --set palette=sage --source &lt; figure.dsl
node atlas/atlas.mjs ${tool} --markdown &lt; figure.dsl</pre>
 ${tool==='paths'?`<h4>Programmatic edits & offline export</h4>
 <p>Set a decision field with its short name. The output uses the same authored plan as Ripple, with no trial answers.</p>
 <pre>node atlas/atlas.mjs paths --set decision.${esc(inspect(f).m.decisions[0]?.name||'pilot')}.owner=Discovery --source &lt; figure.dsl
node atlas/atlas.mjs paths --svg &lt; figure.dsl &gt; paths.svg
node atlas/atlas.mjs paths --html &lt; figure.dsl &gt; paths.html</pre>`:''}
 <p>Use <code>--link</code> for a local preview path. The default JSON check exits with 1 on warnings and 2 on invalid input.</p>
 <a href="/DSL.md" target="_blank" rel="noopener">Full syntax reference ↗</a>`,'manual');
}
async function agent(f){
 const response=await fetch('/DSL.md');
 if(!response.ok)throw Error('Could not load the DSL reference.');
 const brief=assistantBrief(await response.text(),{tool:f.tool,name:tools[f.tool],url:location.origin+'/'+f.tool+'/'});
 if(!brief)throw Error('Could not find the grammar.');
 const styles=f.tool==='paths'?'Supported style values here are '+Object.keys(views.paths).join(', ')+'.\n':'';
 return copy(brief+styles+fence(f)+'\nKeep the opening Atlas fence, unrelated settings, comments and IDs. Return one complete source block.\nChange requested:\n','Assistant brief');
}
async function command(code){
 const [cmd,arg]=code.split(':'),k=Number(arg),f=doc&&current();
 const v=arg&&ids.includes(arg)&&f?.tool!==arg?specimen(arg):f;
 switch(cmd){
 case 'gallery':case 'drafts':case 'read':case 'edit':case 'present':return navigate(cmd);

 case 'close':return modal.close();
 case 'start':return newWork([specimen(arg)]);
 case 'filter':group=arg;display();$('.categories [aria-pressed=true]').focus({preventScroll:true});return;
 case 'example':{
  let figures=lanternIds.map(specimen);
  for(let j=1;j<figures.length;j++)figures=connect(figures,j-1,j);
  return newWork(figures,{...example,brief:true},'read');
 }
 case 'follow':modal.close();return mode==='edit'?activate(k,true):$('#section'+k).scrollIntoView({block:'start'});
 case 'review':return review(...arg.split(',').map(Number));
 case 'accept':{const [a,t,apply]=arg.split(',');return accept(+a,+t,apply)}
 case 'unlink':{
  const next=disconnect(f,arg);
  if(next.from)f.from=next.from;else delete f.from;
  save();display();return;
 }
 case 'resume':case 'readDraft':return navigate(cmd==='resume'?'edit':'read',works[k].id);
 case 'duplicate':{
  const {figures,...opts}=structuredClone(works[k]);
  return newWork(figures,opts);
 }
 case 'removeDraft':return openDialog('Remove draft?',`<p>Remove “${esc(docTitle(works[k]))}” from this tab?</p>${row(b('Cancel','close','outline'),b('Remove','delete:'+k,'primary'))}`);
 case 'delete':forgetFeedback(works[k]);works.splice(k,1);save();modal.close();return display();
 case 'guide':return language(arg||f?.tool||'paths');
 case 'agent':return agent(v);
 case 'block':return copy(fence(v),'Markdown block');
 case 'import':case 'replace':return imports(cmd);
 case 'appendSource':return imports('append');
 case 'brief':makeBrief();tab='order';display();window.scrollTo(0,0);return;
 case 'compose':return compose(doc,{modal,openDialog,apply:applyComposition});
 case 'undoCompose':{
  compositionUndo.get(doc)?.();compositionUndo.delete(doc);
  idx=doc.figures.indexOf(f);
  save();return display();
 }
 case 'feedback':return showFeedback(doc,{modal,openDialog,update:refreshActions,jump(action,a,t){
  modal.close();
  if(action==='link')return review(a,t);
  if(action==='repair')tab='order';
  activate(a,false,false);
  const details=$('#section'+a+' .editor-notes');
  if(details&&action==='jump')details.open=true;
  focusFigure(action==='repair');
 }});
 case 'add':return chooser();
 case 'append':return append(specimen(arg));
 case 'clone':{
  const [j,n]=arg.split('-');return append(separate(works[j].figures[n]));
 }
 case 'earlier':case 'later':case 'detach':{
  compositionUndo.delete(doc);
  const [moving]=doc.figures.splice(k,1);
  if(cmd==='detach')idx=Math.min(k,doc.figures.length-1);
  else{idx=cmd==='earlier'?k-1:k+1;doc.figures.splice(idx,0,moving)}
  save();display();focusFigure();return;
 }
 case 'select':case 'editFig':return activate(k,cmd==='editFig');
 case 'prev':case 'next':case 'slide':
  idx=(cmd==='slide'?k:idx+(cmd==='prev'?-1:1)+doc.figures.length)%doc.figures.length;
  display();return window.scrollTo(0,0);
 case 'tab':return panelTab(arg);
 case 'wide':expanded=!expanded;panelTab('dsl');$('.workspace').classList.toggle('wide',expanded);redraw();return;
 case 'undo':return undo(f);
 case 'baseline':return saveBaseline(f);
 case 'palette':return revise('palette',arg);
 case 'line':modal.close();return sourceLine(f,idx,k);
 case 'child':{
  const child=childLineFor(f.source,k);
  if(!child)return;
  const lines=f.source.split('\n');lines.splice(child.afterLine+1,0,child.newLine);
  write(f,lines.join('\n'));modal.close();update();
  const index=flatten(inspect(f).m.outcomes).findIndex(node=>node.srcLine===child.afterLine+1);
  if(index>=0)return editCard(f,idx,index);
  return;
 }
 case 'copy':return copy(f.source,'DSL');
 case 'extract':return newWork([separate(f)]);
 case 'copyLink':{
  const url=location.origin+location.pathname+'#open/'+await encodeHash(fileContent(doc));
  if(url.length>=6000)throw Error('This draft is too long for a link. Save the editable Atlas file instead.');
  return copy(url,'Atlas link');
 }
 case 'copyMd':return copy(markdown(doc),'Markdown');
 case 'tool':return openNative(f,false);
 case 'toolCopy':return openNative(f,true);
 case 'applyNative':return applyNative(f);
 case 'forkNative':return asNew(proposal.next);
 case 'ownPlan':return newWork([{tool:'paths',source:starterFor(asOf),view:'ripple',heading:'',body:'',caption:''}]);
 case 'copyImage':{
  if(!navigator.clipboard?.write||!window.ClipboardItem)throw Error('Clipboard images are unavailable. Use Save PNG.');
  const file=fonts.then(()=>new Promise((resolve,reject)=>{
   const image=embedHouseFont(publishImage(doc.figures[k],context(1200)));
   svgToCanvas(image,canvas=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Could not encode PNG.'))),
     err=>reject(Error(err.detail)));
  }));
  await navigator.clipboard.write([new ClipboardItem({'image/png':file})]);
  $('#issue').className='ok';$('#issue').textContent='PNG copied';return;
 }
 case 'publishing':return publishing(k);
 case 'poster':{
  const [n,view]=arg.split(',');
  if(view==='ripple')doc.figures[n].view='ripple';else delete doc.figures[n].view;
  save();draw(+n);return publishing(+n);
 }
 case 'briefHTML':case 'reviewHTML':case 'article':case 'embed':case 'portable':return exportInteractive(k,cmd);
 case 'export':return exportsDialog();
 case 'downloadDsl':return download(slugify(title(f),f.tool)+'.dsl',new Blob([f.source],{type:'text/plain'}));
 case 'downloadDoc':return download(slugify(docTitle(doc),'strategy')+'.atlas.json',new Blob([JSON.stringify(fileContent(doc),null,2)],{type:'application/json'}));
 case 'saveSvg':case 'savePng':return saveImage(k,cmd==='savePng');
 case 'print':return window.print();
 case 'enlarge':return openDialog(title(doc.figures[k]),'<div class="large">'+publishImage(doc.figures[k],context(Math.max(850,innerWidth*.88)))+'</div>','full');
 case 'answer':{
  const [n,j,value]=arg.split(','),item=doc.figures[n];
  const {questions,active}=trial(item,trialsFor(item),asOf);
  const id=questions[j].id;
  if(value)active.set(id,value);else active.delete(id);
  trials.set(item,active);draw(Number(n));return;
 }
 case 'clear':trials.delete(doc.figures[k]);return draw(k);
 case 'explore':diagrams.delete(doc.figures[k]);return draw(k);
 case 'figure':diagrams.add(doc.figures[k]);return draw(k);
 case 'jump':return focusFigure();
 }
}
document.addEventListener('click',event=>{
 const btn=event.target.closest('[data-do]');
 if(!btn)return;
 const cmd=btn.dataset.do;
 command(cmd).then(()=>{
  if(!btn.isConnected&&/^(answer|figure|explore|tab|palette):/.test(cmd))
   document.querySelector('[data-do="'+cmd+'"]')?.focus({preventScroll:true});
 }).catch(err=>{if(modal.open){$('#issue').className='bad';$('#issue').textContent=err.message}else msg(err.message)});
});
document.addEventListener('focusin',e=>{
 const n=Number(e.target.dataset.n);
 if(e.target.matches('[data-prose]')&&n>=0&&n!==idx)activate(n,false,false);
});
document.addEventListener('input',e=>{
 const el=e.target;
 if(!el.matches('[data-prose]'))return;
 const n=Number(el.dataset.n);
 (n===-1?doc:doc.figures[n])[el.dataset.prose]=el.value;
 if(compositionUndo.delete(doc))refreshActions();
 else if(doc.brief&&unhandled(doc))annotate(doc,$('.document'));
 sizeText(el);save();$('#crumb').textContent=docTitle(doc);
});
document.addEventListener('change',async e=>{
 const el=e.target;
 if(el.id==='baseline')selectBaseline(current(),el.value);
 if(el.id==='connect'&&el.value!==''){review(+el.value,idx);el.value=''}
 if(el.dataset.setting)try{revise(el.dataset.setting,el.value)}catch(err){msg(err.message);$('#form').innerHTML=form(current())}
 if(el.dataset.field)editValue(el);
 if(el.id==='file'&&el.files[0])$('#raw').value=await el.files[0].text();
});
document.addEventListener('keydown',e=>{
 if(modal.open||mode!=='present'||e.target.matches('input,select,textarea'))return;
 if(e.key==='ArrowLeft')command('prev');
 if(e.key==='ArrowRight')command('next');
 if(e.key==='Escape')command('read');
});
new MutationObserver(()=>{redraw();if($('#form')&&tab==='design')refreshForm()})
 .observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
// Back may restore an editor frozen before a later tab-local revision.
window.addEventListener('pageshow',e=>{
 if(e.persisted)try{if((sessionStorage.getItem(key)||'[]')!==JSON.stringify(works))location.reload()}catch{}
});
window.addEventListener('hashchange',route);
let resizing;
window.addEventListener('resize',()=>{cancelAnimationFrame(resizing);resizing=requestAnimationFrame(redraw)});
route();
fonts.then(redraw);
