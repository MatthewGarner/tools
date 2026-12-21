// Hold every other weight fixed. Each weighted sum is a straight line.
// Its winning interval is the intersection of the half-lines on which
// it beats or ties each rival. Only endpoints on that upper envelope
// can change first place. Compare rational numbers before formatting.
import {linkShape} from './engine.js';
import {DEFAULT_CRITERIA} from './examples.js';

const scale=10n**12n;
function fixed(x){
  const [base,exponent='0']=String(x).split('e');
  const [whole,fraction='']=base.split('.');
  const shift=12+Number(exponent)-fraction.length;
  if(!Number.isFinite(x)||x<0||x>1e12||shift<0)
    throw Error('Use numbers up to a trillion with at most 12 decimal places for this comparison.');
  return BigInt(whole+fraction)*10n**BigInt(shift);
}
const cmp=(p,q)=>p.n*q.d-q.n*p.d;
const zero={n:0n,d:1n};
function reduced(p){
  let a=p.n,b=p.d;
  while(b) [a,b]=[b,a%b];
  return {n:p.n/a,d:p.d/a};
}
function ratio(p){
  const {n,d}=reduced(p);
  if(d===1n)return String(n);
  // Keep non-terminating crossings exact, even for very close rivals.
  if(scale%d===0n){
    const fraction=String(n%d*scale/d).padStart(12,'0').replace(/0+$/,'');
    return n/d+'.'+fraction;
  }
  return n+'/'+d+' (≈ '+Number((Number(n)/Number(d)).toPrecision(5))+')';
}
function interval(line,lines){
  let lo=zero,hi=null;
  for(const rival of lines){
    const n=rival.a-line.a,d=line.b-rival.b;
    if(!d&&n>0n)return [];
    if(d>0n&&cmp({n,d},lo)>0n)lo={n,d};
    if(d<0n&&(!hi||cmp({n:-n,d:-d},hi)<0n))hi={n:-n,d:-d};
    if(hi&&cmp(lo,hi)>0n)return [];
  }
  const ends=[];
  if(lo.n)ends.push(lo);
  if(hi)ends.push(hi);
  return ends;
}

function names(labels,noun){
  const ns=labels.map((s,i)=>s.trim()||noun+' '+(i+1));
  return ns.map((name,i)=>ns.indexOf(name)===ns.lastIndexOf(name)?name:name+' (#'+(i+1)+')');
}
export function weights(s,axis){
  if(s.i.length<2)throw Error('Add two options in the table first.');
  const labels=names(s.i.map(r=>r[0]),'Option');
  const criteria=names(s.c.map(c=>c[0]),'Criterion');
  const ws=s.c.map(c=>fixed(c[1]));
  ws[axis]=0n;
  const other=ws.reduce((a,b)=>a+b);
  const lines=s.i.map((row,i)=>({
    name:labels[i],
    a:ws.reduce((sum,w,j)=>sum+w*fixed(row[j+1]),0n),
    b:fixed(row[axis+1])*scale
  }));
  const endpoints=lines.flatMap(l=>interval(l,lines)).sort((a,b)=>Number(cmp(a,b)))
    .filter((p,i,list)=>(p.n||other)&&(!i||cmp(p,list[i-1])!==0n));
  const top=p=>{
    const sums=lines.map(l=>l.a*p.d+l.b*p.n);
    const best=sums.reduce((a,b)=>a>b?a:b);
    return {best,leaders:lines.filter((l,i)=>sums[i]===best)};
  };
  const cuts=endpoints.map(p=>{
    const {leaders}=top(p);
    const side=dir=>leaders.filter(l=>leaders.every(r=>dir*(l.b-r.b)>=0n)).map(l=>l.name);
    return {at:ratio(p),tie:leaders.map(l=>l.name),below:p.n?side(-1n):[],above:side(1n)};
  });
  const score=x=>{
    const n=fixed(x),total=other+n;
    if(!total)return {x,leaders:[],score:null};
    const p={n,d:scale};
    const {best,leaders}=top(p);
    // 0, 1, 2 … alternate open intervals with their shared tie rows.
    let band=endpoints[0]?.n===0n?-1:0;
    for(const e of endpoints)band+=cmp(p,e)>0n?2:cmp(p,e)===0n?1:0;
    // Cancel common factors first so an exact 63/8 survives conversion.
    const value=reduced({n:best,d:total*scale*scale});
    return {x,band,leaders:leaders.map(l=>l.name),score:Number(value.n)/Number(value.d)};
  };
  const now=score(s.c[axis][1]);
  // Start in a neighbouring winning interval, not on the tie.
  const points=endpoints.map(p=>Number(p.n)/Number(p.d));
  let near=Number((now.x+1).toFixed(12));
  const trials=points.map((p,i)=>i?(points[i-1]+p)/2:p/2);
  trials.push((points.at(-1)??now.x)+1);
  for(const x of trials.sort((a,b)=>Math.abs(a-now.x)-Math.abs(b-now.x))){
    const v=Number(x.toFixed(12));
    if(v>1e12||(!v&&!other))continue;
    if(JSON.stringify(score(v).leaders)!==JSON.stringify(now.leaders)){near=v;break;}
  }
  return {now,cuts,score,criteria,labels,positiveOnly:!other,suggest:near>1e12?now.x-1:near};
}

