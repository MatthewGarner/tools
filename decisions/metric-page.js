import {workingCopy} from '../assets/browser-work.js';
import {analysisControls,offerChallenge} from './analysis-controls.js';
import {withoutStyle} from '../volvelle/block-style.js';
import {scanFences} from '../assets/figure-fence.js';
import {calculationInfo} from '../volvelle/metric-info.js';
import {estimateUse} from './build-metric.js';
import {calculate,metricsIn} from '../volvelle/metrics.js';
import {drawMetric,metricCanvas} from '../volvelle/metric-view.js';

const $=selector=>document.querySelector(selector);
const source=$('#source'),chart=$('#figures'),slider=$('.control input[type=range]'),history=[];
const pinned=$('#pinned');
const defaults=source.defaultValue;
const noteActions=$('.secondary-tools');
const locationBar=document.createElement('div');
locationBar.className='location-bar';
$('.working small').replaceWith(locationBar);
const copy=workingCopy(pinned?'linked':'metrics',locationBar);
function persist(scope){
 const text=active();
 const name=text.match(/^title:\s*(.+)$/m)?.[1]||path||'Calculations';
 copy.save(name,{path,notes:[...notes],...(worked&&{example:worked.name})},scope);
}
function draftFields(form,map){
 const fields=Object.fromEntries(new FormData(form));
 copy.save('Unfinished decision',{form:fields,map:map&&{kind:'map',items:map.items,title:map.title}},'tab');
}
function restoreForm(form,fields){
 form.before(locationBar);
 if(fields)for(const [name,v] of Object.entries(fields)){
  const item=form.elements.namedItem(name);
  if(item&&typeof v==='string'&&item.matches('input,select'))item.value=v;
 }
 form.addEventListener('input',()=>draftFields(form,form._map));
}
let startAnalysis=pinned&&['#simulation','#target','#experiments'].includes(location.hash)?location.hash.slice(1):'';
let worked;
let path='',notes=new Map([['',source.value]]),originals=notes;
let drag=false,typing=false,reader,loading,local,festival,currentEntries=[];
const active=()=>notes.get(path);
const boundaries=text=>text.includes('volvelle-boundary')?scanFences(text,info=>info.trim()==='volvelle-boundary'?{tool:'boundary'}:null).blocks:[];
let boundaryModule,boundaryLoading,dispose=[];
function drawBoundary(block,index){
 const host=document.createElement('div');
 host.dataset.type='boundary';chart.append(host);
 const snapshot=notes,markdown=active();
 const current=()=>host.isConnected&&snapshot===notes;
 dispose.push(boundaryModule.mountBoundary(host,{block,markdown,current,commit(next){
  if(!current())return;
  save(next);jump(index);
 },showSource:line=>selectLine(index,line),challenge:async(model,button)=>{
   const {priceBoundary}=await import('./challenge-panel.js');
   if(current())await priceBoundary(button,model);
 }}));
}
const label=$('#status');
const back=document.createElement('button');
back.hidden=true;back.textContent='Back to figure ↑';label.before(back);
function jump(i){
 const host=chart.children[i];
 const article=(host?.shadowRoot??host)?.querySelector('article');
 if(!article)return;
 article.tabIndex=-1;article.focus({preventScroll:true});
 article.scrollIntoView({block:'start'});
}
function selectLine(index,line){
 const raw=source.value.split('\n');
 const offset=raw.slice(0,line).reduce((n,row)=>n+row.length+1,0);
 source.focus({preventScroll:true});
 source.setSelectionRange(offset,offset+raw[line].length);
 source.scrollIntoView({block:'center'});
 source.scrollTop=Math.max(0,line-2)*parseFloat(getComputedStyle(source).lineHeight);
 back.hidden=false;back.onclick=()=>{jump(index);back.hidden=true};
 label.textContent='Source line '+(line+1)+'.';
}
async function addEstimate({start,assumption,entry,choice=false}={}){
 const snapshot=notes,here=path;
 const current=()=>snapshot===notes&&here===path;
 try{
  const [{buildEstimate},panel,engine]=await Promise.all([import('./estimate-form.js'),import('./local-note-panel.js'),
   reader??(choice===true?import('../volvelle/metric-decision.js'):undefined)]);
  if(!current())return;
  local=panel;
  const index=start?0:currentEntries.filter(e=>e.path===path).length;
  buildEstimate({start,assumption,choice,entry,entries:currentEntries,engine,
   notes:start?new Map([['Estimate','']]):notes,path:start?'Estimate':path,
   commit(next){
    if(!current())return false;
    if(start){
     path='Estimate';
     notes=originals=new Map([[path,next]]);
     source.value=next;copy.forget();persist('browser');draw();
    }else save(next);
    if(start)requestAnimationFrame(()=>$('#current').focus());
    else if(choice==='snapshot')Promise.resolve(boundaryLoading).then(()=>{if(path===here&&active()===next)jump(chart.children.length-1)});
    else if(loading)loading.then(()=>jump(index));
    else requestAnimationFrame(()=>jump(index));
    return true;
   }
  });
  if(start){
   const form=start.querySelector('form');
   restoreForm(form,start._fields);
   if(start._fields)form.dispatchEvent(new Event('input'));
  }
 }catch(error){
  const out=start??($('.working').hidden?label:$('#warning'));
  out.textContent='Unable to open the calculation. '+error.message;
  out.scrollIntoView({block:'center'});
 }
}
function sourceControl(host,index,entries,draft,documents){
 const snapshot=notes,here=path,markdown=active();
 const current=()=>snapshot===notes&&here===path&&host.isConnected;
 const box=host.shadowRoot.querySelector('article');
 const link=document.createElement('button');
 link.textContent='Find in source ↓';
 link.style.display='block';
 link.onclick=()=>{
  if(!current())return;
  const {blocks,lines}=scanFences(source.value,calculationInfo);
  const block=blocks[index],line=block.start+1;
  source.focus({preventScroll:true});
  source.setSelectionRange(lines[line].index,Math.max(lines[line].index,lines[block.end].index-1));
  back.hidden=false;back.onclick=()=>{jump(index);back.hidden=true};
  label.textContent='Source lines '+(line+1)+'–'+block.end+'.';
  source.scrollIntoView({block:'center'});
  source.scrollTop=Math.max(0,line-2)*parseFloat(getComputedStyle(source).lineHeight);
 };
 const row=document.createElement('div');
 row.style.cssText='display:flex;gap:0 18px;flex-wrap:wrap';
 const entry=entries[index];
 if(entry.recorded){
  row.append('Fixed decision record',link);
  box.append(row);
  return;
 }
 if(entry.tool==='metrics'&&entry.model?.id&&!entry.error&&entry.result&&!entry.result.issue){
  const actions=document.createElement('div');
  actions.style.cssText='display:flex;gap:0 18px;flex-wrap:wrap';
  function next(text,choice){
   const b=document.createElement('button');
   b.textContent=text;
   b.onclick=()=>{if(current())addEstimate({entry,choice})};
   actions.append(b);
  }
  const kind=estimateUse(entry);
  if(kind){
   if(currentEntries.some(e=>e.tool==='decision'&&!e.recorded&&e.now&&
      (kind==='chance'?e.refs.some(r=>r.prob)||e.now.model.root.children.some(n=>n.children.length):e.currency===entry.result.unit))){
    const use=document.createElement('button');
    use.textContent='Link to existing decision';
    use.onclick=()=>{if(current())trace(entry,null,true)};
    actions.append(use);
   }
   next(actions.childElementCount?'Start another decision':'Use in a decision',true);
  }
  if(/^\p{L}{1,24}$/u.test(entry.result.unit))next('Compare a copy in '+entry.result.unit,'snapshot');
  next('Calculate from this',false);
  box.querySelector('footer').before(actions);
 }
 if(draft){
  const start=document.createElement('button');
  start.textContent='Link a value';
  start.onclick=()=>{if(current())trace(entries[index])};
  row.append(start);
 }
 row.append(link);
 if(!entries[index].error){
  const style=document.createElement('button');
  style.textContent='Style figure';style.dataset.style='';
  style.onclick=async()=>{
   try{
    const {styleCalculations}=await import('../volvelle/style-calculations.js');
    await styleCalculations({entries,index,markdown,render:reader?.drawCalculation??drawMetric,
     current,
     commit:next=>{
      if(next===markdown)return;
      save(next);
      label.textContent='Updated figure style. Undo restores the previous Markdown.';
      jump(index);
     }});
   }catch(e){label.textContent=e.message}
  };
  row.append(style);
 }
 if(entries[index].tool==='decision'&&entries[index].now&&!entries[index].unverified){
  const target=document.createElement('div');
  target.className='structure';
  target.style.cssText='display:flex;flex-wrap:wrap;gap:0 16px';
  const table=box.querySelector('table');
  table.after(target);
  const commit=next=>{
   if(!current())return false;
   save(next);
   if(!local)useNotes('edit');
   jump(index);
   return true;
  };
  import('./structure.js').then(({mountStructure})=>{
   if(!current())return;
   mountStructure(target,{table,entry:entries[index],entries:currentEntries,notes,path,trace,
    showSource:line=>{if(current())selectLine(index,line)},
    commit
   });
  }).catch(()=>{if(current())target.textContent='Option controls unavailable. You can still edit the Markdown.'});
  const control=box.querySelector('.compare-inputs');
  if(control){
   offerChallenge(control,{entry,commit,entries:currentEntries,notes,current,example:startAnalysis==='switch'});
   if(startAnalysis==='switch')startAnalysis='';
  }
  if(!entries[index].recorded){
   host.classList.add('primary-choice');
   const entry=entries[index];
   try{
    const end=reader.mountComparison({host,entry,entries:currentEntries,notes,documents,current,
     sourceStyle:row.querySelector('[data-style]'),
     example:worked?.name===path&&entry.title===worked.title?worked:null,
     apply(copies){
      if(!current())throw Error('The notes changed. Review the trial again.');
      remember(false);
      notes=copies;source.value=active();persist();draw();jump(index);
     },
     commit,go(input){
      const chosen=currentEntries.filter(e=>e.path===input.note).findIndex(e=>e.model?.id===input.id);
      if(current()&&chosen>=0)openNote(input.note,chosen);
     }
    });
    if(end)dispose.push(end);
    if(noteActions&&!noteActions.hidden&&host===chart.querySelector('.primary-choice')){
     noteActions.slot='note-actions';host.append(noteActions);
    }
   }catch(error){row.append('The trial could not open. '+error.message)}
  }
  const history=document.createElement('button');
  history.textContent='Decision record';
  history.onclick=async()=>{
   try{
    const {showRecord}=await import('./decision-journal.js');
    if(!current())return;
    showRecord({notes,path,entry:entries[index],current,commit(draft){
     save(draft);
     source.focus({preventScroll:true});
     source.setSelectionRange(source.value.length,source.value.length);
     source.scrollTop=source.scrollHeight;
     label.textContent='Added to this copy. Download to update your file or undo to restore the previous text.';
     label.scrollIntoView({block:'center'});
    }});
   }catch(e){label.textContent=e.message;label.scrollIntoView({block:'center'})}
  };
  row.prepend(history);
 }
 box.append(row);
}
const sample=(n,pin)=>pinned?
 defaults.replace('6 days',n+' days').replace('live [[#busy]]',(pin?'pinned':'live')+' [[#busy]]'):
 defaults.replace('12 person',n+' person');
