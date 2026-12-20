import {percent,quantity} from './experiment-handoff.js';

export const matrixStyle=`
.experiments .given{border-top:1px solid var(--rule);padding-top:10px}
.experiments .columns{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,76px),1fr));gap:8px;align-items:end;margin-top:4px}
.experiments .given output{font-size:14px;font-variant-numeric:tabular-nums}
.experiments .given output[data-ready=true]{color:var(--accent);font-weight:650}
.experiments .probability{display:grid;grid-template-columns:minmax(5em,1fr) minmax(35px,2fr) 5.25em;align-items:center;gap:10px;margin:6px 0;font-size:14px;font-variant-numeric:tabular-nums}
.experiments .probability .track{background:var(--rule);height:6px;position:relative}
.experiments .track i{display:block;background:var(--accent);height:100%}
.experiments .track span{position:absolute;top:-3px;height:12px;border-left:2px solid currentColor;box-shadow:0 0 0 1px var(--paper)}
.experiments .probability strong{text-align:right}
.experiments .cases .policy{display:block;margin:8px 0 4px}
@container(max-width:260px){.experiments .probability{grid-template-columns:minmax(0,1fr) max-content;gap:5px 12px}.experiments .probability .track{grid-row:2;grid-column:1/-1}}
`;

// Rows are true outcomes. Each column is one possible report from the
// whole test. Add or remove columns together so the labels never drift.
export function reportFields({group,choice,initial,number,percentage,make,add}){
 const names=add(group,'div','','columns'),columns=[];
 const actions=add(group,'div','','actions');
 make(actions,'Add report',()=>{append();changed();columns.at(-1).name.focus()});
 const remove=make(actions,'Remove last report',()=>{
  const old=columns.pop();
  for(const field of [old.name,...old.rates])field.parentElement.remove();
  changed();columns.at(-1).name.focus();
 });
 function changed(){group.dispatchEvent(new Event('input',{bubbles:true}));update()}
 const rows=choice.outcomes.map(outcome=>{
  const box=add(group,'div','','given'),header=add(box,'div','','likelihood');
  add(header,'strong','If '+outcome.name);
  const sum=add(header,'output'),values=add(box,'div','','columns');
  const row={outcome:outcome.name,sum,values};
  values.oninput=()=>update(row);
  return row;
 });
 function update(row){
  if(!row){
   remove.hidden=columns.length<=2;
   rows.forEach(update);
   return;
  }
  const {sum}=row,i=rows.indexOf(row);
  const raw=columns.map(({rates})=>rates[i].value.trim());
  const complete=raw.every(v=>/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(v)&&Number(v)<=100);
  const total=raw.reduce((s,v)=>s+Number(v),0);
  const ready=complete&&Math.abs(total-100)<=1e-10;
  sum.textContent=!complete?'Enter each rate':ready?'100%':
   quantity(Math.abs(100-total))+(total<100?'% missing':'% over');
  sum.dataset.ready=ready;
 }
 function append(label,conditionals){
  const j=columns.length,caption='Report '+(j+1);
  const name=number(names,caption,label,'text');
  name.maxLength=80;
  const rates=rows.map(({values},i)=>number(values,'',percentage(conditionals?.[i].probabilities[j])));
  const rename=()=>rates.forEach((rate,i)=>{
   const report=name.value.trim()||caption;
   const text=report+' (%)';
   const holder=rate.parentElement;
   if(holder.firstChild===rate)holder.prepend(document.createTextNode(text));
   else holder.firstChild.textContent=text;
   rate.setAttribute('aria-label',text+' if '+rows[i].outcome);
  });
  columns.push({name,rates});
  name.oninput=rename;rename();
 }
 for(const report of initial.reports??['',''])append(report,initial.conditionals);
 update();
 return {
  read(read){
   return {reports:columns.map(c=>c.name.value.trim()),
    conditionals:rows.map(({outcome},i)=>({outcome,probabilities:columns.map(c=>read(c.rates[i],100))}))};
  },
  focus(row,column=0){
   const c=columns[column];
   (row===undefined?c?.name:c?.rates[row])?.focus();
  }
 };
}

export function updatedChances(add,parent,choice,signal){
 for(const [i,outcome] of choice.outcomes.entries()){
  const row=add(parent,'div','','probability');
  add(row,'span',outcome.name);
  const track=add(row,'div','','track');
  track.setAttribute('aria-hidden','true');
  add(track,'i').style.width=100*signal.posterior[i]+'%';
  add(track,'span').style.left=100*outcome.p+'%';
  add(row,'strong',percent(signal.posterior[i]));
 }
}
