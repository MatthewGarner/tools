import {views} from '../notation.js';
import {parse as parseTree} from '../../tree/parse.js';
import {createEvalMemo} from '../../tree/eval-memo.js';
import {render as drawTree,treeVerdictParts} from '../../tree/render.js';
import {appearance,intent,headerSettings} from './common.js';
import {fallback,noteList} from './common.js';
import {articleTree,flipPoints,outcomeRange} from '../tree-article.js';
import {unvalued} from '../../tree/comparison.js';

const results=createEvalMemo();
const treeKeys=[...appearance,'currency','verdict'];
const tree={
 settings:treeKeys,setting:headerSettings(treeKeys),views:views.tree,setView:f=>({...f}),
 inspect(f){
  const m=parseTree(f.source),p=results.get(m);
  const warnings=[...m.warnings,...p.warnings];
  if(!m.root)warnings.push('Add a decision and indent its options beneath it.');
  return {m,p,view:'tree',warnings};
 },
 notes({m,p}){
  if(!m.root)return [];
  const {seam,flips}=unvalued(m)?{flips:[]}:flipPoints(m,p);
  return noteList([{code:'verdict',message:treeVerdictParts(m,p).line},
   ...flips.map(line=>({code:'condition',message:line.replace(/^flips if/,'The choice flips if')+'.'})),
   {code:'risk',message:seam},{code:'risk',message:outcomeRange(m,p)}]);
 },
 render(f,ctx,{m,p}=tree.inspect(f)){
  if(!m.root)throw Error('Add a decision and indent its options beneath it.');
  if(ctx.article&&!ctx.diff){
   const drawing=articleTree(m,p,ctx);
   if(drawing)return drawing;
  }
  const svg=drawTree(ctx.untitled?{...m,title:''}:m,p,{...ctx,edit:false,intent:intent(ctx)});
  return ctx.article&&!ctx.diff?fallback(svg,'tree-depth'):svg;
 }
};
export default tree;
