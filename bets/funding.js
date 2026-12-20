import {Z90} from '../assets/series.js';
import {readNumber} from './parse.js';
import {warningText} from './format.js';

// A funding decision buys whole positions before any of their outcomes are
// known. A prerequisite is another purchase, never a condition on success.
export const LIMIT=16;
const bit=i=>1<<i;
const different=([a,b])=>a!==b;

// E[max(0, Z - z)] for standard normal Z. The boundaries here are always
// at least Z90 standard deviations from the centre. Integrate only the
// clipped tail, with Simpson's rule. Past ten sigma the correction is <1e-22.
function excess(z){
  if(z>=10)return 0;
  const n=2048, h=(10-z)/n;
  let sum=(10-z)*Math.exp(-50);
  for(let i=1;i<n;i++){
    const x=z+i*h;
    sum+=(i%2?4:2)*i*h*Math.exp(-x*x/2);
  }
  return h*sum/(3*Math.sqrt(2*Math.PI));
}
function boundedMean([lo,hi],top=Infinity){
  if(lo===hi)return lo;
  const centre=(lo+hi)/2, sigma=(hi-lo)/(2*Z90);
  return centre+sigma*(excess(centre/sigma)-excess((top-centre)/sigma));
}
function meanPayoff([lo,hi]){
  if(lo===hi)return lo;
  if(!lo)return boundedMean([lo,hi]);
  const mu=(Math.log(lo)+Math.log(hi))/2, sigma=(Math.log(hi)-Math.log(lo))/(2*Z90);
  return Math.exp(mu+sigma*sigma/2);
}

export function candidates(model){
  const flat=model.groups.flatMap(group=>group.bets.map(bet=>({bet,group:group.name,groupLine:group.srcLine})));
  if(!flat.length)throw Error('Add at least one bet to compare funding choices.');
  if(flat.length>LIMIT)throw Error('Use at most '+LIMIT+' bets. That already gives '+(2**LIMIT).toLocaleString('en-GB')+' possible sets. No bets were dropped.');
  if(model.warnings.length)throw Error('Resolve the board warnings before choosing a set. Start with '+warningText(model.warnings[0]));
  return flat.map(({bet,group,groupLine},i)=>{
    if(!group||!bet.name||!bet.odds||!bet.stake||!bet.payoff)throw Error('Check the group, name and values for the bet on line '+bet.srcLine+'.');
    const label=flat.some(r=>r.bet!==bet&&r.bet.name===bet.name)?group+' / '+bet.name:bet.name;
    const payoff=meanPayoff(bet.payoff);
    if(!Number.isFinite(payoff)||payoff>bet.payoff[1])
      throw Error('Narrow the payoff range for “'+label+'”. Rare extremes put the mean above its upper estimate.');
    // The engine draws odds independently of gross payoff. Moving the win
    // draws together changes loss risk but leaves this expectation intact.
    const gross=boundedMean(bet.odds,100)*payoff/100;
    return {i,bet,group,groupLine,label,gross,lowGross:bet.odds[0]*bet.payoff[0]/100,
      rangedStake:different(bet.stake),uncertain:different(bet.odds)||different(bet.payoff)};
  });
}

// Build common integer stake units from the decimal text. 0.1 + 0.2 must
// fit 0.3 exactly, and a slightly lower budget must really exclude it.
function decimal(raw,name){
  const n=readNumber(raw);
  if(n===null||n<0)throw Error('Enter a fixed, non-negative '+name+'.');
  const [integer,fraction='']=String(raw).trim().replaceAll(',','').split('.');
  const digits=fraction.replace(/0+$/,'');
  if(digits.length>6)throw Error('Use at most six decimal places for the '+name+'.');
  return {integer,digits};
}
const safe=x=>{
  if(!Number.isSafeInteger(x))throw Error('Use larger stake units or fewer decimal places. This total is too large for an exact budget check.');
  return x;
};
const more=(a,b)=>Math.abs(a-b)<=32*Number.EPSILON*Math.max(Math.abs(a),Math.abs(b))?0:a-b;
function better(a,b,key){
  if(!b)return true;
  const diff=more(a[key],b[key]);
  if(diff)return diff>0;
  if(a.spent!==b.spent)return a.spent<b.spent;
  if(a.size!==b.size)return a.size<b.size;
  // With equal sizes, favour the set containing the first differing row.
  const delta=a.mask^b.mask;
  return (a.mask & (delta&-delta))!==0;
}

