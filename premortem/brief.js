import {isRegisterEntry,modeOf,isScoreable} from './register.js';

export function registerBrief(doc,example=false){
  const success=modeOf(doc)==='success';
  const choices=doc.entries.filter(entry=>isRegisterEntry(doc,entry)).map(e=>{
    const actions=e.actions.length;
    const count=actions+' action'+(actions===1?'':'s')+' recorded.';
    const detail=success?(e.essential?'Must make true. ':'Supporting opportunity. '):
      (isScoreable(e)?'Risk with an estimated likelihood of '+e.p.join('–')+'%. ':'Unscored risk. ');
    const qualification=success?
      'A condition to work towards. Success remains uncertain.':'A possible failure raised in a premortem. Its likelihood is a judgement.';
    return {label:e.text,detail:detail+count,qualification:(example?'Illustrative example. ':'')+qualification};
  });
  return {method:success?'Pre-parade':'Premortem',picker:success?'Opportunity':'Risk',choices,
    guidance:'Take one entry from the register. Board notes, action owners and votes stay here.'};
}
