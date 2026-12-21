import {outcomePreview} from './outcome.js';
import {dialog} from './local-note-panel.js';
import {metricBlock,comparisonBlock,estimateUse,nextID,appendCalculation} from './build-metric.js';
import {calculate,metricsIn,decimal} from '../volvelle/metrics.js';

const amount=(name,title,example)=>'<label>'+title+'<input required type="number" step="any" inputmode="decimal" name="'+name+'" placeholder="'+example+'"></label>';
const field=(name,title,example,optional=false)=>'<label>'+title+'<input type="text" name="'+name+'" maxlength="90" placeholder="'+example+'"'+(optional?'':' required')+'></label>';
const quantity=(first,value,unit,title,example,number,dimension)=>
 field(first,title,example)+'<div class="pair">'+amount(value,'Value',number)+field(unit,'Unit (optional)',dimension,true)+'</div>';
const notation=(v,u)=>['£','$','€'].includes(u)?(v<0?'−':'')+u+decimal(Math.abs(v)):decimal(v)+(u==='1'?'':' '+u);

function estimateFields(linked){
 return field('title','What are you estimating?','Revenue per evening')+
 '<label>Calculation<select name="op">'+(linked?'':'<option value="">One value</option>')+
 '<option value="*">Multiply ×</option><option value="/">Divide ÷</option><option value="+">Add +</option><option value="-">Subtract −</option></select></label>'+
 (linked?'<p data-input></p>':quantity('first','value','unit','Input name','Customers','16','people'))+
 '<fieldset class="more">'+quantity('second','other','measure','Second input','Spend per person','8','£/people')+'</fieldset>'+
 '<p class="hint">Leave units blank for plain numbers. For example, 16 people × 8 £/people gives £128. Use matching units for addition or subtraction.</p>';
}

function snapshotFields(){
 return '<p data-input></p>'+field('question','What are you deciding?','Could we save more time?')+
 field('alternative','Name for the fixed option','Current process')+
 field('option','Option with two outcomes','Automate')+amount('chance','Chance of success (%)','60')+
 '<div class="pair">'+amount('win','If it succeeds','12')+amount('loss','If it fails','-3')+'</div>'+
 '<p class="hint">Higher is better. Both options use the same unit. This is a separate copy. Later edits to the estimate leave it unchanged.</p>';
}
function choiceFields(chance){
 return '<p data-input></p>'+field('question','What are you deciding?','Should we launch?')+
 field('option',chance?'Option with two outcomes':'Option using this estimate','Launch')+
 (chance?'<label>Unit<select name="currency"><option>£</option><option>€</option><option>$</option><option>hours</option><option>days</option><option>people</option><option>points</option></select></label><div class="pair">'+amount('win','If it succeeds','900')+amount('loss','If it fails','−100')+'</div>':'')+
 '<div class="pair">'+field('alternative','Other option','Wait')+amount('fixed','Fixed amount','0')+'</div>'+
 '<div class="pair"><label>Goal<select name="goal"><option value="max">Higher is better</option><option value="min">Lower is better</option></select></label>'+
 '<label>Estimate<select name="mode"><option value="live">Live</option><option value="pinned">Pinned</option></select></label></div>'+
 '<p class="hint">A live estimate follows changes. Pin it to keep today’s value and its source.</p>';
}

