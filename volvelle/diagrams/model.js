import {causal,sequence,worlds,options,perspectivesCaption} from './perspectives.js';
import {cascade,capability,allocation,matrix,strategyCaption} from './strategy.js';
import {histogram,histogramCaption} from './histogram.js';
import {waterfall} from './waterfall.js';
import {stock,behaviour,intervention,hypotheses,critical,systemsCaption} from './systems.js';
import {distribution,fan,regret,calibration,uncertaintyCaption} from './uncertainty.js';
import {fences,names} from './fences.js';
import {scanFences} from '../../assets/figure-fence.js';
import {validateBrand} from '../brand.js';
import {typography} from '../typography.js';
import {markdownBlock} from '../../assets/markdown-block.js';
import {parseNum} from '../../fermi/engine.js';
import {forecast,forecastCaption} from './forecast.js';
import {boundary,boundaryCaption,replaceChance} from './boundary.js';

function requireThat(ok,message,n){
 if(!ok)throw Error((n?'Line '+n+' · ':'')+message);
}
function number(text,n,plain=false){
 // Keep Fermi's own commas, suffixes and percent grammar for its leaves.
 const value=plain?(/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(text)?Number(text):NaN):parseNum(text);
 requireThat(Number.isFinite(value)&&Math.abs(value)<=1e15,
  plain?'Use a number between −10¹⁵ and 10¹⁵.':'Use a number such as 150, 3.5k or 20%.',n);
 return value;
}
// A letter or % on the second number alone covers both: 800 .. 900k, 30 .. 50%.
// A larger first number keeps its own size: 500 .. 2k is 500 to 2,000.
function shared(low,high){
 const tail=/\d\s*([kKmMbBtT%])$/.exec(high)?.[1];
 return tail&&/\d\.?$/.test(low)&&parseNum(low)<=parseNum(high.slice(0,-1))?low+tail:low;
}
function labelled(text,n){
 const pair=text.split('=').map(t=>t.trim());
 requireThat(pair.length===2&&pair[0]&&pair[1],'Write a name, = and a value.',n);
 return pair;
}
function distinct(rows){
 const table=new Map();
 for(const row of rows){
  requireThat(row.name&&!table.has(row.name),'Give each item a distinct name.',row.n);
  table.set(row.name,row);
 }
 return table;
}

function loop(lines){
 const rows=lines.map(({text,n})=>{
  const [name,arrow,to,...rest]=text.split(/\s+([+-]>>?)\s+/);
  requireThat(name&&to&&!rest.length,'Write a signed link such as More buses -> Waiting time.',n);
  return {name,to,negative:arrow[0]==='-',delay:arrow.length===3,n};
 });
 const byName=distinct(rows),seen=new Set(),edges=[];
 let next=rows[0];
 while(!seen.has(next)){
  edges.push(next);seen.add(next);
  requireThat(byName.has(next.to),'Add a link from “'+next.to+'” to close the loop.',next.n);
  next=byName.get(next.to);
 }
 requireThat(next===rows[0]&&edges.length===rows.length,'Connect all links in one closed loop.');
 return {rows:edges,balancing:edges.filter(edge=>edge.negative).length%2===1};
}

