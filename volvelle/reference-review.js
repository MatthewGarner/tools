// Resolve only the Markdown that the caller supplied. A link identifies a
// metric output. Names on a diagram and citations in prose have no effect.
import {scanFences} from '../assets/figure-fence.js';
import {calculationInfo} from './metric-info.js';
import {validReference} from './metrics.js';
import {calculationBlocks,decisionDraft,repairReference,resolveCalculations} from './metric-decision.js';
import {connections} from './local-notes.js';
import {affectedResults,reviewEffects} from './input-review.js';

const inputs=entry=>entry.refs??[...(entry.model?.rows.values()??[])].filter(row=>row.mode);
const problem=entry=>entry.error||entry.result?.issue||(entry.unverified?'Check the live inputs.':'');
const inputIssue=r=>r.issue||r.result?.issue||(r.unverified?'Latest value unavailable.':'');

function analyse(notes){
 if(!notes||typeof notes!=='object'||Array.isArray(notes))throw Error('Supply the Markdown of each note by name.');
 const scans=new Map(),documents=new Map();
 for(const [name,text] of Object.entries(notes)){
  const scan=scanFences(text,calculationInfo);
  scans.set(name,scan);
  documents.set(name,calculationBlocks(scan));
 }
 const entries=resolveCalculations(documents).map(e=>{
  const draft=decisionDraft(e);
  return draft?{...e,...draft,error:'',needsLink:true}:e;
 });
 return {scans,entries};
}

// Keep source coordinates private. A reviewed insertion is identified by
// position among the eligible values of one exact, unchanged block.
function literals(entry){
 if(entry.recorded||problem(entry))return [];
 if(entry.tool==='metrics'){
  return [...entry.model.rows.values()].filter(r=>!r.mode&&!r.op).map(r=>({
   i:r.i,end:entry.model.lines[r.i].trimEnd().length,name:r.name,
   unit:r.result.unit,saved:r.value,probability:false
  }));
 }
 const lines=entry.source.split('\n'),out=[];
 const fixed=/^-?(?:\d+(?:\.\d+)?|\.\d+)$/;
 // Walk the authored tree, never the resolved numbers. Linked decisions
 // allow plain decimal payoffs and one fixed chance beside a remainder.
 function walk(node,parent,path){
  const i=node.srcLine,line=lines[i],name=[...path,node.label].join(' › ');
  if(!node.implicit){
   const p=node.pRaw,token='(p='+p+')';
   if(parent?.kind==='chance'&&parent.children.length===2&&parent.children.some(c=>c.p==='rest')&&
      p&&fixed.test(p.replace(/%$/,''))&&line.includes(token))
    out.push({i,end:line.indexOf(token)+token.length-1,name:name+' probability',unit:'1',saved:node.p.lo,probability:true});
   const amount=node.valueRaw;
   if(amount&&fixed.test(amount)&&line.slice(line.lastIndexOf(':')+1).trim()===amount)
    out.push({i,end:line.trimEnd().length,name:name+' payoff',unit:entry.currency,saved:node.value.lo,probability:false});
  }
  for(const child of node.children)walk(child,node,parent?[...path,node.label]:[]);
 }
 walk(entry.before.model.root,null,[]);
 return out;
}

// Treat pins as dependencies here too. A new link must remain acyclic
// even if a user later changes a comparison to follow its source.
function dependants(figures,owner){
 const excluded=new Set([owner]);
 for(const f of excluded)for(const {figure} of f.users)excluded.add(figures[figure]);
 return excluded;
}

export function linkTargets(figures,owner,field){
 const excluded=dependants(figures,owner);
 return figures.filter(f=>f.id&&!f.issue&&!excluded.has(f)&&f.unit===field.unit&&
  (f.note||!owner.note)&&validReference(f.note===owner.note?'':f.note,f.id)&&
  (!field.probability||f.value>=0&&f.value<=1));
}

