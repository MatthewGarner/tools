import {decision,move} from './tree-model.js';
import {evalDet,parentOf,refAverage} from '../../tree/engine.js';

const percent=value=>Number((100*value).toPrecision(5))+'%';
const unavailable=reason=>({reason});

// Vary one term in one top-level option. With a fixed policy on the path
// back to that option, its expected value is linear in the selected input.
// A nested choice, normalisation against a remainder, or sampled ranges
// can break that property. Keep the ordinary slider exploration there.
export function compare(source,base,index,track){
 const {m,fields,mean,money}=base,{root}=m;
 if(root.kind!=='decision'||root.children.length<2)return unavailable('A comparison needs at least two options at the first decision.');
 if(base.missing)return unavailable('Add payoffs before comparing the options.');
 if(base.ranged)return unavailable('Ranges use a simulation. Slider marks hold other inputs at their averages. The simulated choice can change at a slightly different point. See Show working for the calculation.');
 if(base.warnings.length)return unavailable('Resolve the source warnings before comparing scenarios.');
 const field=fields[index];
 if(!track||!field)return unavailable('Select a probability or payoff to compare.');
 if(field.node===root)return unavailable('This payoff applies to every option equally. It cannot change their order.');
 const {lo,hi,prob,text}=track;
 let option=field.node,parent=parentOf(root,option);
 if(prob){
  const others=parent.children.filter(c=>c!==option);
  if(!others.length||others.length>1&&others.some(c=>c.p==='rest'))
   return unavailable('This event needs a single remainder or explicit probabilities for every outcome to give one linear comparison.');
  if(!others.some(c=>c.p==='rest'||c.p.lo>0))
   return unavailable('Give another outcome a positive probability or mark it as the remainder before comparing.');
 }
 while(parent!==root){
  if(parent.kind==='decision'&&parent.children.length>1)
   return unavailable('A later decision can change as you move this input. Use the slider to explore each possible switch.');
  option=parent;parent=parentOf(root,option);
 }
 const options=root.children,own=options.indexOf(option);
 const rivals=options.filter(c=>c!==option).sort((a,b)=>(m.min?-1:1)*(mean(b)-mean(a)));
 const rival=rivals[0],other=options.indexOf(rival);
 const name=c=>options.some(o=>o!==c&&o.label===c.label)?c.label+' (line '+(c.srcLine+1)+')':c.label;
 const left=name(option),right=name(rival);
 const total=(r,i)=>(r.m.root.value?.lo??0)+r.mean(r.m.root.children[i]);
 const at=x=>{
  const pin=new Map([[field.node,x]]);
  return (prob?evalDet(m,pin):evalDet(m,new Map(),pin)).values[own];
 };
 const low=at(lo),high=at(hi),target=total(base,other),delta=high-low;
 if(![lo,hi,low,high,target,delta].every(Number.isFinite))
  return unavailable('Reduce the scale of the amounts to compare them.');
 const fraction=(target-low)/delta;
 const cut=lo+fraction*(hi-lo);
 const switches=fraction>0&&fraction<1;
 // Where the goal is the lowest, the option that falls below the other takes the lead.
 const rises=(delta>0)!==!!m.min,above=rises?left:right,below=rises?right:left;
 const first=(target>low)!==!!m.min?right:left;
 const input=(field.ambiguous?field.label:field.node.label)+(prob?' probability':' payoff');
 let heading,formula;
 if(!delta){
  heading=target===low?'Both options tie throughout this range.':first+' leads throughout this range.';
 }else if(fraction===0||fraction===1){
  heading='A tie at '+text(cut)+'. '+(fraction===0?above:below)+' leads elsewhere in this range.';
 }else if(!switches){
  heading=first+' leads throughout this range.';
 }else{
  if(Math.abs(delta)<.01||money(low)===money(high)||text(cut)===text(lo)||text(cut)===text(hi))
   return unavailable('The switch is too close to show precisely here. Try larger units or inspect the source.');
  heading='As the '+(prob?'probability':'payoff')+' rises past about '+text(cut)+', '+above+' overtakes '+below+'.';
  const difference=(x,y)=>'('+money(x)+(y<0?' + '+money(-y):' − '+money(y))+')';
  const gap=difference(target,low);
  formula=prob?left+' is worth '+money(low)+' at 0% and '+money(high)+' at 100%. Break-even probability · '+
   gap+' ÷ '+difference(high,low)+' ≈ '+text(cut)+'.':
   'Break-even payoff · '+money(lo)+' + '+gap+' ÷ '+percent(delta/(hi-lo))+' ≈ '+text(cut)+'.';
 }
 const caveats=[];
 if(rivals.length>1)caveats.push(rivals.some(c=>c!==rival&&mean(c)===mean(rival))?
  right+' ties with another fixed alternative.':right+' is the strongest other option.');
 if(prob)caveats.push(parentOf(root,field.node).children.some(c=>c.p==='rest')?
  'The remainder takes the unused probability.':'Other outcomes share the rest in their original proportions.');
 else if(switches)caveats.push('The percentage is the chance of reaching this payoff.');
 caveats.push('All other inputs stay fixed. Expected values include costs. Figures are rounded.');
 const read=r=>[money(total(r,own)),money(total(r,other))];
 // Price the exact DSL we will write, including native rounding and any
 // proportional sibling edits. Never run this for a simulated tree.
 const samples=prob&&switches?[-.1,.1].map(dx=>Math.min(1,Math.max(0,Math.round((cut+dx)*20)/20))):[lo,hi];
 const trials=samples.map(x=>{
  const draft=move(source,base,index,x);
  const r=decision(draft);
  return {x,draft,input:text(refAverage(r.m,r.fields[index])),values:read(r)};
 });
 return {input,left,right,heading,formula,cut:switches?cut:null,trials,caveats:caveats.join(' '),read};
}
