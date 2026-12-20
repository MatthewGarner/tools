import why,{flatten} from '../../volvelle/figures/why.js';
import {SOLUTION_STATUSES,ASSUMPTION_STATUSES,parse} from '../../why/parse.js';
import {childLineFor,validators} from '../../why/edit-targets.js';
import {project} from '../../why/project.js';

export const statuses={solution:SOLUTION_STATUSES,assumption:ASSUMPTION_STATUSES};
export const childKind={outcome:'opportunity',opportunity:'solution',solution:'assumption'};

export function branches(source){
 const model=parse(source);
 const rows=[];
 function visit(node,path){
  rows.push({...node,path:path.map(p=>p.label),solution:node.kind==='solution'?node:path.at(-1)});
  for(const child of node.children)visit(child,[...path,node]);
 }
 for(const outcome of model.outcomes)visit(outcome,[]);
 const {audits}=project(model);
 for(const row of rows){
  const solution=row.solution;
  if(solution?.kind!=='solution')continue;
  const issues=audits.get(solution)||[];
  row.readiness=solution.label+' · '+solution.status+(issues.length?' · '+issues.join(', ').toLowerCase():'');
 }
 return rows;
}

export function reviseBranch(source,line,{label,status,add}){
 const model=parse(source);
 const nodes=flatten(model.outcomes);
 const i=nodes.findIndex(n=>n.srcLine===line),node=nodes[i];
 if(!node)throw Error('Select a branch first.');
 const text=label.trim();
 if(!text||/[\r\n]/.test(label))throw Error('Use a label on one line.');
 if(add){
  const child=childLineFor(source,line);
  if(!child||!validators.label(text))throw Error('Use a plain label or add the branch in source.');
  const lines=source.split('\n'),at=child.afterLine+1;
  lines.splice(at,0,child.newLine.replace(child.select,()=>text));
  const result=lines.join('\n');
  const inserted=flatten(parse(result).outcomes)[i]?.children.at(-1);
  if(inserted?.srcLine!==at||inserted.kind!==childKind[node.kind]||inserted.label!==text)
   throw Error('Check the new branch in source.');
  return {source:result,key:at};
 }
 let next=source;
 if(text!==node.label)next=why.revise({source},model,i,'label',text);
 if(status!==node.status){
  if(!statuses[node.kind]?.includes(status))throw Error('Choose a status for this item.');
  next=why.revise({source:next},parse(next),i,'status',status);
 }
 const after=flatten(parse(next).outcomes)[i];
 if(after?.srcLine!==line||after.label!==text||after.status!==status||after.kind!==node.kind)
  throw Error('This changes the branch structure. Use Edit source.');
 return {source:next,key:line};
}