function openNote(name,index){
 if(name!==path){
  path=name;
  source.value=active();
  if(copy.active)persist();
  draw();
 }
 if(index!==undefined)jump(index);
 else $('#current').focus();
}

function remember(group){
 if(!group){
  history.push({path,notes,originals});
  if(history.length>40)history.shift();
 }
}
function save(text,group=false,reviewIndex){
 remember(group);
 notes=new Map(notes).set(path,text);
 if(!group&&source.value!==text.replace(/\r\n?/g,'\n'))source.value=text;
 persist();
 draw(reviewIndex);
}

function workspace(example){
 $('.working').hidden=$('.guide .scope').hidden=!!example;
 $('.lead').hidden=$('.example-intro').hidden=$('.control').hidden=!example;
 $('#copy').textContent=example?'Copy all':'Copy note';
 $('#warning').textContent='';
 $('#jump').hidden=true;
 if(noteActions){$('.note-tools').after(noteActions);noteActions.hidden=!!example}
 document.querySelector('.working .context')?.remove();
 if(example)return;
 const select=$('#note');
 select.parentElement.hidden=notes.size===1;
 $('#edits').textContent=notes.size===1&&active()!==originals.get(path)?'Edited · Download to update your own file':'';
 $('#up-undo').hidden=!history.length;
 $('#up-undo').textContent=history.at(-1)?.originals!==originals?'Undo opening':'Undo edit';
 // A single note may also contain private prose. Keep the calculations-only
 // export beside its explanation, and surface it up top for multiple files.
 (notes.size===1?$('#clear-notes'):$('#save')).before($('#combine'));
 select.replaceChildren();
 for(const [name,text] of notes){
  const edited=originals.get(name)!==text;
  select.add(new Option((name||'Draft')+(edited?' · Edited':''),name));
 }
 select.value=path;
 $('#current').textContent=path||'Your calculations';
 $('#overview').textContent='Edit the Markdown to add a metric or linked decision.';
}

