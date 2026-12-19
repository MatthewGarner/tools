// Form controls are projections. Each commit yields a single source edit.
import {applies, validators} from '../why/edit-targets.js';
import {setQuestion,setSignal,setEnough,setLearn,setOwner,setAnswerBy,clearAnswerBy,applyOps} from '../paths/edit-targets.js';
import {addStatus,clearStatus,STATUSES,setLane,setNote,renameKeepingNeeds,applies as editWork,validators as validWork} from '../roadmap/edit-targets.js';
import {setPosition} from '../map/edit-targets.js';
import {inspect} from './library.js';

const setters={question:setQuestion,signal:setSignal,enough:setEnough,learn:setLearn,owner:setOwner,answerBy:setAnswerBy};
export const questions={question:'Question',signal:'Signal',enough:'Decision threshold',learn:'How to learn',owner:'Owner',answerBy:'Answer by · YYYY-MM-DD'};
export const flatten=nodes=>nodes.flatMap(node=>[node,...flatten(node.children)]);

export function reviseItem(f,i,field,value){
 const {m}=inspect(f);
 const lines=f.source.split('\n');
 if(f.tool==='paths'){
  const set=field==='answerBy'&&!value?clearAnswerBy:setters[field];
  const ops=set(f.source,m.decisions[i].srcLine,value);
  if(!ops)throw Error('Check the value in Source. The original was kept.');
  return applyOps(f.source,ops);
 }
 if(f.tool==='why'){
  const node=flatten(m.outcomes)[i],k=node.srcLine;
  if(field==='label'&&!validators.label(value))throw Error('Use a plain label or edit the node in Source.');
  lines[k]=applies[field](lines[k],node[field],value);
  const result=lines.join('\n');
  const after=flatten(inspect({...f,source:result}).m.outcomes)[i];
  if(after?.kind!==node.kind||after[field]!==value.trim())throw Error('This changes the node structure. Use Source instead.');
  return result;
 }
 const t=m.items[i];
 if(f.tool==='roadmap'){
  if(field==='status'){
   if(value&&!STATUSES.includes(value))throw Error('Choose a Roadmap status.');
   const cleared=clearStatus(f.source,t.srcLine);
   return value?addStatus(cleared,t.srcLine,value):cleared;
  }
  let result;
  if(field==='lane')result=setLane(f.source,t.srcLine,value);
  if(field==='note'&&validWork.note(value))result=setNote(f.source,t.srcLine,value);
  if(field==='title'&&validWork.title(value)){
   const line=editWork.title(lines[t.srcLine],t.title,value);
   result=renameKeepingNeeds(f.source,m,t.srcLine,line,value);
  }
  const after=result&&inspect({...f,source:result}).m.items[i];
  if(!after||(after[field]??'')!==value.trim()||field!=='lane'&&t.lane!==after.lane)throw Error('This would change the item structure. Use Source instead.');
  return result;
 }
 if(!value||Number(value)<0||Number(value)>100||!Number.isFinite(+value))throw Error('Use a position between 0 and 100.');
 const coords={x:t.x??50,y:t.y??50,[field]:Number(value)};
 // setPosition is a drag helper that rounds both axes. Retain authored decimals.
 lines[t.srcLine]=setPosition(lines[t.srcLine],coords.x,coords.y).replace(/@ \d+,\d+(?= *(?:::|\/\/|$))/,'@ '+coords.x+','+coords.y);
 return lines.join('\n');
}
