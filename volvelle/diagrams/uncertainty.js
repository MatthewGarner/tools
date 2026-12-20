// Inputs to diagrams are already estimates or observations. Keep the
// arithmetic deterministic and the model portable as ordinary JSON.
function check(ok,message,n){
 if(!ok)throw Error((n?'Line '+n+' · ':'')+message);
}
function pair({text,n}){
 const [name,raw,...extra]=text.split('=').map(v=>v.trim());
 check(name&&raw&&!extra.length,'Separate one label and its values with =.',n);
 return [name,raw];
}
function parts(raw){return raw.split('|').map(t=>t.trim())}
function unique(values,n){
 const seen=new Set();
 for(const row of values){
  const key=row.name.toLowerCase();
  check(key&&!seen.has(key),'Give every entry a distinct name.',row.n??n);
  seen.add(key);
 }
}

// Use millionths of a probability so e.g. three 33.3333% rows are
// correctly rejected. Never rescale an incomplete distribution.
const whole=1_000_000;
function probability(raw,n){
 const m=/^(\d+)(?:\.(\d{1,4}))?%$/.exec(raw);
 check(m,'Use a percentage with up to four decimal places.',n);
 const ticks=Number(m[1]+(m[2]||'').padEnd(4,'0'));
 check(ticks<=whole,'Enter a chance between 0% and 100%.',n);
 return ticks;
}
function decimal(raw,n){
 check(/^-?(?:\d+(?:\.\d{1,6})?|\.\d{1,6})$/.test(raw),'Use a plain amount with up to six decimal places.',n);
 return raw;
}
// Work in the smallest common authored unit. Exact subtraction matters
// when two options tie for minimax regret, even at a decimal boundary.
function scaleFor(amounts){
 return 10**Math.max(...amounts.map(value=>value.split('.')[1]?.length||0));
}
function ticks(raw,n,scale){
 const [a,b='']=raw.split('.');
 const value=Number(a+b.padEnd(String(scale).length-1,'0'));
 check(Math.abs(value)<1e15,'Rescale the amounts to at most 15 digits at their common precision.',n);
 return value||0;
}

export function distribution(lines,axes,{unit}){
 check(unit,'Add unit: with the unit of the outcomes.');
 const items=lines.map(line=>{
  const [amount,p]=pair(line);
  return {n:line.n,amount:decimal(amount,line.n),chance:probability(p,line.n)};
 });
 const scale=scaleFor(items.map(r=>r.amount));
 for(const r of items)r.ticks=ticks(r.amount,r.n,scale);
 items.sort((a,b)=>a.ticks-b.ticks);
 let mass=0,sum=0n,median;
 const rows=items.map(({ticks:value,chance,n},i)=>{
  check(!i||value!==items[i-1].ticks,'Combine the probabilities for the same outcome.',n);
  mass+=chance;
  sum+=BigInt(value)*BigInt(chance);
  const outcome=value/scale;
  if(mass>=whole/2)median??=outcome;
  return {n,value:outcome,percent:chance/10000,cumulative:mass/10000};
 });
 check(mass===whole,'The chances add to '+mass/10000+'%. Give all outcomes so the total is 100%.');
 return {rows,mean:Number(sum)/(scale*whole),median};
}

export function fan(lines,axes,{unit}){
 check(unit,'Add unit: with the unit of the forecast.');
 const rows=lines.map(line=>{
  const [name,raw]=pair(line);
  const values=parts(raw).map(v=>decimal(v,line.n));
  check(values.length===3||values.length===5,'Give P10, P50 and P90, optionally including P25 and P75.',line.n);
  return {n:line.n,name,values};
 });
 unique(rows);
 const levels=rows[0].values.length===3?[10,50,90]:[10,25,50,75,90];
 const scale=scaleFor(rows.flatMap(r=>r.values));
 for(const r of rows){
  check(r.values.length===levels.length,'Use the same percentiles in each period.',r.n);
  r.values=r.values.map(value=>ticks(value,r.n,scale)/scale);
  check(r.values.every((v,i)=>!i||r.values[i-1]<=v),'Enter the percentiles from lowest to highest.',r.n);
 }
 return {rows,levels};
}

