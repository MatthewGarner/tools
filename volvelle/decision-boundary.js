import {styledProjection} from './block-style.js';
import {fixedChoice} from '../tree/information.js';
import {markdownBlock} from '../assets/markdown-block.js';
import {boundary} from './diagrams/boundary.js';

// Each certain alternative faces the same uncertain action. Its value
// cannot depend on a test result. Never infer shared states across bets.
export function alternatives(entry){
 if(!entry.now||entry.unverified||entry.error)return null;
 const {root,warnings}=entry.now.model;
 const options=root.children;
 function leaf(node){
  while(node.kind==='decision'&&node.children.length===1)node=node.children[0];
  return node;
 }
 const uncertain=options.filter(n=>leaf(n).kind==='chance');
 if(uncertain.length!==1)return null;
 const [action]=uncertain;
 // The weekend example has two certain alternatives. Pair each with
 // the same action to account for shared costs and single-option paths.
 try{return options.filter(n=>n!==action).map(n=>fixedChoice({root:{...root,children:[action,n]},warnings}))}
 catch{return null}
}

// The chart is independent. Include the immediate options and their
// fixed outcomes only. A test fee belongs to a different decision.
export function decisionBoundary(entry){
 if(!entry.now||entry.now.options.length>6||entry.now.model.ranged)return null;
 const pairs=alternatives(entry);
 if(!pairs)return null;
 const options=entry.now.model.root.children;
 const {p,first,second,x,y,option}=pairs[0];
 const chance=Number((p*100).toFixed(10));
 // Do not round a result onto the other side of a switch. The boundary
 // grammar is deliberately narrower than the general tree grammar.
 if(chance/100!==p||String(chance).includes('e'))return null;
 if([...options.map(n=>n.label),first,second].some(s=>/[|=\n\r]/.test(s)||/^(?:\/\/|\w+:)/.test(s)))return null;
 const unit=entry.currency||'value';
 const lines=['chance: '+first+' '+chance+'% | '+second,option+' = '+x+' | '+y,...pairs.map(r=>r.alternative+' = '+r.fallback)];
 const source=['title: '+entry.title,(entry.min?'min: ':'max: ')+unit,...lines];
 if(source.some(s=>s.length>240||/[\x00-\x1f]/.test(s)))return null;
 try{
  const result=boundary(lines.map((text,i)=>({text,n:i+3})),[{min:!!entry.min,name:unit}]);
  const winners=entry.now.winners;
  if(result.winners.length!==winners.length||!result.winners.every(name=>winners.includes(name)))return null;
 }catch{return null}
 return markdownBlock('volvelle-boundary',styledProjection(entry.source,source.join('\n')));
}
