import {prepareTrial} from '../../volvelle/decision-trial.js';
import {standaloneDecision} from '../../volvelle/metric-decision.js';
import {standaloneButton} from '../../volvelle/metric-view.js';
import {directChance} from '../switch-model.js';
import {switchPoints,meetsGoal,outcomeLimits} from '../outcome-limits.js';
import {testChoice} from '../experiment-signals.js';
import {applyTrial,appendPin,originalStudy,pinStudy,readPins,replayPin} from './study.js';
import {comparisonStyle} from './comparison-style.js';

function add(parent,tag,text='',cls=''){
 const el=document.createElement(tag);
 el.textContent=text;el.className=cls;parent.append(el);return el;
}
function quantity(parent,number,suffix='',prefix=''){
 parent.textContent=prefix;
 add(parent,'span',number,'quantity');
 parent.append(suffix);
}
function button(parent,label,fn,cls=''){
 const b=add(parent,'button',label,cls);
 b.type='button';b.onclick=fn;return b;
}
const fmt=n=>n.toLocaleString('en-GB',Math.abs(n)<.01?{maximumSignificantDigits:3}:{maximumFractionDigits:2});
const pct=n=>fmt(n*100)+'%';
const amount=(n,u)=>['£','$','€'].includes(u)?(n<0?'−':'')+u+fmt(Math.abs(n)):fmt(n)+(u==='1'?'':' '+u);
const view=el=>{el.tabIndex=-1;el.focus({preventScroll:true});el.scrollIntoView({block:el.classList.contains('summary')?'start':'nearest'})};
function joinBranches(parent,rows){
 const make=tag=>document.createElementNS('http://www.w3.org/2000/svg',tag);
 const svg=make('svg');
 svg.setAttribute('class','branches');svg.setAttribute('aria-hidden','true');
 parent.prepend(svg);
 const paths=rows.map(()=>{
  const edge=make('path');
  const tip=make('circle');tip.setAttribute('r',3.5);
  edge.setAttribute('fill','none');svg.append(edge,tip);
  return {edge,tip};
 });
 const root=make('rect');
 root.setAttribute('width',7);root.setAttribute('height',7);root.setAttribute('fill','currentColor');svg.append(root);
 const resize=new ResizeObserver(()=>{
  const w=svg.clientWidth,h=parent.clientHeight/2;
  const centres=rows.map(r=>r.offsetTop+r.offsetHeight/2);
  paths.forEach(({edge,tip},i)=>{
   edge.setAttribute('d','M5 '+h+' C'+w*.45+' '+h+' '+w*.6+' '+centres[i]+' '+(w-4)+' '+centres[i]);
   tip.setAttribute('cx',w-4);tip.setAttribute('cy',centres[i]);
  });
  root.setAttribute('transform','translate(5 '+h+') rotate(45) translate(-3.5 -3.5)');
 });
 for(const row of rows)resize.observe(row);
 resize.observe(svg);
 return {paint(options){
  paths.forEach(({edge:p,tip},i)=>{
   const colour=options[i].best?'var(--accent)':'var(--rule)';
   p.setAttribute('stroke',colour);
   tip.setAttribute('stroke',colour);
   tip.setAttribute('fill',options[i].best?colour:'var(--paper)');
   p.setAttribute('stroke-width',options[i].best?3:1.5);
   p.setAttribute('stroke-linecap','round');
  });
 },dispose:()=>resize.disconnect()};
}