export function regret(lines,axes){
 check(axes.length===1,'Give one goal with min: or max: and a shared unit.');
 const {min,name:unit}=axes[0];
 const header=lines[0];
 check(/^states:/.test(header.text),'Name the possible states first, e.g. states: Busy | Quiet.',header.n);
 const states=parts(header.text.slice(7));
 check(states.length>=2&&states.length<=12,'Use 2 to 12 states, separated by |.',header.n);
 unique(states.map(name=>({name})),header.n);
 check(lines.length>=3,'Compare at least two options.');
 const raw=lines.slice(1).map(line=>{
  const [name,text]=pair(line);
  const amounts=parts(text).map(v=>decimal(v,line.n));
  check(amounts.length===states.length,'Give one result per state in the same order.',line.n);
  return {n:line.n,name,amounts};
 });
 unique(raw);
 const scale=scaleFor(raw.flatMap(o=>o.amounts));
 const matrix=raw.map(o=>o.amounts.map(v=>ticks(v,o.n,scale)));
 const best=states.map((_,i)=>(min?Math.min:Math.max)(...matrix.map(a=>a[i])));
 const regrets=matrix.map(amounts=>amounts.map((a,i)=>Math.abs(a-best[i])));
 const worst=regrets.map(list=>Math.max(...list)),lowest=Math.min(...worst);
 const rows=raw.map(({name,n},i)=>({
  n,name,values:matrix[i].map(v=>v/scale),regrets:regrets[i].map(v=>v/scale),
  worst:worst[i]/scale,winner:worst[i]===lowest
 }));
 return {min,unit,rows,states,best:best.map(v=>v/scale),minimax:lowest/scale,winners:rows.filter(o=>o.winner).map(o=>o.name)};
}

export function calibration(lines){
 const seen=new Set();
 let total=0,yes=0,forecast=0n;
 const rows=lines.map(line=>{
  const [chance,raw]=pair(line),p=probability(chance,line.n);
  check(!seen.has(p),'Combine counts for the same forecast probability.',line.n);
  seen.add(p);
  const counts=/^(\d+)\s*\/\s*(\d+)$/.exec(raw);
  check(counts,'Write how many came true / how many were resolved.',line.n);
  const successes=Number(counts[1]),count=Number(counts[2]);
  check(count>=1&&count<=1e9&&successes<=count,'Use 1 to 1,000,000,000 resolved cases. Yes cannot exceed that count.',line.n);
  yes+=successes;total+=count;
  forecast+=BigInt(p)*BigInt(count);
  return {n:line.n,percent:p/10000,yes:successes,count,observed:100*successes/count};
 }).sort((a,b)=>a.percent-b.percent);
 return {rows,yes,total,observed:100*yes/total,expected:Number(forecast)/(total*10000)};
}

// Keep leading minus signs and the precision of input amounts. Tiny
// nonzero rates should not read as zero after display rounding.
const amount=new Intl.NumberFormat('en-GB',{maximumFractionDigits:12});
export const display=value=>amount.format(value).replace('-','−');
export function rate(value){
 const rounded=Number(value.toFixed(2));
 if(rounded===0&&value>0)return '<0.01%';
 if(rounded===100&&value<100)return '>99.99%';
 return rounded+'%';
}
export function uncertaintyCaption(m){
 const {rows}=m;
 if(m.family==='distribution')return [
  'Mean '+display(m.mean)+', median '+display(m.median),
  ...rows.map(r=>display(r.value)+' with chance '+r.percent+'%')
 ];
 if(m.family==='fan')return [
  'Percentiles '+m.levels.map(l=>'P'+l).join(', ')+', equally spaced periods',
  ...rows.map(r=>r.name+' · '+r.values.map(display).join(', '))
 ];
 if(m.family==='regret')return [
  (m.min?'Minimise':'Maximise')+' the outcome. Regret is the gap to the best in each state',
  'Lowest worst regret '+display(m.minimax)+' · '+m.winners.join(', '),
  ...rows.map(r=>r.name+' · '+m.states.map((s,i)=>s+' gives '+display(r.values[i])+', regret '+display(r.regrets[i])).join('. ')+'. Worst '+display(r.worst))
 ];
 return [
  'Predicted '+rate(m.expected)+' on average. Observed '+rate(m.observed)+' across '+display(m.total)+' resolved cases',
  ...rows.map(r=>r.percent+'% forecast · '+display(r.yes)+' of '+display(r.count)+' observed, '+rate(r.observed)),
  'Small groups can vary widely'
 ];
}