function fermi(lines){
 const rows=lines.map(({text,n})=>{
  const [name,rhs]=labelled(text,n);
  requireThat(!/\s[+*/-]\s/.test(name),'Leave arithmetic symbols out of factor names.',n);
  const [a,op,b,...rest]=rhs.split(/\s+([+*/-])\s+/);
  if(op){
   requireThat(!rest.length,'Use one operation per line with two named factors.',n);
   return {name,n,op,a,b};
  }
  const range=rhs.split('..').map(s=>s.trim());
  requireThat(range.length<=2&&!/[£€$]/.test(rhs),'Write a number or low .. high. Put the unit on its own unit: line.',n);
  const lo=number(range.length===1?range[0]:shared(...range),n),hi=range.length===1?lo:number(range[1],n);
  requireThat(lo<=hi,'Start a range with the lower number.',n);
  return {name,n,lo,hi,raw:rhs};
 });
 const byName=distinct(rows),visited=new Set(),ordered=[];
 // A repeated interval would make the two operands dependent. Reject sharing
 // so endpoint propagation describes the attainable extremes of this tree.
 function visit(name,depth=0,n){
  const r=byName.get(name);
  requireThat(r,'Define “'+name+'” on its own line.',n);
  requireThat(!visited.has(name),'“'+name+'” is used again. Give each input exactly one parent.',n);
  visited.add(name);ordered.push(r);r.depth=depth;
  if(r.op){
   const a=visit(r.a,depth+1,r.n),b=visit(r.b,depth+1,r.n);
   const operations={'+':(x,y)=>x+y,'-':(x,y)=>x-y,'*':(x,y)=>x*y,'/':(x,y)=>x/y};
   requireThat(r.op!=='/'||b.lo>0||b.hi<0,'A divisor must exclude zero.',r.n);
   const ends=[a.lo,a.hi].flatMap(x=>[b.lo,b.hi].map(y=>operations[r.op](x,y)));
   requireThat(ends.every(Number.isFinite),'The result is too large to display.',r.n);
   r.lo=Math.min(...ends);r.hi=Math.max(...ends);
  }
  return r;
 }
 const result=visit(rows[0].name);
 requireThat(result.op&&visited.size===rows.length,'Put the total first and connect every factor to it.');
 return {rows:ordered};
}

function graph(lines,influence){
 const rows=lines.map(({text,n})=>{
  const [head,list,...rest]=text.split(/\s*<-\s*/);
  const node=influence?/^(decision|chance|value)\s+(.+)$/.exec(head):[null,'step',head];
  requireThat(node&&node[2]&&!node[2].includes(',')&&!rest.length,
   influence?'Begin with chance, decision or value and a single name.':'Name one step before <-.',n);
  const inputs=list===undefined?[]:list.split(',').map(x=>x.trim());
  requireThat(inputs.every(Boolean)&&new Set(inputs).size===inputs.length,'List each prerequisite once.',n);
  return {name:node[2],kind:node[1],inputs,n,uses:[]};
 });
 const byName=distinct(rows);
 for(const r of rows)for(const label of r.inputs){
  const parent=byName.get(label);
  requireThat(parent,'Define “'+label+'” on its own line.',r.n);
  requireThat(parent.kind!=='value','An outcome must be the end of a path.',r.n);
  parent.uses.push(r.name);
 }
 const heights=new Map(),pending=new Set();
 function visit(node){
  if(heights.has(node))return heights.get(node);
  requireThat(!pending.has(node),'A circular dependency reaches “'+node.name+'”.',node.n);
  pending.add(node);
  const depth=1+Math.max(0,...node.inputs.map(name=>visit(byName.get(name))));
  pending.delete(node);heights.set(node,depth);
  return depth;
 }
 for(const r of rows){
  r.depth=visit(r);
  if(influence)requireThat(r.kind==='value'?r.inputs.length:r.uses.length,
   'Connect every item to an outcome.',r.n);
 }
 if(influence)requireThat(rows.some(r=>r.kind==='decision'),'Include at least one decision.');
 rows.sort((a,b)=>a.depth-b.depth);
 // Count a downstream step just once, even when two paths meet there.
 const reach=new Map();
 for(const node of [...rows].reverse()){
  const set=new Set(node.uses);
  for(const label of node.uses)for(const child of reach.get(label))set.add(child);
  reach.set(node.name,set);node.reach=set.size;
 }
 return {rows};
}

