import {prepareRanges} from './decision-ranges.js';
import {decimal} from './metrics.js';
import {parse} from './diagrams/model.js';
import {surface} from './diagrams/mount.js';
import {standaloneButton} from './metric-view.js';

// This panel is only loaded on demand. It never writes a source or follows
// a link beyond the set of documents the host already supplied.
const css=`
.ranges{margin:10px 0 20px;border-block:1px solid var(--rule);padding:16px 0 6px}
.ranges h3{margin-bottom:10px;text-wrap:balance}
.ranges h3:focus{outline:none}
.ranges .changed{border-left:3px solid var(--accent);padding-left:12px;margin:10px 0 14px}
.ranges .changed p{margin:3px 0}
.ranges p{margin:6px 0}
.ranges .help,.ranges .reference{font-size:14px}
.ranges .axes{display:grid;gap:14px;margin:14px 0}
.ranges .axis{background:var(--tint);padding:12px;min-width:0}
.ranges .cells{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.ranges label{display:block;min-width:0;font-size:14px;font-weight:600}
.ranges select,.ranges input{display:block;min-width:0;width:100%;height:44px;margin-top:4px;padding:6px;font:400 16px/1 var(--calculation-body,system-ui,sans-serif);border:1px solid currentColor;border-radius:3px;background:var(--background-primary,var(--paper,Canvas));color:inherit;box-sizing:border-box}
.ranges select:focus-visible,.ranges input:focus-visible{outline:2px solid currentColor;outline-offset:2px}
.ranges .actions{display:flex;flex-wrap:wrap;gap:4px 20px;align-items:center}
.ranges button{font-size:15px}
.ranges .calculate{background:var(--ink,var(--text-normal,CanvasText));color:var(--paper,var(--background-primary,Canvas));padding:5px 16px;border-radius:3px;text-decoration:none}
.ranges .reference{margin:8px 0 12px}
.ranges .reference strong{display:block}
.ranges [role=alert]:not(:empty){margin:14px 0;font-weight:650}
.ranges .report{scroll-margin-top:14px}
.ranges .report:focus{outline:none}
.ranges .report h3{margin:20px 0 12px}
.ranges .result{border-top:1px solid var(--rule);padding:12px 0 8px}
.ranges .result p{font-size:14px}
.ranges .result b{display:block;font-size:15px}
.ranges .paper{margin:16px 0;border:1px solid var(--rule)}
.ranges .paper:empty,.ranges .paper[hidden]{display:none}
.ranges .report button{margin-right:20px}
@container(min-width:675px){
 .ranges .axis{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:18px;align-items:start}
 .ranges .axis .reference{grid-column:1;grid-row:2}
 .ranges .axis .cells{grid-column:2;grid-row:1}
 .ranges .axis button{justify-self:end}
 .ranges .result{display:grid;grid-template-columns:1fr 1fr;column-gap:24px}
 .ranges .result strong{grid-column:1/-1}
}
@media print{.ranges .settings,.ranges .actions,.ranges button{display:none}}
`;
const display=new Intl.NumberFormat('en-GB',{maximumSignificantDigits:9});
const value=(n,u)=>/^[£€$]$/.test(u)?u+n.toLocaleString('en-GB',{maximumSignificantDigits:17}):decimal(n)+(u==='1'?'':' '+u);
const error=message=>{throw Error(message)};
function read(input){
 const raw=input.value.trim();
 if(!/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw)){
  input.focus();error('Enter both endpoints as numbers in the original unit.');
 }
 return Number(raw);
}

