import {parse} from '../../roadmap/parse.js';
import {moveHorizonResult} from '../../roadmap/edit-targets.js';
import roadmap from '../../volvelle/figures/roadmap.js';

export function workRows(model){
 return model.items.map((item,i)=>({
  key:item.srcLine,title:(item.srcLine+1)+' · '+item.title,item,
  horizons:model.horizons,index:i
 }));
}

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const links=model=>model.items.map(it=>it.needs.map(n=>[n.index,!!n.cycle]));

// A unique prefix may become ambiguous, or an unresolved reference may
// acquire a target. Both can change someone else's plan without editing it.
export function changeWork(source,line,values){
 const before=parse(source);
 const index=before.items.findIndex(it=>it.srcLine===line),original=before.items[index];
 if(!original)throw Error('Select a work item first.');
 let model=before;
 for(const field of ['title','lane','status','note']){
  const value=values[field]?.trim();
  if(value===undefined||value===(original[field]??''))continue;
  if(/[\r\n]/.test(values[field]))throw Error('Keep each field on one line.');
  source=roadmap.revise({source},model,index,field,value);
  model=parse(source);
 }
 if(!same(links(before),links(model)))throw Error('This rename would change which work a dependency points to. Use a distinct title or resolve the links in source.');
 const horizon=values.horizon??model.horizons[original.h];
 let key=line;
 if(horizon!==model.horizons[original.h]){
  const move=moveHorizonResult(source,line,horizon);
  if(!move)throw Error('Choose a different horizon.');
  source=move.text;key=move.srcLine;
  const moved=parse(source),at=moved.items.findIndex(it=>it.srcLine===key);
  // Reindex links against the original source order, including equal titles.
  const order=model.items.map((_,i)=>i);
  order.splice(index,1);order.splice(at,0,index);
  if(at<0||moved.items.length!==order.length||moved.items.some((it,i)=>
    !same(it.needs.map(n=>order[n.index]),model.items[order[i]].needs.map(n=>n.index))))
   throw Error('This move would change a dependency. Check the links in source.');
  model=moved;
 }
 const next=model.items.find(it=>it.srcLine===key);
 if(!next||model.horizons[next.h]!==horizon||
   ['title','lane','status','note'].some(k=>(next[k]??'')!==(values[k]?.trim()??original[k]??''))||
   ['declaredSpan','key','fixed','owner','url','bet','cond','needRefs'].some(k=>!same(next[k],original[k])))
  throw Error('This edit would change the structure or duration of the work. Use Edit source to review it.');
 return {source,key};
}

export function reviewWork(before,after){
 const old=parse(before).items,newItems=parse(after).items;
 const changed=newItems.filter(it=>{
  const prior=old.find(p=>p.srcLine===it.srcLine);
  return prior?.title===it.title&&!same(prior.needRefs,it.needRefs);
 });
 if(changed.length)return 'Check the updated dependencies for '+changed.map(it=>it.title).join(', ')+'.';
}
