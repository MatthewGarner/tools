import {viewPicker,previewFigure} from './view-picker.js';
import {visit,remember,pending,consume,destination} from '../assets/volvelle-link.js';
import {sameModel,changedLines,operations} from './operations.js';
import {advancedSettings} from './design.js';
import {prepare,prepareDocument,ready,helpers,editors,forTool,comparable,reviseItem,check,render} from './editors.js';
import {snapStore} from '../assets/snapshots.js';
import {workToken} from '../assets/work-reference.js';
import {readDocument,connect,disconnect,cleanDraft,links} from './document.js';
import {estimate} from './engine.js';
import {readingPlan,contentsList,sectionNav} from './brief.js';
import {mountBrief} from './brief-reader.js';
import {compose} from './compose.js';
import {briefAppearance,restorable,styleFigures} from './brief-style.js';
import {showFeedback,unhandled,annotate,forgetFeedback} from './feedback-inbox.js';
import {icon as ic,illustration} from './art.js';
import {$,all,modal,esc,num,b,toolBtn,small,row,spread,toggle,key,works,msg,title,docTitle,displayPage} from './gallery.js';
import {catalog,ids,lanternIds,example,specimen,guide} from './catalog.js';
import {fromState,toolState,figureViews,views,fence,today,markdown} from './notation.js';
import {encodeHash,decodeHash} from '/assets/series.js';
import {assistantBrief} from '/assets/assistant-brief.js';
import {themeColors,measure,download,svgToCanvas,slugify} from '/assets/app-common.js';
import {loadChapterFonts,embedChapterFonts} from '/assets/chapter-font-loader.js';
import {loadHouseFont,embedHouseFont} from '/assets/house-font.js';
const {inspect,setting,setView,trial,compare,nativeFigure,nativeEdit,choices,adopt}=operations(forTool,helpers);
// WebKit caches SVG widths by text and font. Before the faces are installed
// that would pin a fallback width even after a redraw, clipping narrow labels.
let figureMeasure=estimate;
const fonts=Promise.all([loadChapterFonts(),loadHouseFont()]).then(()=>document.fonts.ready).then(()=>{figureMeasure=measure});
const cap=t=>t.charAt(0).toUpperCase()+t.slice(1);
const select=(options,v,attr)=>`<select ${attr}>${Object.entries(options).map(([key,label])=>`<option value="${esc(key)}" ${key===String(v)?'selected':''}>${esc(label)}</option>`).join('')}</select>`;
const input=(text,key,opts='')=>`<input data-key="${key}" value="${esc(text)}" ${opts}>`;
const tools=Object.fromEntries(ids.map(id=>[id,catalog[id].name]));
let doc,idx=0,mode=document.body.dataset.mode||'gallery',tab='dsl',pendingFrame;
const editorsByFigure=new WeakMap();
let trials=new WeakMap(),explorations=new WeakSet();
function save(){
 try{sessionStorage.setItem(key,JSON.stringify(works));return true}
 catch{msg('Tab storage unavailable. Download this draft to keep your changes.');return false}
}
const current=()=>doc.figures[idx];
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
export async function route(){
 const target=location.hash;
 const [to,id,hash,token]=target.slice(1).split('/');
 if(/^#work=[a-f0-9]{32}$/.test(target)){
  try{
   const {loadFile}=await import('../assets/browser-work.js');
   if(target!==location.hash)return;
   const raw=localStorage.getItem('mg:file:1:document:'+target.slice(6));
   const {figures,meta}=cleanDraft(loadFile(raw,'document').body);
   history.replaceState(null,'',location.pathname+location.search);
   newWork(figures,meta);
   msg('Opened a separate tab draft. Export to save another copy.');
   return;
  }catch{msg('Could not open this copy. Check Your work or Backup.')}
 }
 if(to==='from'){
  const original=destination(works,pending(token,id));
  if(ids.includes(id))await prepareDocument(original?.doc.figures||[{tool:id}],true);
  if(target!==location.hash)return;
  history.replaceState(null,'',location.pathname+location.search);
  try{return await receive(id,hash,token)}
  catch{msg('Couldn’t open that figure. Import its source or model link.')}
 }
 if(to==='lantern'||to==='open'){
  history.replaceState(null,'',location.pathname+location.search);
  if(to==='lantern')return command('example');
  try{
   const {figures,meta}=cleanDraft(await decodeHash(id||''));
   return newWork(figures,meta,'read');
  }catch{msg('This Volvelle link is incomplete. Try importing the source.')}
 }
 const next=works.find(w=>w.id===id);
 if(next){
  // Only the current drawing and its editor block opening the document.
  // Each remaining family loads in parallel once its section has a host.
  const active=doc===next?Math.min(idx,next.figures.length-1):0;
  await prepare(next.figures[active].tool,to==='edit');
  if(target!==location.hash)return;
 }
 if(doc!==next){idx=0;expanded=false;tab='dsl';trials=new WeakMap();explorations=new WeakSet();}
 if(doc!==next||to==='edit')previews=new WeakMap();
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
 location.assign(native+'?volvelle='+trip.id+'#'+hash);
}

