// Independent preview grammar. Metric links refer to the first equation's
// output. They never give a citation (from=) a numerical meaning.
import {validateBrand} from './brand.js';
import {scanFences} from '../assets/figure-fence.js';
import {markdownBlock} from '../assets/markdown-block.js';

const fail=message=>{throw Error(message)};
const identifier=/^[A-Za-z][\w-]{0,63}$/;
const unit=/^[\p{L}£$€][\p{L}\d£$€_-]*$/u;
const label=/^[\p{L}\d][\p{L}\d _.'’()-]*$/u;
const number=/^(-?(?:\d+(?:\.\d+)?|\.\d+))(?:\s+([^\s]+))?(?:\s+(live|pinned) \[\[([^\[\]#|]*)#([\w-]+)\]\])?$/;
export const validReference=(note,id)=>identifier.test(id)&&note===note.trim()&&
 !note.split('/').some(p=>note&&(!p||p.startsWith('.')))&&!/[#|\[\]:\\\x00-\x1f]/.test(note);
const clean=n=>Number.isFinite(n)&&Math.abs(n)<=Number.MAX_SAFE_INTEGER?n:fail('The result is outside the supported number range.');
const merge=(a,b,sign=1)=>{
 const result=new Map(a);
 for(const [key,value] of b){
  const n=(result.get(key)||0)+sign*value;
  if(Math.abs(n)>8)fail('Simplify the units in this calculation.');
  if(n)result.set(key,n);else result.delete(key);
 }
 return result;
};
const product=(dimensions,sign)=>[...dimensions].sort().flatMap(([key,n])=>n*sign>0?Array(n*sign).fill(key):[]).join('*');
const print=d=>[product(d,1)||'1',product(d,-1)].filter(Boolean).join('/');
function units(raw='1'){
 let d=new Map();
 const parts=raw.split('/');
 if(parts.length>2)fail('Use a unit such as hours/person.');
 for(const [i,side] of parts.entries())for(const name of side.split('*')){
  if(name==='1')continue;
  if(!unit.test(name))fail('Use units such as hours, person or hours/person.');
  d=merge(d,[[name,1]],i?-1:1);
 }
 return d;
}

export function metric(source){
 const rows=new Map(),lines=source.replace(/\r\n?/g,'\n').split('\n');
 const settings={};
 for(const [i,line] of lines.entries()){
  const raw=line.trim();
  if(!raw||raw.startsWith('//'))continue;
  const header=/^(id|title|palette|paper|ink|accent):\s*(.+)$/.exec(raw);
  if(header){
   const [,key,value]=header;
   if(Object.hasOwn(settings,key))fail('Repeated '+key+' on line '+(i+1)+'.');
   if(key==='id'&&!identifier.test(value))fail('Give this figure a short ID starting with a letter.');
   if(key==='accent'&&!/^#[a-f\d]{6}$/i.test(value))fail('Use six hexadecimal digits for the accent colour.');
   if(['palette','paper','ink'].includes(key))validateBrand({[key]:value});
   settings[key]=value;continue;
  }
  const pair=raw.split(/\s*=\s*/),[name,rhs]=pair;
  const bad=message=>fail('Line '+(i+1)+' · '+message);
  if(pair.length!==2||!label.test(name)||name.includes(' - '))bad('Write a name, = and a value or calculation.');
  if(rows.has(name))bad('Give each value a different name.');
  if(rows.size>=100)bad('Use up to 100 rows per metric tree.');
  const value=number.exec(rhs);
  if(value){
   const [,amount,measure,mode,note,id]=value;
   if(!mode&&['live','pinned'].includes(measure))bad('Add a note and figure ID to the link.');
   if(mode&&!validReference(note,id))bad('Use a local note path and figure ID.');
   rows.set(name,{name,i,value:clean(Number(amount)),units:units(measure),mode,note,id});
  }else{
   const expr=rhs.split(/\s+([+*/-])\s+/);
   if(expr.length!==3||!label.test(expr[0])||!label.test(expr[2]))bad('Use one operation per row, for example Total = People * Shift.');
   rows.set(name,{name,i,op:expr[1],args:[expr[0],expr[2]]});
  }
 }
 const root=rows.keys().next().value;
 if(!root)fail('Add a measurement or equation.');
 // Check all rows before exposing the root to a different figure. A stray
 // row in a source later in the note must invalidate earlier consumers too.
 const used=new Set();
 function visit(k){
  if(used.has(k))return;
  const row=rows.get(k);
  if(!row)fail('Missing input “'+k+'”.');
  used.add(k);row.args?.forEach(visit);
 }
 visit(root);
 if(used.size!==rows.size)fail('Connect every row to the first measurement.');
 return {...settings,root,rows,lines};
}
export function metricsIn(markdown){
 const read=info=>info.trim()==='volvelle-metrics'?{tool:'metrics'}:null;
 return scanFences(markdown,read).blocks.map(({figure})=>figure.source);
}

// A range trial changes only the value of verified local inputs. Unit checks
// stay valid, but an intermediate value can still fail for a new scenario.
function combine(row,a,b){
 if(row.op==='/'&&b===0)fail('Cannot divide by zero in “'+row.name+'”.');
 return clean(row.op==='+'?a+b:row.op==='-'?a-b:row.op==='*'?a*b:a/b);
}

export function trialMetricValues(changes){
 const cache=new Map(changes);
 function read(entry,name=entry.model.root){
  const row=entry.model.rows.get(name);
  if(cache.has(row))return cache.get(row);
  const value=row.op?combine(row,read(entry,row.args[0]),read(entry,row.args[1])):
   row.mode==='live'?read(row.target):row.value;
  cache.set(row,value);
  return value;
 }
 return read;
}

// Even a malformed block may claim an ID. Navigation and calculation
// must agree on whether there's exactly one matching source.
export const claimedID=entry=>entry.model?.id??entry.source.match(/^\s*id:\s*([\w-]+)\s*$/m)?.[1];

// A host supplies only the documents it chose to open. Missing, conflicting
// or cyclic inputs leave the authored fallback visible and unverified.
export function calculate(documents,verified=new Map()){
 const groups=new Map(),entries=[];
 const key=(path,id)=>JSON.stringify([path,id]);
 for(const [path,sources] of documents)for(const source of sources){
  const entry={path,source,usedBy:[]};
  entries.push(entry);
  try{entry.model=metric(source)}catch(error){entry.error=error.message}
  const id=claimedID(entry);
  if(id){
   const k=key(path,id);
   if(!groups.has(k))groups.set(k,[]);
   groups.get(k).push(entry);
  }
 }
 for(const group of groups.values())if(group.length>1)for(const e of group)e.error='Duplicate figure ID. Give each metric in a note a distinct ID.';
 for(const e of entries){
  if(e.error)continue;
  for(const r of e.model.rows.values())if(r.mode){
   const group=groups.get(key(r.note||e.path,r.id));
   if(group?.length===1){
    r.target=group[0];
    r.target.usedBy.push({path:e.path,id:e.model.id||e.model.root,name:r.name,mode:r.mode});
   }
  }
 }
 function evaluate(e,name,stack){
  if(e.error)fail(e.error);
  const row=e.model.rows.get(name);
  if(!row)fail('Missing input “'+name+'”.');
  if(row.result)return row.result;
  if(stack.has(row)||stack.size>120)fail('Circular or overly deep dependency.');
  const next=new Set(stack).add(row);
  let {value,units:dim}=row,issue='';
  if(row.op){
   const [a,b]=row.args.map(k=>evaluate(e,k,next));
   if(row.op==='+'||row.op==='-'){
    if(a.unit!==b.unit)fail('“'+name+'” needs matching units for addition or subtraction.');
    dim=a.units;
   }else{
    dim=merge(a.units,b.units,row.op==='*'?1:-1);
   }
   value=combine(row,a.value,b.value);
   issue=a.issue||b.issue;
  }else if(row.mode==='live'){
   const sourceKey=key(row.note||e.path,row.id);
   try{
    if(!row.target)fail('Missing or ambiguous source.');
    const out=evaluate(row.target,row.target.model?.root,next);
    if(out.issue)fail(out.issue);
    if(out.unit!==print(dim))fail('Unit mismatch. Expected '+print(dim)+', received '+out.unit+'.');
    value=out.value;
   }catch(err){
    issue=err.message;
    const previous=verified.get(sourceKey);
    if(previous?.unit===print(dim)){
     value=previous.value;
     row.retained=true;
    }
   }
  }
  return row.result={value:clean(value),units:dim,unit:print(dim),issue};
 }
 for(const e of entries)if(!e.error){
  try{
   e.result=evaluate(e,e.model.root,new Set());
  }catch(error){e.error=error.message;delete e.result}
 }
 // Only expose verified changes to a pinned input. A pin is a historical
 // fact about the author's choice and never participates in live recursion.
 for(const e of entries)if(e.result)for(const r of e.model.rows.values())if(r.mode==='pinned'){
  const latest=r.target?.result;
  if(!latest||latest.issue||latest.unit!==r.result.unit)r.unverified=true;
  else r.latest=latest.value;
 }
 // One session snapshot. Never persist vault paths or derive a new verified
 // value from an unverified fallback.
 const keep=new Set();
 for(const e of entries)if(e.result)for(const r of e.model.rows.values())if(r.mode==='live'){
  const k=key(r.note||e.path,r.id);
  keep.add(k);
  if(!r.result.issue)verified.set(k,{unit:r.result.unit,value:r.result.value});
 }
 for(const k of verified.keys())if(!keep.has(k))verified.delete(k);
 return entries;
}

// Expand scientific notation without changing the round-trip number.
export function decimal(value){
 const amount=value.toLocaleString('en-US',{useGrouping:false,maximumSignificantDigits:17});
 if(Number(amount)!==value)fail('Use a shorter decimal before copying this value.');
 return amount;
}

export function standalone(entry){
 if(!entry.result||entry.result.issue)fail('Resolve unverified inputs before making an independent copy.');
 const {rows,lines}=entry.model;
 const body=lines.slice();
 for(const r of rows.values())if(r.mode){
  const {value,unit}=r.result;
  body[r.i]=r.name+' = '+decimal(value)+(unit==='1'?'':' '+unit);
 }
 return markdownBlock('volvelle-metrics',body.filter(l=>!/^id:/.test(l.trim())).join('\n').trimEnd());
}

// Units in the DSL are identifiers. Present money per person in reading
// order without changing the unit a downstream link must match.
export function moneyPerPerson(n,unit,format){
 if(/^[£€$]\/(?:person|people)$/.test(unit))return (n<0?'−':'')+unit[0]+format(Math.abs(n))+' per person';
}
