import {check,pair,parts,unique,decimal,scaleFor,ticks,display} from './values.js';

function total(value,n){
 check(Math.abs(value)<1e15,'Rescale the amounts so totals fit in 15 digits at their shared precision.',n);
 return value;
}

export function stock(lines,axes,{unit}){
 check(unit,'Add unit: for the stock and all flows over the same period.');
 const amounts=lines.map((line,i)=>{
  const [label,raw]=pair(line),match=/^([+-])\s+(.+)$/.exec(label);
  check(i?match:!match,i?'Begin each inflow with + and each outflow with - followed by a space.':'Start with the stock name and its opening balance.',line.n);
  return {name:i?match[2]:label,kind:i?match[1]==='+'?'in':'out':'opening',n:line.n,raw:decimal(raw,line.n)};
 });
 unique(amounts);
 const scale=scaleFor(amounts.map(r=>r.raw));
 let incoming=0,outgoing=0,initial;
 const [first,...rows]=amounts.map(({name,kind,raw,n})=>{
  const value=ticks(raw,n,scale);
  if(kind==='opening')initial=value;
  else{
   check(value>=0,'Give a non-negative flow amount. Put the sign before its label.',n);
   if(kind==='in')incoming=total(incoming+value,n);
   else outgoing=total(outgoing+value,n);
  }
  return {name,kind,n,value:value/scale};
 });
 const net=incoming-outgoing;
 return {name:first.name,opening:first.value,inflow:incoming/scale,outflow:outgoing/scale,net:net/scale,
  closing:total(initial+net)/scale,rows};
}

function headings(header,key,min,max){
 check(header.text.startsWith(key+':'),'Name the columns on a '+key+': line first.',header.n);
 const names=parts(header.text.slice(key.length+1));
 check(names.length>=min&&names.length<=max,'Use '+min+' to '+max+' columns, separated by |.',header.n);
 unique(names.map(name=>({name})),header.n);
 return names;
}

export function behaviour(lines,axes,{unit}){
 check(unit,'Add unit: for all observations.');
 const multi=lines[0].text.startsWith('series:');
 const series=multi?headings(lines[0],'series',1,3):['Value'];
 const rows=lines.slice(multi?1:0).map(line=>{
  const [name,raw]=pair(line);
  const values=parts(raw).map(a=>decimal(a,line.n));
  check(values.length===series.length,'Give one value per series. Name multiple series on a series: line first.',line.n);
  return {name,n:line.n,values};
 });
 check(rows.length>=2,'Give values for at least two equally spaced periods.');
 unique(rows);
 const scale=scaleFor(rows.flatMap(r=>r.values));
 for(const r of rows)r.values=r.values.map(v=>ticks(v,r.n,scale)/scale);
 return {series,rows};
}

export const steps={action:'Action',mechanism:'How it could work',outcome:'Intended result',risk:'What could go wrong',watch:'What to monitor'};
export function intervention(lines){
 const rows=lines.map(({text,n})=>{
  const match=/^(action|mechanism|outcome|risk|watch):\s*(.+)$/.exec(text);
  check(match,'Begin each line with action:, mechanism:, outcome:, risk: or watch:.',n);
  return {name:match[2],kind:match[1],n};
 });
 for(const kind of ['action','mechanism','outcome']){
  const found=rows.filter(r=>r.kind===kind);
  check(found.length,'Include '+kind+': to explain the proposed change.');
  if(kind!=='mechanism')check(found.length===1,'Keep one '+kind+': line per map.',found[1]?.n);
 }
 const order=Object.keys(steps);
 return {rows:rows.sort((a,b)=>order.indexOf(a.kind)-order.indexOf(b.kind))};
}

export const judgements={'+':'Supports','-':'Challenges','?':'Unknown','0':'Neutral'};
export function hypotheses(lines){
 const columns=headings(lines[0],'hypotheses',2,6);
 const rows=lines.slice(1).map(line=>{
  const [name,raw]=pair(line),values=parts(raw);
  check(values.length===columns.length,'Give one judgement per hypothesis in the order named.',line.n);
  check(values.every(s=>Object.hasOwn(judgements,s)),'Use + for support, - for a challenge, 0 for neutral or ? for unknown.',line.n);
  return {name,values,n:line.n};
 });
 unique(rows);
 return {columns,rows};
}

// Reuse the dependency diagram's topology and diagnostics. Finish-to-start
// constraints only. All terminal tasks share one project finish for slack.
export function critical(lines,{unit},graph){
 check(unit,'Give one common time unit on a unit: line.');
 const durations=new Map();
 const nodes=lines.map(({text,n})=>{
  const [before,...needs]=text.split('<-');
  const [name,raw]=pair({text:before,n});
  check(needs.length<=1&&!/[=]/.test(needs[0]||''),'List prerequisite names after one <-.',n);
  durations.set(name,decimal(raw,n));
  return {text:needs.length?name+' <- '+needs[0]:name,n};
 });
 const {rows}=graph(nodes,false);
 unique(rows);
 const scale=scaleFor([...durations.values()]);
 const lookup=new Map(rows.map(r=>[r.name,r]));
 for(const r of rows){
  r.duration=ticks(durations.get(r.name),r.n,scale);
  check(r.duration>=0,'Use a positive duration or 0 for a milestone.',r.n);
  r.start=Math.max(0,...r.inputs.map(parent=>lookup.get(parent).finish));
  r.finish=total(r.start+r.duration,r.n);
 }
 const length=Math.max(...rows.map(r=>r.finish));
 for(const r of [...rows].reverse()){
  r.latestStart=Math.min(length,...r.uses.map(next=>lookup.get(next).latestStart))-r.duration;
  r.slack=r.latestStart-r.start;
  r.critical=r.slack===0;
 }
 for(const r of rows)for(const k of ['start','duration','finish','latestStart','slack'])r[k]/=scale;
 return {duration:length/scale,rows};
}

export function systemsCaption(m){
 const {rows}=m;
 if(m.family==='stock')return [
  m.name+' opens at '+display(m.opening),
  ...rows.map(r=>(r.kind==='in'?'Inflow ':'Outflow ')+r.name+' '+display(r.value)),
  'Net change '+display(m.net)+', closing balance '+display(m.closing)
 ];
 if(m.family==='behaviour')return [
  'Equally spaced periods',
  ...rows.map(r=>r.name+' · '+m.series.map((s,i)=>s+' '+display(r.values[i])).join(', '))
 ];
 if(m.family==='intervention')return [
  ...rows.map(r=>steps[r.kind]+' · '+r.name),'These links are hypotheses'
 ];
 if(m.family==='hypotheses')return rows.map(r=>r.name+' · '+m.columns.map((name,i)=>name+' — '+judgements[r.values[i]]).join(', '));
 return [
  'Earliest finish '+display(m.duration),
  ...rows.map(r=>r.name+(r.inputs.length?' after '+r.inputs.join(', '):'')+' · duration '+display(r.duration)+
   ', start '+display(r.start)+', finish '+display(r.finish)+(r.critical?', critical':', slack '+display(r.slack))),
  'Assumes work can run in parallel with no resource limits'
 ];
}