function lens(f){
 const state=toolState(f);
 if(f.tool==='timeline')return state.view==='forecast'?
  ['Forecast',state.level&&state.level+'%',state.target!=null&&Math.abs(state.target)<=100000000&&new Date(state.target*86400000).toISOString().slice(0,10)].filter(Boolean).join(' · '):'Timeline';
 return figureViews(f.tool)[f.view||inspect(f).view]||'';
}
function reviewNative(before,next){
 const {line,removed,added}=changedLines(before.source,next.source);
 const lines=(rows,tag,sign)=>rows.map(s=>`<${tag}>${sign} ${esc(s)}</${tag}>`).join('');
 const message=doc.brief?'Only this figure will change. The rest of your document stays as written.':'Review the changes before updating your figure.';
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
 if(!id)return newWork([{heading:'',body:'',caption:'',...incoming}],{brief:true,title:title(incoming)});
 const dest=destination(works,consume(id,tool));
 if(!dest){
  msg('The original is unavailable or changed. Opened a new figure.');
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
 if(undoableStyle()?.some(e=>e.figure===f&&e.before.source!==e.next.source))return undoBriefStyle();
 const change=applied.get(f);
 if(change&&sameModel(f,change.next)){
  if(f.source!==change.old.source)editor(f).instance.undo();
  setLens(f,change.old);applied.delete(f);save();
 }else if(!editor(f).instance.undo())msg('No earlier source edit');
 update();
}

const light=()=>document.documentElement.dataset.theme==='light';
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
 openDialog(replacing?'Update this figure':'Import a figure',`<p>Paste DSL, Markdown, a Volvelle link or a link from the original tool. Links are decoded here. A source update is undoable.</p>
 <form id="incoming" data-how="${how}">
 <label>Language for plain text${select(tools,tool,'name="tool" '+(replacing?'disabled':''))}</label>
 <textarea id="raw" name="source" rows="10" placeholder="Paste source or a tool link…" aria-label="Import source" spellcheck="false"></textarea>
 ${spread(`<label class="loadfile">${ic('upload')} Choose file<input type="file" id="file" accept=".txt,.dsl,.md,.json"></label>`,`<button class="primary">${replacing?'Apply to figure':'Import'} ${ic('arrow')}</button>`)}
 </form>${how==='import'?'<p class="quiet">You can also reopen a complete .volvelle.json file or Volvelle Markdown document.</p>':''}`);
}
async function append(f){
 const owner=doc,picker=modal.firstElementChild;
 await prepare(f.tool,true);
 // Closing or replacing the picker while a language loads cancels the add.
 if(doc!==owner||mode!=='edit'||!modal.open||modal.firstElementChild!==picker)return;
 insertFigure(f);
}
function insertFigure(f){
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
     explorations.delete(current());trials.delete(current());
     modal.close();write(current(),f.source);update();save();return;
   }
   const fresh={heading:'',body:'',caption:'',...f};
   if(how==='append')await append(separate(fresh));else newWork([fresh]);
 }catch(err){$('#issue').textContent=err.message}
});