export function chooseFunding(candidates,{budget,firm=[],policies=[],needs=[],shortlist=false}={}){
  const n=candidates.length;
  if(!n||n>LIMIT)throw Error('Choose from 1 to '+LIMIT+' bets.');
  const amounts=candidates.map(({i,label,bet,rangedStake})=>{
    const original=bet.authored.stake.split('–')[0];
    return decimal(rangedStake?firm[i]:original,'stake for “'+label+'”');
  });
  const cap=budget===undefined?null:decimal(budget,'budget');
  const precision=Math.max(cap?.digits.length||0,...amounts.map(a=>a.digits.length));
  const scale=10**precision;
  const units=m=>safe(Number(m.integer+m.digits.padEnd(precision,'0')));
  const rows=candidates.map((row,i)=>{
    const spent=units(amounts[i]), stake=spent/scale;
    const policy=policies[i]??'open';
    if(!['open','must','out'].includes(policy))throw Error('Unknown funding instruction.');
    return {...row,spent,stake,policy,net:more(row.gross,stake),low:more(row.lowGross,stake),direct:[]};
  });
  const total=safe(rows.reduce((sum,r)=>sum+r.spent,0));
  const limit=cap?units(cap):total;
  for(const [a,b] of needs){
    if(!Number.isInteger(a)||!Number.isInteger(b)||!rows[a]||!rows[b]||a===b)
      throw Error('Choose two different bets for each prerequisite.');
    if(!rows[a].direct.includes(b))rows[a].direct.push(b);
  }
  function required(i,path=[]){
    const r=rows[i];
    if(r.bundle)return r.bundle;
    if(path.includes(i))
      throw Error('Break the prerequisite loop. '+[...path.slice(path.indexOf(i)),i].map(j=>rows[j].label).join(' → ')+'.');
    let bundle=bit(i);
    for(const j of r.direct)bundle|=required(j,[...path,i]);
    return r.bundle=bundle;
  }
  let must=0, excluded=0;
  rows.forEach(({i,policy})=>{
    required(i);
    if(policy==='must')must|=rows[i].bundle;
    if(policy==='out')excluded|=bit(i);
  });
  const conflict=rows.find(r=>r.bundle&excluded&&r.policy==='must');
  if(conflict){
    const banned=rows.find(r=>bit(r.i)&conflict.bundle&excluded);
    throw Error('“'+conflict.label+'” requires “'+banned.label+'”, which is excluded. Change a rule to continue.');
  }
  const spend=mask=>rows.reduce((sum,r)=>sum+(mask&bit(r.i)?r.spent:0),0);
  if(spend(must)>limit)throw Error('Required bets and their prerequisites cost '+spend(must)/scale+'. Raise the budget by '+(spend(must)-limit)/scale+' or relax a rule.');

  // Only list small comparisons. The full optimiser can visit 65,536 sets.
  const options=[];
  let best=null,next=null,low=null,count=0;
  // Every affordable subset is reached once, in source order. Prune only
  // hard conflicts. Even a loss-making bet can unlock a valuable project.
  function visit(i,mask,requiredMask,spent,gross,stress,size){
    if(spent>limit)return;
    if(i===n){
      if(requiredMask&~mask)return;
      count++;
      const set={mask,spent,net:more(gross,spent/scale),low:more(stress,spent/scale),size};
      if(shortlist&&count<=64)options.push(set);
      if(better(set,best,'net')){next=best;best=set;}
      else if(better(set,next,'net'))next=set;
      if(better(set,low,'low'))low=set;
      return;
    }
    const r=rows[i];
    if(!(bit(i)&requiredMask))visit(i+1,mask,requiredMask,spent,gross,stress,size);
    if(!(r.bundle&excluded))visit(i+1,mask|bit(i),requiredMask|r.bundle,spent+r.spent,gross+r.gross,stress+r.lowGross,size+1);
  }
  visit(0,0,must,0,0,0,0);
  function plan(s){
    return s&&{...s,stake:s.spent/scale,left:(limit-s.spent)/scale,
      selected:rows.filter(r=>s.mask&bit(r.i))};
  }
  for(const row of rows){
    row.funded=!!(best.mask&bit(row.i));
    const short=spend(must|row.bundle)-limit;
    const parents=rows.filter(r=>best.mask&bit(r.i)&&r.direct.includes(row.i));
    const blocked=rows.find(r=>bit(r.i)&row.bundle&excluded);
    row.reason=row.policy==='must'?'Required':row.policy==='out'?'Excluded':
      row.funded?(parents.length>1?'Needed by '+parents.length+' bets':parents.length?'Needed by '+parents[0].label:'Fund'):
      blocked?'Needs excluded '+blocked.label:
      short>0?'Over budget by '+short/scale:'Leave out';
  }
  const list=shortlist&&count<=64?options.sort((a,b)=>better(a,b,'net')?-1:better(b,a,'net')?1:0).map(plan):null;
  return {rows,count,scale,limit,list,best:plan(best),next:plan(next),low:plan(low),budget:limit/scale,total:total/scale,step:1/scale,
    gap:next?more(best.net,next.net):null};
}

// A person's choice is evaluated against the same integer budget and full
// prerequisite closure as the optimum. No new requirement is added to the trial.
export function selectFunding(result,mask=result.best.mask){
  const {best,rows,limit,scale}=result;
  if(!Number.isInteger(mask)||mask<0||mask>=2**rows.length)throw Error('Check the selected bets.');
  if(mask===best.mask)return {...result,choice:best,alternative:result.next,custom:false};
  const included=i=>!!(mask&bit(i));
  for(const r of rows){
    if(r.policy==='must'&&!included(r.i))throw Error('Include the required bet “'+r.label+'”.');
    if(!included(r.i))continue;
    if(r.policy==='out')throw Error('“'+r.label+'” is excluded.');
    const missing=r.direct.find(i=>!included(i));
    if(missing!==undefined)throw Error('“'+r.label+'” needs “'+rows[missing].label+'”.');
  }
  const selected=rows.filter(r=>included(r.i));
  const sum=key=>selected.reduce((total,row)=>total+row[key],0);
  const spent=sum('spent'),stake=spent/scale;
  if(spent>limit)throw Error('Over budget by '+(spent-limit)/scale+'. Remove a bet or change the rules.');
  const choice={mask,selected,size:selected.length,stake,spent,left:(limit-spent)/scale,
    net:more(sum('gross'),stake),low:more(sum('lowGross'),stake)};
  return {...result,choice,alternative:best,custom:true,gap:more(best.net,choice.net)};
}

// Only fixed commitments enter the risk simulation. The original editor
// model and its normal export keep exactly the authored stakes.
export function fundedModel(set){
  const groups=[];
  for(const {bet,group,groupLine,stake} of set.selected){
    if(groups.at(-1)?.srcLine!==groupLine)groups.push({name:group,srcLine:groupLine,bets:[]});
    groups.at(-1).bets.push({...bet,stake:[stake,stake],authored:{...bet.authored,stake:String(stake)}});
  }
  return {groups};
}
