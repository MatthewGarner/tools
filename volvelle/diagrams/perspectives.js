import {check,parts,unique,pair} from './values.js';
import {day,date} from './forecast.js';

function fields(line,key,count){
 const {text,n}=line;
 check(text.startsWith(key+':'),'Start with '+key+': and '+count+' fields separated by |.',n);
 const values=parts(text.slice(key.length+1));
 check(values.length===count&&values.every(Boolean),'Give '+count+' fields separated by | after '+key+':.',n);
 return values;
}

// A common ancestor upstream of the exposure only counts here if it
// also reaches the outcome on a path which bypasses the exposure.
// This is a description of the proposed arrows, never an adjustment set.
export function causal(lines,graph){
 const [exposure]=fields(lines[0],'exposure',1);
 const [outcome]=fields(lines[1],'outcome',1);
 check(exposure!==outcome,'Name different variables for exposure and outcome.',lines[1].n);
 const nodes=new Map();
 for(const {text,n} of lines.slice(2)){
  const [from,to,...rest]=text.split(/\s*->\s*/);
  check(from&&to&&!rest.length&&!/[,|]|<-/.test(text),'Write one proposed cause -> effect per line. Leave out commas and |.',n);
  for(const name of [from,to])if(!nodes.has(name))nodes.set(name,{n,inputs:[]});
  const target=nodes.get(to);
  check(!target.inputs.includes(from),'Give each arrow once.',n);
  target.inputs.push(from);
 }
 check(nodes.has(exposure)&&nodes.has(outcome),'Include both named variables in the arrows.');
 unique([...nodes].map(([name,{n}])=>({name,n})));
 const {rows}=graph([...nodes].map(([name,{n,inputs}])=>({n,text:name+(inputs.length?' <- '+inputs.join(', '):'')})),false);
 const table=new Map(rows.map(r=>[r.name,r]));
 const walk=(start,edges,skip)=>{
  const result=new Set();
  function visit(name){
   if(name===skip||result.has(name))return;
   result.add(name);
   for(const key of edges)for(const to of table.get(name)[key])visit(to);
  }
  visit(start);return result;
 };
 check(walk(exposure,['inputs','uses']).size===rows.length,'Connect every variable in one graph.');
 const before=walk(exposure,['inputs']),after=walk(exposure,['uses']);
 const parallel=walk(outcome,['inputs'],exposure);
 for(const row of rows){
  const {name}=row;
  row.role=name===exposure?'Exposure':name===outcome?'Outcome':
   before.has(name)&&parallel.has(name)?'Shared cause':
   after.has(name)&&parallel.has(name)?'On the path':'';
 }
 return {exposure,outcome,rows,path:after.has(outcome)};
}

export function sequence(lines){
 const actors=parts(lines[0].text.replace(/^actors:\s*/,''));
 check(lines[0].text.startsWith('actors:')&&actors.length>=2&&actors.length<=6&&
  actors.every(a=>a&&!a.includes('->')&&!a.includes(':')),'List two to six actors on an actors: line separated by |.',lines[0].n);
 unique(actors.map(name=>({name})),lines[0].n);
 const seen=new Set();
 const rows=lines.slice(1).map(({text,n})=>{
  const split=text.indexOf(':'),[a,b,...rest]=text.slice(0,split).trim().split(/\s*->\s*/);
  const name=text.slice(split+1).trim(),from=actors.indexOf(a),to=actors.indexOf(b);
  check(split>0&&name&&!rest.length&&from>=0&&to>=0&&from!==to,
   'Use Sender -> Recipient: message with two different actors from the list.',n);
  seen.add(from);seen.add(to);
  return {from,to,name,n};
 });
 check(seen.size===actors.length,'Use every actor in at least one exchange.');
 return {actors,rows};
}

export function worlds(lines){
 const [x,y]=['x','y'].map((key,i)=>{
  const [name,a,b]=fields(lines[i],key,3);
  check(a.toLowerCase()!==b.toLowerCase(),'Give the two possible states different names.',lines[i].n);
  return {name,states:[a,b]};
 });
 check(x.name.toLowerCase()!==y.name.toLowerCase(),'Name two different uncertainties.',lines[1].n);
 const rows=lines.slice(2).map(line=>{
  const match=/^([AB])([12]):/.exec(line.text);
  check(match,'Label each scenario A1, B1, A2 or B2, followed by a colon.',line.n);
  const key=match[1]+match[2];
  const [name,signal,action]=fields(line,key,3);
  return {key,name,signal,action,n:line.n,x:Number(match[1]==='B'),y:Number(match[2])-1};
 });
 check(new Set(rows.map(r=>r.key)).size===4&&rows.length===4,'Give one scenario for each combination A1, B1, A2 and B2.');
 unique(rows);
 return {x,y,rows:rows.sort((a,b)=>a.y-b.y||a.x-b.x)};
}

const ordinal=d=>Date.parse(d+'T00:00:00Z')/86400000;
export function options(lines){
 const asOf=date(fields(lines[0],'as-of',1)[0],lines[0].n);
 const rows=lines.slice(1).map(line=>{
  const [name,value]=pair(line),[window,cost,signal,...rest]=parts(value);
  const [open,close,...other]=window.split(/\s*\.\.\s*/);
  check(open&&close&&!other.length&&cost&&signal&&!rest.length,
   'Use Option = first date .. last date | cost to keep open | condition for acting.',line.n);
  date(open,line.n);date(close,line.n);
  check(open<=close,'Put the opening date on or before the deadline.',line.n);
  const starts=ordinal(open)-ordinal(asOf),ends=ordinal(close)-ordinal(asOf);
  return {name,open,close,starts,ends,cost,signal,n:line.n};
 });
 unique(rows);
 return {asOf,rows};
}
export function windowState(r){
 const duration=n=>n+(n===1?' day':' days');
 return r.ends<0?'Closed':r.starts>0?'Opens in '+duration(r.starts):r.ends===0?'Last day':'Open · '+duration(r.ends)+' to deadline';
}
export function context(m,r){
 return m.x.name+' · '+m.x.states[r.x]+' / '+m.y.name+' · '+m.y.states[r.y];
}
export function causalLimit(m){
 const common=m.rows.filter(r=>r.role==='Shared cause');
 const path=m.path?'':'No arrow path connects the exposure to the outcome. ';
 const caution='Arrows show assumptions.';
 if(!common.length)return path+caution;
 const subject=common.length===1?'“'+common[0].name+'”':'A shared cause';
 return path+subject+' could affect both “'+m.exposure+'” and “'+m.outcome+'”. '+caution;
}
export function perspectivesCaption(m){
 switch(m.family){
  case 'causal':return [causalLimit(m),...m.rows.map(r=>[r.role,r.name,r.inputs.length?'proposed causes: '+r.inputs.join(', '):''].filter(Boolean).join(' · '))];
  case 'sequence':return m.rows.map((r,i)=>(i+1)+'. '+m.actors[r.from]+' to '+m.actors[r.to]+' · '+r.name);
  case 'worlds':return m.rows.map(r=>context(m,r)+'. '+r.name+'. Signal · '+r.signal+'. Response · '+r.action);
  case 'options':return ['As of '+day(m.asOf),...m.rows.map(r=>[r.name,day(r.open)+' to '+day(r.close),windowState(r),'Cost to hold: '+r.cost,'Act if: '+r.signal].join(' · '))];
 }
}