export function showRanges(box,add,entry,trial,close){
 const {documents,examples}=trial;
 const {catalogue,compare,current}=prepareRanges(documents,{note:entry.path,source:entry.source});
 const {inputs,options,pinned}=catalogue;
 const form=add(box,'form','','ranges');
 form.autocomplete='off';
 add(form,'style',css);
 const make=(parent,text,fn,cls='')=>{
  const b=add(parent,'button',text,cls);
  b.type='button';b.onclick=fn;return b;
 };
 const settings=add(form,'div','','settings');
 const h=add(settings,'h3','What could change the decision?');h.tabIndex=-1;
 add(settings,'p','Change one input at a time. Each comparison holds the others at their current values. The original stays untouched.','help');
 if(pinned.length)add(settings,'p','Pinned values stay fixed · '+pinned.join(', '),'help');
 let plot;
 form.addEventListener('ranges-close',()=>{plot?.dispose();form.remove()},{once:true});
 form.addEventListener('calculations-changed',()=>{
  if(!current(trial.documents))close('The linked inputs changed. Reopen the comparison for the latest values.');
 });
 form.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();close()}};
 if(!inputs.length){
  add(settings,'p','This decision has no live numbers to vary.');
  make(settings,'Close',()=>close());return;
 }
 function pick(parent,name,labels){
  const label=add(parent,'label',name);
  const select=add(label,'select');
  labels.forEach((text,i)=>{add(select,'option',text).value=i});
  return select;
 }
 const chosen=pick(settings,'Measure the advantage of',options);
 add(settings,'p','Positive means this option leads its best alternative. A negative value means another option leads. Zero is a tie.','help');
 const axes=add(settings,'div','','axes');
 const controls=add(settings,'div','','actions');
 const more=make(controls,'Add input',()=>axis().focus());
 const calculate=add(controls,'button','Compare','calculate');calculate.type='submit';
 make(controls,'Close',()=>close());
 const issue=add(settings,'p');issue.setAttribute('role','alert');
 const report=add(form,'div','','report');report.tabIndex=-1;
 const title=add(report,'div');title.setAttribute('role','status');
 const paper=add(report,'div','','paper');
 const rest=add(report,'div');
 const list=[];
 function reset(){
  issue.textContent='';
  title.replaceChildren();rest.replaceChildren();plot?.dispose();plot=null;paper.replaceChildren();paper.hidden=true;
 }
 function update(){
  more.hidden=list.length>=Math.min(inputs.length,8);
  list.forEach(item=>item.remove.hidden=list.length===1);
  reset();
 }
 function axis(preset){
  const item=add(axes,'div','','axis');
  const select=pick(item,'Input',inputs.map(r=>r.row+' · '+(r.title||r.id)+(r.note?' · '+r.note:'')));
  const ref=add(item,'div','','reference');
  const cells=add(item,'div','','cells');
  const amounts=['Low','High'].map(name=>{
   const input=add(add(cells,'label',name),'input');
   input.type='text';input.inputMode='decimal';input.spellcheck=false;
   return input;
  });
  const remove=make(item,'Remove',()=>{
   list.splice(list.indexOf(state),1);item.remove();update();
   list.at(-1).select.focus();
  });
  const state={select,amounts,remove};
  const taken=new Set(list.map(r=>r.select.selectedIndex));
  const index=inputs.findIndex((r,i)=>preset?r.id===preset.id&&r.row===preset.row:!taken.has(i));
  select.selectedIndex=Math.max(0,index);
  list.push(state);
  select.onchange=()=>{
   const r=inputs[select.selectedIndex];
   ref.textContent=(r.note||'This note')+' › '+r.id+' › '+r.row;
   add(ref,'strong','Now · '+value(r.value,r.unit));
   if(r.unit==='1')add(ref,'span','For a rate, 0.2 means 20%.');
   amounts.forEach(field=>{field.value='';field.placeholder=decimal(r.value)});
   reset();
  };
  select.onchange();
  if(preset){amounts[0].value=decimal(preset.low);amounts[1].value=decimal(preset.high)}
  update();
  return select;
 }
 form.oninput=reset;
 if(examples?.length){
  settings.insertBefore(add(settings,'p','The starting ranges are examples. Replace them with your own estimates.','help'),axes);
  examples.forEach(axis);
 }else axis();
 form.onsubmit=e=>{
  e.preventDefault();reset();
  try{
   const ranges=list.map(({select,amounts})=>{
    const {id,row,note,value}=inputs[select.selectedIndex];
    return {id,row,note,expected:value,low:read(amounts[0]),high:read(amounts[1])};
   });
   const result=compare({option:options[chosen.selectedIndex],ranges});
   const {rows,option,currency,baseline,markdown}=result;
   const money=n=>(n<0?'−':'')+currency+display.format(Math.abs(n));
   const changes=rows.filter(r=>r.changes);
   add(title,'h3',!changes.length?'Same choice at every endpoint':changes.length===1?changes[0].label+' changes the choice':changes.length+' inputs can change the choice');
   const lead=baseline.gap>0?'leads':baseline.gap<0?'trails':'ties with';
   add(title,'p','Now · '+option+' '+lead+' '+baseline.rivals.join(' / ')+(baseline.gap?' by '+money(Math.abs(baseline.gap)):'')+'.');
   if(changes.length){
    const headline=add(title,'div','','changed');
    for(const row of changes)for(const c of row.cases)if(c.result.choice!==baseline.choice)
     add(headline,'p',row.label+' at '+value(c.value,row.input.unit)+' → '+c.result.choice);
   }
   add(title,'p','Each endpoint was tested separately. The span measures the change in advantage. It says nothing about likelihood.','help');
   if(markdown){
    paper.hidden=false;
    plot=surface(paper);
    plot.set(parse('volvelle-sensitivity',markdown.split('\n').slice(1,-1).join('\n')));
   }else add(rest,'p','Chart unavailable. '+result.chartIssue);
   for(const row of rows){
    const block=add(rest,'div','','result');
    add(block,'strong',row.label+' · '+(row.changes?'Choice changes':'Same choice'));
    for(const {value:n,result:r} of row.cases){
     const cell=add(block,'p');
     add(cell,'b',value(n,row.input.unit)+' → '+r.choice);
     add(cell,'span',option+' '+money(r.value)+' vs '+r.rivals.join(' / ')+' '+money(r.other)+'.');
     if(r.testGain!==undefined)add(cell,'span',r.testGain?' Testing first is worth '+money(Math.abs(r.testGain))+(r.testGain>0?' more':' less')+' than acting now.':' Testing first breaks even.');
    }
   }
   if(markdown)standaloneButton(rest,add,()=>markdown,'Copy sensitivity chart','Copied a fixed chart with the option, input names and amounts. No note paths or live links.');
   make(rest,'Edit ranges ↑',()=>list[0].amounts[0].focus());
   make(rest,'Close comparison',()=>close());
   report.focus({preventScroll:true});
   report.scrollIntoView({block:'start'});
  }catch(err){reset();issue.textContent=err.message}
 };
 reset();
 h.focus({preventScroll:true});
 form.scrollIntoView({block:'start'});
}
