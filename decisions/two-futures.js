import {markdownBlock} from '../assets/markdown-block.js';
import {boundary,choice,ranges} from '../volvelle/diagrams/boundary.js';
import {decimal} from '../volvelle/metrics.js';

function check(ok,message){if(!ok)throw Error(message)}
function chance(p,name){
 check(Number.isFinite(p)&&p>=0&&p<=1,'Enter '+name+' as a chance from 0 to 1.');
 return p;
}
function amount(x){
 check(Number.isFinite(x)&&Math.abs(x)<=Number.MAX_SAFE_INTEGER,'Use finite amounts within the supported number range.');
 return x;
}

// Use the shortest decimal spelling of each number, including tiny values.
// A single common unit makes the line crossings, weighted comparisons,
// evidence gains and break-even tests exact before conversion for display.
function integers(values){
 const parts=values.map(v=>decimal(v).split('.'));
 const places=parts.reduce((n,[,tail=''])=>Math.max(n,tail.length),0);
 const unit=10n**BigInt(places);
 const ticks=new Map(parts.map(([head,tail=''],i)=>[values[i],BigInt(head+tail.padEnd(places,'0'))]));
 return {unit,tick:x=>ticks.get(x)};
}
function number(x,y){
 if(!x)return 0;
 // Convert the ratio, not two independently rounded large integers.
 const places=Math.max(0,22+String(y).length-String(x).length);
 const out=Number(String(x*10n**BigInt(places)/y)+'e-'+places);
 check(out&&Number.isFinite(out),'Rescale the amounts or chances to keep the result in range.');
 return out;
}
function fraction(n,d){
 let a=n,b=d;
 while(b)[a,b]=[b,a%b];
 return {n:n/a,d:d/a};
}
const compare=(a,b)=>a.n*b.d-b.n*a.d;
function point(q){
 const {n,d}=q,key=n+'/'+d;
 const scaled=n*1000000000000n;
 const exact=scaled%d?key:String(scaled/d).padStart(11,'0').replace(/(\d{10})$/,'.$1').replace(/\.?0+$/,'')+'%';
 return {chance:number(n,d),exact,fraction:key,label:exact};
}

// Each action can lead only on the intersection of the half-lines on
// which it beats every rival. Retain a single-point win as a tie, and
// preserve coincident leaders on an entire interval. No probability grid.
function envelope(rows){
 const cuts=new Map();
 function at(q){
  const display=point(q),key=display.fraction;
  if(!cuts.has(key))cuts.set(key,{q,display,winners:[],interior:[]});
  return cuts.get(key);
 }
 for(const r of rows){
  let lo={n:0n,d:1n},hi={n:1n,d:1n},hidden=false;
  for(const other of rows){
   const delta=r.slope-other.slope,gap=other.a-r.a;
   if(delta<=0n&&gap>0n){hidden=true;break}
   if(delta>0n&&gap*lo.d>lo.n*delta)lo=fraction(gap,delta);
   if(delta<0n&&-gap*hi.d<hi.n*-delta)hi=fraction(-gap,-delta);
   if(compare(lo,hi)>0n){hidden=true;break}
  }
  if(hidden)continue;
  const start=at(lo),end=at(hi);
  start.winners.push(r.label);
  if(start===end)continue;
  start.interior.push(r.label);
  end.winners.push(r.label);
 }
 const ordered=[...cuts.values()].sort((a,b)=>compare(a.q,b.q)<0n?-1:1);
 const switches=[],intervals=[];
 for(const [i,c] of ordered.entries()){
  const next=ordered[i+1];
  const split=c.winners.length!==(next?c.interior:ordered[i-1].interior).length;
  if(split)switches.push({...c.display,winners:c.winners});
  if(next)intervals.push({from:c.display,to:next.display,includeFrom:!split,
   includeTo:c.interior.length===next.winners.length,winners:c.interior});
 }
 return {switches,intervals};
}

const largest=values=>values.reduce((a,b)=>a>b?a:b);
function policy(rows,a,b){
 const values=rows.map(row=>row.a*a+row.b*b);
 const best=largest(values);
 return {values,best,winners:rows.filter((_,i)=>values[i]===best).map(r=>r.label)};
}

// Weights are joint masses of a setting and one report about that
// setting. No observations of separate option payoffs are implied.
function price(rows,test,now,p,{unit,tick}){
 const {sensitivity,specificity,fee,delay}=test;
 let value=0n;
 const square=unit*unit,cube=square*unit;
 function signal(report,ifA,ifB){
  const a=(unit-p)*ifA,b=p*ifB,mass=a+b;
  if(!mass)return {report,chance:0,posterior:null,winners:[],best:null};
  const response=policy(rows,a,b);
  value+=response.best;
  return {report,chance:number(mass,square),posterior:number(b,mass),
   winners:response.winners,best:number(response.best,mass*unit)};
 }
 const signals=[signal('A',tick(specificity),unit-tick(sensitivity)),
  signal('B',unit-tick(specificity),tick(sensitivity))];
 const gross=value-now.best*unit,ceiling=gross-tick(delay)*square,net=ceiling-tick(fee)*square;
 return {sensitivity,specificity,fee,delay,signals,gross:number(gross,cube),net:number(net,cube),
  breakEvenFee:ceiling<0n?null:number(ceiling,cube),afterFee:number(now.best*unit+net,cube)};
}

