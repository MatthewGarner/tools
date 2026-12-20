import {check,pair,parts,unique,decimal,scaleFor,ticks,display} from './values.js';

function field(line,key){
 check(line?.text.startsWith(key+':'),'Expected a '+key+': line here.',line?.n);
 const value=line.text.slice(key.length+1).trim();
 check(value,'Complete the '+key+': line.',line.n);
 return value;
}

export const stages={aim:'Aim',where:'Where to focus',win:'How to win',capability:'What to build',system:'How to manage it'};
export function cascade(lines){
 const rows=Object.entries(stages).map(([kind,label],i)=>{
  const line=lines[i],values=parts(field(line,kind));
  const [name,alternative]=values;
  if(!i)check(values.length===1,'Give one aim. The choices follow on separate lines.',line.n);
  else check(values.length===2&&name&&alternative&&name.toLowerCase()!==alternative.toLowerCase(),
   'Write the choice, then | and the alternative it rules out.',line.n);
  return {kind,label,name,n:line.n,...(i?{alternative}:{})};
 });
 check(lines.length===rows.length,'End the cascade with the system: line.',lines[rows.length]?.n);
 return {rows};
}

function columns(line,key,min=1){
 const values=parts(field(line,key));
 check(values.length>=min&&values.length<=6&&values.every(Boolean),'Give '+min+' to 6 columns separated by |.',line.n);
 return values;
}
function table(lines,size,read){
 const rows=lines.map(line=>{
  const [name,raw]=pair(line),cells=parts(raw);
  check(cells.length===size&&cells.every(Boolean),'Give one entry per column, in header order.',line.n);
  return {name,n:line.n,values:cells.map(value=>read(value,line.n))};
 });
 unique(rows);
 return rows;
}

export const levels=['absent','ad hoc','repeatable','reliable'];
export function capability([header,...lines]){
 const names=columns(header,'columns');
 unique(names.map(name=>({name})),header.n);
 check(lines.length<=16,'Use up to 16 capabilities.');
 let gaps=0,unknown=0;
 const rows=table(lines,names.length,(s,n)=>{
  check(/^[0-3?]\s*\/\s*[0-3]$/.test(s),'Use current/required levels from 0 to 3. Use ? for an unknown current level.',n);
  const current=s[0]==='?'?null:Number(s[0]),required=Number(s.at(-1));
  const gap=current===null?null:Math.max(0,required-current);
  if(gap===null)unknown++;
  else if(gap>0)gaps++;
  return {current,required,gap};
 });
 return {columns:names,rows,gaps,unknown};
}

function nonNegative(value,n){
 check(!value.startsWith('-'),'Use non-negative amounts.',n);
 return decimal(value,n);
}
export function allocation([header,...lines],axes,{unit}){
 check(unit,'Give all allocations and capacities the same unit: line.');
 check(lines.length<=16,'Use up to 16 work items.');
 const resources=columns(header,'capacity').map(text=>{
  const [name,raw]=pair({text,n:header.n});
  return {name,capacity:nonNegative(raw,header.n)};
 });
 unique(resources,header.n);
 const rows=table(lines,resources.length,nonNegative);
 // Sum in the column's smallest authored unit. Spare capacity in one
 // column never cancels an overrun in another, even with matching units.
 for(const [i,r] of resources.entries()){
  const scale=scaleFor([r.capacity,...rows.map(row=>row.values[i])]);
  const capacity=ticks(r.capacity,header.n,scale);
  let used=0;
  for(const row of rows){
   const value=ticks(row.values[i],row.n,scale);
   used+=value;
   check(used<1e15,'Keep each total within 15 digits at the precision of its column.',row.n);
   row.values[i]=value/scale;
  }
  Object.assign(r,{capacity:capacity/scale,used:used/scale,remaining:(capacity-used)/scale});
 }
 return {resources,rows};
}

