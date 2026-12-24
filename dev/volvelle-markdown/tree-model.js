import tree from '../../volvelle/figures/tree.js';
import {engine} from '../../volvelle/engine.js';
import {brandSettings} from '../../volvelle/brand.js';
import {closeCall,unvalued} from '../../tree/comparison.js';
import {rangeMean,probabilityActionState,refAverage,sliderExtent} from '../../tree/engine.js';
import {applyExplore,exploreProbOps} from '../../tree/edit-targets.js';
import {amountIn,formatRange,shiftRange} from '../../tree/format.js';
import {worthFinding} from '../../tree/worth.js';
import {fmtBig} from '../../assets/big-number.js';

const display=new Intl.NumberFormat('en-GB',{maximumFractionDigits:2});
const pct=x=>display.format(100*x)+'%';
const varies=r=>r&&r!=='rest'&&r.lo!==r.hi;
const portable=engine('tree',tree);
export const styled=(source,profile)=>portable.withBrand({tool:'tree',source},profile).source;

// Use the same cached model, policy, probabilities and distributions as the
// drawing. A slider mark is a sensitivity aid, never the expected value.
export function decision(source){
 const {m,p,warnings,type}=portable.inspect({tool:'tree',source});
 if(!m.root)throw Error(warnings[0]);
 const amounts=[],odds=[];
 let ranged=false;
 function walk(n,path){
  const here=[...path,n.label];
  if(varies(n.value)||varies(n.p))ranged=true;
  if(!n.implicit){
   if(n!==m.root&&probabilityActionState(n).explorable)odds.push({kind:'prob',line:n.srcLine,node:n,label:here.join(' › ')});
   if(n.value&&!n.noValue)amounts.push({kind:'value',line:n.srcLine,node:n,label:here.join(' › ')});
  }
  for(const child of n.children)walk(child,n===m.root?[]:here);
 }
 walk(m.root,[]);
 for(const fields of [odds,amounts]){
  const seen=new Map();
  for(const f of fields){
   const previous=seen.get(f.node.label);
   if(previous)previous.ambiguous=f.ambiguous=true;
   seen.set(f.node.label,f);
  }
 }
 const money=amountIn(m.currency,x=>display.format(x));
 const winner=p.policy.get(m.root);
 const mean=n=>p.stats.get(n).mean;
 const missing=unvalued(m);
 const tied=winner&&m.root.children.filter(c=>mean(c)===mean(winner)).length>1;
 const choice=missing?'No payoffs yet':!winner?'Expected value':tied?'Tied on expected value':closeCall(m,p)?'Too close to call':winner.label;
 return {m,p,warnings,fields:[...odds,...amounts],money,mean,ranged,choice,
  brand:()=>brandSettings({m,type},source),
  amount:missing?'':money(mean(m.root)),missing};
}

export function control(result,field){
 const {m,money,fields}=result;
 const f=fields[field];
 if(!f)return null;
 const prob=f.kind==='prob',range=prob?f.node.p:f.node.value;
 let {lo,hi,flips}=sliderExtent(f,m);
 const mid=refAverage(m,f);
 // At a tie the search can return a window only a few floating-point
 // steps wide. The DSL then rounds every point back to the same payoff.
 if(!prob&&!result.ranged&&Number.isFinite(mid)&&Math.abs(hi-lo)<1e-9*Math.max(1,Math.abs(mid))){
  const reach=Math.max(1,Math.abs(mid)/2);
  lo=mid-reach;hi=mid+reach;
 }
 if(!Number.isFinite(mid)||!(hi>lo))return null;
 const fmt=prob?pct:money;
 const text=x=>{
  const r=shiftRange(range,x,prob);
  return r.lo===r.hi?fmt(r.lo):fmt(r.lo)+' to '+fmt(r.hi);
 };
 return {lo,hi,mid,text,prob,marks:result.missing?[]:flips.boundaries.map(x=>fmt(Math.abs(x)<1e-12?0:x))};
}

// All positions of one drag are relative to its starting tree. In particular,
// dragging a ranged input to zero and back must not shrink its original range.
export function move(source,result,field,x){
 const ref=result.fields[field];
 if(!ref||!Number.isFinite(x))throw Error('Choose an input and a finite value.');
 if(x===refAverage(result.m,ref))return source;
 const lines=source.split('\n');
 if(ref.kind==='prob'){
  for(const op of exploreProbOps(result.m,ref.node,x,i=>lines[i]))lines[op.line]=op.text;
 }else lines[ref.line]=applyExplore(lines[ref.line],ref.node,x,false);
 return lines.join('\n');
}

// What each range is worth knowing exactly before choosing, as Tree lists it.
// Null when there is no range to find out, or no payoffs to compare.
export function findings({m,fields,missing}){
 const {ranged,list}=missing?{ranged:0}:worthFinding(m);
 if(!ranged)return null;
 const money=amountIn(m.currency,fmtBig);
 return {ranged,rows:list.slice(0,5).map(e=>({
  field:fields.findIndex(f=>f.kind===e.kind&&f.line===e.line),
  name:(e.kind==='prob'?'Chance · ':'Payoff · ')+e.label+(e.option===e.label?'':' · '+e.option),
  worth:money(e.worth),changes:Math.round(100*e.changes)+'% chance it changes the choice'
 })),more:Math.max(0,list.length-5)};
}

export function working({m,p,money,mean,ranged,missing}){
 if(missing)return ['Add payoffs in the source before comparing options.'];
 const rows=[];
 function explain(n){
  for(const c of n.children)explain(c);
  const terms=n.value?[money(rangeMean(n.value))]:[];
  if(n.kind==='leaf'&&!varies(n.value))return;
  if(n.kind==='chance'){
   for(const c of n.children)terms.push(pct(p.effectiveProbability.get(c))+' × '+money(mean(c))+' ('+c.label+')');
  }else if(n.kind==='decision'){
   const options=n.children.map(c=>c.label+' '+money(mean(c)));
   terms.push(n.children.length===1?options[0]:(m.min?'lowest':'highest')+' of ('+options.join(', ')+')');
  }else if(varies(n.value))terms[0]='mean of '+formatRange(n.value);
  rows.push(n.label+' = '+terms.join(' + ').replaceAll(' + −',' − ')+' = '+money(mean(n)));
 }
 explain(m.root);
 if(!rows.length)rows.push(m.root.label+' = '+money(mean(m.root)));
 rows.push('Add each branch’s own payoff once. At a choice use the '+(m.min?'lowest':'highest')+' expected value. At a chance event weight each outcome by its effective probability. Displayed figures are rounded.');
 if(ranged)rows.push('Ranges are central 90% intervals. Amounts above zero use a log-normal distribution, and amounts below zero use its mirror image. Amounts that reach zero and probabilities use a normal distribution. Independent draws use one fixed decision policy over '+p.worlds.toLocaleString('en-GB')+' runs. Probabilities are clipped to 0–100% and normalised. The remainder gets any unused probability.');
 return rows;
}
