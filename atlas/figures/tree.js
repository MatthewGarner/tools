import {views} from '../notation.js';
import {parse as parseTree} from '../../tree/parse.js';
import {createEvalMemo} from '../../tree/eval-memo.js';
import {render as drawTree} from '../../tree/render.js';
import {appearance,intent,headerSettings} from './common.js';

const results=createEvalMemo();
const treeKeys=[...appearance,'currency','verdict'];
const tree={
 toolName:'Tree',label:'Compare',name:'Decision tree',
 question:'What would make the pilot worth funding?',
 body:'A six-week pilot costs £12,000. We can stop there if it fails. If it clears both checks, we estimate the extra margin over the next year at £28,000 to £48,000 after rollout costs.',
 caption:'The expected value depends on our estimate of the chance of clearing both checks.',
 guide:'Indent options under a decision. Add (p=40%) or (p=rest) for chance branches and put the payoff after a colon.',
 source:`title: The value of a pilot
currency: £
Fund a pilot?
  Run circles: -12k
    Pilot result
      Both checks pass (p=40-55%): 28k to 48k
      Stop (p=rest): 0
  Keep solo reading: 0`,
 settings:treeKeys,setting:headerSettings(treeKeys),views:views.tree,setView:f=>({...f}),
 inspect(f){
  const m=parseTree(f.source),p=results.get(m);
  const warnings=[...m.warnings,...p.warnings];
  if(!m.root)warnings.push('Add a decision and indent its options beneath it.');
  return {m,p,view:'tree',warnings};
 },
 render(f,ctx,{m,p}=tree.inspect(f)){
  if(!m.root)throw Error('Add a decision and indent its options beneath it.');
  return drawTree(m,p,{...ctx,edit:false,intent:intent(ctx)});
 }
};
export default tree;
