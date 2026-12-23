import {evalDet, probabilityMean, rangeMean} from './engine.js';

const point = x => ({lo:x, hi:x});
const check = n => {
  if(!Number.isFinite(n)) throw Error('Use smaller amounts to compare these options.');
  return n;
};

export function assumptions({root,warnings}){
  if(root?.kind !== 'decision' || root.children.length < 2)
    throw Error('Start with a decision that has at least two options.');
  if(warnings.length) throw Error('Resolve the source warnings before comparing trials.');
  const fields=[];
  function visit(node, parent, i, nested){
    const name=node.label+' · line '+(node.srcLine+1);
    const common={node,parent,i,nested};
    if(parent.kind==='chance' && node.p!=='rest'){
      const others=parent.children.filter(c=>c!==node);
      const rest=others.some(c=>c.p==='rest');
      const sum=others.reduce((s,c)=>s+(c.p==='rest'?0:probabilityMean(c.p)),0);
      const total=sum+probabilityMean(node.p);
      // Match the slider. An explicit group with no remainder divides
      // unused mass proportionally. All-zero alternatives have no ratio.
      if(rest || sum>0)fields.push({...common,name:name+' · probability',prob:true,
        start:rest?probabilityMean(node.p):probabilityMean(node.p)/total,max:rest?Math.max(0,1-sum):1,rest,sum});
    }
    if(node.value)fields.push({...common,name:name+' · payoff',start:rangeMean(node.value)});
    const branch=nested || (node.kind==='decision' && node.children.length>1);
    for(const child of node.children)visit(child,node,i,branch);
  }
  root.children.forEach((node,i)=>visit(node,root,i,false));
  return fields.sort((a,b)=>Number(!!b.prob)-Number(!!a.prob));
}

// Setting a probability pins the whole local split. The same split then
// applies in both the instant preview and the optional range calculation.
export function trialTree(model, changes){
  const amounts=new Map(), probabilities=new Map(), groups=new Set();
  for(const [field,x] of changes){
    check(x);
    if(!field.prob){ amounts.set(field.node,x); continue; }
    const {parent,node,max,sum,rest}=field;
    if(groups.has(parent))throw Error('Change one probability per split. Remove the other change first.');
    if(x<0 || x>max+1e-12 || x>1)throw Error('Keep the probability between 0% and '+Number((100*max).toPrecision(9))+'%.');
    groups.add(parent);
    for(const c of parent.children){
      if(c.p==='rest')continue;
      probabilities.set(c, c===node?x : rest?probabilityMean(c.p):probabilityMean(c.p)*(1-x)/sum);
    }
  }
  function copy(n){
    const p=probabilities.has(n)?point(probabilities.get(n)):n.p;
    const value=amounts.has(n)?point(amounts.get(n)):n.value;
    return {...n,p,value,children:n.children.map(copy)};
  }
  return {root:copy(model.root),...(model.min&&{min:true})};
}

export function averages(model){
  return evalDet(model).values.map(check);
}

// Targets are values of an option, regardless of which option is best.
// Below a second decision the policy can switch part-way along the segment.
// Reject interpolation there even when both end points happen to agree.
export function solve(model, changes, field, target){
  if(field.nested)throw Error('A later decision can change the path. Try values directly for this input.');
  const pins=new Map(changes);
  const at=x=>{
    pins.set(field,x);
    return averages(trialTree(model,pins))[field.i];
  };
  const low=at(0);
  const span=field.prob?field.max:Math.max(1,Math.abs(target),Math.abs(low),Math.abs(field.start));
  const high=at(span), difference=check(high-low);
  if(!difference)throw Error('Changing this input has no measurable effect on the option at these settings.');
  let x=check((target-low)/difference*span);
  if(field.prob){
    if(x < -1e-12 || x > span+1e-12)return {unreachable:true,low,high,span};
    x=Math.max(0,Math.min(span,x));
  }
  const achieved=at(x);
  if(Math.abs(achieved-target)>Math.max(1,Math.abs(target))*1e-9)
    throw Error('The scale of these amounts makes the target too sensitive to calculate reliably.');
  return {x,low,high,span};
}

export function hasRanges(node){
  const spread=r=>r && r!=='rest' && r.lo!==r.hi;
  return !!(spread(node.value) || spread(node.p) || node.children.some(hasRanges));
}

export function summary({root},results){
  const shared=root.value?rangeMean(root.value):0;
  const {p10,p90}=results.stats.get(root);
  return {values:root.children.map(c=>check(shared+results.stats.get(c).mean)),
    p10:check(p10),p90:check(p90),ranged:hasRanges(root),warnings:results.warnings};
}