function frontier(lines,axes){
 requireThat(axes.length===2,'Add horizontal and vertical axes with min: or max:.');
 const rows=lines.map(({text,n})=>{
  const [name,value]=labelled(text,n);
  const values=value.split(',').map(v=>v.trim());
  requireThat(values.length===2,'Separate two coordinates with one comma.',n);
  const [x,y]=values.map(v=>number(v,n,true));
  return {name,x,y,n};
 });
 distinct(rows);
 for(const item of rows)item.dominated=rows.some(other=>
  axes.every(({key,min})=>min?other[key]<=item[key]:other[key]>=item[key])&&
  (other.x!==item.x||other.y!==item.y));
 return {rows,axes};
}
function scenarios(lines){
 const rows=lines.map(({text,n})=>{
  const [name,rhs]=labelled(text,n);
  return {name,n,value:number(rhs,n,true)};
 });
 distinct(rows);
 for(const r of rows)r.delta=r.value-rows[0].value;
 return {rows};
}
function sensitivity(lines,settings){
 requireThat(settings.unit,'Add unit: with the common unit of the outcomes.');
 requireThat(settings.base!==undefined,'Add base: with the unchanged outcome.');
 let places=0;
 function decimal(raw,n){
  requireThat(/^-?(?:\d+(?:\.\d{1,9})?|\.\d{1,9})$/.test(raw),
   'Use a plain outcome number with up to nine decimal places. Put its unit on the unit: line.',n);
  places=Math.max(places,raw.split('.')[1]?.length||0);
  return {raw,n};
 }
 const baseline=decimal(settings.base.raw,settings.base.n);
 const rows=lines.map(({text,n})=>{
  const [name,rhs]=labelled(text,n);
  const parts=rhs.split('|');
  requireThat(parts.length===2,'Separate two cases with |.',n);
  const cases=parts.map(part=>{
   const [label,value,...extra]=part.split(':').map(s=>s.trim());
   requireThat(label&&value&&!extra.length,'Give each case a label and outcome, such as 420 rides: -80.',n);
   return {label,amount:decimal(value,n)};
  });
  requireThat(cases[0].label!==cases[1].label,'Give the two cases different labels.',n);
  return {name,n,cases};
 });
 distinct(rows);
 // Subtract in shared decimal units. Otherwise equal spans such as
 // 0.3−0.2 and 0.2−0.1 can rank differently in binary floating point.
 const scale=10**places;
 function ticks({raw,n}){
  const [whole,fraction='']=raw.split('.');
  const t=Number(whole+fraction.padEnd(places,'0'));
  requireThat(Math.abs(t)<1e15,'Use smaller units of precision or rescale all outcomes together.',n);
  return t||0;
 }
 for(const r of rows){
  const values=r.cases.map(item=>ticks(item.amount));
  r.span=Math.abs(values[0]-values[1])/scale;
  r.cases=r.cases.map(({label},i)=>({label,value:values[i]/scale}));
 }
 return {base:ticks(baseline)/scale,rows:rows.sort((a,b)=>b.span-a.span)};
}
function evidence(lines){
 return {rows:lines.map(({text,n})=>{
  const match=/^([+?-])\s+(.+)$/.exec(text);
  requireThat(match,'Begin with + for support, - for a challenge or ? for an open question.',n);
  const [name,source,...rest]=match[2].split('|').map(t=>t.trim());
  requireThat(name&&source!==''&&!rest.length,'Use a finding followed by an optional | source.',n);
  return {name,source,kind:match[1],n};
 })};
}
const project={loop,fermi,influence:lines=>graph(lines,true),network:lines=>graph(lines,false),frontier,boundary,scenarios,waterfall,evidence,forecast,
 distribution,histogram,fan,regret,calibration,
 cascade,capability,allocation,matrix,causal:lines=>causal(lines,graph),sequence,worlds,options,
 stock,behaviour,intervention,hypotheses,critical:(lines,axes,settings)=>critical(lines,settings,graph),
 sensitivity:(lines,axes,settings)=>sensitivity(lines,settings)};