// Keep the result reachable while the author works further down the note.
// The figure owns its formatting. Never recompute a decision for the bar.
const returnBar=document.createElement('aside');
returnBar.className='return-to-result';
returnBar.hidden=true;
chart.before(returnBar);
function followAnswer(entries){
 const choices=entries.filter(e=>e.tool==='decision'&&!e.recorded);
 if(choices.length!==1||!choices[0].now||choices[0].unverified)return;
 const index=entries.indexOf(choices[0]),host=chart.children[index];
 const summary=host.shadowRoot.querySelector('.summary');
 if(!summary||!window.IntersectionObserver)return;
 const back=document.createElement('button'),undo=document.createElement('button');
 back.textContent='↑ '+choices[0].now.choice+' · '+summary.querySelector('.change').textContent;
 back.title=back.textContent;
 back.onclick=()=>jump(index);
 undo.textContent='Undo';
 undo.hidden=!history.length;
 undo.onclick=()=>$('#undo').click();
 returnBar.replaceChildren(back,undo);
 const watch=new IntersectionObserver(([entry])=>{
  if(summary.isConnected)returnBar.hidden=entry.boundingClientRect.bottom>=0;
 });
 watch.observe(summary);
 dispose.push(()=>watch.disconnect());
}

function draw(reviewIndex){
 returnBar.hidden=true;
 for(const end of dispose)end();
 dispose=[];
 const shown=Array.from(chart.children,node=>Array.from(node.shadowRoot?.querySelectorAll('details')??[],d=>d.open));
 if(reader)for(const host of chart.children)reader.clearRanges(host);
 chart.replaceChildren();
 currentEntries=[];
 label.textContent='';
 back.hidden=true;
 $('#undo').disabled=!history.length;
 const n=source.value.match(pinned?/^Busy = (\d+) days$/m:/^Volunteers = (\d+) person$/m)?.[1];
 const pin=source.value.includes('pinned [[#busy]]');
 const example=!path&&n&&withoutStyle(source.value)===sample(n,pin)&&+n>=+slider.min&&+n<=+slider.max;
 workspace(example);
 if(example)$('.lead').append(locationBar);
 else if(!$('.working').contains(locationBar))$('.working').prepend(locationBar);
 if(example){slider.value=n;$('#count').value=n;if(pinned)pinned.checked=pin}
 try{
  // A plain metric does not need a decision engine. Redraw from the latest
  // text when the modules arrive. Publish the interactive decision once.
  // Swapping a second answer into a painted figure loses focus on a fast first edit.
  if(!reader&&[...notes.values()].some(text=>text.includes('volvelle-decision'))){
   loading??=Promise.all([import('../volvelle/metric-decision.js'),import('../volvelle/metric-decision-view.js'),
    import('./linked/comparison.js').catch(()=>({mountComparison(){throw Error('Edit the Markdown or reopen this note.')}}))])
    .then(([model,view,study])=>{reader={...model,...view,...study};draw()})
    .catch(()=>{loading=null;label.textContent='The decision reader could not load. Your Markdown is still available.'});
   return;
  }
  const extras=boundaries(active());
  if(extras.length>32)throw Error('Use up to 32 decision boundaries per note.');
  if(extras.length&&!boundaryModule){
   boundaryLoading??=import('./boundary-edit.js').then(m=>{boundaryModule=m;draw()}).catch(()=>{boundaryLoading=null;label.textContent='The boundary controls could not open. Your Markdown is still available.'});
   return;
  }
  const documents=new Map();
  for(const [name,text] of notes){
   try{
    const records=(reader?.calculationsIn??metricsIn)(text);
    if(records.length>32)throw Error('Use up to 32 calculations in one note.');
    documents.set(name,records);
   }catch(e){throw Error((name?name+' · ':'')+e.message)}
  }
  if(!documents.get(path).length&&!extras.length)throw Error('Use volvelle-metrics, volvelle-decision or volvelle-boundary blocks to see calculations here.');
  const all=reader?reader.resolveCalculations(documents):calculate(documents).map(e=>({...e,tool:'metrics'}));
  const entries=all.filter(e=>e.path===path),links=example?null:local?.connections(all);
  currentEntries=all;
  $('#connections').hidden=$('#combine').hidden=!entries.length;
  $('.guide .scope').classList.toggle('boundary-only',!entries.length);
  if(!example&&active().includes('## Assumptions to check')){
   const snapshot=notes,here=path;
   import('./map-review.js').then(({mapReview})=>{
    if(snapshot!==notes||here!==path||$('.working .context'))return;
    mapReview($('.working'),active(),(next,index)=>{
     if(snapshot!==notes||here!==path)return;
     save(next,false,index);
    },reviewIndex,assumption=>{if(snapshot===notes&&here===path)addEstimate({assumption})});
   }).catch(()=>{$('#warning').textContent='Read the assumptions in the Markdown.'});
  }
  chart.classList.toggle('has-choice',entries.some(e=>e.tool==='decision'));
  // Let an author attach the first input. The unfinished block remains
  // invalid for export, decision records and the ordinary reader.
  const drafts=new Map();
  if(reader)for(const e of all){
   const draft=reader.decisionDraft(e);
   if(draft)drafts.set(e,draft);
  }
  if(example&&pinned){
   const {before,now}=entries[1];
   const changed=before.choice!==now.choice;
   $('#balance').textContent=pin?'Pinned at 30% · '+now.choice:
    n*10+'% busy · '+(changed?before.choice+' → '+now.choice:now.choice+' still leads');
  }else if(example){
   const hours=entries[1].result.value;
   $('#balance').textContent=hours?'Now · '+Math.abs(hours)+' hours '+(hours>0?'spare':'short'):'Now · Exactly covered';
  }else{
   const first=entries.find(e=>e.tool==='decision'&&!e.recorded&&e.title)??entries.find(e=>e.title||e.model?.title||drafts.has(e));
   if(first)$('#current').textContent=extras.length&&path?path:first.title||first.model?.title||drafts.get(first).title;
   const titles=extras.map(b=>b.figure.source.match(/^title:\s*(.+)$/m)?.[1]||'Decision boundary');
   if(!first&&titles.length)$('#current').textContent=titles.length===1?'Compare outcomes':path||'Compare outcomes';
   const jumpTo=$('#jump');
   jumpTo.hidden=entries.length+extras.length<(entries.some(e=>e.tool==='decision')?2:3);
   jumpTo.replaceChildren(new Option('Calculations ('+(entries.length+extras.length)+')',''));
   entries.forEach((e,i)=>jumpTo.add(new Option((i+1)+' · '+(e.title||e.model?.title||e.model?.root||'Check source'),String(i))));
   titles.forEach((t,j)=>jumpTo.add(new Option((entries.length+j+1)+' · '+t,String(entries.length+j))));
   jumpTo.onchange=()=>{
    if(jumpTo.value!=='')jump(+jumpTo.value);
    jumpTo.value='';
   };
   const refs=entries.flatMap(e=>[...(e.refs??e.model?.rows.values()??[])].filter(r=>r.mode));
   const pins=refs.filter(r=>r.mode==='pinned').length;
   const issues=all.filter(e=>!drafts.has(e)&&(e.error||e.result?.issue||e.unverified));
   const count=entries.length+extras.length;
   $('#overview').textContent=count+' calculation'+(count===1?'':'s')+' · '+
    notes.size+' note'+(notes.size===1?'':'s')+' open'+(refs.length>pins?' · '+(refs.length-pins)+' live link'+(refs.length-pins===1?'':'s'):'')+(pins?' · '+pins+' pinned':'')+
    (extras.length&&entries.length?' · '+extras.length+' independent':'');
   if(issues.length)$('#warning').textContent='Check links and calculations in '+[...new Set(issues.map(e=>e.path||'this note'))].join(', ')+'. Add missing source notes or edit their links.';
  }
  const snapshot=notes,here=path;
  const go=(e)=>{
   const i=all.filter(x=>x.path===e.path).indexOf(e);
   if(snapshot===notes&&i>=0)openNote(e.path,i);
  };
  const demo=festival&&path==='Festival'&&active()===festival.festivalNote?festival.festivalTests:null;
  const trial={notes:Object.fromEntries(notes),documents,
   ...analysisControls(demo||example,startAnalysis),
   examples:example&&pinned?[{id:'busy',row:'Busy',low:2,high:8},{id:'busy',row:'Observed',low:10,high:20}]:null,
   linkInput(entry,row){
    if(snapshot===notes&&here===path)trace(entries.find(e=>e.model===entry.model),row.name);
   },
   label:'Apply to Markdown',scope:'Only the open notes are included. One number will change in this copy.',
   trace(info,ref){
    const target=all.find(e=>e.path===(ref.note||path)&&e.model?.id===ref.id&&!e.error);
    if(!target)return;
    const button=document.createElement('button');
    button.textContent='Go to '+(target.model.title||ref.id)+' →';
    button.onclick=()=>go(target);
    info.append(button);
    if(!example&&local)local.modeButton(info,ref,{notes,entries:all,
     current:()=>snapshot===notes&&here===path&&info.isConnected,
     commit(entry,draft){
      save(draft.markdown);
      label.textContent='Link updated on line '+draft.line+'. Undo restores the previous mode.';
      jump(entries.indexOf(entry));
     }});
   },
   offer:()=>draft=>{
    if(snapshot!==notes||here!==path)throw Error('The Markdown changed. Review the latest source.');
    save(draft.markdown);
    label.textContent='Updated line '+draft.noteLine+'. Undo restores the original text.';
    chart.children[draft.block]?.shadowRoot?.querySelector('.try')?.focus({preventScroll:true});
   }
  };
  for(const [i,entry] of entries.entries()){
   const host=document.createElement('div');host.dataset.type=entry.tool??'metrics';chart.append(host);
   const users=links?.users.get(entry);
   const shownEntry=users?{...entry,usedBy:[]}:entry;
   const draft=drafts.get(entry);
   if(draft){
    const {box,add}=metricCanvas(host);
    add(box,'small','Decision · Awaiting first link');
    add(box,'h3',draft.title);
    add(box,'p','Link a probability or payoff to an open metric. Compare the result with your saved values before applying.');
   }else if(reader)reader.drawCalculation(host,shownEntry,{trial});
   else drawMetric(host,shownEntry,null,trial);
   const footer=host.shadowRoot.querySelector('footer');
   if(users&&footer)local.showUsers(footer,users,path,go);
   sourceControl(host,i,entries,draft,documents);
   if(startAnalysis&&(example||demo)&&entry.tool==='decision'){
    startAnalysis='';
    host.shadowRoot.querySelector('.compare-inputs')?.click();
   }
   host.shadowRoot.querySelectorAll('details').forEach((d,j)=>{d.open=!!shown[i]?.[j]});
  }
  extras.forEach((block,i)=>drawBoundary(block,entries.length+i));
  if(!example)followAnswer(entries);
 }catch(error){(example?label:$('#warning')).textContent=error.message}
}

