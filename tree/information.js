// A signal describes the outcome of ONE option, observed before choosing.
// Separate chance nodes carry no joint distribution. Even identical labels
// do not imply shared outcomes across options.
export const READING_CLUB = `title: The reading club
currency: £
Start a reading club?
  Start the club
    Strong retention (p=60%): 48k
    Weak retention (p=rest): -24k
  Wait: 0`;

const shape='Use two options. One needs exactly two possible outcomes and the other a certain payoff. Separate chance nodes tell us nothing about how their outcomes move together.';
const fixed='A test predicts an outcome. Ranges describe uncertainty about the inputs. Set a single value for each range first.';
const finite=x=>{
  if(!Number.isFinite(x))throw Error('Use smaller, finite amounts for this comparison.');
  return x;
};
function point(node,prob=false){
  const range=prob?node.p:node.value;
  if(range.lo!==range.hi)throw Object.assign(Error(fixed),{field:{node,prob}});
  return finite(range.lo);
}

// A single-child decision just adds a cost or a label (e.g. "Demand").
// Do not roll a second choice or another chance into the fixed fallback.
function path(node){
  const label=node.label, amounts=[];
  while(true){
    if(node.noValue)throw Error('Enter a payoff for each outcome.');
    if(node.value)amounts.push(node);
    if(node.kind!=='decision')return {label,node,total:base=>amounts.reduce((v,r)=>finite(v+point(r)),base)};
    if(node.children.length!==1)throw Error(shape);
    node=node.children[0];
  }
}

export function fixedChoice({root,warnings,min}){
  if(warnings?.length)throw Error('Resolve the source warnings first.');
  if(root?.kind!=='decision'||root.p||root.children.length!==2)throw Error(shape);
  const paths=root.children.map(path);
  const act=paths.find(p=>p.node.kind==='chance'), other=paths.find(p=>p.node.kind==='leaf');
  if(!other||act?.node.children.length!==2)throw Error(shape);
  const [a,b]=act.node.children.map(path);
  if(a.node.kind!=='leaf'||b.node.kind!=='leaf')throw Error(shape);
  if(act.label===other.label||a.label===b.label)
    throw Error('Give the two options distinct names and the two outcomes distinct names.');
  if(root.value&&root.value.lo!==root.value.hi)throw Error('Set the shared cost to a single amount in the tree first.');
  const shared=root.value?point(root):0, base=act.total(shared);
  const weights=act.node.children.map(n=>n.p==='rest'?null:point(n,true));
  const p=weights[0]??1-weights[1], q=weights[1]??1-p;
  if(!(p>=0&&p<=1&&q>=0&&q<=1)||Math.abs(p+q-1)>1e-12||weights.every(x=>x===null))
    throw Error('Set two probabilities that add up to 100%, or mark one as p=rest.');
  return {option:act.label,alternative:other.label,first:a.label,second:b.label,
    x:a.total(base),y:b.total(base),fallback:other.total(shared),p:p/(p+q),...(min&&{min:true})};
}

function compare(a,b){
  const diff=finite(a-b);
  return Math.abs(diff)<=32*Number.EPSILON*Math.max(Math.abs(a),Math.abs(b))?0:diff;
}

// Accuracy is conditional on each true state. A fee is paid once, before
// seeing the signal. Compute gains as avoided regret, so that subtracting
// two huge totals cannot hide a small but actionable information value.
export function valueOfInformation(choice,{accuracy,secondAccuracy=accuracy,cost}){
  if(![accuracy,secondAccuracy].every(r=>r>=0&&r<=1&&Number.isFinite(r)))
    throw Error('Use an accuracy from 0% to 100%.');
  if(!Number.isFinite(cost)||cost<0)throw Error('Enter a non-negative test cost.');
  // Less is better: weigh the amounts as losses, then give them back their sign.
  const {p,option,alternative}=choice, way=choice.min?-1:1;
  const [x,y,fallback]=[choice.x,choice.y,choice.fallback].map(n=>way*n);
  const q=1-p;
  function policy(left,right){
    const chance=left+right;
    if(!chance)return {chance:0,posterior:null,action:null,gap:0};
    const gap=compare(left*(x-fallback),right*(fallback-y));
    const expected=finite(fallback+gap/chance);
    return {chance,posterior:left/chance,action:gap===0?null:gap>0?option:alternative,
      gap,expected:way*expected,best:way*Math.max(expected,fallback)};
  }
  const now=policy(p,q);
  const signals=[policy(p*accuracy,q*(1-secondAccuracy)),policy(p*(1-accuracy),q*secondAccuracy)];
  const saved=gap=>Math.max(0,now.gap>=0?-gap:gap);
  const evpi=finite(saved(p*(x-fallback))+saved(q*(y-fallback)));
  const evsi=Math.min(evpi,saved(signals[0].gap)+saved(signals[1].gap));
  const net=compare(evsi,cost);
  const cutoff=x===y?null:(fallback-y)/(x-y);
  return {now,signals,evpi,evsi,net,afterFee:finite(now.best+way*net),
    cutoff:cutoff!==null&&cutoff>=0&&cutoff<=1?cutoff:null};
}