// Reuse Rank's central solver, in source order, with the same medians.
// No resampling or worker simulation on each preview keystroke.
export function budgets(s,r,solver){
  if(!r?.plan||r.warnings.length)throw Error('Complete the table and resolve any warnings about values, weeks or prerequisites first.');
  if(new Set(s.u.i.flatMap(row=>row[1].match(/[£$€]/g)||[])).size>1)
    throw Error('Use one currency throughout. There is no exchange rate in this model.');
  const rows=r.items;
  if(!Number.isFinite(rows.reduce((sum,row)=>sum+row.value+row.weeks,0)))throw Error('Check very large values in the table.');
  const places=new Map(rows.map((row,i)=>[row.i,i]));
  const labels=names(rows.map(row=>row.name),'Initiative');
  const needs=rows.map(row=>row.needs.map(n=>places.get(n)));
  const {tcOrder}=solver.graph(rows.length,needs);
  const values=rows.map(row=>row.value),weeks=rows.map(row=>row.weeks);
  const bundle=(x,indices,exact)=>({
    x,indices,exact,
    value:indices.reduce((t,i)=>t+values[i],0),
    weeks:indices.reduce((t,i)=>t+weeks[i],0)
  });
  const now=bundle(r.cap,rows.flatMap((row,i)=>row.inPlan?[i]:[]),r.plan.exact);
  function preview(x){
    if(!Number.isFinite(x)||x<=0)throw Error('Enter more than zero weeks.');
    const info={};
    const seq=solver.bestPlan(values,weeks,tcOrder,x,undefined,undefined,undefined,info);
    const plan=bundle(x,seq.sort((a,b)=>a-b),info.exact);
    return {...plan,added:seq.filter(i=>!rows[i].inPlan),removed:now.indices.filter(i=>!seq.includes(i))};
  }
  return {now,preview,labels,needs,values,weeks,limit:solver.SEARCH_NODE_CAP};
}

// Carry only the active table. Inactive rows and pasted orders can be
// private and do not affect this calculation.
export function tables(s,axis,x){
  if(s.m==='u'){
    if(s.u.i.length>200)return null;
    const active={via:'capacity',m:'u',i:[],c:DEFAULT_CRITERIA.map(c=>[c.name,c.w]),u:s.u};
    return [active,{...active,u:{...s.u,c:x}}];
  }
  if(linkShape(s)?.left!==0)return null;
  const {via,c,i,k,w,s:sw}=s;
  const active={via,c,i,k,w,s:sw};
  return [active,{...active,c:c.map((pair,j)=>j===axis?[pair[0],x]:pair)}];
}