// A styled example still has the same controls. Replace only their model
// literals so a slider edit cannot remove the author's palette or fonts.
function updateExample(){
 return pinned?source.value.replace(/^Busy = \d+ days$/m,'Busy = '+slider.value+' days')
  .replace(/(live|pinned) \[\[#busy\]\]/,(pinned.checked?'pinned':'live')+' [[#busy]]'):
  source.value.replace(/^Volunteers = \d+ person$/m,'Volunteers = '+slider.value+' person');
}
slider.oninput=()=>{save(updateExample(),drag);drag=true};
slider.onchange=()=>{drag=false};
if(pinned)pinned.onchange=()=>save(updateExample());
source.oninput=()=>{
 save(local?local.editText(active(),source.value):source.value,typing);
 typing=true;
 // Direct pastes get the same link controls as files. Keep the reader's
 // example path free of file, import and export dependencies.
 if(!local&&$('.control').hidden)useNotes('edit');
};
source.onblur=()=>{typing=false};
$('#undo').onclick=()=>{
 if(!history.length)return;
 ({path,notes,originals}=history.pop());
 if(!path&&active()===defaults&&!copy.saved)copy.forget();
 else persist();
 source.value=active();
 draw();
};
$('#up-undo').onclick=()=>$('#undo').click();
$('#estimate').onclick=()=>addEstimate();
$('#copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(active());label.textContent='Markdown copied with links and comments.'}
 catch{source.focus();source.select();label.textContent='Copy the selected Markdown.'}
};
$('#note').onchange=e=>openNote(e.target.value);
$('#edit').onclick=()=>source.focus();
$('#clear-notes').onclick=()=>{
 if(!confirm(copy.saved?'Close this decision and its undo history? Your browser copy stays in Your work.':'Clear the open copies and their undo history? Download any edits you want to keep first.'))return;
 copy.forget();
 history.length=0;worked=null;path='';source.value=defaults;
 notes=originals=new Map([['',defaults]]);
 draw();$('#open-notes').focus();
};

function pair(){
 const {blocks}=scanFences(defaults,calculationInfo);
 const metric=defaults.slice(0,blocks[0].after);
 const rest=defaults.slice(blocks[1].index);
 return {metric,decision:rest.replaceAll('[[#'+(pinned?'busy':'staffing')+']]','[[Demand#'+(pinned?'busy':'staffing')+']]')};
}

async function useNotes(action){
 const snapshot=notes,here=path;
 const current=()=>snapshot===notes&&here===path;
 try{
  local??=await import('./local-note-panel.js');
  const {openNotes,saveNote,combinedCopy}=local;
  if(!current())return;
  if(action==='edit')return draw();
  if(action==='save')return saveNote(path,active());
  if(action==='combine')return combinedCopy(currentEntries,path);
  openNotes({notes,path,example:action==='extend'||$('.control').hidden?null:pair(),apply(updated,focus){
   if(!current())throw Error('The draft changed. Open your notes again.');
   remember(false);
   originals=path?new Map([...updated,...originals]):updated;
   notes=updated;path=focus;
   // Adding a private file must never extend an existing durable draft.
   persist('tab');
   source.value=active();
   draw();
  }});
 }catch(e){($('.working').hidden?label:$('#warning')).textContent=e.message}
}
$('#open-notes').onclick=$('#add').onclick=()=>useNotes('open');
$('#save').onclick=()=>useNotes('save');
$('#combine').onclick=()=>useNotes('combine');
// A starter makes a single local note and hands it to the existing editor.
function starter(map,fields){
 const form=$('#starter');
 $('main').classList.add('starting');
 form.hidden=false;
 form._map=map;
 restoreForm(form,fields);
 import('./starter-preview.js').then(({preview})=>preview(form)).catch(()=>{$('#try-case').hidden=true});
 if(map){
  const intro=document.createElement('aside');
  intro.className='context';
  const title=document.createElement('strong');
  title.textContent=map.title||'Assumption map';
  const copy=document.createElement('p');
  copy.textContent='Keep these assumptions in your note. Set your own chance of success below. Your original map stays open.';
  const list=document.createElement('ul');
  for(const item of map.items){
   const li=document.createElement('li');li.textContent=item;list.append(li);
  }
  intro.append(title,copy,list);
  form.querySelector('h1').after(intro);
 }
 form.onsubmit=async event=>{
  event.preventDefault();
  const button=event.submitter??form.querySelector('button[type=submit]'),notice=form.querySelector('[role=alert]');
  button.disabled=true;
  try{
   const [{startDecision},panel]=await Promise.all([import('./starter.js'),import('./local-note-panel.js')]);
   const fields=Object.fromEntries([...new FormData(form)].map(([name,value])=>[name,value.trim()]));
   const draft=startDecision(fields)+(map?'\n\n'+map.context:'');
   local=panel;
   path='Decision';
   notes=originals=new Map([[path,draft]]);
   copy.forget();
   persist('browser');
   source.value=draft;
   form.hidden=true;
   $('main').classList.remove('starting');
   form.reset();
   draw();
   // Until the decision reader resolves, layout can still be the height of
   // the old form. Keep a phone from landing at the bottom of the new note.
   const submitted=notes;
   await loading;
   await boundaryLoading;
   if(submitted===notes){
    $('#current').focus({preventScroll:true});
    window.scrollTo(0,0);
   }
  }catch(error){
   notice.textContent=error instanceof TypeError?'The starter could not load. Try again.':error.message;
  }finally{button.disabled=false}
 };
}

function originalFromCopy(restored,here){
  path=here;
  notes=originals=restored;
  source.value=active();
}
// Open only on fresh entry. Hash changes must never replace open notes.
async function firstDraw(){
 const stored=copy.recover();
 if(stored&&!stored.form){
  try{
   if(!Array.isArray(stored.notes)||!stored.notes.length||stored.notes.length>32||
     stored.notes.some(row=>!Array.isArray(row)||row.length!==2||row.some(v=>typeof v!=='string')))throw Error();
   const restored=new Map(stored.notes);
   if(!restored.has(stored.path)||restored.size!==stored.notes.length)throw Error();
   local=await import('./local-note-panel.js');
   const {notePath}=await import('../volvelle/local-notes.js');
   for(const name of restored.keys())if(name&&notePath(name)!==name)throw Error();
   if(stored.example){
    const {examples}=await import('./linked/examples.js');
    const item=Object.values(examples).find(x=>x.name===stored.example);
    if(item)worked={...item,title:item.note.match(/^title: (.+)$/m)[1]};
   }
   originalFromCopy(restored,stored.path);
   startAnalysis='';
   return draw();
  }catch{copy.unavailable();return draw()}
 }
 if(location.hash==='#new'||stored?.form){
  if(pinned){
   const map=stored?.map?(await import('./figure-entry.js')).readFigure(stored.map):null;
   return starter(map,stored?.form);
  }
  const start=document.createElement('section');
  start._fields=stored?.form;
  start.className='new-estimate';
  $('main').prepend(start);
  return addEstimate({start});
 }
 const figure=location.hash.startsWith('#figure-copy=');
 const shared=location.hash.startsWith('#reading-club-copy=');
 const example=pinned&&['#commute','#rollout'].includes(location.hash);
 const venue=location.hash==='#festival',evening=location.hash==='#switch';
 if(!pinned||(!figure&&!shared&&!example&&!venue&&!evening&&location.hash!=='#reading-club'))return draw();
 const fragment=location.hash,main=$('main'),message=document.createElement('p');
 message.className='transfer';
 message.setAttribute('role','status');
 const subject=example?'worked':figure?'selected':venue?'festival':evening?'evening':'reading club';
 message.textContent='Opening the '+subject+' decision…';
 main.before(message);main.hidden=true;
 try{
  const [panel,model]=await Promise.all([
   import('./local-note-panel.js'),
   example?import('./linked/examples.js'):figure?import('./figure-entry.js'):evening?import('./switch-example.js'):venue?import('./experiment-festival.js'):shared?import('./launch-transfer.js'):import('../volvelle/launch-model.js')
  ]);
  if(location.hash!==fragment)throw Error('The link changed. Reopen the '+subject+' decision.');
  const pending=figure?model.receiveFigure():null;
  const waitingHash=location.hash;
  const received=await pending;
  if(location.hash!==waitingHash)throw Error('The link changed. Reopen the original figure.');
  if(received?.kind==='map'){
   message.remove();main.hidden=false;
   starter(received);
   return draftFields($('#starter'),received);
  }
  if(figure){
   const status=document.createElement('p');
   status.textContent='This is a separate copy. Your original tree stays open.';
   $('#overview').after(status);
  }
  if(example){
   const item=model.examples[fragment];
   worked={...item,title:item.note.match(/^title: (.+)$/m)[1]};
  }
  const draft=example?worked.note:figure?received.markdown:evening?model.eveningNote:venue?model.festivalNote:shared?await model.receiveReadingClub():model.readingClubSample();
  local=panel;
  if(venue){festival=model;startAnalysis='experiments'}
  if(evening)startAnalysis='switch';
  path=example?worked.name:evening?'Evening service':figure?'Decision':venue?'Festival':'Reading club';
  notes=originals=new Map([[path,draft]]);
  source.value=draft;
  if(figure||shared)persist('tab');
  message.remove();
 }catch(error){
  message.textContent='The '+subject+' note could not open. '+error.message;
  const open=document.createElement('a');
  open.href=figure?'/decisions/':'./#open';open.textContent=figure?'Return to decisions →':'Open downloaded Markdown →';
  message.append(' ',open);
  return;
 }
 main.hidden=false;
 draw();
}
firstDraw().catch(()=>{copy.unavailable();draw()});
function route(event){
 // Following the link from the same page need not reload the document.
 if(location.hash==='#open'&&!$('dialog[open]')&&(event||!copy.active))useNotes('open');
}
window.addEventListener('hashchange',route);
route();

// Trace only the calculations in this tab. Keep figures, files and edits
// in the existing workspace. An inspected neighbour never becomes a draft.
$('#connections').onclick=()=>trace();
async function trace(start,row,useEstimate=false){
 const snapshot=notes,here=path,entries=currentEntries;
 const current=()=>snapshot===notes&&path===here&&source.value===active().replace(/\r\n?/g,'\n');
 try{
  const {inspectNotes}=await import('./connections.js');
  if(!current())return;
  inspectNotes({notes,path,entries,current,start,row,useEstimate,addNotes:()=>useNotes('extend'),
   reveal(name,index,line){
    openNote(name,index);
    if(!line)return;
    selectLine(index,line-1);
   },
   apply(draft){
    remember(false);
    path=draft.note;
    notes=new Map(notes).set(path,draft.markdown);
    persist();
    source.value=active();
    draw();
    label.textContent='Updated the '+(draft.id?'value':'link')+' on line '+draft.noteLine+'. Undo restores the previous source.';
    jump(draft.block);
   }
  });
 }catch(error){if(current())$('#warning').textContent=error.message}
}
