import {fields} from '../../volvelle/buses-model.js';
import {split} from '../../volvelle/buses-note.js';
import {varied,estimatesLimit,letter} from './robustness.js';
import {title,reason,binding,rules,assumptions,method,details,wait,demandNote} from './check-note.js';

const $=id=>document.getElementById('check-'+id);
const el=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;return node};
const heading=(text,scope='col')=>{const h=el('th',text);h.scope=scope;return h};
const same=(a,b)=>varied.every(key=>a[key]===b[key]);
const copyDemand=v=>Object.fromEntries(varied.map(k=>[k,v[k]]));

function limits({input:v,study:{shown:p,selected}}){
 $('ceiling').hidden=!p;
 if(p){
  $('goal-value').textContent=v.target+' goal';
  const max=Math.max(v.target,...p.results.map(r=>r.target));
  $('bars').style.setProperty('--goal',v.target/max*100+'%');
  $('bars').replaceChildren(...p.results.map(r=>{
   const row=el('li','');
   const bar=el('span','');
   bar.setAttribute('aria-hidden','true');
   const line=el('i','');
   line.style.width=r.target/max*100+'%';
   bar.append(line);
   if(r.target===p.target)row.className='tight';
   row.append(el('span',r.name),bar,el('b',r.target));
   return row;
  }));
 }
 const misses=selected.results.filter(r=>!r.plan.meets).map(r=>r.name);
 $('current').textContent='Selected · '+split(selected)+'. '+(!selected.access?'Outside the wait limit. '+wait(selected):
  !misses.length?'This works in every estimate.':'Falls short in '+misses.join(', ')+'.');
}

function comparison({input:v,study:s}){
 const table=$('results'),p=s.shown;
 const together=p===s.selected;
 table.replaceChildren();
 table.createCaption().textContent='Average rides and chance of reaching '+v.target+'. A pass meets all service limits.';
 const head=table.createTHead().insertRow();
 const schedule=(name,row)=>{
  const cell=heading(name);
  cell.append(el('span',split(row)));
  head.append(cell);
 };
 head.append(heading('Estimate'));
 schedule('Selected',s.selected);
 if(together)head.append(heading('Maximum target'));
 else if(p)schedule(s.minimum?'Smallest':'Best attempt',p);
 const body=table.createTBody();
 function cell({plan}){
  const node=el('td',plan.mean);
  node.className=plan.meets?'pass':'miss';
  node.append(el('span',plan.odds+'% · '+(plan.meets?'Pass':'Fail')));
  return node;
 }
 for(const [i,r] of s.selected.results.entries()){
  const tr=body.insertRow();
  tr.append(heading(r.name,'row'),cell(r));
  if(together)tr.append(el('td',r.target));
  else if(p)tr.append(cell(p.results[i]));
 }

}

export function mount({update,copy,showPlan}){
 let model,editing;
 const form=$('form');
 const input=key=>form.elements.namedItem(key);
 for(const key of varied){
  const field=input(key);
  field.min=fields[key][1];field.max=fields[key][2];
  field.required=true;
 }
 const extra=()=>model.input.estimates??[];
 function existing(e){return same(model.input,e)||extra().some(other=>same(other,e))}
 function edit(i){
  editing=i;
  const row=extra()[i]??model.input;
  for(const k of varied)input(k).value=row[k];
  $('form-title').textContent=(extra()[i]?'Edit':'Add')+' estimate '+letter(i);
  $('error').textContent='';
  $('remove').hidden=!extra()[i];
  $('add').hidden=$('limit').hidden=true;
  form.hidden=false;
  input('busy').focus();
 }
 function close(){
  editing=undefined;
  form.hidden=true;
  const full=extra().length>=estimatesLimit;
  $('add').hidden=full;
  $('limit').hidden=!full;
 }
 function focusAnswer(){
  $('title').focus({preventScroll:true});
  $('scope').scrollIntoView({block:'start'});
 }
 function apply(estimates){
  update({estimates});
  close();focusAnswer();
 }
 form.onsubmit=event=>{
  event.preventDefault();
  const e=Object.fromEntries(varied.map(k=>[k,input(k).valueAsNumber]));
  try{
   if(same(e,model.input))throw Error('This matches the base estimate. Change at least one number.');
   const estimates=extra().slice();
   estimates[editing]=e;
   apply(estimates);
  }catch(err){$('error').textContent=err.message}
 };
 $('cancel').onclick=()=>{
  const origin=$('edit-'+editing)??$('new');
  close();origin.focus();
 };
 $('remove').onclick=()=>apply(extra().filter((_,i)=>i!==editing));
 $('new').onclick=()=>edit(extra().length);
 const trials={market:{chance:25},east:{east:105}};
 for(const [id,patch] of Object.entries(trials)){
  $(id).onclick=()=>apply([...extra(),{...copyDemand(model.input),...patch}]);
 }
 copy('check-copy',()=>demandNote(model),'check-copy-status');

 function inputs(v){
  const table=$('cases');
  table.replaceChildren();
  table.createTHead().insertRow().append(...['Estimate','West busy','West quiet','East','Busy chance'].map(name=>heading(name)));
  const body=table.createTBody();
  for(const [i,r] of [v,...extra()].entries()){
   const label=heading(i?'':'Base','row');
   if(i){
    const button=el('button','Edit '+letter(i-1));
    button.id='check-edit-'+(i-1);
    button.setAttribute('aria-label','Edit estimate '+letter(i-1));
    button.onclick=()=>edit(i-1);
    label.append(button);
   }
   body.insertRow().append(label,el('td',r.busy),el('td',r.quiet),el('td',r.east),el('td',r.chance+'%'));
  }
  for(const [id,patch] of Object.entries(trials))$(id).hidden=existing({...v,...patch});
  $('add').querySelector('p').hidden=$('market').hidden&&$('east').hidden;
 }

 return m=>{
  const changed=model?.input.estimates!==m.input.estimates;
  model=m;
  if(changed||editing===undefined)close();
  inputs(m.input);
  const s=m.study;
  $('scope').textContent=s?.minimum?'Fewest departures':'One timetable';
  $('title').textContent=s?title(m):'Will the same split work?';
  $('explain').textContent=s?reason(m):'Keep the base and add up to three alternatives. One timetable must work in every estimate. We never average across estimates.';
  $('rules').textContent=rules(m);
  $('assumptions').textContent=assumptions(m);
  $('details').replaceChildren(...[...(s?details(m):[]),...method].map(text=>el('p',text)));
  $('answer').hidden=!s;
  if(s){
   $('binding').textContent=binding(m);
   limits(m);comparison(m);
   const use=$('use');
   const p=s.minimum;
   use.hidden=p?p===s.selected:!s.bound?.target;
   if(!use.hidden){
    use.textContent=p?'Try this split ↑':'Try '+s.bound.target+' rides';
    use.onclick=()=>{
     if(p){update({total:p.total,west:p.west});showPlan()}
     else{update({target:s.bound.target});focusAnswer()}
    };
   }
  }
  $('body').hidden=false;
 };
}
