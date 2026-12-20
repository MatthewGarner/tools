import {workshopSubject} from '../assets/workshop-brief.js';
import {readFinding,probabilities,checkPoints} from './workshop-estimate.js';
import {amount} from '../volvelle/decision-record.js';

function button(add,parent,label,click){
 const el=add(parent,'button',label);el.type='button';el.onclick=click;return el;
}

// Keep the paper exercise and the decision owner's numeric assumptions
// independent. Never mine a workshop summary for numbers.
function scenarios(add,box,entry){
 const options=probabilities(entry);
 if(!options.length)return ()=>undefined;
 const panel=add(box,'details'),summary=add(panel,'summary','Try two chances');
 add(panel,'p','Enter your own what-if values. Each replaces this live probability wherever it feeds the decision. Other inputs, pins and the original model stay fixed.');
 const label=add(panel,'label','Live probability');
 const select=add(label,'select');
 for(const r of options)select.add(new Option(r.name));
 label.hidden=options.length===1;
 const basis=add(panel,'strong');
 const pair=add(panel,'div',null,'chances');
 const inputs=['Low (%)','High (%)'].map(name=>{
  const el=add(add(pair,'label',name),'input');el.inputMode='decimal';return el;
 });
 const outcome=add(panel,'div',null,'point-check');outcome.setAttribute('role','status');
 const clear=button(add,panel,'Clear scenarios',()=>{
  inputs.forEach(el=>el.value='');update();inputs[0].focus();
  // Clearing by button also invalidates the author's earlier approval.
  panel.dispatchEvent(new Event('input',{bubbles:true}));
 });
 function read(){
  if(inputs.every(el=>!el.value.trim()))return;
  const values=inputs.map(el=>/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(el.value.trim())?Number(el.value):NaN);
  if(values.some(Number.isNaN))throw Error('Enter two percentages with up to two decimal places.');
  return checkPoints(entry,select.selectedIndex,...values);
 }
 function update(){
  const ref=options[select.selectedIndex];
  basis.textContent=ref.name+' · now '+amount(ref.current,ref.unit);
  outcome.replaceChildren();
  clear.hidden=inputs.every(el=>!el.value);
  summary.textContent=clear.hidden?'Try two chances':'Your scenarios';
  try{
   const test=read();
   if(!test)return;
   const [a,b]=test.points;
   add(outcome,'strong',a.choice===b.choice?'Same choice at both points':'Different choices at these points');
   for(const p of test.points){
    const row=add(outcome,'p');
    add(row,'span',p.percent+'% → '+p.choice);
    add(row,'b',amount(p.value,entry.currency));
   }
   add(outcome,'p','Other values may lead to different choices.');
  }catch(e){if(inputs.every(el=>el.value.trim()))outcome.textContent=e.message}
 }
 select.onchange=()=>{inputs.forEach(el=>el.value='');update()};
 inputs.forEach(el=>el.oninput=update);
 update();
 return ()=>read()?.summary;
}

export function attachFinding(add,section,entry){
 const summary=section.querySelector('summary');
 const initial=summary.textContent;
 const stage=add(section,'div'),preview=add(section,'div');
 add(stage,'p','Bring one reviewed group estimate, premortem risk or pairwise ranking. In the workshop, choose Review for a brief or Run offline, then copy or download the Markdown. Leave out names, links and individual answers.');
 const raw=add(add(stage,'label','Paste the workshop Markdown'),'textarea');
 raw.rows=3;raw.spellcheck=false;
 const actions=add(stage,'div',null,'bar');
 button(add,actions,'Review finding',()=>show(raw.value));
 const file=add(stage,'input');file.type='file';file.accept='.md,.markdown,text/markdown,text/plain';file.hidden=true;
 button(add,actions,'Choose .md',()=>file.click());
 const issue=add(stage,'p');issue.setAttribute('role','status');
 let capture,revision=0,pending=false;
 function clear(){
  revision++;pending=false;capture=undefined;
  summary.textContent=initial;issue.textContent=raw.value='';
  preview.oninput=null;preview.replaceChildren();stage.hidden=false;
 }
 raw.oninput=()=>{revision++;pending=false;issue.textContent=''};
 file.onchange=async()=>{
  const [picked]=file.files;
  if(!picked)return;
  clear();file.value='';pending=true;issue.textContent='Reading the selected file…';
  const stamp=revision;
  try{
   if(picked.size>64000)throw Error();
   const text=await picked.text();
   if(stamp===revision&&stage.isConnected){pending=false;show(text)}
  }catch{
   if(stamp!==revision)return;
   pending=false;issue.textContent='Choose a small Markdown file with one reviewed finding.';
  }
 };
 function show(text){
  let item;
  try{item=readFinding(text)}
  catch(e){issue.textContent=e.message;raw.focus();return}
  clear();stage.hidden=true;summary.textContent='Review workshop finding';
  const kind=workshopSubject(item.method);
  const title=add(preview,'strong',kind+' · '+item.subject);title.tabIndex=-1;
  add(preview,'p',item.method+' · prepared '+item.prepared,'origin');
  add(preview,'p',item.finding,'finding');
  add(preview,'p',item.qualification);
  function field(label){
   const el=add(add(preview,'label',label),'textarea');el.maxLength=500;el.rows=2;el.spellcheck=false;
   return el;
  }
  if(item.concern)add(preview,'p','Concern · '+item.concern,'concern');
  const [challenge,followUp]={
   Risk:['How could this failure change your choice?','How will you reduce or detect this risk?'],
   Contender:['Which trade-off could change the order?','How will you resolve it?'],
   Question:['Which disagreement or uncertainty matters?','How will you address this concern?']
  }[kind];
  const concern=!item.concern&&field(challenge);
  const stress=kind==='Question'&&scenarios(add,preview,entry);
  const response=field(followUp);
  const label=add(preview,'label',null,'approve-estimate');
  const checked=add(label,'input');checked.type='checkbox';
  add(label,'span','I’ve checked for identifying details. Keep this finding and my response.');
  button(add,preview,'Remove finding',()=>{clear();raw.focus()});
  function update(){
   summary.textContent=checked.checked?'Workshop finding · included':'Review workshop finding';
  }
  preview.oninput=e=>{if(e.target!==checked)checked.checked=false;update()};
  capture=()=>{
   const reason=item.concern||concern.value.trim();
   const check=stress&&stress();
   if(!reason||!response.value.trim())throw Error('Describe the concern and how you will address it.');
   if(!checked.checked)throw Error('Check the workshop summary for identifying details or remove it.');
   return {...item,concern:reason,response:response.value.trim(),...(check&&{stress:check})};
  };
  title.focus();
 }
 return ()=>{
  if(pending||raw.value.trim())throw Error('Review the workshop finding or clear the pasted text first.');
  return capture?.();
 };
}
