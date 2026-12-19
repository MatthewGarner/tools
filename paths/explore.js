import {evaluate} from './evaluate.js';
// Only rehearse active, unanswered questions. Dropping a prerequisite also
// drops speculative answers for the questions that depended on it.
export function rehearse(model,today,choices){
  const active=new Map(choices);
  let result;
  while(true){
    result=evaluate(model,today,Object.fromEntries(active));
    const size=active.size;
    for(const key of active.keys()){
      const d=result.decisionByName[key];
      if(!d || d.answer?.direction || d.availability!=='active' || d.cycle)active.delete(key);
    }
    if(size===active.size)return {result,active};
  }
}
export function needsRepair(item){
  return item.conditionResult.value==='invalid'||item.condition?.valid===false;
}
export function solve(projection,requests){
  const {worlds,items,decisions}=projection;
  if(worlds.refused)return {error:worlds.reason};
  if(items.some(needsRepair)||decisions.some(d=>d.cycle||d.when?.valid===false))
    return {error:'Repair the conditions before comparing possible plans. The source warnings point to the affected lines.'};
  // The canonical enumerator merges different assignments that produce the
  // same plan. Keep every assignment available when opening a match.
  const all=worlds.plans.map(plan=>{
    const release=[];
    for(const [idx,wanted] of requests){
      const actual=plan.items[idx].itemState;
      if(wanted==='keep'?actual!=='in-plan':actual!=='not-needed')release.push(idx);
    }
    return {plan,release};
  });
  const best=Math.min(...all.map(a=>a.release.length));
  const repairs=new Map();
  for(const {release} of all)if(best&&release.length===best)repairs.set(release.join(','),release);
  return {fits:all.filter(a=>!a.release.length).map(a=>a.plan),total:all.length,repairs:[...repairs.values()]};
}