export function mountComparison(context){
 const {host,entry,entries,notes,documents,current,example}=context;
 const study=prepareTrial(documents,{note:entry.path,source:entry.source});
 const {inputs,currency,min}=study.catalogue;
 context={...context,study};
 const money=n=>amount(n,currency);
 const chance=i=>directChance(entry,i);
 const axes=inputs.filter(chance);
 const match=([id,row])=>inputs.find(i=>i.id===id&&i.row===row&&i.note===entry.path);
 const extra=example&&match(example.secondary);
 const isPercent=i=>!!chance(i)||i===extra&&!!example?.secondary[4];
 const display=(i,v)=>isPercent(i)?pct(v):amount(v,i.unit);
 const name=i=>i===extra&&example.secondary[4]||((chance(i)||i===extra)&&i.title?.replace(/ \(0 to 1\)$/,''))||i.row;
 const where=i=>(i.note||'This note')+' › '+i.id+' › '+i.row;
 const root=host.shadowRoot,box=root.querySelector('article'),summary=box.querySelector('.summary');
 const sourceTable=box.querySelector('table'),structure=box.querySelector('.structure');
 const compare=box.querySelector('.compare-inputs'),explore=box.querySelector('.explore-map');
 const copy=box.querySelector('footer button');
 const choice=testChoice(study,entry);
 let changes=new Map(),axis=axes[0]??inputs[0],goal,levels,design,now=entry.now,selected,revision=0;
 const value=i=>changes.get(i)??i.value;
 const settings=()=>({goal,axis,levels,design});
 const trial=()=>changes.size?applyTrial(context,changes):{entry,documents,copies:notes};
 const pins=readPins(notes.get(entry.path)).filter(p=>p.issue||p.title===entry.title);
 const stale=pin=>{
  try{return replayPin(context,pin).stale}catch{return true}
 };

 add(root,'style',comparisonStyle);
 box.classList.add('study');
 if(entry.now.model.paper)box.classList.add('custom');
 summary.replaceChildren();
 const split=add(summary,'div','','split');
 const left=add(split,'div'),rail=add(split,'div','','rail');
 const top=add(left,'div','','spread'),badge=add(top,'span','','badge');
 const caption=add(top,'span','','quiet');
 const list=add(left,'div','','option-list');
 const rows=entry.now.options.map(({label},index)=>{
  const row=add(list,'div','','option-line');
  const option=button(row,label,()=>sourceTable.querySelectorAll('tbody button')[index]?.click(),'outcome-label');
  option.setAttribute('aria-label','Edit option '+label);
  const score=add(row,'span','','amount'),reason=add(row,'div','','quiet');
  return {row,option,score,reason};
 });
 const lines=joinBranches(list,rows.map(r=>r.row));
 const verdict=add(left,'div');
 verdict.setAttribute('aria-live','polite');
 const insight=add(verdict,'div','','insight');
 const tipping=add(verdict,'p','','quiet');
 const change=add(rail,'div','','spread');
 add(change,'h3',inputs.length?'Try a change':'Your options');
 const reset=button(change,'Reset trial',()=>{changes.clear();goal=levels=design=undefined;axis=axes[0]??inputs[0];refresh()});
 const fields=add(rail,'div'),other=add(rail,'div'),delta=add(rail,'div');
 const warning=add(summary,'p','','alert');warning.setAttribute('role','alert');
 const routes=add(summary,'div','','route');
 const tools=add(summary,'div','','actions-line utility');
 const focus=add(summary,'div','','focus');focus.hidden=true;
 const more=add(summary,'div','','actions-line');
 const slot=add(box,'slot');slot.name='note-actions';
 summary.after(slot);
 if(structure)tools.append(structure);
 const review=button(delta,'Review changes →',reviewChanges,'action');
 const pin=button(tools,'Pin comparison',savePin);
 const saved=button(tools,'Comparisons ('+pins.length+')'+(pins.some(stale)?' · Check inputs':''),showPins);
 saved.hidden=!pins.length;
 const copyTrial=add(tools,'div');
 standaloneButton(copyTrial,add,()=>standaloneDecision(trial().entry),'Copy trial Markdown','Copied a fixed trial without live links.');
 if(copy)tools.append(copy,copy.nextElementSibling);
 if(context.sourceStyle)tools.append(context.sourceStyle);
 // Keep all the reader's links, plan and working in place. Its original
 // baseline table remains useful for comparing recorded and current values.
 const baseline=document.createElement('details');baseline.className='workbench';
 add(baseline,'summary',entry.refs.length?'Recorded values and live inputs':'Values in the note');
 sourceTable.before(baseline);
 baseline.append(sourceTable);
 const fieldsByInput=new Map();
 const primary=[...new Set([axes[0],extra,...axes,...inputs].filter(Boolean))].slice(0,2);
 function field(parent,input){
  const line=add(parent,'div','','variable');
  const label=add(line,'label'),bar=add(label,'span','','spread');
  const percent=isPercent(input);
  const title=name(input),text=title+(percent?' (%)':input.unit==='1'?'':' ('+input.unit+')');
  add(bar,'span',text);
  const number=add(bar,'input');number.type='number';number.step='any';number.inputMode='decimal';
  number.setAttribute('aria-label',text);
  if(percent){number.min=0;number.max=100}
  const spec=extra===input?example.secondary:null;
  const low=spec?spec[2]:0,high=spec?spec[3]:1;
  let slider;
  if((chance(input)||spec)&&input.value>=low&&input.value<=high){
   slider=add(line,'input');slider.type='range';slider.min=low;slider.max=high;
   slider.step=percent ? .01 : 1;slider.setAttribute('aria-label','Vary '+title);
   slider.oninput=()=>update(input,slider.valueAsNumber);
  }
  number.oninput=()=>{
   if(!number.validity.valid||!number.value){invalid('Enter a valid '+text+'.');return}
   update(input,percent?Number((number.valueAsNumber/100).toPrecision(15)):number.valueAsNumber,number);
  };
  number.onblur=()=>{if(!warning.textContent)sync()};
  fieldsByInput.set(input,{number,slider,percent});
 }
 for(const input of primary)field(fields,input);
 if(inputs.length){
  const select=add(other,'select');
  select.setAttribute('aria-label','Inspect another input');
  select.add(new Option('All inputs & sources ('+inputs.length+')',''));
  inputs.forEach((input,i)=>select.add(new Option(where(input)+' · '+display(input,input.value),i)));
  const detail=add(other,'div');
  select.onchange=()=>{
   if(selected&&!primary.includes(selected))fieldsByInput.delete(selected);
   detail.replaceChildren();selected=inputs[select.value];
   if(!selected)return;
   if(!primary.includes(selected))field(detail,selected);
   button(detail,'Go to '+where(selected)+' →',()=>context.go(selected));
   sync();
  };
 }else add(rail,'p','These values are fixed. Edit an option to make an amount or a chance adjustable.','quiet');
 const tip=example&&match(example.quick);
 const quick=tip&&button(verdict,'Try '+display(tip,example.quick[2])+(tip===extra?' wait':'')+' →',()=>update(tip,example.quick[2]));
 function sync(active){
  for(const [input,{number,slider,percent}] of fieldsByInput){
   const v=value(input);
   if(number!==active)number.value=percent?Number((100*v).toPrecision(15)):v;
   if(slider){
    slider.hidden=v<+slider.min||v>+slider.max;
    slider.value=v;
    slider.setAttribute('aria-valuetext',display(input,v));
   }
  }
 }
 function update(input,v,active){
  if(!Number.isFinite(v)||Math.abs(v)>Number.MAX_SAFE_INTEGER){invalid('Check the size of this input.');return}
  if(v===input.value)changes.delete(input);else changes.set(input,v);
  refresh(active);
 }
 function clear(){
  revision++;pin.disabled=false;focus.hidden=true;focus.replaceChildren();warning.textContent='';
  for(const route of routes.children)route.setAttribute('aria-expanded','false');
 }
 function invalid(message){
  clear();warning.textContent=message;
  routes.hidden=pin.hidden=review.hidden=copyTrial.hidden=true;
  reset.hidden=false;badge.textContent='Previous result · check inputs';
 }
 function open(title,trigger){
  clear();focus.hidden=false;
  trigger?.setAttribute('aria-expanded','true');
  const head=add(focus,'div','','spread');
  add(head,'h3',title);
  button(head,'Close',()=>{clear();trigger?.focus()});
 }
 function route(label,hint,fn){
  const control=button(routes,'',()=>fn(control));
  add(control,'strong',label);add(control,'span',hint);
  control.setAttribute('aria-expanded','false');
  return control;
 }
 function refresh(active){
  clear();
  sync(active);
  try{
   now=changes.size?study.trial([...changes]).now:entry.now;
   const pending=!!changes.size;
   review.hidden=copyTrial.hidden=!pending;
   reset.hidden=!(pending||goal!=null||design);
   if(structure)structure.hidden=pending;
   if(context.sourceStyle)context.sourceStyle.hidden=pending;
   baseline.querySelector('summary').textContent=pending?'In the note · original values':entry.refs.length?'Recorded and current values':'Values in the note';
   for(const item of rows)item.option.disabled=pending;
   pin.hidden=false;routes.hidden=!routes.childElementCount;
   if(quick)quick.hidden=pending||tip.value===example.quick[2];
   if(copy)copy.hidden=pending;
   badge.textContent=pending?'Trial · note unchanged':inputs.length?'Live':entry.refs.length?'Pinned':'Fixed';
   caption.textContent=(example?example.measure+' · ':'')+(min?'Lowest average':'Highest average');
   const tied=now.winners.length>1;
   const next=now.options.filter(o=>!o.best).sort((a,b)=>min?a.value-b.value:b.value-a.value)[0];
   now.options.forEach(({best,value,label},i)=>{
    const {row,option,score,reason}=rows[i];
    row.classList.toggle('best',best);row.classList.toggle('long',money(value).length>14);
    option.classList.toggle('choice',best&&!tied);
    score.textContent=money(value);
    const original=entry.now.options[i];
    const status=best?tied?'Joint leader':min?'Lowest expected value':'Highest expected value':'';
    let node=now.model.root.children[i];
    let shared=now.model.root.value?.lo??0;
    while(node.kind==='decision'&&node.children.length===1){
     shared+=node.value?.lo??0;node=node.children[0];
    }
    const fixed=node.kind==='leaf'?'Same in every outcome':'';
    const outcomes=node.kind==='chance'&&node.children.length===2?node.children.map(child=>
     child.label+' '+money(shared+(node.value?.lo??0)+now.result.stats.get(child).mean)).join(' · '):'';
    reason.textContent=pending?(status?status+' · ':'')+'In note '+money(original.value):status||outcomes||fixed;
    score.classList.toggle('change',best&&(!tied||label===now.winners[0]));
    reason.hidden=!reason.textContent;
   });
   lines.paint(now.options);
   insight.classList.toggle('choice',tied);
   const gap=next&&Math.abs(now.value-next.value);
   if(tied||!next)insight.textContent=now.choice;
   else if(gap)quantity(insight,money(gap),(min?' less than ':' ahead of ')+next.label+'.');
   else insight.textContent='The lead is smaller than the displayed precision.';
   tipping.textContent='';
   const probability=axis&&chance(axis)?axis:axes[0];
   if(probability){
    const points=switchPoints(study,entry,probability,[...changes],entries);
    const nearest=points?.sort((a,b)=>Math.abs(a.p-value(probability))-Math.abs(b.p-value(probability)))[0];
    if(nearest)quantity(tipping,pct(nearest.p),' · '+name(probability)+'.',nearest.winners.join(' and ')+' tie near ');
   }
   delta.replaceChildren();
   if(pending){
    add(delta,'p','In the note · '+entry.now.choice+' · '+money(entry.now.value),'delta');
    for(const [input,v] of changes)add(delta,'p',name(input)+' · '+display(input,input.value)+' → '+display(input,v),'quiet');
    delta.append(review);
    add(delta,'p','Temporary until applied or pinned.','quiet');
   }
   if(goal!=null)showGoalState();
   if(design)reprice();
  }catch(e){invalid(e.message)}
 }

 function showGoalState(){
  reset.hidden=false;
  quantity(add(delta,'p','','quiet goal'),money(goal),'.',(meetsGoal(now,goal)?'Meets':'Misses')+' the target of ');
 }
 function targetText(){
  if(goal==null||!axis)return '';
  const {segments,nearest}=outcomeLimits(study,entry,axis,goal,[...changes],levels);
  const show=v=>display(axis,v);
  const span=segments.map(({from,to})=>from===to?show(from):show(from)+' to '+show(to)).join(' or ');
  return {nearest,text:(min?'At most ':'At least ')+money(goal)+' · '+name(axis)+' · '+
   (span||'No tested value works')+'.'+(levels?' Checked '+(levels.steps+1)+' levels, including both limits.':'')};
 }
 function target(trigger){
  open('Work back from a target',trigger);
  const form=add(focus,'form');
  const row=add(form,'div','','actions-line');
  const label=add(row,'label',(min?'At most':'At least')+' ('+currency+') ');
  const number=add(label,'input');number.type='number';number.required=true;number.step='any';number.inputMode='decimal';
  number.value=goal??example?.goal??Number(now.value.toPrecision(6));
  const select=add(row,'select');select.setAttribute('aria-label','Input to vary');
  inputs.forEach((i,k)=>select.add(new Option(name(i)+' · '+i.id,k,false,i===axis)));
  const custom=add(form,'div','','actions-line');
  const fields=['From','To','Steps'].map((caption,index)=>{
   const input=add(add(custom,'label',caption+' '),'input');
   input.type='number';input.step=index===2?'1':'any';input.required=true;
   if(index===2){input.min=1;input.max=100}
   return input;
  });
  add(form,'button','Check target','action').type='submit';
  const answer=add(form,'div');answer.setAttribute('role','status');
  const hint=add(form,'p','','quiet');
  function adjust(){
   const i=inputs[select.value];
   custom.hidden=!!chance(i);
   const saved=i===axis&&levels;
   const bounds=saved?[levels.low,levels.high,levels.steps]:
    i===extra?[...example.secondary.slice(2,4),10]:[null,null,10];
   for(const [k,f] of fields.entries()){
    f.disabled=custom.hidden;
    f.value=bounds[k]==null?'':k<2&&isPercent(i)?100*bounds[k]:bounds[k];
   }
   hint.textContent=(custom.hidden?'Check every whole percentage from 0 to 100.':
    'Choose the limits in '+(isPercent(i)?'percent':i.unit==='1'?'the original units':i.unit)+' and divide them into equal steps.')+
    ' Each level compares the best average with your target. All other inputs stay as shown. Values between levels may differ.';
  }
  adjust();select.onchange=adjust;
  form.oninput=()=>{answer.replaceChildren();goal=undefined;delta.querySelector('.goal')?.remove()};
  form.onsubmit=e=>{
   e.preventDefault();answer.replaceChildren();
   try{
    goal=number.valueAsNumber;axis=inputs[select.value];
    const [low,high,steps]=fields.map(f=>f.valueAsNumber),unit=isPercent(axis)?100:1;
    levels=custom.hidden?undefined:{low:low/unit,high:high/unit,steps};
    delta.querySelector('.goal')?.remove();
    const {nearest,text}=targetText();
    add(answer,'p',text,'insight');
    add(answer,'p',(meetsGoal(now,goal)?'Meets':'Misses')+' the target now at '+display(axis,value(axis))+'.');
    if(nearest!=null&&nearest!==value(axis))button(answer,'Try '+display(axis,nearest)+' →',()=>{update(axis,nearest);view(summary)});
    delta.querySelector('.goal')?.remove();showGoalState();
   }catch(error){goal=undefined;add(answer,'p',error.message,'alert')}
  };
  if(custom.hidden||fields.every(f=>f.value))form.requestSubmit();
  view(focus);
 }
 function noteForTest(model){
  const best=model.tests.reduce((a,b)=>a.net>=b.net?a:b);
  return (model.leaders.length?model.leaders.join(' / '):best.name)+' · '+
   (best.net>0?money(best.net)+' better than acting now':best.net<0?money(-best.net)+' worse than acting now':'ties with acting now')+' after costs.';
 }
 function setReport(model){
  reset.hidden=false;
  delta.querySelector('.evidence')?.remove();
  add(delta,'p',noteForTest(model),'quiet evidence');
 }
 async function reprice(){
  const at=revision;
  try{
   const {priceDesigns}=await import('../experiment-model.js');
   if(current()&&revision===at&&design)setReport(priceDesigns(trialStudy().study,design));
  }catch(e){
   if(current()&&revision===at){
    design=undefined;delta.querySelector('.evidence')?.remove();
    warning.textContent=e.message+' Set up a new test to compare again.';
   }
  }
 }
 function trialStudy(){
  const tested=trial();
  return {entry:tested.entry,study:changes.size?prepareTrial(tested.documents,{note:entry.path,source:entry.source}):study};
 }
 async function tests(trigger){
  open((changes.size?'Trial':'In the note')+' · '+now.choice+' · '+money(now.value),trigger);
  const at=revision;
  try{
   const [{showTests},matrix]=await Promise.all([import('../experiment-panel.js'),choice.outcomes?import('../experiment-matrix.js'):null]);
   if(!current()||revision!==at)return;
   const tested=trialStudy();
   const initial=design??(example&&!choice.outcomes?{dayCost:0,tests:[{name:example.test,n:null,accuracy:.8,secondAccuracy:.8,setup:example.price,perUnit:0,days:0}]}:undefined);
   const panel=add(focus,'section','','experiments');
   showTests({...tested,box:panel,add,make:button,choice:testChoice(tested.study,tested.entry),matrix,money,initial,
    onChange:(draft,model)=>{if(current()&&at===revision){design=draft;setReport(model)}},
    backLabel:'Back to decision',back:()=>{clear();view(summary)}});
   if(initial)add(focus,'p','These costs and report rates are assumptions. Edit tests to change them.','quiet');
   const keep=button(focus,'Pin comparison with test',savePin);
   const updatePin=()=>{keep.hidden=pin.disabled=!!panel.querySelector('.answer[hidden]')};
   updatePin();
   panel.addEventListener('click',updatePin);
   panel.addEventListener('keydown',updatePin);
   if(!initial)view(panel.querySelector('h3')??focus);
  }catch(error){warning.textContent=error.message}
 }
 async function map(trigger){
  clear();
  const at=revision;
  try{
   const {showChallenge}=await import('../challenge-panel.js');
   if(!current()||revision!==at)return;
   const tested=trialStudy();
   const axes=primary.filter(i=>chance(i)||i===extra);
   const ranges=axes.map(({note,id,row},idx)=>{
    const [, ,low,high]=axes[idx]===extra?example.secondary:[null,null,0,1];
    return {note,id,row,low:Math.min(low,value(axes[idx])),high:Math.max(high,value(axes[idx]))};
   });
   await showChallenge(trigger,{...tested,entries,current,ranges,notes,commit:changes.size?undefined:context.commit,
    fromTrial:!!changes.size,initial:changes.size?axes.map(value):null,
    onTrial:(_,values)=>{
     for(const [i,input] of axes.entries()){
      if(input.value===values[i])changes.delete(input);else changes.set(input,values[i]);
     }
     refresh();
    }});
  }catch(error){warning.textContent=error.message}
 }
 function reviewChanges(){
  open('Before you apply',review);
  try{
   const {edits,effects,copies}=trial();
   for(const item of edits)add(focus,'p',(item.note||'This note')+' · line '+item.noteLine+' · '+item.before+' → '+item.after);
   const show=s=>(s.choice?s.choice+' · ':'')+amount(s.value,s.unit);
   for(const item of effects){
    add(focus,'p',(item.note||'This note')+' › '+item.title+' · '+(item.mode==='pinned'?'Pinned · ':'')+show(item.before)+' → '+show(item.after),'quiet');
    if(item.after.plan||item.before.plan)add(focus,'p','Next steps · '+(item.after.plan?.join(' → ')||'No single plan'));
   }
   add(focus,'p','Only the numbers above change in your open copies. Undo restores them together. A test or target stays temporary unless you pin the comparison.');
   button(focus,'Apply to note'+(new Set(edits.map(e=>e.note)).size>1?'s':''),()=>context.apply(copies),'action');
   button(focus,'Cancel',()=>{clear();review.focus()}).style.marginLeft='20px';
  }catch(e){add(focus,'p',e.message,'alert')}
  view(focus);
 }
 function pinText(model){
  const lines=[entry.title,(min?'Minimise':'Maximise')+' · '+currency,'At the time · '+entry.now.choice+' · '+money(entry.now.value)];
  for(const [i,v] of changes)lines.push(where(i)+' · '+display(i,i.value)+' → '+display(i,v));
  lines.push('Fixed result · '+now.choice+' · '+money(now.value));
  for(const o of now.options)lines.push(o.label+' · '+money(o.value));
  if(goal!=null)lines.push(targetText().text);
  if(model){
   lines.push(noteForTest(model));
   for(const test of model.tests){
    lines.push(test.name+' · cost '+money(test.total)+' · net gain '+money(test.net));
    test.signals.forEach((s,i)=>{
     const label=test.reports?.[i]??[model.choice.first,model.choice.second][i];
     lines.push(label+' report · '+(s.chance?pct(s.chance)+' → '+(s.selected||s.action||'Tie')+' · '+money(s.value??s.best)+' before costs':'impossible'));
    });
   }
  }
  return lines.join('\n');
 }
 async function savePin(){
  open('Keep a fixed comparison',pin);
  const at=revision;
  try{
   let model;
   if(design){
    const {priceDesigns}=await import('../experiment-model.js');
    if(!current()||revision!==at)return;
    model=priceDesigns(trialStudy().study,design);
   }
   const data=pinStudy(context,changes,settings()),text=pinText(model);
   originalStudy(data,entry.path);
   const next=appendPin(notes.get(entry.path),data,text);
   add(focus,'p','This adds the result, trial inputs and calculation sources to the active note. It leaves live values alone. A pin can be replayed in Tools.');
   const names=new Set(data.sources.map(([name])=>name).filter(Boolean));
   if(names.size)add(focus,'p','Includes linked calculation blocks and their comments from '+[...names].join(', ')+'. Review before sharing.','alert');
   add(focus,'pre',text,'proof');
   const detail=add(focus,'details');
   add(detail,'summary','Review the calculation sources');
   add(detail,'pre',JSON.stringify(data,null,2),'proof');
   button(focus,'Add comparison to note',()=>context.commit(next),'action');
  }catch(error){add(focus,'p',error.message,'alert')}
  view(focus);
 }
 function showPins(){
  open('Fixed comparisons',saved);
  for(const [k,pin] of pins.entries()){
   const section=add(focus,'section');
   try{
    if(pin.issue)throw Error(pin.issue);
    const old=originalStudy(pin,entry.path);
    const fixed=old.result;
    add(section,'p',(k+1)+' · '+fixed.choice+' · '+money(fixed.value),'insight');
    const replay=replayPin(context,pin);
    add(section,'p',replay.stale?'Source changed · check the new result before using it.':'Sources match the saved comparison.',replay.stale?'alert':'quiet');
    for(const [i,v] of old.changes)add(section,'p',where(i)+' · '+display(i,i.value)+' → '+display(i,v));
    if(pin.goal!=null)add(section,'p','Target · '+money(pin.goal));
    if(pin.design)add(section,'p','Test assumptions · '+pin.design.tests.map(t=>t.name).join(', '));
    add(section,'p','With current inputs · '+replay.result.choice+' · '+money(replay.result.value));
    button(section,'Replay on current inputs',()=>{
     changes=replay.changes;axis=replay.axis??axes[0]??inputs[0];goal=replay.goal;levels=replay.levels;design=replay.design;
     refresh();view(summary);
    });
   }catch(error){add(section,'p',error.message,'alert')}
  }
  view(focus);
 }
 if(axes.length)route('What tips the balance?',extra||axes.length>1?'Map two inputs together':'Map the live chance',map);
 if(axis){
  const goalButton=route('Can we reach a target?','Work backwards from an outcome',target);
  if(example)quantity(goalButton.firstChild,money(example.goal),'?','Can we reach ');
 }
 if(choice)route(example?.question||'Is a test worth it?','Compare actions after a report',tests);


 const working=box.querySelector(':scope > details:not(.workbench)');
 if(working)button(more,'How the note is calculated',()=>{working.open=true;view(working)});
 if(compare){
  // The existing form and its deep links retain the single owner for
  // simulations, ranges and relative targets. It always uses the live note.
  more.append(compare);
  add(more,'span','Ranges, simulation and target leads from the note','quiet');
 }
 if(explore){
  explore.hidden=true;
  if(axes.length>1)routes.firstChild.setAttribute('aria-label','What tips the balance? Explore two futures');
 }
 refresh();
 return lines.dispose;
}