// Source and storage are current inside the editor transaction. Wait only
// until the next frame for layout, coalescing changes within the same frame.
function cancelPreview(){
 if(pendingFrame!=null)cancelAnimationFrame(pendingFrame);
 pendingFrame=null;
}
function queuePreview(f){
 if(!doc||current()!==f||pendingFrame!=null)return;
 pendingFrame=requestAnimationFrame(()=>{
  pendingFrame=null;
  if(doc&&mode==='edit'&&current()===f)update();
 });
}
// Keep a CodeMirror instance per figure. Reattaching the editor preserves selection and history.
function editor(f){
 let unit=editorsByFigure.get(f);
 if(!unit){
  const host=document.createElement('div');host.className='code';
  const instance=editors[f.tool]({parent:host,doc:f.source,onChange(){
   f.source=instance.getText();
   // Raw edits, including those made by an assistant, may change dependencies.
   // Reveal the authored rendering and discard answers for the previous model.
   explorations.delete(f);trials.delete(f);
   if(styling)return;
   save();queuePreview(f);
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
 ${Object.entries(helpers.paths.questions).map(([key,name])=>`<label>${name}${input(t[key]||'',key,fields(i,key))}</label>`).join('')}</details>`).join('');
 if(f.tool==='why')return `<details><summary>Tree labels & statuses</summary>
 ${helpers.why.flatten(m.outcomes).map((node,i)=>`<label>${cap(node.kind)}${input(node.label,'label',fields(i,'label'))}
 ${node.status?menu(node.kind==='solution'?helpers.why.SOLUTION_STATUSES:helpers.why.ASSUMPTION_STATUSES,node.status,i,'status'):''}</label>`).join('')}</details>`;
 if(f.tool==='roadmap')return `<details><summary>Work status</summary>
 ${m.items.map((t,i)=>`<label>${esc(t.title)}${menu(['','doing','blocked','risk','done'],t.status,i,'status')}</label>`).join('')}</details>`;
 return `<details open><summary>Point positions</summary>${m.items.map((t,i)=>`<label>${esc(t.label)}<span class="coords">${['x','y'].map(k=>`<span>${k}</span><input type="number" min="0" max="100" step="any" ${fields(i,k)} aria-label="${esc(t.label)} ${k}" value="${t[k]??''}">`).join('')}</span></label>`).join('')}</details>`;
}
// Selection is local to this editing session. Only an explicit save writes
// the original tool's snapshot store. An export never reads this store.
const selections=new WeakMap();
function baselines(tool){
 if(!comparable.has(tool))return [];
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
 if(!comparable.has(f.tool))return '';
 const rows=baselines(f.tool);
 const options={'':'Current source',...Object.fromEntries(rows.map(r=>[workToken(r),r.label]))};
 return `<details class="baseline" ${baseline(f)||inspect(f).view==='review'?'open':''}><summary>Compare with a baseline</summary>
  <label>${tools[f.tool]} snapshots${select(options,selections.get(f),'id="baseline"')}</label>
  ${b('Save current baseline','baseline','link')}
  <p>Shared with ${tools[f.tool]} on this device. Only the editor shows comparisons. Exports keep the current source.</p></details>`;
}
function selectBaseline(f,token){
 if(token)selections.set(f,token);else selections.delete(f);
 explorations.delete(f);update();$('#form').innerHTML=form(f);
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
async function stylePanel(){
 const {prepareStyle,showStyle}=await import('./brand-panel.js');
 await Promise.all([prepareStyle(),fonts]);
 return showStyle;
}
async function editStyle(f){
 const showStyle=await stylePanel();
 if(current()!==f||mode!=='edit'||modal.open)return;
 showStyle({modal,figure:f,figures:doc.figures,forTool,toolNames:tools,context,openDialog,apply(profile,all){
  if(f!==current())throw Error('Reopen the style panel for this figure.');
  if(all)return applyBriefStyle(profile);
  const next=forTool(f.tool).withBrand(f,profile);
  write(f,next.source);modal.close();update(true);refreshForm();
  $('#form [data-do="style"]')?.focus({preventScroll:true});
 }});
}
function form(f){
 const inspection=inspect(nativeFigure(f)),{m,view,p}=inspection;
 let layout='';
 const isExtension=!lanternIds.includes(f.tool);
 if(f.tool==='map'){
  layout=`<label>Map preset${select({'':'Custom axes',...Object.fromEntries(helpers.map.PRESET_NAMES.map(k=>[k,cap(k)]))},m.preset||'','data-setting="preset"')}</label>`;
 }else if(Object.keys(views[f.tool]).length>1){
  layout=`<label>Figure view${select(figureViews(f.tool),f.view||view,'data-setting="layout"')}</label>`;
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
 const brand=forTool(f.tool).readBrand(f);
 const detail=[brand['display-font'],brand['body-font'],brand['number-font'],brand.palette&&cap(brand.palette)].filter(Boolean).join(' · ');
 return `<div class="settings">
 ${b('<span aria-hidden="true">Aa</span><div><strong>Type &amp; colour</strong><span>'+esc(detail||(brand.ink||brand.paper||brand.accent?'Custom colours':'Figure defaults'))+'</span></div>'+ic('arrow'),'style','style-launch')}
 ${text('title','Title')}${layout}${snapshotPanel(f)}
 ${f.tool==='roadmap'?text('headline','Headline'):''}
 ${f.tool==='paths'?text('today','Evaluate on · YYYY-MM-DD'):''}
 ${f.tool==='roadmap'?text('date','Date')+text('wip','Work in progress limit')+`<label>Register grouping${select({lane:'Lane',outcome:'Outcome',status:'Status',owner:'Owner'},m.group,'data-setting="group"')}</label>`:''}
 ${advancedSettings(f,inspection)}
 ${isExtension?'<p>'+guide[f.tool]+'</p>':contents(f,m)}
  <p class="quiet">Settings edit the DSL. ${f.tool==='why'?'The opportunity tree view travels with the Markdown block and Volvelle file. ':''}Use Source for the full syntax.</p>
 </div>`;
}
// Findings for the writer. Reading, presenting and exporting leave them out.
function authorNotes(notes){
 if(!notes.length)return '';
 return `<section class="author-notes" aria-label="Notes for you"><strong>Notes for you</strong><span>${notes.some(n=>n.inFigure)?'Only the line you chose is in your figure.':'Your figure leaves these out.'}</span>
 ${notes.map(n=>`<p>${n.line?'Line '+n.line+' · ':''}${esc(n.message)}${n.inFigure===undefined?'':b(n.inFigure?'Remove from figure':'Show in figure','verdict:'+(n.inFigure?'':'auto'),'link')}</p>`).join('')}</section>`;
}
function status(f){
 const {warnings:w,notes}=check(f,{today:asOf,baseline:baseline(f)});
 return (w.length?`<details class="alerts"><summary>${w.length} source warning${w.length===1?'':'s'}</summary>${w.map(t=>'<p>'+esc(t)+'</p>').join('')}</details>`:
  `<div class="ok">${ic('saved',15)} No source warnings</div>`)+authorNotes(notes);
}
function margin(){
 const f=current(),t=catalog[f.tool];
 return `<aside id="margin">
 ${b(ic("up")+" Back to figure","jump","mobile link")}
 ${spread(b('Edit in '+t.name+' '+ic('arrow',15),'tool','link native-edit','title="Review changes on return to Volvelle"'),row(toolBtn('undo','undo','Undo source edit'),toolBtn('expand','wide','Expand source')))}
 <div class="switch">${toggle(ic('code')+' Source','tab:dsl',tab==='dsl')+toggle(ic('tune')+' Design','tab:design',tab==='design')+toggle(ic('list')+' Outline','tab:order',tab==='order')}</div>
 ${tab==='order'?outline():`<div id="editor" ${tab!=='dsl'?'hidden':''}></div>
 <div id="form">${tab==='design'?form(f):''}</div>
 <div id="status">${status(f)}</div>
 <div class="source-actions">
 ${b(ic('copy',15)+' Copy DSL','copy','link')+b(ic('upload',15)+' Import','replace','link')+b('Guide '+ic('code',15),'guide','link')}
 </div>
 <details class="agent"><summary>Write with an assistant</summary>
 <p>Copy the grammar and current source. Paste the revised block via Import. No data is sent from Volvelle.</p>
 ${b('Copy assistant prompt','agent','outline')}
 </details>
 ${f.tool==='paths'?b(ic('plus')+' Start a new plan','ownPlan','link'):''}
 <p class="quiet">Choose Edit in ${t.name} for all its controls. Return with ← Volvelle to review changes. Only source and figure settings travel.</p>
 ${b('Open a separate copy '+ic('out',15),'toolCopy','link')}`}
 </aside>`;
}
function related(f,k,edges){
 if(!f.from)return '';
 return `<div class="related">Builds on ${(edges||links(doc.figures)).filter(e=>e.to===k).map(e=>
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
 <p>${a.tool==='paths'&&f.tool==='roadmap'?'Use the Roadmap action in Conditional plan to create a separate delivery outcome. ':''}Keep the current wording to track changes without copying anything.</p>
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
 ${row(k?toolBtn('up','earlier:'+k,'Move figure earlier'):'',k<doc.figures.length-1?toolBtn('down','later:'+k,'Move figure later'):'',doc.figures.length>1?toolBtn('trash','detach:'+k,'Remove from document'):'')}
 </div>`).join('')}
 ${b(ic('plus')+' Add figure','add','outline')}${references()}
 ${doc.brief?b('Copy selected figure to Drafts','extract','link'):''}
 ${doc.brief?b('Present as slides '+ic('play'),'present','link'):b('Make a document','brief','link')}
 </div>`;
}
function context(width,minimum=310){
 return {width:Math.max(minimum,Math.round(width)),theme:light()?'light':'dark',dark:!light(),colors:themeColors(),measure:figureMeasure,today:asOf};
}
const trialsFor=f=>trials.get(f)||new Map();
const hasInteraction=f=>f.tool==='roadmap'&&trial(f,trialsFor(f),asOf).questions.some(q=>!q.fixed&&!q.disabled);
// A reader can look at a different projection without changing the document,
// its exports, or the state used to explore outcomes.
let previews=new WeakMap();
function displayFigure(f){
 return mode==='edit'?f:previewFigure(f,previews.get(f));
}
function figurePicker(f,n,saved,dialog){
 const author=mode==='edit';
 return viewPicker(document,f.tool,saved,value=>{
  if(author){
   if(idx!==n)activate(n,false,false);
   revise('layout',value);
  }else{
   previews.set(f,value);
   draw(n);
  }
  dialog?.(n);
  const scope=dialog?modal:$('#plot'+n);
  scope.querySelector('.vvl-picker select')?.focus({preventScroll:true});
 },{author,current:author?saved:previews.get(f)||saved});
}
function enlarge(n){
 const f=doc.figures[n],shown=displayFigure(f);
 const {svg,view}=render(shown,context(Math.max(850,innerWidth*.88)));
 openDialog(title(f),'<div class="large">'+svg+'</div>','full');
 const picker=figurePicker(f,n,f.view||(!previews.has(f)?view:inspect(f).view),enlarge);
 if(picker)modal.querySelector('.large').before(picker);
}
function canvas(f,n){
 try{
  const target=$('#plot'+n),width=target?.clientWidth||800;
  // On a 320px phone the paper inside the studio gutters is only 286px.
  // Measure the drawing there so the smallest labels retain their font size.
  const {svg,view}=render(displayFigure(f),{...context(width,260),article:true,prefix:'figure-'+n,baseline:baseline(f)});
  return {html:`<div class="native">${svg}</div>`,view};
 }catch(e){return {html:'<p class="bad">'+esc(e.message||'Review this figure in source.')+'</p>'}}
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
 const {plan,newState}=helpers.paths;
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
 host.innerHTML=`<div class="figurebar">${row(small('Fig. '+num(n)),edit?b(tools[f.tool]+' '+ic('edit',14),'editFig:'+n,'figure-name'):tools[f.tool])}
 ${toolBtn('expand','enlarge:'+n,'View full figure')}</div><div class="map-surface"></div>`;
 helpers.map.mountMap(host.lastElementChild,f.source,{edit,context:context(host.clientWidth),state:edit?parts.edit:parts.read,message:msg,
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
 const {authorFor,receiptImage,mount}=helpers.paths;
 const editing=mode==='edit',ctx=context(host.clientWidth);
 const {model,s}=pathsFor(f);
 const saved=f.view||inspect(f).view,shown=displayFigure(f);
 const picker=figurePicker(f,n,saved);
 const title=b(tools[f.tool]+' '+ic('edit',15),'editFig:'+n,'link');
 host.innerHTML=(editing?`<div class="path-head">${row(small('Fig. '+num(n)),title)}${row(
  b('Export','publishing:'+n,'link'),
  toolBtn('expand','enlarge:'+n,'View published figure'))}</div>`:'')+'<div class="p-surface"></div>';
 const surface=host.lastElementChild;
 if(editing)host.querySelector('.path-head').lastElementChild.before(picker);
 const activateEditor=()=>{if(idx!==n)activate(n,false,false)};
 const api={
  figure:nativeFigure(f),model,message:msg,engine:forTool('paths'),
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
  async create(source){
   const derived={tool:'roadmap',source,caption:'',body:'',heading:'Delivery outcome'};
   if(!doc.brief)return newWork([derived]);
   try{await prepare('roadmap',true)}catch(error){msg(error.message);return}
   if(mode!=='edit'||doc.figures[n]!==f)return;
   const next=connect([...doc.figures,derived],n,doc.figures.length);
   f.id=next[n].id;insertFigure(next.at(-1));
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
  picker,author:editing?authorFor(api):null,poster:!editing&&shown.view!=='ripple'?publishImage(shown,{...ctx,article:true}):null};
 mount(surface,model,s,options);
}
function publishing(n){
 const f=doc.figures[n];
 openDialog('Publish a figure',`<p>Choose the opening figure for the document, SVG and PNG. The published plan excludes temporary answers.</p>
 <div class="p-proof">${publishImage(f,context(820))}</div>
 ${row(b('Save SVG','saveSvg:'+n,'outline'),b('Save PNG','savePng:'+n,'outline'),b('Copy PNG','copyImage:'+n,'link'))}
 <h4>Interactive HTML</h4><p>Download one HTML file or copy a self-contained embed. Both include the full plan source and work offline.</p>
 ${row(b('Open article preview ↗','article:'+n,'link'),b('Copy embed','embed:'+n,'outline'),b('Save HTML','portable:'+n,'primary'))}`,'p-dialog');
 modal.querySelector('.p-proof').before(figurePicker(f,n,f.view||inspect(f).view,publishing));
}
async function exportInteractive(n,cmd){
 const f=doc.figures[n];
 if(cmd==='article'){
  const link=document.createElement('a');link.target='_blank';link.rel='noopener';
  link.href='./article.html#'+await encodeHash({source:f.source,view:f.view||inspect(f).view,day:asOf,caption:f.caption});
  return link.click();
 }
 const review=cmd==='reviewHTML',full=cmd==='briefHTML'||review;
 const [{publish,embed}]=await Promise.all([import('./portable.js'),fonts]);
 const html=await publish(structuredClone(full?fileContent(doc):f),{today:asOf,dark:!light(),measure,review});
 if(cmd==='embed')return copy(embed(html,title(f)),'Interactive embed');
 download(slugify(full?docTitle(doc):title(f),'volvelle')+(review?'-review':'')+'.html',new Blob([html],{type:'text/html'}));
 if(modal.open){$('#issue').className='ok';$('#issue').textContent='HTML file prepared'}
}

// The same native line operations back the margin and the figure. Ambiguous
// titles cannot identify a Roadmap line. The margin keeps every row reachable.
function bindCards(target,f,n){
 if(mode!=='edit'||!['why','roadmap'].includes(f.tool))return;
 const tree=f.tool==='why',m=inspect(f).m,nodes=tree?helpers.why.flatten(m.outcomes):m.items;
 const cards=target.querySelectorAll(tree?'g[data-causal-node]':'g[data-item-title]');
 const byKey=new Map();
 nodes.forEach((node,i)=>{
  const key=tree?node.srcLine:node.title;
  byKey.set(key,byKey.has(key)?null:i);
 });
 // Measure every hit area before inserting the first one. Alternating
 // getBBox and prepend forces a separate layout for every node.
 const bounds=tree?new Map([...cards].map(card=>[card,card.getBBox()])):null;
 for(const card of cards){
  const i=byKey.get(tree?+card.dataset.causalNode:card.dataset.itemTitle);
  if(i==null)continue;
  const label=nodes[i].label||nodes[i].title;
  card.setAttribute('role','button');card.setAttribute('tabindex','0');
  card.setAttribute('aria-label','Edit '+label);
  card.classList.add('edit-card');
  // Native posters leave text inert. In a narrow opportunity tree outline, assumptions
  // contain only text and sit on top of the solution's larger background.
  if(tree){
   const {x,y,width,height}=bounds.get(card);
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
 const tree=f.tool==='why',m=inspect(f).m,node=(tree?helpers.why.flatten(m.outcomes):m.items)[i];
 const states=tree?(node.kind==='solution'?helpers.why.SOLUTION_STATUSES:node.kind==='assumption'?helpers.why.ASSUMPTION_STATUSES:null):['','doing','risk','blocked','done'];
 const child=tree&&helpers.why.childLineFor(f.source,node.srcLine);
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
function loadSection(f,n,target){
 if(target.getAttribute('aria-busy')==='true')return;
 target.setAttribute('aria-busy','true');
 target.innerHTML='<p class="loading-figure">Opening '+esc(catalog[f.tool].name)+'…</p>';
 const currentTarget=()=>target.isConnected&&doc?.figures[n]===f&&$('#plot'+n)===target;
 prepare(f.tool,mode==='edit').then(()=>{
  if(currentTarget())draw(n);
 }).catch(()=>{
  if(!currentTarget())return;
  target.removeAttribute('aria-busy');
  target.innerHTML='<div class="loading-figure">Could not open this figure.'+b('Try again','retry:'+n,'outline')+'</div>';
 });
}
function draw(n){
 const f=doc.figures[n],target=$('#plot'+n);
 if(!target)return;
 if(!ready(f.tool,mode==='edit'))return loadSection(f,n,target);
 target.removeAttribute('aria-busy');
 if(f.tool==='map')return mapSurface(target,f,n);
 if(f.tool==='paths')return pathsSurface(target,f,n);
 const fork=hasInteraction(f),exploring=fork&&explorations.has(f);
 const label=esc(catalog[f.tool].name);
 const name=mode==='edit'&&doc.brief?b(label+ic('edit',14),'editFig:'+n,'figure-name','title="Edit this figure"'):label;
 const drawing=exploring?null:canvas(f,n);
 target.innerHTML=`<div class="figurebar">${row(small('Fig. '+num(n)),name)}
 ${row(fork?`<div class="toggle">${toggle(ic('fork',15)+' Explore','explore:'+n,exploring)+toggle('Figure','figure:'+n,!exploring)}</div>`:'',toolBtn('expand','enlarge:'+n,'View full figure'))}</div>
 ${exploring?scenario(f,n):drawing.html}`;
 if(drawing?.view){
  const saved=f.view||(previews.has(f)?inspect(f).view:drawing.view);
  const picker=figurePicker(f,n,saved);
  if(picker)target.firstElementChild.lastElementChild.before(picker);
 }
 const art=target.querySelector('.native svg[data-volvelle-layout="article"]');
 if(art){
  const bar=target.firstElementChild;
  bar.classList.add('reading-bar');
  bar.style.setProperty('--sheet',art.firstElementChild.getAttribute('fill'));
  bar.style.setProperty('--ink',art.dataset.ink);
  bar.style.setProperty('--accent',art.dataset.accent);
 }
 if(!exploring)bindCards(target,f,n);
}
function refreshForm(){
 const node=$('#form');
 const open=new Set([...node.querySelectorAll('details[open] > summary')].map(s=>s.textContent));
 node.innerHTML=form(current());
 for(const s of node.querySelectorAll('details > summary'))if(open.has(s.textContent))s.parentElement.open=true;
}
function update(keepFields=false){
 cancelPreview();
 if(!doc)return;
 draw(idx);
 if($('#status'))$('#status').innerHTML=status(current());
 if(doc.brief){
  const edges=links(doc.figures);
  for(const k of new Set(edges.filter(e=>e.from===idx).map(e=>e.to))){
   const ref=$('#section'+k+' .related');
   if(ref)ref.outerHTML=related(doc.figures[k],k,edges);
  }
  refreshActions(edges);
 }
 if(tab==='order'&&$('#margin'))$('#margin').outerHTML=margin();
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
const notesByDraft=new WeakMap(),compositionUndo=new WeakMap(),styleUndo=new WeakMap();
let styling=false;
function undoableStyle(){
 const record=styleUndo.get(doc);
 return restorable(doc.figures,record)?record:null;
}
function replaceStyles(edits,restore=false){
 // Keep editor histories and selections attached to the same objects.
 // Don't create an editor for a section that has never been opened.
 styling=true;
 try{
  for(const {figure:f,before,next,instance} of edits){
   const target=restore?before:next;
   if(target.from==null)delete f.from;else f.from=target.from;
   if(target.source===f.source)continue;
   if(restore&&instance)instance.undo();
   const unit=editorsByFigure.get(f);
   if(unit)write(f,target.source);
   else f.source=target.source;
   explorations.delete(f);trials.delete(f);
  }
 }finally{styling=false}
 save();modal.close();display();
}
function applyBriefStyle(profile){
 const next=styleFigures(doc.figures,profile,forTool);
 const edits=doc.figures.map((figure,i)=>({figure,before:{...figure},next:next[i],instance:editorsByFigure.get(figure)?.instance}));
 if(!edits.some(e=>e.before.source!==e.next.source))return modal.close();
 styleUndo.set(doc,edits);
 replaceStyles(edits);
 msg('Styled '+edits.length+' figures. Undo document style is available.');
}
function undoBriefStyle(){
 const edits=undoableStyle();
 if(!edits)return;
 styleUndo.delete(doc);
 replaceStyles(edits,true);
 msg('Previous figure styles restored');
}
function briefActions(edges=links(doc.figures)){
 const n=unhandled(doc),pending=edges.filter(e=>e.status!=='reviewed').length;
 return `<div class="brief-actions">${b('Shape the document','compose')}${b('Review'+(pending?' · '+pending+' link'+(pending===1?'':'s'):'')+(n?' · '+n+' open':''),'feedback')}
 ${compositionUndo.has(doc)?b('Undo composition','undoCompose'):''}
 ${undoableStyle()?b('Undo document style','undoStyle'):''}</div>`;
}
function refreshActions(edges){
 for(const el of all('.brief-actions'))el.outerHTML=briefActions(edges);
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
 ${editing?spread(b(k===idx?'Editing '+catalog[f.tool].name+' source':ic('edit',15)+' Edit this figure','editFig:'+k,'link'),
 row(b('Save SVG','saveSvg:'+k,'link'),b('Save PNG','savePng:'+k,'link'))):''}
 </section>`;
}
function paper(plan){
 const edit=mode==='edit',story=doc.brief;
 return `<article class="paper ${story?'document':'standalone'}"${plan?briefAppearance(doc.figures):''}>
 ${story?`<div class="dochead">
 ${prose(doc.subtitle,'subtitle','Organisation / Period','kicker')}
 ${prose(doc.title,'title','Strategy title','h1')}
 ${prose(doc.lead,'lead','What decision do you want to make?','bodytext lead')}
 ${edit?briefActions():contentsList(plan,true)}
 </div>`:edit?'':`<h1>${esc(title(current()))}</h1>`}
 ${doc.figures.map((f,k)=>panel(f,k,plan)).join('')}
 ${story?prose(doc.closing,'closing','Decision, owner and next review…','bodytext closing'):''}
 ${edit?b(ic('plus')+(story?' Add figure':' Build a document from this figure'),story?'add':'brief','insert'):''}
 </article>`;
}
function toolbar(){
 return `<div class="docbar">
 ${row(doc.brief?small(doc.figures.length+(doc.figures.length===1?' figure':' figures')):b(ic('back')+' Drafts','drafts','link'),'<span class="slash">/</span>',`<strong id="crumb">${esc(docTitle(doc))}</strong>`)}
 ${row(mode==='edit'?b(ic('code',15)+' Source','editFig:'+idx,'mobile link'):'',doc.brief?b(ic('play',15)+' Present','present','link'):mode==='edit'?b(ic('stack')+' Make a document','brief','link'):'',
   mode==='edit'&&doc.brief?b(ic('plus')+' Add figure','add','outline'):'',
   mode==='read'?b('Print','print','outline'):'')}
 </div>`;
}
function present(){
 const f=current();
 return `<div class="show">
 ${spread(b(ic('left')+' Return to document','read','link'),small(num(idx)+' / '+num(doc.figures.length-1)))}
 <section><div>${small(esc(doc.title))}<h1>${esc(f.heading||title(f))}</h1><p>${esc(f.body)}</p></div>
 <figure><div id="plot${idx}" class="plot"></div><figcaption class="caption">${esc(f.caption)}</figcaption></figure></section>
 <div class="pager">${toolBtn('left','prev','Previous slide')}${doc.figures.map((_,k)=>toggle(num(k),'slide:'+k,k===idx)).join('')}${toolBtn('right','next','Next slide')}</div></div>`;
}

let expanded=false;
const fileContent=d=>({format:'volvelle/1',...d});
function sizeProse(fields){
 fields.forEach(el=>{el.style.height='0'});
 const heights=fields.map(el=>el.scrollHeight+3);
 fields.forEach((el,i)=>{el.style.height=heights[i]+'px'});
}
let viewportWidth;
function redraw(){
 viewportWidth=document.documentElement.clientWidth;
 sizeProse(all('.prose'));
 all('.plot').forEach(p=>draw(Number(p.id.slice(4))));
 if($('#editor'))editor(current()).instance.view.requestMeasure();
}
function display(){
 cancelPreview();
 const plan=mode==='read'&&doc.brief?readingPlan(doc):null;
 displayPage(mode,doc,!doc?'':mode==='present'?present():
  toolbar()+`<div class="workspace ${mode} ${expanded&&mode==='edit'?'wide':''}">${paper(plan)}${mode==='edit'?margin():''}</div>`);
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
 if(tab==='design'){
  // Start loading the panel on interest. A click can retry a failed fetch.
  stylePanel().catch(()=>{});
  explorations.delete(current());draw(idx);
 }
 $('#margin').outerHTML=margin();
 setup();
}
let selection=0;
function activate(k,toSource=false,scroll=true){
 const request=++selection,figure=doc.figures[k];
 if(!ready(figure.tool,true)){
  const origin=document.activeElement;
  const live=()=>request===selection&&mode==='edit'&&doc?.figures[k]===figure&&document.activeElement===origin;
  return prepare(figure.tool,true).then(()=>{
   if(live())activate(k,toSource,scroll);
  },()=>{if(live())msg('Could not open this editor. Try again.')});
 }
 // A fast switch must leave the previous figure up to date as well.
 if(pendingFrame!=null)update();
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
  applied.set(f,{old:{...f},next});
  if(f.tool==='paths')pathsFor(f).s.page=value==='ripple'?'ripple':'figures';
  setLens(f,next);
  write(f,next.source);save();
 }else if(key==='level'||key==='target'){
  if(value)f[key]=key==='target'?Date.parse(value)/86400000:Number(value);
  else delete f[key];
  save();
 }else write(f,setting(f.source,key,value,f.tool));
 explorations.delete(f);
 // Blur fires change before the next field receives focus. Keep that field mounted.
 update(true);
 if($('#form')&&['layout','level','target','preset'].includes(key))refreshForm();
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
function hasReadingLayout(n){
 const f=doc.figures[n];
 return f.tool==='map'||(f.tool==='paths'&&f.view==='ripple')||!!$('#plot'+n+' svg[data-volvelle-layout="article"]');
}
function exportsDialog(){
 const option=(name,cmd)=>b(name+ic(cmd.startsWith('copy')?'copy':'download'),cmd,'option');
 const layout=hasReadingLayout(idx)?`<label class="image-layout">Image layout
  <select id="image-layout"><option value="current">Fit this column</option>
  <option value="660">Note · 660 px</option><option value="375">Phone · 375 px</option>
  <option value="wide">${current().tool==='paths'?'Wide Ripple · 1200 px':'Original wide drawing'}</option></select></label>`:'';
 openDialog('Export',`<p>Figure ${num(idx)} · ${esc(title(current()))}</p>
 ${option('Copy raw DSL','copy')+option('Download source · .dsl','downloadDsl')}
 ${layout}
 ${option('Vector image · .svg','saveSvg:'+idx)+option('Image · .png','savePng:'+idx)}
 ${current().tool==='paths'?b('Choose opening view '+ic('out'),'publishing:'+idx,'option'):''}
 ${option('Standalone figure · .html','portable:'+idx)+b('Copy offline embed '+ic('copy'),'embed:'+idx,'option')}
 <p>${doc.brief?'Entire document':'Figure with settings'}</p>
 <p class="quiet">This tab only. Save a snapshot in <a href="/explore/#recent-work">Your work</a> and Backup. Later edits stay in this tab.</p>
 ${b('Save browser snapshot','snapshot','option')}
 ${option('Copy Volvelle link','copyLink')+option('Copy Markdown with DSL','copyMd')+option('Save editable Volvelle file · .json','downloadDoc')}
 ${doc.brief?option('Offline document · .html','briefHTML')+option('Review copy with feedback · .html','reviewHTML'):''}
 <p class="quiet">Links, Markdown, HTML and embeds contain the source. Trial answers stay private. Use the Volvelle file to keep all settings and prose.</p>`);
}
async function imageForExport(k){
 const f=doc.figures[k];
 const layout=modal.open?$('#image-layout')?.value:null;
 // The Paths publishing dialog shows a fixed proof, independent of the
 // reader's trial answers and the current width of the editor.
 const article=!!layout&&layout!=='wide';
 const width=article?Number(layout)||$('#plot'+k).clientWidth:modal.querySelector('.p-proof')?820:1200;
 await fonts;
 return embedChapterFonts(publishImage(f,{...context(width,260),article}));
}
async function saveImage(k,png){
 const f=doc.figures[k],name=slugify(title(f),f.tool);
 return deliverImage(await imageForExport(k),name,png);
}
function deliverImage(svg,name,png){
 if(!png)return download(name+'.svg',new Blob([svg],{type:'image/svg+xml'}));
 svgToCanvas(svg,canvas=>canvas.toBlob(blob=>blob?download(name+'.png',blob):msg('Could not create the image. Try SVG.')),()=>msg('Could not create the image. Try SVG.'));
}

function language(tool){
 const f=doc&&current().tool===tool?current():specimen(tool);
 openDialog('Language guide',`<div class="switch">${ids.map(id=>toggle(tools[id],'guide:'+id,id===tool)).join('')}</div>
 <p>${guide[tool]} <a href="./guide.html#${tool}" target="_blank" rel="noopener">Try a worked example ↗</a></p>
 <pre>${esc(fence(f))}</pre>
 ${row(b(ic('copy')+' Copy block','block:'+tool,'outline'),b('Copy assistant prompt','agent:'+tool,'primary'))}
 <p>The prompt includes the grammar and the model above. Revise the text with an assistant, then import the returned block.</p>
 <h4>From the repository</h4><pre>node volvelle/volvelle.mjs ${tool} &lt; figure.dsl
node volvelle/volvelle.mjs ${tool} --describe
node volvelle/volvelle.mjs ${tool} --set palette=sage --source &lt; figure.dsl
node volvelle/volvelle.mjs ${tool} --markdown &lt; figure.dsl</pre>
 ${tool==='paths'?`<h4>Programmatic edits & offline export</h4>
 <p>Set a decision field with its short name. The output uses the same authored plan as Ripple, with no trial answers.</p>
 <pre>node volvelle/volvelle.mjs paths --set decision.${esc(inspect(f).m.decisions[0]?.name||'pilot')}.owner=Discovery --source &lt; figure.dsl
node volvelle/volvelle.mjs paths --svg &lt; figure.dsl &gt; paths.svg
node volvelle/volvelle.mjs paths --html &lt; figure.dsl &gt; paths.html</pre>`:''}
 <p>Use <code>--link</code> for a local preview path. The default JSON check exits with 1 on warnings and 2 on invalid input.</p>
 <a href="/DSL.md" target="_blank" rel="noopener">Full syntax reference ↗</a>`,'manual');
}
async function agent(f){
 const response=await fetch('/DSL.md');
 if(!response.ok)throw Error('Could not load the language reference.');
 const brief=assistantBrief(await response.text(),{tool:f.tool,name:tools[f.tool],url:location.origin+'/'+f.tool+'/'});
 if(!brief)throw Error('Could not find the grammar.');
 const styles=f.tool==='paths'?'Supported style values here are '+Object.keys(views.paths).join(', ')+'.\n':'';
 return copy(brief+styles+fence(f)+'\nKeep the opening Volvelle fence, unrelated settings, comments and IDs. Return one complete source block.\nChange requested:\n','Assistant prompt');
}
let commandNumber=0;
export async function command(code){
 const [cmd,arg]=code.split(':'),k=Number(arg),f=doc&&current();
 const request=++commandNumber;
 // Operations spanning several engines must see a complete model. An
 // unrelated slow download must never hold up typing or a one-figure edit.
 if(doc&&['style','print','earlier','later','detach','feedback','review','saveSvg','savePng'].includes(cmd)){
  const owner=doc,editing=mode==='edit';
  const need=cmd==='saveSvg'||cmd==='savePng'?[doc.figures[k]]:
   cmd==='review'?arg.split(',').map(i=>doc.figures[i]):doc.figures;
  if(need.some(v=>!ready(v.tool,editing))){
   await prepareDocument(need,editing);
   if(owner!==doc||f!==current()||request!==commandNumber)return;
  }
 }
 const v=arg&&ids.includes(arg)&&f?.tool!==arg?specimen(arg):f;
 switch(cmd){
 case 'gallery':case 'drafts':case 'read':case 'edit':case 'present':return navigate(cmd);

 case 'close':return modal.close();
 case 'briefWith':{
  const figure=specimen(arg);
  return newWork([figure],{brief:true,title:title(figure)});
 }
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
 case 'guide':{
  const tool=arg||f?.tool||'paths';
  if(tool==='paths')await prepare(tool);
  return language(tool);
 }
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
 case 'undoStyle':return undoBriefStyle();
 case 'baseline':return saveBaseline(f);
 case 'style':return editStyle(f);
 case 'retry':return draw(k);
 case 'line':modal.close();return sourceLine(f,idx,k);
 case 'child':{
  const child=helpers.why.childLineFor(f.source,k);
  if(!child)return;
  const lines=f.source.split('\n');lines.splice(child.afterLine+1,0,child.newLine);
  write(f,lines.join('\n'));modal.close();update();
  const index=helpers.why.flatten(inspect(f).m.outcomes).findIndex(node=>node.srcLine===child.afterLine+1);
  if(index>=0)return editCard(f,idx,index);
  return;
 }
 case 'copy':return copy(f.source,'DSL');
 case 'extract':return newWork([separate(f)]);
 case 'copyLink':{
  const url=location.origin+location.pathname+'#open/'+await encodeHash(fileContent(doc));
  if(url.length>=6000)throw Error('This draft is too long for a link. Save the editable Volvelle file instead.');
  return copy(url,'Volvelle link');
 }
 case 'copyMd':return copy(markdown(doc),'Markdown');
 case 'tool':return openNative(f,false);
 case 'toolCopy':return openNative(f,true);
 case 'applyNative':return applyNative(f);
 case 'forkNative':return asNew(proposal.next);
 case 'ownPlan':return newWork([{tool:'paths',source:helpers.paths.starterFor(asOf),view:'ripple',heading:'',body:'',caption:''}]);
 case 'copyImage':{
  if(!navigator.clipboard?.write||!window.ClipboardItem)throw Error('Clipboard images are unavailable. Use Save PNG.');
  const file=imageForExport(k).then(image=>new Promise((resolve,reject)=>{
   svgToCanvas(image,canvas=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Could not encode PNG.'))),
     err=>reject(Error(err.detail)));
  }));
  await navigator.clipboard.write([new ClipboardItem({'image/png':file})]);
  $('#issue').className='ok';$('#issue').textContent='PNG copied';return;
 }
 case 'publishing':return publishing(k);
 case 'briefHTML':case 'reviewHTML':case 'article':case 'embed':case 'portable':return exportInteractive(k,cmd);
 case 'export':return exportsDialog();
 case 'downloadDsl':return download(slugify(title(f),f.tool)+'.dsl',new Blob([f.source],{type:'text/plain'}));
 case 'snapshot':{
  const body=structuredClone(fileContent(doc)),name=docTitle(doc);
  try{
   cleanDraft(body);
   const {saveSnapshot}=await import('../assets/browser-work.js');
   saveSnapshot(name,body);modal.close();msg('Saved a copy in Your work. Later edits stay in this tab.');
  }catch{msg('Could not save. Check the figure or download the Volvelle file.')}
  return;
 }
 case 'downloadDoc':return download(slugify(docTitle(doc),'strategy')+'.volvelle.json',new Blob([JSON.stringify(fileContent(doc),null,2)],{type:'application/json'}));
 case 'saveSvg':case 'savePng':return saveImage(k,cmd==='savePng');
 case 'print':return window.print();
 case 'enlarge':return enlarge(k);
 case 'answer':{
  const [n,j,value]=arg.split(','),item=doc.figures[n];
  const {questions,active}=trial(item,trialsFor(item),asOf);
  const id=questions[j].id;
  if(value)active.set(id,value);else active.delete(id);
  trials.set(item,active);draw(Number(n));return;
 }
 case 'clear':trials.delete(doc.figures[k]);return draw(k);
 case 'explore':explorations.add(doc.figures[k]);return draw(k);
 case 'figure':explorations.delete(doc.figures[k]);return draw(k);
 case 'verdict':revise('verdict',arg||'');if(tab==='design')refreshForm();return $('.author-notes button')?.focus();
 case 'jump':return focusFigure();
 }
}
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
 sizeProse([el]);save();$('#crumb').textContent=docTitle(doc);
});
document.addEventListener('change',async e=>{
 const el=e.target;
 if(el.id==='baseline')selectBaseline(current(),el.value);
 if(el.id==='connect'&&el.value!==''){
  const from=+el.value;el.value='';
  try{await command('review:'+from+','+idx)}catch(error){msg(error.message)}
 }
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
let resizing;
// The mobile keyboard and browser chrome change the viewport's height.
// Remounting the figure in that case discards focus and disrupts drags.
window.addEventListener('resize',()=>{
 cancelAnimationFrame(resizing);
 resizing=requestAnimationFrame(()=>{
  if(document.documentElement.clientWidth!==viewportWidth)redraw();
 });
});
fonts.then(redraw);