export function matrix([scale,weights,...lines]){
 const range=/^(\d+)\s*\.\.\s*(\d+)$/.exec(field(scale,'scale'));
 const min=Number(range?.[1]),max=Number(range?.[2]);
 check(min<max&&max<=100,'Give increasing whole limits from 0 to 100, such as scale: 1 .. 5.',scale.n);
 // Integer hundredths of a percent keep exact ties and the 100% check.
 const criteria=columns(weights,'weights',2).map(text=>{
  const [name,raw]=pair({text,n:weights.n});
  const m=/^(\d{1,3})(?:\.(\d{1,2}))?%$/.exec(raw);
  const points=m&&Number(m[1]+(m[2]||'').padEnd(2,'0'));
  check(points>0&&points<=10000,'Give each criterion a positive percentage with up to two decimal places.',weights.n);
  return {name,points};
 });
 unique(criteria,weights.n);
 check(criteria.reduce((sum,c)=>sum+c.points,0)===10000,'Criterion weights must total exactly 100%.',weights.n);
 const first=lines.findIndex(line=>line.text.startsWith('veto:'));
 const count=first<0?lines.length:first;
 check(count>=2&&count<=12,'Enter 2 to 12 options before any vetoes.');
 const rows=table(lines.slice(0,count),criteria.length,(s,n)=>{
  check(/^\d+$/.test(s)&&Number(s)>=min&&Number(s)<=max,'Use whole ratings from '+min+' to '+max+'. Higher is better.',n);
  return Number(s);
 });
 for(const line of lines.slice(count)){
  const values=parts(field(line,'veto'));
  const [name,reason]=values;
  check(values.length===2&&reason,'Write veto: option name | reason after the ratings.',line.n);
  const row=rows.find(r=>r.name===name);
  check(row,'Name a listed option exactly after veto:.',line.n);
  check(!row.veto,'Give one veto reason per option.',line.n);
  row.veto=reason;
 }
 for(const row of rows)row.score=row.values.reduce((sum,v,i)=>sum+v*criteria[i].points,0)/10000;
 const eligible=rows.filter(row=>!row.veto);
 const best=Math.max(...eligible.map(row=>row.score));
 const leaders=eligible.filter(row=>row.score===best).map(row=>row.name);
 return {criteria:criteria.map(c=>({name:c.name,weight:c.points/100})),rows,min,max,eligible:eligible.length,leaders};
}

export const balance=r=>r.remaining===0?(r.capacity?'Full':'No capacity'):display(Math.abs(r.remaining))+(r.remaining<0?' over':' spare');
export const outcome=m=>!m.eligible?'No eligible options':(m.eligible===1?'Only eligible option':m.leaders.length===1?'Highest eligible score':'Tied for highest eligible score')+' · '+m.leaders.join(', ');
export const rubric=levels.map((name,i)=>i+' '+name).join(' · ');
export const gapLabel=m=>(m.unknown===m.columns.length*m.rows.length?'No assessments':m.gaps+(m.gaps===1?' gap':' gaps'))+' · '+m.unknown+' unknown';

export function strategyCaption(m){
 const {rows}=m;
 if(m.family==='cascade')return rows.map(r=>r.label+' · '+r.name+(r.alternative?'. Leave out '+r.alternative:''));
 if(m.family==='capability')return [gapLabel(m),rubric,...rows.map(r=>r.name+' · '+r.values.map((v,i)=>
  m.columns[i]+', current '+(v.current??'unknown')+', required '+v.required+(v.gap===null?', unassessed':v.gap?', gap '+v.gap:', met')
 ).join('. '))];
 if(m.family==='allocation')return m.resources.map((r,i)=>r.name+' · '+display(r.used)+' used of '+display(r.capacity)+', '+balance(r)+'. '+
  rows.map(row=>row.name+' '+display(row.values[i])).join(', '));
 return [outcome(m),'Scale '+m.min+' to '+m.max+', higher is better. Multiply each rating by its weight and add',
  ...rows.map(row=>row.name+(row.veto?', vetoed because '+row.veto:', eligible')+'. Score '+display(row.score)+'. '+
   m.criteria.map((c,i)=>c.name+' '+row.values[i]+' at '+display(c.weight)+'%').join(', '))];
}
