// Values are scaled decimal integers. A probability stays a ratio through
// every comparison. Only chart positions and labelled approximations round.
const scale=1000000000n;
function check(valid,message,n){
 if(!valid)throw Error((n?'Line '+n+' · ':'')+message);
}
function ratio(a,b){
 if(b<0n)return ratio(-a,-b);
 let x=a<0n?-a:a,y=b;
 while(y)[x,y]=[y,x%y];
 return {a:a/x,b:b/x};
}
const key=q=>q.a+'/'+q.b;
const value=q=>Number(q.a)/Number(q.b);
function decimal(q,places=9){
 const {a,b}=q;
 const factor=10n**BigInt(places);
 const top=factor*(a<0n?-a:a);
 const rounded=(top+b/2n)/b;
 const fraction=String(rounded%factor).padStart(places,'0').replace(/0+$/,'');
 const prefix=top%b?'≈':'';
 return prefix+(a<0n&&rounded?'−':'')+String(rounded/factor)+(fraction?'.'+fraction:'');
}
function display(q){
 const percent={a:100n*q.a,b:q.b};
 const text=decimal(percent,10)+'%';
 const exact=text.startsWith('≈')?key(q):text;
 const approx=decimal(percent,2)+'%';
 const short=exact===text?exact:approx==='≈0%'?'<0.01%':approx==='≈100%'?'>99.99%':approx;
 return {fraction:key(q),chance:value(q),exact,short,label:short===exact?exact:exact+' ('+short+')'};
}
function probability(text,n){
 // The difference of two slopes can require a 25th digit after
 // normalising all four outcomes, even when the numerator is one.
 const parts=/^(\d{1,25})\/(\d{1,25})$/.exec(text);
 if(parts){
  const a=BigInt(parts[1]),b=BigInt(parts[2]);
  check(b>0n&&a<=b,'Use a probability from 0 to 1, such as 4/7.',n);
  return ratio(a,b);
 }
 const match=/^(\d{1,3})(?:\.(\d{1,10}))?%$/.exec(text);
 check(match,'Give a percentage such as 65% or an exact probability such as 4/7.',n);
 const places=match[2]||'',a=BigInt(match[1]+places),b=100n*10n**BigInt(places.length);
 check(a<=b,'The chance must be between 0% and 100%.',n);
 return ratio(a,b);
}
function amount(text,n){
 check(/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(text),'Use plain numbers in the same unit, such as 140 or -2.5.',n);
 const [integer,fraction='']=text.replace(/^[+-]/,'').split('.');
 check(fraction.length<=9&&(integer+fraction).length<=15,'Use up to 15 digits including at most nine decimal places.',n);
 return BigInt(integer+fraction.padEnd(9,'0'))*(text[0]==='-'?-1n:1n);
}
const chanceLine=/^(\s*chance:\s*(.+?)\s+)(\S+)(\s*\|\s*([^|]+))$/;
export function replaceChance(source,token){
 check(typeof token==='string','Pass the chance as a percentage or fraction.');
 probability(token);
 return source.replace(/^[^\S\r\n]*chance:[^\r\n]*/m,line=>
  line.replace(chanceLine,(_,before,event,old,after)=>before+token+after));
}