// New work and changes to a working copy share the same form and grammar.
// A dry run checks that the new block resolves against the exact open notes.
export function buildEstimate({start,choice,assumption,entry,entries,notes,path,commit,engine}){
 const kind=estimateUse(entry);
 const snapshot=choice==='snapshot';
 const heading=assumption?'Measure an assumption':snapshot?'Compare a copy':choice?'Use in a decision':entry?'Calculate from this':start?'Build an estimate':'Add an estimate';
 const content='<form class="build-estimate structure-editor" autocomplete="off">'+
  (snapshot?snapshotFields():choice?choiceFields(kind==='chance'):estimateFields(!!entry))+
  '<output class="estimate-result" aria-live="polite"></output><button type="submit" class="main-action">'+
  (choice?'Create decision':start?'Create estimate':'Add estimate')+' →</button></form>';
 let el,warn,cancel;
 if(start){
  el=start;
  el.innerHTML='<h1>'+heading+'</h1><p>Use a number you know or work it out from two inputs. New estimates autosave in this browser.</p>'+content+'<p role="alert"></p><a href="/decisions/">← Other starting points</a>';
  warn=message=>el.querySelector('[role=alert]').textContent=message;
  cancel=()=>el.remove();
 }else{
  ({el,warn,cancel}=dialog(heading,content));
 }
 const form=el.querySelector('form'),result=form.querySelector('output');
 if(assumption){
  form.elements.title.maxLength=Math.max(assumption.length,90);
  form.elements.title.value=assumption;
  form.querySelector('.hint').textContent='Use a count or divide successes by trials for a probability. You can link the result to an outcome after you add it.';
 }
 if(entry){
  const {value,unit}=entry.result;
  if(snapshot)form.elements.alternative.value=(entry.model.title||entry.model.root).slice(0,90);
  form.querySelector('[data-input]').textContent=(entry.model.title||entry.model.root)+' · '+
   (snapshot?notation(value,unit)+' · Fixed copy':choice&&kind==='chance'?'Use '+Number((value*100).toPrecision(7))+'% as the chance of success.':notation(value,unit)+(choice?'':' · Live'));
 }
 const text=notes.get(path);
 const inputs=new Map(Array.from(notes,([name,note])=>[name,engine?engine.calculationsIn(note):metricsIn(note)]));
 function preview(){
  const fields=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));
  let block;
  if(snapshot){
   const {value,unit}=entry.result;
   const copy=outcomePreview({...fields,currency:unit,fixed:decimal(value)});
   const leader=copy.choice.options.find(row=>row.best);
   result.textContent=copy.choice.choice+' · '+notation(Number(leader.value.toFixed(2)),unit)+' expected';
   return appendCalculation(text,copy.text.trimEnd())+'\nFixed comparison copied from estimate '+entry.model.id+'. Later edits to that estimate leave this copy unchanged.\n';
  }
  if(choice)block=comparisonBlock(entry,fields);
  else{
   if(entry)Object.assign(fields,{first:entry.model.root,value:decimal(entry.result.value),unit:entry.result.unit,from:entry.model.id});
   block=metricBlock({...fields,id:nextID(entries,path,fields.title)});
  }
  const next=appendCalculation(text,block);
  const documents=new Map(inputs).set(path,engine?engine.calculationsIn(next):metricsIn(next));
  const e=(engine?engine.resolveCalculations(documents):calculate(documents)).filter(t=>t.path===path).at(-1);
  if(e.error||e.unverified||e.result?.issue)throw Error(e.error||e.result?.issue||'Check the links in the open note.');
  if(choice){
   if(e.title!==fields.question||e.now.options[0]?.label!==fields.option||e.now.options[1]?.label!==fields.alternative)
    throw Error('Choose plain option names without amounts or settings.');
   result.textContent=e.now.choice+' · '+notation(Number(e.now.value.toFixed(2)),e.currency)+' expected value';
  }else result.textContent=fields.title+' · '+notation(e.result.value,e.result.unit);
  return next;
 }
 function refresh(){
  const more=form.querySelector('.more');
  if(more)more.hidden=more.disabled=!form.elements.op.value;
  warn('');result.textContent='';
  if([...form.elements].some(f=>f.willValidate&&!f.validity.valid))return;
  try{preview()}catch(e){warn(e.message)}
 }
 form.oninput=refresh;
 form.onsubmit=event=>{
  event.preventDefault();
  try{
   const next=preview();
   if(!commit(next))throw Error('The note changed. Reopen the latest version and try again.');
   cancel();
  }catch(error){warn(error.message)}
 };
 refresh();
 if(!start)el.showModal();
}