// Array indices identify individual calculations within this result, even
// when several figures have the same title. Never persist them as links.
export function describeLinks(notes){
 return describe(analyse(notes));
}
function describe({entries,scans}){
 const {source}=connections(entries);
 const index=new Map(entries.map((e,i)=>[e,i])),counts=new Map();
 const figures=entries.map(e=>{
  const note=e.path,block=counts.get(note)??0;
  counts.set(note,block+1);
  const model=e.model,issue=e.needsLink?'Link a value to finish this decision.':problem(e),line=scans.get(note).blocks[block].start+1;
  const title=e.title||model?.title||model?.root||(e.tool==='metrics'?'Metric tree':'Decision');
  return {note,block,line,tool:e.tool,id:model?.id,title,issue,
   unit:e.currency??e.result?.unit,
   ...(!issue&&{value:e.now?.value??e.result.value,choice:e.now?.choice}),
   ...(e.needsLink&&{needsLink:true}),
   literals:literals(e).map(({i,end,...field})=>({...field,line:line+i+1})),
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

// Add a first reference or replace one link. Probability and payoff can
// share a line. A host still compares every supplied note at confirmation.
export function previewReference(notes,{note='',block,input,literal,mode,expectedSource,replacement}={}){
 const create=literal!==undefined;
 const position=create?literal:input;
 if(typeof note!=='string'||!Number.isInteger(block)||block<0||!Number.isInteger(position)||position<0||
    typeof expectedSource!=='string'||typeof replacement!=='string'||create&&input!==undefined)
  throw Error('Supply a note, block, either input or literal, expected source and replacement.');
 if(create?!['live','pinned'].includes(mode):mode!==undefined)
  throw Error('Choose live or pinned only when linking a new value.');
 const analysis=analyse(notes),{entries,scans}=analysis;
 const scan=scans.get(note),section=scan?.blocks[block];
 const entry=entries.filter(e=>e.path===note)[block];
 if(!entry||entry.source!==expectedSource.replace(/\r\n?/g,'\n'))
  throw Error('The calculation moved or changed. Review the latest source.');
 const index=entries.indexOf(entry);
 const ref=create?literals(entry)[literal]:inputs(entry)[input];
 if(!ref)throw Error(create?'Choose a fixed local value.':'Choose a linked input in this calculation.');
 const line=section.start+ref.i+1,before=section.body[ref.i].code;
 let after;
 if(create){
  const figures=describe(analysis);
  const allowed=linkTargets(figures,figures[index],ref);
  if(!allowed.some(f=>(f.note===note?'':f.note)+'#'+f.id===replacement))
   throw Error('Choose a verified metric with matching units and no circular links.'+
    (ref.probability?' A probability needs a ratio from 0 to 1.':''));
  after=before.slice(0,ref.end)+' '+mode+' [['+replacement+']]'+before.slice(ref.end);
 }else{
  after=repairReference(entry,ref,replacement).split('\n')[ref.i];
  mode=ref.mode;
  const [path,id]=replacement.split('#'),figures=describe(analysis);
  for(const f of dependants(figures,figures[index])){
   if(f.note===(path||note)&&f.id===id)throw Error('Circular link. Choose a source independent of this figure.');
  }
 }
 const raw=notes[note],start=scan.lines[line].index+section.body[ref.i].prefix.length;
 if(raw.slice(start,start+before.length)!==before)throw Error('The source changed. Reopen the note.');
 const markdown=raw.slice(0,start)+after+raw.slice(start+before.length);
 const revised=analyse({...notes,[note]:markdown}).entries;
 const updated=revised[index];
 if(create)input=inputs(updated).findIndex(r=>r.i===ref.i&&!!r.prob===ref.probability);
 const link=inputs(updated)[input];
 if(updated.error||!link||inputIssue(link))throw Error(updated.error||link&&inputIssue(link)||'Check the replacement.');
 const impact=create?reviewEffects(entries,revised,index):affectedResults(entries,revised,index);
 // Allow independent broken links to be fixed one by one. A bad new
 // probability behind a broken chain must not masquerade as the old error.
 for(const [i,result] of revised.entries()){
  const prior=inputs(entries[i]);
  for(const [j,ref] of inputs(result).entries()){
   const issue=inputIssue(ref);
   const old=prior[create&&i===index&&j>input?j-1:j];
   if(issue&&(!old||issue!==inputIssue(old)))throw Error(issue);
  }
 }
 const broken=impact.find(item=>item.after.issue&&!item.before.issue);
 if(broken)throw Error('Check “'+broken.title+'”. '+broken.after.issue);
 return {note,block,...(create?{literal}:{input}),mode,before,after,noteLine:line+1,impact,markdown};
}