export function parse(info,source){
 requireThat(fences.includes(info),'Choose a supported Volvelle diagram.');
 requireThat(typeof source==='string'&&source.length<=12000,'Use up to 12,000 characters.');
 const family=info.slice('volvelle-'.length),axes=[],lines=[],brand={},settings={};
 const type=typography(source);
 requireThat(!type.warnings.length,type.warnings[0]);
 for(const [i,raw] of source.split(/\r\n?|\n/).entries()){
  const text=raw.trim(),n=i+1;
  if(!text||text.startsWith('//'))continue;
  const limit=family==='histogram'&&text.startsWith('counts:')?512:240;
  requireThat(text.length<=limit&&!/[\x00-\x08\x0B-\x1F]/.test(text),'Use up to '+limit+' printable characters per line.',n);
  const field=/^(title|unit|palette|paper|ink|accent|min|max|base|note):\s*(.*)$/.exec(text);
  if(!field){lines.push({text,n});continue}
  const [,key,value]=field;
  requireThat(value,'Add a value for '+key+'.',n);
  if(key==='min'||key==='max'){
   requireThat((family==='frontier'&&axes.length<2)||(['boundary','regret'].includes(family)&&!axes.length),
    'Use one goal for a regret matrix or decision boundary, or two axes for a frontier.',n);
   axes.push({name:value,min:key==='min',key:axes.length?'y':'x'});continue;
  }
  if(key==='base'){
   requireThat(family==='sensitivity','Use base: with a sensitivity chart.',n);
   requireThat(!settings.base,'Keep one base line.',n);
   settings.base={raw:value,n};continue;
  }
  requireThat(key!=='unit'||['fermi','scenarios','sensitivity','waterfall','fan','distribution','histogram','allocation','stock','behaviour','critical'].includes(family),'This diagram does not take a unit: line.',n);
  const target=['title','unit','note'].includes(key)?settings:brand;
  requireThat(!Object.hasOwn(target,key),'Keep one '+key+' line.',n);
  target[key]=value;
 }
 const min=['evidence','influence','fermi','sensitivity','distribution','calibration'].includes(family)?1:2;
 if(family!=='forecast'&&family!=='histogram')requireThat(lines.length>=min&&lines.length<=32,'Use '+min+' to 32 entries.');
 if(family==='evidence')requireThat(settings.title,'Give the claim a title: line.');
 return {family,type,brand:validateBrand(brand),...settings,...project[family](lines,axes,settings)};
}
export function markdown(info,source){
 parse(info,source);
 return markdownBlock(info,source);
}
export function setChance(source,token){
 parse('volvelle-boundary',source);
 const next=replaceChance(source,token);
 parse('volvelle-boundary',next);
 return next;
}

// Both the note editor and the web composer append to the original text.
// Advancing the review date is the only edit to an existing line.
function append(source,line,date){
 const info='volvelle-forecast',m=parse(info,source);
 requireThat(!/[\r\n]/.test(line),'Use a single line for this entry.');
 requireThat(typeof date==='string'&&/^\d{4}-\d\d-\d\d$/.test(date),'Use YYYY-MM-DD for the entry date.');
 const newline=source.match(/\r\n?|\n/)?.[0]||'\n';
 const updated=date>m.asOf?source.replace(/^([^\S\r\n]*as-of:[^\S\r\n]*)\S+/m,(_,prefix)=>prefix+date):source;
 const draft=updated+(/[\r\n]$/.test(updated)?'':newline)+line;
 parse(info,draft);
 return draft;
}
export function appendForecast(source,{made,percent,target}){
 requireThat(typeof percent==='number'&&Number.isFinite(percent),'Give the probability of yes as a percentage.');
 return append(source,'forecast '+made+' '+percent+'% for '+target,made);
}
export function appendResult(source,{target,status,recorded,evidence}){
 requireThat(['yes','no','void'].includes(status),'Choose yes, no or void.');
 requireThat(typeof evidence==='string'&&evidence.trim(),'Give evidence or a reason for voiding this forecast.');
 return append(source,'result '+target+' '+status+' on '+recorded+' | '+evidence.trim(),recorded);
}

