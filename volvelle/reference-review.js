// Resolve only the Markdown that the caller supplied. A link identifies a
// metric output. Names on a diagram and citations in prose have no effect.
import {scanFences} from '../assets/figure-fence.js';
import {calculationInfo} from './metric-info.js';
import {repairReference,resolveCalculations} from './metric-decision.js';
import {connections} from './local-notes.js';
import {affectedResults} from './input-review.js';

const inputs=entry=>entry.refs??[...(entry.model?.rows.values()??[])].filter(row=>row.mode);
const problem=entry=>entry.error||entry.result?.issue||(entry.unverified?'Check the live inputs.':'');
const inputIssue=r=>r.issue||r.result?.issue||(r.unverified?'Latest value unavailable.':'');

function analyse(notes){
 if(!notes||typeof notes!=='object'||Array.isArray(notes))throw Error('Supply the Markdown of each note by name.');
 const scans=new Map(),documents=new Map();
 for(const [name,text] of Object.entries(notes)){
  const scan=scanFences(text,calculationInfo);
  scans.set(name,scan);
  documents.set(name,scan.blocks.map(b=>b.figure));
 }
 return {scans,entries:resolveCalculations(documents)};
}

// Array indices identify individual calculations within this result, even
// when several figures have the same title. Never persist them as links.
export function describeLinks(notes){
 const {entries,scans}=analyse(notes);
 const {source}=connections(entries);
 const index=new Map(entries.map((e,i)=>[e,i])),counts=new Map();
 const figures=entries.map(e=>{
  const note=e.path,block=counts.get(note)??0;
  counts.set(note,block+1);
  const model=e.model,issue=problem(e),line=scans.get(note).blocks[block].start+1;
  const title=e.title||model?.title||model?.root||(e.tool==='metrics'?'Metric tree':'Decision');
  return {note,block,line,tool:e.tool,id:model?.id,title,issue,
   unit:e.currency??e.result?.unit,
   ...(!issue&&{value:e.now?.value??e.result.value,choice:e.now?.choice}),
   inputs:[],users:[]};
 });
 entries.forEach((entry,i)=>{
  const row=figures[i];
  for(const [input,ref] of inputs(entry).entries()){
   const upstream=source(entry,ref),target=index.get(upstream);
   const issue=inputIssue(ref)||problem(upstream??{})||(!upstream?'Missing or ambiguous source.':'');
   row.inputs.push({name:ref.name,mode:ref.mode,probability:!!ref.prob,line:row.line+ref.i+1,
    note:ref.note||entry.path,id:ref.id,unit:ref.unit??ref.result?.unit,
    saved:ref.saved??ref.value,current:ref.current??ref.result?.value,
    latest:issue?undefined:upstream?.result?.value,issue,target});
   if(upstream)figures[target].users.push({figure:i,input});
  }
 });
 return figures;
}

// Propose exactly one reference replacement. Identify it by block and input
// position inside a guarded body, since probability and payoff can share a line.
// A host must still compare the whole note set at confirmation time.
export function previewReference(notes,{note='',block,input,expectedSource,replacement}={}){
 if(typeof note!=='string'||!Number.isInteger(block)||block<0||!Number.isInteger(input)||input<0||
    typeof expectedSource!=='string'||typeof replacement!=='string')
  throw Error('Supply a note, block, input, expected source and replacement.');
 const {entries,scans}=analyse(notes);
 const scan=scans.get(note),section=scan?.blocks[block];
 const entry=entries.filter(e=>e.path===note)[block];
 if(!entry||entry.source!==expectedSource.replace(/\r\n?/g,'\n'))
  throw Error('The calculation moved or changed. Review the latest source.');
 const ref=inputs(entry)[input];
 if(!ref)throw Error('Choose a linked input in this calculation.');
 const line=section.start+ref.i+1,before=section.body[ref.i].code;
 const after=repairReference(entry,ref,replacement).split('\n')[ref.i];
 const raw=notes[note],start=scan.lines[line].index+section.body[ref.i].prefix.length;
 if(raw.slice(start,start+before.length)!==before)throw Error('The source changed. Reopen the note.');
 const markdown=raw.slice(0,start)+after+raw.slice(start+before.length);
 const revised=analyse({...notes,[note]:markdown}).entries,index=entries.indexOf(entry);
 const updated=revised[index],link=inputs(updated)[input];
 if(updated.error||!link||inputIssue(link))throw Error(updated.error||link&&inputIssue(link)||'Check the replacement.');
 const impact=affectedResults(entries,revised,index);
 // Allow independent broken links to be fixed one by one. A bad new
 // probability behind a broken chain must not masquerade as the old error.
 for(const [i,result] of revised.entries()){
  const prior=inputs(entries[i]);
  for(const [j,ref] of inputs(result).entries()){
   const issue=inputIssue(ref);
   if(issue&&(!prior[j]||issue!==inputIssue(prior[j])))throw Error(issue);
  }
 }
 const broken=impact.find(item=>item.after.issue&&!item.before.issue);
 if(broken)throw Error('Check “'+broken.title+'”. '+broken.after.issue);
 return {note,block,input,mode:ref.mode,before,after,noteLine:line+1,impact,markdown};
}
