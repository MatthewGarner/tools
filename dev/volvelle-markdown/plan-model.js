import {plan} from '../../volvelle/ripple.js';
import {reviseDecision} from '../../paths/edit-targets.js';

// Rehearsals are projections. Always edit the original parsed decision,
// even when a trial answer has made a dependent question appear active.
export function editQuestion(source,model,key,fields){
 const decision=model.m.decisionByName[key];
 if(!decision)throw Error('Reopen the question to edit it.');
 return reviseDecision(source,decision,fields);
}

export function validatePlan(next,prior){
 if(!next.m.decisions.length&&!next.m.items.length)throw Error('Include a question or some work in the plan.');
 // A new field can shift pre-existing warnings down one line.
 const key=w=>w.message.replace(/^line \d+:\s*/i,'');
 const warnings=prior.warnings.map(key);
 for(const warning of next.warnings){
  const i=warnings.indexOf(key(warning));
  if(i<0)throw Error(warning.message);
  warnings.splice(i,1);
 }
}

export function reviewPlan(before,after){
 const answers=p=>JSON.stringify(p.m.decisions.flatMap(d=>d.answers.map(a=>[d.key,a.raw])));
 if(answers(before)!==answers(after))return 'The source changes recorded answers. Check the decision and its evidence before applying.';
 return 'Recorded answers are unchanged. Trial answers and selected work stay out of this edit.';
}
