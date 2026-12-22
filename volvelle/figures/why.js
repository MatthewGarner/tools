import {parse as why} from '../../why/parse.js';
import {project as projectWhy,whyVerdict} from '../../why/project.js';
import {renderCausalField} from '../../why/render-causal-field.js';
import {renderDeliveryLens} from '../../why/render-delivery-lens.js';
import {applies, validators} from '../../why/edit-targets.js';
import {whyComparisonSafety,whyDiff,whyDiffView} from '../../why/diff.js';
import {appearance,headerSettings,warnings,fallback,noteList} from './common.js';
import {articleWhy} from '../why-article.js';

export const flatten=nodes=>nodes.flatMap(node=>[node,...flatten(node.children)]);

const whyKeys=[...appearance,'verdict'];
export default {
 settings:whyKeys,
 // Beyond the first node "Title: …" is ordinary opportunity text.
 setting:headerSettings(whyKeys),
 itemFields:['label','status'],
 nodes:m=>flatten(m.outcomes),
 setView:(f,view)=>({...f,view}),
 safety:whyComparisonSafety,
 diff:({m:previous},{m},label)=>whyDiffView(whyDiff(previous,m),label),
 inspect(f){
  const m=why(f.source);
  return {m,p:null,view:f.view||'ost',warnings:warnings(m.warnings)};
 },
 // The other lens has no place for a conclusion, so nothing there can publish it.
 notes:({m,view})=>noteList([{code:view==='ost'?'verdict':'plan',message:whyVerdict(m,projectWhy(m))?.line}]),
 render(f,c,{m,view}){
  const projection=projectWhy(m);
  if(c.article&&!c.diff&&view==='ost'){
   const drawing=articleWhy(m,projection,c);
   return drawing||fallback(renderCausalField(m,projection,c),'branch-density');
  }
  return (view==='map'?renderDeliveryLens:renderCausalField)(m,projection,c,c.diff);
 },
 revise(f,m,i,field,value){
  const lines=f.source.split('\n');
  const node=flatten(m.outcomes)[i],k=node.srcLine;
  if(field==='label'&&!validators.label(value))throw Error('Use a plain label or edit the node in Source.');
  lines[k]=applies[field](lines[k],node[field],value);
  const result=lines.join('\n');
  const after=flatten(why(result).outcomes)[i];
  if(after?.kind!==node.kind||after[field]!==value.trim())throw Error('This changes the node structure. Use Source instead.');
  return result;
 }
};
