// The figures of one working copy: metrics, decision boundaries and, where the
// page supplies a reader, decisions. The page owns the text, its history and
// where it is saved. A figure only ever proposes the next Markdown.
import {scanFences} from '../assets/figure-fence.js';
import {calculationInfo} from '../volvelle/metric-info.js';
import {estimateUse} from './build-metric.js';
import {drawMetric} from '../volvelle/metric-view.js';

const LIMIT=32;
export const boundaries=text=>text.includes('volvelle-boundary')?scanFences(text,info=>info.trim()==='volvelle-boundary'?{tool:'boundary'}:null).blocks:[];
export const boundaryTitle=b=>b.figure.source.match(/^title:\s*(.+)$/m)?.[1]||'Decision boundary';

export function readNotes(notes,read){
 const documents=new Map();
 for(const [name,text] of notes){
  try{
   const records=read(text);
   if(records.length>LIMIT)throw Error('Use up to 32 calculations in one note.');
   documents.set(name,records);
  }catch(e){throw Error((name?name+' · ':'')+e.message)}
 }
 return documents;
}

const linksRow=()=>{
 const row=document.createElement('div');
 row.style.cssText='display:flex;gap:0 18px;flex-wrap:wrap';
 return row;
};
const action=(row,label,fn)=>{
 const b=document.createElement('button');
 b.type='button';b.textContent=label;b.onclick=fn;row.append(b);
 return b;
};

/* page: {chart, notes(), path(), local(), engine(), save(text,{review,focus}), apply(notes,path), open(name,index),
   select(line,end,index), say(text), warn(text), addNotes(), redraw(), openDecision(text), decorate(context), trial(),
   reviewHost}. A page without an engine reads metrics and boundaries only. */