export function analyseFutures(input){
 const {options,probability,test}=input??{};
 chance(probability,'the probability of B');
 check(Array.isArray(options)&&options.length>=2,'Compare at least two options.');
 const names=new Set();
 const clean=Array.from(options,item=>{
  const label=typeof item?.label==='string'?item.label.trim():'';
  check(label&&!/[\p{Cc}\u2028\u2029]/u.test(label)&&!names.has(label),'Give each option a distinct name on one line.');
  names.add(label);
  return {label,a:amount(item.a),b:amount(item.b)};
 });
 const values=[probability,...clean.flatMap(x=>[x.a,x.b])];
 if(test!=null){
  values.push(chance(test.sensitivity,'sensitivity'),chance(test.specificity,'specificity'));
  check(amount(test.fee)>=0&&amount(test.delay)>=0,'Use a non-negative fee and cost of waiting.');
  values.push(test.fee,test.delay);
 }
 const scale=integers(values),{unit,tick}=scale,p=tick(probability);
 const rows=clean.map(({label,a,b})=>({label,a:tick(a),b:tick(b),slope:tick(b)-tick(a)}));
 const now=policy(rows,unit-p,p),square=unit*unit;
 const perfect=largest(rows.map(r=>r.a))*(unit-p)+largest(rows.map(r=>r.b))*p;
 return {probability,options:clean.map((r,i)=>({...r,expected:number(now.values[i],square)})),
  winners:now.winners,best:number(now.best,square),evpi:number(perfect-now.best,square),
  ...envelope(rows),test:test==null?null:price(rows,test,now,p,scale)};
}

// The figure grammar accepts fewer rows and decimal places than the
// analysis. Do not change any amount, name or chance just to fit it.
function chart(model,currency){
 const {probability,options,winners}=model;
 if(options.length>6||options.some(o=>/[|=<>\x60\[\]]|^(?:\/\/|\w+:)/.test(o.label)))return '';
 const {unit,tick}=integers([probability]);
 const token=point(fraction(tick(probability),unit)).exact;
 const text=['chance: B '+token+' | A',...options.map(o=>o.label+' = '+decimal(o.b)+' | '+decimal(o.a))];
 if(text.some(line=>line.length>240))return '';
 try{
  const m=boundary(text.map((text,i)=>({text,n:i+3})),[{name:currency,min:false}]);
  if(winners.length!==m.winners.length||winners.some((name,i)=>name!==m.winners[i]))return '';
  if(m.switches.length!==model.switches.length||m.switches.some((s,i)=>s.fraction!==model.switches[i].fraction))return '';
  return markdownBlock('volvelle-boundary',['title: Which option leads?','max: '+currency,...text].join('\n'));
 }catch{return ''}
}

const escape=s=>s.replace(/([\\\x60*_{}[\]()<>#+!|~$^&=-])/g,'\\$1');
const percent=new Intl.NumberFormat('en-GB',{style:'percent',maximumSignificantDigits:17});
const compact=new Intl.NumberFormat('en-GB',{maximumFractionDigits:2,useGrouping:false});
function posterior(p){
 const text=compact.format(100*p);
 return (Number(text)/100===p?'':'≈')+text+'%';
}
export function futuresMarkdown(result,currency){
 const symbol=['£','€','$'].includes(currency);
 check(symbol||typeof currency==='string'&&/^\p{L}[\p{L}\p{M}]{0,23}$/u.test(currency),
  'Choose a currency or a single word for the unit, such as points.');
 const model=analyseFutures(result);
 const {probability,options,winners,best,evpi,test}=model;
 const show=(n,short=false)=>{
  const magnitude=Math.abs(n);
  const text=short&&magnitude>=.01?compact.format(magnitude):decimal(magnitude);
  return (Number(text)===magnitude?'':'≈')+(n<0?'−':'')+(symbol?escape(currency)+text:text+' '+currency);
 };
 const lead=labels=>choice(labels.map(escape));
 const parts=[
  '## Two possible futures',
  'Fixed comparison. The chance of B (p) is '+percent.format(probability)+'. Each option uses the same two settings. Its expected payoff weights A by 1 − p and B by p.',
  options.map(o=>'- '+escape(o.label)+' · A '+show(o.a)+' · B '+show(o.b)+' · expected '+show(o.expected)).join('\n'),
  'Best now · '+lead(winners)+' · '+show(best)+'. Knowing the setting before choosing is worth up to '+show(evpi)+'.',
  chart(model,currency)||ranges(model).map(r=>'- '+r.span+' · '+lead(r.winners)).join('\n')
 ];
 if(test){
  const {sensitivity,specificity,signals,gross,net,delay,fee,breakEvenFee,afterFee}=test;
  parts.push('### One test before choosing',
   'A correct report has probability '+percent.format(specificity)+' in A and '+percent.format(sensitivity)+' in B. The test changes what we know. Each setting and its payoffs stay fixed.',
   signals.map(s=>'- Report '+s.report+' · '+(s.chance?
    percent.format(s.chance)+' chance · updated chance of B '+posterior(s.posterior)+' · '+lead(s.winners)+' · '+show(s.best,true)+' before costs':
    'impossible under these assumptions')).join('\n'),
   'Value of the test '+show(gross)+' less fee '+show(fee)+' and cost of waiting '+show(delay)+' gives a net change of '+show(net)+'. Expected payoff after testing is '+show(afterFee)+'.',
   (net>0?'Test first.':net<0?'Act now.':'Testing and acting now tie.')+' '+
    (breakEvenFee===null?'Waiting costs more than the information is worth.':'Break-even fee after waiting · '+show(breakEvenFee)+'.'));
 }
 return parts.join('\n\n')+'\n';
}