export function boundary(lines,axes){
 check(axes.length===1,'Choose one goal, such as max: rides or min: cost in £.');
 const claims=lines.filter(l=>l.text.startsWith('chance:'));
 check(claims.length===1,'Write one chance line, such as chance: Busy 65% | Quiet.');
 const {text,n}=claims[0],fields=chanceLine.exec(text);
 check(fields&&!fields[2].includes('|'),'Name both outcomes, such as chance: Busy 65% | Quiet.',n);
 const first=fields[2].trim(),second=fields[5].trim(),p=probability(fields[3],n);
 check(first&&second&&first.toLowerCase()!==second.toLowerCase(),'Name two distinct outcomes.',n);
 const names=new Set();
 const options=lines.filter(l=>l!==claims[0]).map(({text,n})=>{
  const [name,pair,...extra]=text.split('=').map(v=>v.trim());
  check(name&&pair&&!extra.length,'Write an option such as West = 200 | 60.',n);
  check(!names.has(name.toLowerCase()),'Give each option a different name.',n);
  names.add(name.toLowerCase());
  const values=pair.split('|').map(v=>amount(v.trim(),n));
  check(values.length<=2,'Supply both outcome values or one constant.',n);
  const [left,right=left]=values;
  return {name,n,left,right,slope:left-right};
 });
 check(options.length>=2&&options.length<=6,'Compare two to six options.');
 const {min,name:unit}=axes[0];
 const total=(r,q)=>r.right*q.b+r.slope*q.a;
 function best(q){
  const amounts=options.map(r=>total(r,q));
  const target=amounts.reduce((a,b)=>(min?a<b:a>b)?a:b);
  return options.filter((_,i)=>amounts[i]===target);
 }
 const leaders=q=>best(q).map(r=>r.name);
 const points=new Map();
 function consider(q){
  if(q.a<0n||q.a>q.b||points.has(key(q)))return;
  const tied=best(q);
  // An intersection below the best value is irrelevant. Equal lines
  // share the full winning interval, rather than adding false switches.
  const split=tied.some(r=>r.slope!==tied[0].slope);
  if(split||q.a===0n||q.a===q.b)points.set(key(q),{q,split,winners:tied.map(r=>r.name)});
 }
 consider(ratio(0n,1n));consider(ratio(1n,1n));
 for(const [i,r] of options.entries())for(const s of options.slice(i+1)){
  if(r.slope!==s.slope)consider(ratio(s.right-r.right,r.slope-s.slope));
 }
 const cuts=[...points.values()].sort((u,v)=>u.q.a*v.q.b<v.q.a*u.q.b?-1:1);
 const intervals=[],switches=[];
 for(const [i,{q,split,winners}] of cuts.entries()){
  if(split)switches.push({...display(q),winners});
  const next=cuts[i+1];
  if(!next)continue;
  // This interior sample is strictly between the two ratios even if
  // they have identical floating-point representations.
  const middle={a:q.a+next.q.a,b:q.b+next.q.b};
  intervals.push({from:display(q),to:display(next.q),includeFrom:!split,includeTo:!next.split,winners:leaders(middle)});
 }
 const endpoints=options.flatMap(r=>[r.left,r.right]);
 const low=endpoints.reduce((a,b)=>a<b?a:b),high=endpoints.reduce((a,b)=>a>b?a:b);
 const position=(a,b)=>low===high?.5:Number(a-low*b)/Number((high-low)*b);
 const rows=options.map(r=>{
  const raw=total(r,p),ev=ratio(raw,scale*p.b);
  const full=decimal(ev,12);
  const compact=full.startsWith('≈')||full.length>20?decimal(ev,6):full;
  const expectedText=compact==='≈0'?'≈'+value(ev).toExponential(4):compact;
  const firstText=decimal({a:r.left,b:scale}),secondText=decimal({a:r.right,b:scale});
  return {name:r.name,n:r.n,first:Number(firstText.replace('−','-')),second:Number(secondText.replace('−','-')),
   firstText,secondText,
   expected:value(ev),expectedText,expectedFraction:key(ev),
   y0:position(r.right,1n),y1:position(r.left,1n),current:position(raw,p.b)};
 });
 const rounded=rows.filter(r=>r.expectedText.startsWith('≈'));
 const ambiguous=rounded.filter(row=>rounded.some(r=>
  r.expectedText===row.expectedText&&r.expectedFraction!==row.expectedFraction));
 for(const row of ambiguous)row.expectedText=row.expectedFraction;
 const ticks=low===high?[{label:decimal({a:low,b:scale}),at:.5}]:
  [0n,1n,2n].map(i=>({label:decimal({a:2n*low+i*(high-low),b:2n*scale},10),at:Number(i)/2}));
 return {first,second,unit,min,rows,ticks,probability:display(p),winners:leaders(p),intervals,switches};
}
export function choice(names){
 return names.length>1?'Tie · '+names.join(' + '):names[0];
}
export function ranges(m,compact=false){
 const table=[];
 const symbol=q=>compact&&q.exact.length>15?'T'+(1+m.switches.findIndex(s=>s.fraction===q.fraction)):q.exact;
 for(const r of m.intervals){
  if(!r.includeFrom){
   const tie=m.switches.find(s=>s.fraction===r.from.fraction);
   const alias=symbol(tie);
   table.push(alias===tie.exact?{span:'At '+tie.label,winners:tie.winners}:
    {span:'At '+alias+' ('+tie.short+')',detail:alias+' = '+tie.exact.replace('/',' / '),winners:tie.winners});
  }
  const all=r.includeFrom&&r.includeTo;
  const span=all?'Every chance':r.includeFrom?'Below '+symbol(r.to):r.includeTo?'Above '+symbol(r.from):
   symbol(r.from)+' < p < '+symbol(r.to);
  table.push({span,winners:r.winners});
 }
 const end=m.switches.find(s=>s.fraction==='1/1');
 if(end)table.push({span:'At 100%',winners:end.winners});
 return table;
}
export function explanation(m){
 return 'p is the chance of '+m.first+'. Expected value = p × '+m.first+' + (1 − p) × '+m.second+
  '. The '+(m.min?'lowest':'highest')+' expected value wins.';
}
export function boundaryCaption(m){
 return [(m.min?'Minimise ':'Maximise ')+m.unit,'At '+m.probability.label+' for '+m.first+', '+choice(m.winners),
  ...m.rows.map(r=>r.name+' · '+m.first+' '+r.firstText+', '+m.second+' '+r.secondText+', expected '+r.expectedText),
  ...ranges(m).map(r=>r.span+' · '+choice(r.winners)),explanation(m)].join('. ');
}