export function calculationFigures(page){
 const {chart}=page;
 let boundaryModule,boundaryLoading,dispose=[],entries=[],all=[];
 const text=()=>page.notes().get(page.path());
 // A review, a dialog or a late import may only write to the text it read.
 function snapshot(host){
  const notes=page.notes(),path=page.path();
  return ()=>notes===page.notes()&&path===page.path()&&(!host||host.isConnected);
 }
 function jump(i){
  const host=chart.children[i],article=(host?.shadowRoot??host)?.querySelector('article');
  if(!article)return false;
  article.tabIndex=-1;article.focus({preventScroll:true});
  article.scrollIntoView({block:'start'});
  return true;
 }

 async function addEstimate({assumption,entry,choice=false}={}){
  const current=snapshot(),notes=page.notes(),path=page.path();
  try{
   const {buildEstimate}=await import('./estimate-form.js');
   const engine=page.engine?.()??(choice===true?await import('../volvelle/metric-decision.js'):undefined);
   if(!current())return;
   const index=entries.length;
   buildEstimate({assumption,choice,entry,entries:all,engine,notes,path,commit(next){
    if(!current())return false;
    if(choice===true){page.openDecision(next);return true}
    page.save(next,{focus:choice==='snapshot'?chart.children.length:index});
    return true;
   }});
  }catch(error){page.warn('Unable to open the calculation. '+error.message)}
 }

 async function trace(start,row,useEstimate=false){
  const current=snapshot();
  try{
   const {inspectNotes}=await import('./connections.js');
   if(!current())return;
   inspectNotes({notes:page.notes(),path:page.path(),entries:all,current,start,row,useEstimate,
    addNotes:()=>page.addNotes(),
    reveal(name,index,line){
     page.open(name,index);
     if(line)page.select(line-1,line-1,index);
    },
    apply(draft){
     page.apply(new Map(page.notes()).set(draft.note,draft.markdown),draft.note,{focus:draft.block});
     page.say('Updated the '+(draft.id?'value':'link')+' on line '+draft.noteLine+'. Undo restores the previous source.');
    }
   });
  }catch(error){if(current())page.warn(error.message)}
 }

 function drawBoundary(block,index){
  const host=document.createElement('div');
  host.dataset.type='boundary';chart.append(host);
  const current=snapshot(host);
  dispose.push(boundaryModule.mountBoundary(host,{block,markdown:text(),current,commit(next){
   if(current())page.save(next,{focus:index});
  },showSource:line=>page.select(line,line,index),challenge:async(model,button)=>{
   const {priceBoundary}=await import('./challenge-panel.js');
   if(current())await priceBoundary(button,model);
  }}));
 }

 function metricActions(box,entry,current){
  if(!entry.model?.id||entry.error||!entry.result||entry.result.issue)return;
  const row=linksRow(),kind=estimateUse(entry);
  const next=(label,choice)=>action(row,label,()=>{if(current())addEstimate({entry,choice})});
  if(kind){
   const fits=all.some(e=>e.tool==='decision'&&!e.recorded&&e.now&&
    (kind==='chance'?e.refs.some(r=>r.prob)||e.now.model.root.children.some(n=>n.children.length):e.currency===entry.result.unit));
   if(fits)action(row,'Link to existing decision',()=>{if(current())trace(entry,null,true)});
   else if(page.openDecision)next('Use in a decision',true);
  }
  if(/^\p{L}{1,24}$/u.test(entry.result.unit))next('Compare a copy in '+entry.result.unit,'snapshot');
  next('Calculate from this',false);
  box.querySelector('footer').before(row);
 }

 function sourceControl(host,index,documents){
  const entry=entries[index],markdown=text(),current=snapshot(host);
  const box=host.shadowRoot.querySelector('article'),row=linksRow();
  if(entry.recorded)row.append('Fixed decision record');
  else if(entry.tool==='metrics')metricActions(box,entry,current);
  action(row,'Find in source ↓',()=>{
   if(!current())return;
   const block=scanFences(markdown,calculationInfo).blocks[index];
   page.select(block.start+1,Math.max(block.start+1,block.end-1),index);
  });
  if(!entry.recorded&&!entry.error){
   const style=action(row,'Style figure',async()=>{
    try{
     const {styleCalculations}=await import('../volvelle/style-calculations.js');
     await styleCalculations({entries,index,markdown,render:page.engine?.()?.drawCalculation??drawMetric,current,commit(next){
      if(next===markdown)return;
      page.save(next,{focus:index});
      page.say('Updated figure style. Undo restores the previous Markdown.');
     }});
    }catch(e){page.say(e.message)}
   });
   style.dataset.style='';
  }
  if(!entry.recorded)page.decorate?.({host,box,row,entry,entries,all,index,documents,current,dispose,trace});
  box.append(row);
 }

 /* Draw what the page read. `example` keeps a worked example free of the editing controls. */
 function draw({documents,resolved,example=false,review}){
  for(const end of dispose)end();
  dispose=[];
  const shown=Array.from(chart.children,node=>Array.from(node.shadowRoot?.querySelectorAll('details')??[],d=>d.open));
  const engine=page.engine?.(),local=page.local?.();
  if(engine)for(const host of chart.children)engine.clearRanges(host);
  // Hold the height so replacing a figure cannot move the page under the reader.
  chart.style.minHeight=chart.offsetHeight+'px';
  requestAnimationFrame(()=>{chart.style.minHeight=''});
  chart.replaceChildren();
  all=resolved;
  entries=all.filter(e=>e.path===page.path());
  const extras=boundaries(text());
  if(extras.length>LIMIT)throw Error('Use up to 32 decision boundaries per note.');
  if(extras.length&&!boundaryModule){
   boundaryLoading??=import('./boundary-edit.js').then(m=>{boundaryModule=m;page.redraw()})
    .catch(()=>{boundaryLoading=null;page.say('The boundary controls could not open. Your Markdown is still available.')});
   return null;
  }
  const current=snapshot(),links=example?null:local?.connections(all);
  if(!example&&page.reviewHost&&text().includes('## Assumptions to check'))import('./map-review.js').then(({mapReview})=>{
   if(!current()||page.reviewHost.querySelector('.context'))return;
   mapReview(page.reviewHost,text(),(next,index)=>{if(current())page.save(next,{review:index})},review,
    assumption=>{if(current())addEstimate({assumption})});
  }).catch(()=>page.warn('Read the assumptions in the Markdown.'));
  const go=e=>{
   const i=all.filter(x=>x.path===e.path).indexOf(e);
   if(current()&&i>=0)page.open(e.path,i);
  };
  const trial={notes:Object.fromEntries(page.notes()),documents,...page.trial?.(),
   linkInput(entry,row){if(current())trace(entries.find(e=>e.model===entry.model),row.name)},
   label:'Apply to Markdown',scope:'Only the open notes are included. One number will change in this copy.',
   trace(info,ref){
    const target=all.find(e=>e.path===(ref.note||page.path())&&e.model?.id===ref.id&&!e.error);
    if(!target)return;
    action(info,'Go to '+(target.model.title||ref.id)+' →',()=>go(target));
    if(!example&&local)local.modeButton(info,ref,{notes:page.notes(),entries:all,
     current:()=>current()&&info.isConnected,
     commit(entry,draft){
      page.save(draft.markdown,{focus:entries.indexOf(entry)});
      page.say('Link updated on line '+draft.line+'. Undo restores the previous mode.');
     }});
   },
   offer:()=>draft=>{
    if(!current())throw Error('The Markdown changed. Review the latest source.');
    page.save(draft.markdown);
    page.say('Updated line '+draft.noteLine+'. Undo restores the original text.');
    chart.children[draft.block]?.shadowRoot?.querySelector('.try')?.focus({preventScroll:true});
   }
  };
  for(const [i,entry] of entries.entries()){
   const host=document.createElement('div');host.dataset.type=entry.tool??'metrics';chart.append(host);
   const users=links?.users.get(entry);
   const drawn=users?{...entry,usedBy:[]}:entry;
   if(engine)engine.drawCalculation(host,drawn,{trial});
   else drawMetric(host,drawn,null,trial);
   const footer=host.shadowRoot.querySelector('footer');
   if(users&&footer)local.showUsers(footer,users,page.path(),go);
   sourceControl(host,i,documents);
   host.shadowRoot.querySelectorAll('details').forEach((d,j)=>{d.open=!!shown[i]?.[j]});
  }
  extras.forEach((block,i)=>drawBoundary(block,entries.length+i));
  return {entries,all,extras};
 }
 return {draw,jump,trace,addEstimate,onDispose:fn=>dispose.push(fn)};
}

// One line about what is open, in the words both pages use.
export function overview({entries,all,extras},notes=1){
 const refs=entries.flatMap(e=>[...(e.refs??e.model?.rows.values()??[])].filter(r=>r.mode));
 const pins=refs.filter(r=>r.mode==='pinned').length,live=refs.length-pins,count=entries.length+extras.length;
 const issues=all.filter(e=>e.error||e.result?.issue||e.unverified);
 return {text:count+' calculation'+(count===1?'':'s')+(notes>1?' · '+notes+' notes open':'')+
   (live?' · '+live+' live link'+(live===1?'':'s'):'')+(pins?' · '+pins+' pinned':'')+
   (extras.length&&entries.length?' · '+extras.length+' independent':''),
  issue:issues.length?'Check links and calculations in '+[...new Set(issues.map(e=>e.path||'this note'))].join(', ')+'. Add missing source notes or edit their links.':''};
}
