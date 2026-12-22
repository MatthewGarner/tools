// Rehearse numeric changes through the same source review used by metric trees.
import {calculationsIn,resolveCalculations} from '../../volvelle/metric-decision.js';
import {trialMarkdown} from '../../volvelle/input-review.js';

const fail=message=>{throw Error(message)};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

export function applyTrial({entry,notes,study},changes){
 const copies=new Map(notes),edits=[];
 const effects=new Map();
 for(const [input,value] of changes){
  if(!study.catalogue.inputs.includes(input))fail('Choose a current input.');
  const {note,id,row}=input;
  const documents=new Map([...copies].map(([name,text])=>[name,calculationsIn(text)]));
  const source=resolveCalculations(documents).find(e=>e.path===note&&e.model?.id===id)?.source;
  const review=trialMarkdown(Object.fromEntries(copies),{note,id,row,value,expectedSource:source});
  edits.push(review);
  for(const impact of review.impact){
   const key=JSON.stringify([impact.note,impact.tool,impact.id,impact.title]);
   effects.set(key,{...impact,before:effects.get(key)?.before??impact.before});
  }
  copies.set(note,review.markdown);
 }
 const documents=new Map([...copies].map(([name,text])=>[name,calculationsIn(text)]));
 const updated=resolveCalculations(documents).find(e=>e.path===entry.path&&e.source===entry.source&&e.tool==='decision');
 const trial=study.trial([...changes]);
 if(!updated?.now||updated.unverified||!same(trial.now.options,updated.now.options))
  fail('These edits do not reproduce the trial. Check the precision of the inputs.');
 return {copies,edits,effects:[...effects.values()],entry:updated,documents};
}
