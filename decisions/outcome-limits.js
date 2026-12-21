import {directChance} from './switch-model.js';
import {analyseFutures} from './two-futures.js';

const same=(a,b)=>a.note===b.note&&a.id===b.id&&a.row===b.row;
const valid=n=>Number.isFinite(n)&&Math.abs(n)<=Number.MAX_SAFE_INTEGER;

// Freeze the rest of the trial, including edits in other notes. Never sweep
// a count, a calculated probability, a stale version of an input or a pin.
function sweep(study,entry,input,updates,probability=true){
 const {inputs,note}=study.catalogue;
 function source(key){
  const row=inputs.find(i=>same(i,key));
  if(!row||key.value!==undefined&&key.value!==row.value)
   throw Error('Review the latest inputs before checking a target.');
  return row;
 }
 const axis=source(input);
 if(entry.unverified||entry.path!==note||entry.source!==study.source||probability&&!directChance(entry,axis))
  throw Error('Choose a live probability linked directly to this decision.');
 const fixed=new Map();
 for(const [key,value] of updates){
  const row=source(key);
  if(fixed.has(row)||!valid(value))throw Error('Give each trial input one finite value.');
  fixed.set(row,value);
 }
 const p=fixed.get(axis)??axis.value;
 fixed.delete(axis);
 const at=chance=>study.trial([...fixed,[axis,chance]]).now;
 return {p,at,now:at(p)};
}

// A probability may occur under several options. It must be the first
// chance on each affected path, with no route into another live estimate.
// Testing only a few samples could mistake a curved response for a line.
function linear(study,entry,input,entries){
 const lines=new Set(),visited=new Set();
 for(let node of entry.now.model.root.children){
  while(node.kind==='decision'&&node.children.length===1)node=node.children[0];
  if(node.kind==='chance')for(const c of node.children)lines.add(c.srcLine);
 }
 function independent(note,id){
  if(note===input.note&&id===input.id)return false;
  const metric=entries.find(e=>e.path===note&&e.model?.id===id);
  if(!metric||metric.error||metric.result?.issue)return false;
  if(visited.has(metric))return true;
  visited.add(metric);
  for(const row of metric.model.rows.values())
   if(row.mode==='live'&&!independent(row.note||note,row.id))return false;
  return true;
 }
 return entry.refs.every(ref=>{
  if(ref.mode==='pinned')return true;
  const note=ref.note||entry.path;
  if(note===input.note&&ref.id===input.id)return ref.prob&&lines.has(ref.i);
  // Other literal roots cannot consume this axis. For calculated roots we
  // need the verified graph, otherwise withhold the analytic answer.
  return study.catalogue.inputs.some(i=>i.note===note&&i.id===ref.id&&i.row===ref.measure)||
   independent(note,ref.id);
 });
}

export function switchPoints(study,entry,input,updates=[],entries=[]){
 try{
  const {p,at,now}=sweep(study,entry,input,updates);
  if(!linear(study,entry,input,entries))return null;
  // Compare before adding a shared cost. The two endpoint means give
  // each affine line. The existing exact envelope discards losing ties.
  const sign=study.catalogue.min?-1:1;
  const scores=result=>result.model.root.children.map(c=>sign*result.result.stats.get(c).mean);
  const lo=scores(at(0)),hi=scores(at(1));
  const options=now.options.map(({label},i)=>({label,a:lo[i],b:hi[i]}));
  const result=analyseFutures({options,probability:p});
  const agrees=(trial,winners)=>trial.winners.length===winners.length&&trial.winners.every((name,i)=>name===winners[i]);
  if(!agrees(now,result.winners))return null;
  const points=[];
  for(const {chance,winners} of result.switches){
   // Different exact cuts may collapse to the same representable number.
   if(points.at(-1)?.p===chance||!agrees(at(chance),winners))return null;
   points.push({p:chance,winners});
  }
  return points;
 }catch{return null}
}

export function meetsGoal(now,goal){
 if(!valid(goal))throw Error('Enter a finite target in the same unit as the decision.');
 const margin=now.model.min?goal-now.value:now.value-goal;
 if(margin>=0)return true;
 // Match the linked decision's bounded allowance for rollback error.
 // Never blur an authored fixed quote or scale by a distant alternative.
 if(now.options.some((o,i)=>o.best&&now.model.root.children[i].kind==='leaf'))return false;
 return -margin<=Math.min(1e-8,32*Number.EPSILON*Math.max(Math.abs(goal),Math.abs(now.value)));
}

// The absolute target applies to the best choice at each whole percentage.
// No interpolation across gaps. One invalid level invalidates the sweep.
export function outcomeLimits(study,entry,input,goal,updates=[],levels){
 const {at,p}=sweep(study,entry,input,updates,!levels);
 const {low=0,high=1,steps=100}=levels??{};
 if(!valid(low)||!valid(high)||low>=high||!Number.isInteger(steps)||steps<1||steps>100)
  throw Error('Choose increasing limits and 1 to 100 steps.');
 const segments=[];
 let segment,nearest=null,previous;
 for(let i=0;i<=steps;i++){
  const level=i===steps?high:low+(high-low)*i/steps;
  if(previous!==undefined&&level<=previous)throw Error('Use fewer steps to keep the levels distinct.');
  previous=level;
  let pass;
  try{pass=meetsGoal(at(level),goal)}
  catch(e){throw Error('Cannot check '+(levels?level:i+'%')+'. '+e.message)}
  if(!pass){segment=null;continue}
  if(!segment)segments.push(segment={from:level,to:level});
  else segment.to=level;
  // Prefer the lower value at an exact midpoint.
  if(nearest===null||p>(nearest+level)/2)nearest=level;
 }
 return {segments,nearest};
}
