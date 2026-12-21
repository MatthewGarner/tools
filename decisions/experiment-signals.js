import {references} from '../volvelle/metric-decision.js';

// The UI and the replay API must agree about the report being priced.
// A duplicated percentage is not evidence of an event shared by options.
export function testChoice(study,entry){
 if(entry&&(entry.error||entry.unverified||!entry.now))return null;
 const {test,note}=study.catalogue;
 const now=entry?.now??study.trial([]).now;
 if(test)return {...test,options:now.options.map(({label:name,value})=>
  name===test.option?{name,x:test.x,y:test.y}:{name,x:value,y:value})};
 const refs=entry?.refs??references({tool:'decision',source:study.source});
 return reportChoice(now,refs,note)??null;
}

export function reportChoice(now,refs=[],note=''){
 const {model:{root,min=false},result,options}=now;
 function path(node){
  let total=0;
  while(node.kind==='decision'&&node.children.length===1){
   total+=node.value?.lo??0;
   node=node.children[0];
  }
  return {node,total:total+(node.value?.lo??0)};
 }
 const paths=root.children.map(path);
 const uncertain=paths.filter(x=>x.node.kind==='chance');
 if(!uncertain.length||paths.some(({node})=>node.kind==='decision'||node.noValue))return;
 const common=root.value?.lo??0;
 function outcomes({node,total}){
  const states=node.children.map(child=>{
   const branch=path(child);
   if(branch.node.kind!=='leaf'||branch.node.noValue)return;
   return {name:child.label,p:result.effectiveProbability.get(child),payoff:common+total+branch.total};
  });
  if(states.length<2||states.some(o=>!o||!Number.isFinite(o.payoff))||
     new Set(states.map(o=>o.name)).size!==states.length)return;
  return states;
 }
 if(uncertain.length===1&&uncertain[0].node.children.length>2){
  const states=outcomes(uncertain[0]);
  if(!states)return;
  const i=paths.indexOf(uncertain[0]),fixed=options.filter((_,j)=>j!==i);
  const fallback=(min?Math.min:Math.max)(...fixed.map(o=>o.value));
  const alternative=fixed.filter(o=>o.value===fallback).map(o=>o.label).join(' / ');
  return {option:options[i].label,alternative,fallback,outcomes:states,min};
 }
 const shared=uncertain.length>1,rows=[];
 let event,source;
 for(const [i,branch] of paths.entries()){
  const {label:name,value}=options[i];
  if(branch.node.kind==='leaf'){
   rows.push({name,x:value,y:value});continue;
  }
  const states=outcomes(branch);
  if(states?.length!==2)return;
  // Align by the linked state, including when one option puts p=rest first.
  if(shared){
   const children=branch.node.children;
   const index=children.findIndex(c=>c.p!=='rest');
   const link=refs.find(r=>r.prob&&r.i===children[index]?.srcLine);
   if(link?.mode!=='live'||link.issue||children[1-index]?.p!=='rest')return;
   const key=JSON.stringify([link.note||note,link.id]);
   if(source&&source!==key)return;
   source=key;
  }
  // Read the author's probability directly. Rounding 1 − p first and
  // treating that spelling as exact can break a tie at the original p.
  if(branch.node.children[0].p==='rest')states.reverse();
  const [a,b]=states;
  if(event&&(event.first!==a.name||event.second!==b.name||event.p!==a.p))return;
  event={first:a.name,second:b.name,p:a.p};
  rows.push({name,x:a.payoff,y:b.payoff});
 }
 return {...event,options:rows,min,shared};
}

const total=values=>values.reduce((s,x)=>s+x,0);
function finite(value){
 if(!Number.isFinite(value))throw Error('Rescale the amounts in this decision.');
 return value;
}
export function difference(a,b){
 const gap=finite(a-b);
 return Math.abs(gap)<=32*Number.EPSILON*Math.max(Math.abs(a),Math.abs(b))?0:gap;
}

// The inputs describe a complete, mutually exclusive set of possible
// reports conditional on each true state. A posterior may be passed back as
// the prior for a different test specified for that particular history.
export function assessReports(choice,{reports,conditionals},prior=choice.outcomes.map(o=>o.p)){
 const {outcomes,option,alternative,fallback,min}=choice;
 const direction=min?-1:1;
 const invalid=(message,row,column)=>{throw Object.assign(Error(message),{row,column})};
 const names=new Set();
 if(!Array.isArray(reports)||reports.length<2)invalid('Name at least two possible reports.');
 for(const [j,name] of reports.entries()){
  if(typeof name!=='string'||!name.trim()||name!==name.trim()||name.length>80||/[\x00-\x1f]/.test(name)||names.has(name.toLowerCase()))
   invalid('Give each report a different name up to 80 characters.',undefined,j);
  names.add(name.toLowerCase());
 }
 function distribution(values,size,row){
  const label=row===undefined?'Starting chances':'Reports if “'+outcomes[row].name+'”';
  if(!Array.isArray(values)||values.length!==size)invalid(label+' need one probability per column.',row);
  for(const [j,p] of values.entries())if(!Number.isFinite(p)||p<0||p>1)
   invalid(label+' need probabilities from 0 to 1.',row,j);
  const sum=total(values);
  if(Math.abs(sum-1)>1e-12)invalid(label+' must add up to 100%.',row);
  return values.map(x=>x/sum);
 }
 if(!Array.isArray(conditionals)||conditionals.length!==outcomes.length)
  invalid('Give report probabilities for every possible outcome.');
 const matrix=outcomes.map(({name},i)=>{
  if(conditionals[i]?.outcome!==name)invalid('Check the outcome order. Expected “'+name+'”.',i);
  return distribution(conditionals[i].probabilities,reports.length,i);
 });
 // Compare the actions by their differences. This preserves small gains
 // even when they both include a large fixed payoff or charge.
 function policy(weights){
  const chance=total(weights);
  if(!chance)return {chance:0,posterior:null,action:null,expected:null,best:null,gap:0,remaining:null};
  const posterior=weights.map(x=>x/chance);
  const terms=weights.map((x,i)=>finite(direction*x*(outcomes[i].payoff-fallback)));
  const upside=finite(total(terms.map(x=>Math.max(x,0))));
  const downside=finite(total(terms.map(x=>Math.max(-x,0))));
  const gap=difference(upside,downside);
  const expected=finite(fallback+direction*gap/chance);
  const action=gap>0?option:gap<0?alternative:null;
  return {chance,posterior,action,expected,best:(min?Math.min:Math.max)(expected,fallback),gap,
   remaining:finite(Math.min(upside,downside)/chance)};
 }
 const start=distribution(prior,outcomes.length);
 const now=policy(start),evpi=now.remaining;
 const signals=Array.from(reports,(report,j)=>{
  const result=policy(start.map((p,i)=>p*matrix[i][j]));
  return {report,...result,switches:now.action&&result.action?Math.sign(result.gap)!==Math.sign(now.gap):null};
 });
 // Each gap already includes the probability of seeing the report. The
 // test saves only the regret avoided by acting differently afterwards.
 const evsi=Math.min(evpi,total(signals.map(s=>Math.max(0,now.gap>=0?-s.gap:s.gap))));
 return {now,evpi,evsi,signals};
}
