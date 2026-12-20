// Pure, scoped to the supplied documents. A consumer may be visible
// through several linked inputs. Report it once, stop propagation at pins
// and never infer consumers by looking for similar labels in other notes.
import {scanFences} from '../assets/figure-fence.js';
import {calculationInfo} from './metric-info.js';
import {resolveCalculations} from './metric-decision.js';
import {decimal} from './metrics.js';

const key=(note,id)=>JSON.stringify([note,id]);
export function writableInputs(entry){
 if(!entry?.model?.id||entry.error||entry.result?.issue)return [];
 return [...entry.model.rows.values()].filter(row=>!row.mode&&!row.op);
}

function effects(entries,start){
 const consumers=new Map(),seen=new Map([[start,'source']]),queue=[start];
 entries.forEach((entry,i)=>{
  const refs=entry.refs??entry.model?.rows.values()??[];
  for(const r of refs)if(r.mode){
   const target=key(r.note||entry.path,r.id);
   if(!consumers.has(target))consumers.set(target,[]);
   consumers.get(target).push([i,r.mode]);
  }
 });
 for(const index of queue){
  const e=entries[index];
  if(!e.model?.id)continue;
  for(const [i,mode] of consumers.get(key(e.path,e.model.id))||[]){
   // A second live route supersedes an earlier pinned route.
   if(seen.has(i)&&(seen.get(i)!=='pinned'||mode==='pinned'))continue;
   seen.set(i,mode);
   if(mode==='live')queue.push(i);
  }
 }
 return seen;
}

function summary(entry){
 const issue=entry.error||entry.result?.issue||(entry.unverified?entry.refs.find(r=>r.mode==='live'&&r.issue)?.issue||'Unverified decision.':'');
 if(issue)return {issue};
 if(entry.tool==='metrics')return {value:entry.result.value,unit:entry.result.unit};
 return {choice:entry.now.choice,value:entry.now.value,unit:entry.currency,
  options:entry.now.options.map(({label,value})=>({label,value})),
  ...(entry.plan&&{plan:entry.plan}),...(entry.experiment&&{testGain:entry.experiment.net})};
}

// Require an exact source and an ID even for a one-line replacement. Never
// modify equations, link modes, unit spellings, earlier records or comments.
export function previewInput(documents,{note='',id,row,value,expectedSource}){
 if(typeof id!=='string'||!id||typeof note!=='string'||typeof expectedSource!=='string')
  throw Error('Supply the note, metric ID and expected source.');
 if(typeof value!=='number'||!Number.isFinite(value)||Math.abs(value)>Number.MAX_SAFE_INTEGER)
  throw Error('Enter a finite number in the original unit.');
 const before=resolveCalculations(documents);
 const index=before.findIndex(e=>e.tool==='metrics'&&e.path===note&&e.model?.id===id);
 const entry=before[index];
 if(!entry||entry.error)throw Error('Choose a unique valid metric in this note.');
 if(entry.source!==expectedSource.replace(/\r\n?/g,'\n'))throw Error('The metric changed. Review the latest source.');
 const input=writableInputs(entry).find(r=>r.name===row);
 if(!input)throw Error('Choose a local number in a verified metric. Edit linked inputs at their source.');
 if(input.value===value)throw Error('The value is unchanged.');
 const {docs,block,source,line,next}=withInput(documents,entry,input,value);
 const after=resolveCalculations(docs);
 const impact=reviewEffects(before,after,index);
 return {note,id,row,block,source,line:input.i+1,before:line,after:next,impact};
}

// A mode change also affects consumers of the edited calculation.
// The caller has changed one token and kept every figure in position.
export function affectedResults(before,after,index){
 return Array.from(effects(before,index),([i,mode])=>{
  const old=before[i],title=old.title||old.model?.title||old.model?.root;
  return {note:old.path,tool:old.tool,id:old.model?.id,title,mode,before:summary(old),after:summary(after[i])};
 });
}

export function reviewEffects(before,after,index){
 const impact=affectedResults(before,after,index);
 const problem=impact.find(item=>item.after.issue||item.before.issue);
 if(problem)throw Error('Check “'+problem.title+'” before applying. '+(problem.after.issue||problem.before.issue));
 return impact;
}

// A command line, web editor or agent receives a new string. The host owns
// the final comparison and any write. Preserve the original fence, indent,
// line endings and every byte outside the one numeric token.
export function trialMarkdown(notes,change){
 if(!notes||typeof notes!=='object'||Array.isArray(notes))throw Error('Supply note names and Markdown as an object.');
 const documents=new Map();
 let target;
 for(const [path,markdown] of Object.entries(notes)){
  const scan=scanFences(markdown,calculationInfo);
  documents.set(path,scan.blocks.map(b=>b.figure));
  if(path===(change.note??''))target=scan;
 }
 const result=previewInput(documents,change);
 const block=target.blocks[result.block],number=block.start+result.line;
 const line=target.lines[number],offset=line.index+block.body[result.line-1].prefix.length;
 const text=notes[result.note];
 if(text.slice(offset,offset+result.before.length)!==result.before)
  throw Error('The line no longer matches the source.');
 return {...result,noteLine:number+1,markdown:text.slice(0,offset)+result.after+text.slice(offset+result.before.length)};
}

// Replace a validated local measurement in a trial copy for review.
function withInput(documents,entry,input,value){
 const note=entry.path;
 const lines=entry.model.lines.slice(),line=lines[input.i];
 const next=line.replace(/(=\s*)-?(?:\d+(?:\.\d+)?|\.\d+)/,(_,prefix)=>prefix+decimal(value));
 lines[input.i]=next;
 const source=lines.join('\n');
 const docs=new Map(documents),figures=documents.get(note).slice();
 const block=figures.findIndex(f=>f.tool==='metrics'&&f.source===entry.source);
 if(block===-1)throw Error('The source moved. Reopen this calculation.');
 figures[block]={...figures[block],source};
 docs.set(note,figures);
 return {docs,block,source,line,next};
}