// Whole-block pastes must never absorb nearby prose or another diagram.
export function readSource(info,input){
 if(!/^ {0,3}(?:`{3,}|~{3,})[ \t]*volvelle\b/m.test(input))return input;
 const {blocks}=scanFences(input,head=>fences.includes(head.trim())?{tool:head.trim()}:null);
 const [item]=blocks;
 requireThat(blocks.length===1&&!input.slice(0,item.index).trim()&&!input.slice(item.after).trim(),
  'Paste just one diagram, with its opening and closing lines.');
 requireThat(item.figure.tool===info,'Open the matching diagram before pasting this source.');
 return item.figure.source;
}
export function caption(model){
 const {family,rows,title,unit}=model,opening=[names[family],title,unit].filter(Boolean);
 if(['causal','sequence','worlds','options'].includes(family))
  return [...opening,...perspectivesCaption(model)].join('. ').replace(/([.?!])\. /g,'$1 ');
 if(['cascade','capability','allocation','matrix'].includes(family))
  return [...opening,...strategyCaption(model)].join('. ').replace(/([.?!])\. /g,'$1 ');
 if(['stock','behaviour','intervention','hypotheses','critical'].includes(family))
  return [...opening,...systemsCaption(model)].join('. ').replace(/([.?!])\. /g,'$1 ');
 if(family==='histogram')return [...opening,...histogramCaption(model)].join('. ').replace(/([.?!])\. /g,'$1 ');
 if(['distribution','fan','regret','calibration'].includes(family))
  return [...opening,...uncertaintyCaption(model)].join('. ').replace(/([.?!])\. /g,'$1 ');
 if(family==='forecast')return [...opening,forecastCaption(model)].join('. ').replace(/([.?!])\. /g,'$1 ');
 if(family==='boundary')return [names[family],title,boundaryCaption(model)].filter(Boolean).join('. ').replace(/([.?!])\. /g,'$1 ');
 if(family==='loop')opening.push(model.balancing?'Balancing':'Reinforcing');
 if(family==='frontier')opening.push(...model.axes.map(a=>(a.min?'Minimise ':'Maximise ')+a.name));
 if(family==='sensitivity')opening.push('Base '+model.base+'. Vary one assumption at a time. Widest outcome span first');
 const sorted=rows.map(r=>{
  switch(family){
   case 'fermi':return r.name+' = '+(r.op?r.a+' '+r.op+' '+r.b+', '+interval(r):r.raw);
   case 'loop':return r.name+' to '+r.to+(r.negative?', opposite direction':', same direction')+(r.delay?' after a delay':'');
   case 'evidence':return ({'+':'Supports','-':'Challenges','?':'Open question'})[r.kind]+' · '+r.name+(r.source?' · '+r.source:'');
   case 'network':
   case 'influence':return (r.kind==='step'?'Stage '+r.depth:r.kind)+' · '+r.name+(r.inputs.length?' depends on '+r.inputs.join(', '):'');
   case 'frontier':return r.name+' · '+r.x+', '+r.y+(r.dominated?' dominated':' on frontier');
   case 'waterfall':return r.name+' · '+r.amount+(r.step?', balance '+r.balance:'');
   case 'scenarios':return r.name+' · '+r.value+(r===rows[0]?' baseline':'');
   case 'sensitivity':return r.name+' · '+r.cases.map(item=>item.label+' gives '+item.value).join(', ')+', span '+r.span;
  }
 });
 return [...opening,...sorted].join('. ').replace(/([.?!])\. /g,'$1 ');
}

const decimal=new Intl.NumberFormat('en-GB',{maximumSignificantDigits:7});
export const format=n=>n===0?'0':Math.abs(n)<.0001||Math.abs(n)>=1e10?Number(n.toPrecision(7)).toExponential():decimal.format(n);
export const interval=r=>r.lo===r.hi?format(r.lo):format(r.lo)+' – '+format(r.hi);
