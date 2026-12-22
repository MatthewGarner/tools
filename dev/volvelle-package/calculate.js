export {describeLinks,linkTargets,previewReference} from '../../volvelle/reference-review.js';
export {sensitivityNotes} from '../../volvelle/decision-ranges.js';
import {calculationsIn,resolveCalculations} from '../../volvelle/metric-decision.js';
export {calculationsIn,resolveCalculations,standaloneDecision,repairReference} from '../../volvelle/metric-decision.js';
export {trialMarkdown,previewInput} from '../../volvelle/input-review.js';
export {standalonePlan} from '../../volvelle/decision-options.js';
export {standalone} from '../../volvelle/metrics.js';

// A host supplies all input documents. A reference in untrusted text is
// never permission for the CLI or an agent to read a file.
export function calculateNotes(notes){
 if(!notes||typeof notes!=='object'||Array.isArray(notes))throw Error('Supply note names and Markdown as a JSON object.');
 const documents=new Map();
 for(const [name,text] of Object.entries(notes)){
  if(typeof text!=='string')throw Error('Each note must be a Markdown string.');
  documents.set(name,calculationsIn(text));
 }
 const entries=resolveCalculations(documents);
 if(!entries.length)throw Error('Include at least one metric, or a tree with a goal, a link, a plan or a test.');
 const summary=({choice,options,value})=>({choice,options,value});
 const figures=entries.map(e=>{
  const base={note:e.path,tool:e.tool};
  if(e.error)return {...base,verified:false,error:e.error};
  if(e.tool==='decision'){
   const inputs=e.refs.map(({name,note,id,unit,mode,saved,current,latest,issue})=>
    ({name,note:note||e.path,id,unit,mode,saved,current,latest,issue}));
   return {...base,title:e.title,verified:!e.unverified,unit:e.currency,inputs,...(e.now.model.objective&&{goal:e.min?'min':'max'}),
    baseline:summary(e.before),current:e.unverified?null:summary(e.now),
    ...(e.plan&&{plan:e.plan}),...(e.experiment&&{experiment:e.experiment})};
  }
  const inputs=[...e.model.rows.values()].filter(r=>r.mode).map(r=>({
   name:r.name,note:r.note||e.path,id:r.id,unit:r.result.unit,mode:r.mode,saved:r.value,
   current:r.result.value,latest:r.mode==='live'&&!r.result.issue?r.result.value:r.latest,
   issue:r.result.issue||(r.unverified?'Cannot verify latest value.':'')
  }));
  return {...base,id:e.model.id,name:e.model.root,unit:e.result.unit,verified:!e.result.issue,
   current:e.result.issue?null:e.result.value,issue:e.result.issue,inputs,usedBy:e.usedBy};
 });
 return {verified:figures.every(f=>f.verified),figures};
}
