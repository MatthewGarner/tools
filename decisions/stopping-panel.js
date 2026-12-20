import {assumption,finding,responses,rule,stoppingBrief,terms} from './stopping-handoff.js';
import {planFollowUp} from './stopping-model.js';
import {standaloneButton} from '../volvelle/metric-view.js';

// Mounted only on request, below the single-test comparison. A fresh
// comparison replaces this whole panel, including the assumption.
export function stoppingPanel(box,add,make,model,source,money){
 add(box,'p','A second test might pay for itself only after an ambiguous first report. Compare every starting test with the option of running one different test afterwards.');
 add(box,'p',assumption,'help');
 const label=add(box,'label','','check');
 const accept=add(label,'input');accept.type='checkbox';
 add(label,'span','For each true outcome, I expect the tests to give independent reports.');
 const result=add(box,'div','','policy-report');
 const status=add(box,'p','','help');status.setAttribute('role','status');
 accept.onchange=()=>{
  result.replaceChildren();status.textContent='';
  if(!accept.checked)return;
  let plan;
  try{plan=planFollowUp(model,{independentGivenOutcome:accept.checked})}
  catch(e){status.textContent=e.message;return}
  const title=add(result,'h3',finding(plan,money));
  title.tabIndex=-1;
  add(result,'p',plan.improvement>0?
   'Being able to test again adds '+money(plan.improvement)+' over the best single step, including acting now.':
   'The option of testing again does not improve the best single step, including acting now.');
  add(result,'p','Choose the first test to see when to stop. Amounts compare the whole plan with acting now.','help');
  const options=add(result,'div','','first-tests');
  const details=add(result,'div');
  const buttons=plan.rows.map(row=>{
   const button=make(options,'',()=>select(row),'first-test');
   add(button,'span',row.name);
   add(button,'strong',(row.net>0?'+':'')+money(row.net));
   return button;
  });
  function select(row){
   buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(row===plan.rows[i])));
   details.replaceChildren();
   add(details,'h4',row.name+' first');
   add(details,'p',terms(row,money));
   add(details,'p','Expected value after costs · '+money(row.afterFee)+'. A second test adds an average of '+money(row.extra)+'.','help');
   const cards=add(details,'div','','cases');
   for(const r of responses(model,row,money)){
    const card=add(cards,'div','','branch-rule');
    const header=add(card,'div','','likelihood');
    add(header,'strong',r.label);add(header,'span',r.likelihood);
    add(card,'strong',r.decision,'policy');
    if(!r.reason)continue;
    add(card,'p',r.reason);
    if(r.outcomes){
     add(card,'p','Then stop. These values exclude test costs.','help');
     for(const line of r.outcomes)add(card,'p',line,'last-action');
    }
    const calc=add(card,'details');
    add(calc,'summary','Compare follow-ups');
    add(calc,'p','After this report · '+r.posterior);
    for(const q of r.quotes)add(calc,'p',q);
   }
  }
  select(plan.rows.find(r=>plan.leaders.includes(r.name))||plan.rows.reduce((a,b)=>a.net>=b.net?a:b));
  const method=add(result,'details');
  add(method,'summary','How the second test is priced');
  add(method,'p',rule);
  add(method,'p','If both tests reuse the same sample or share sources of error, this can overstate the benefit. Never use this rule to stop a test part way through.');
  standaloneButton(result,add,()=>stoppingBrief(model,plan,source),'Copy stopping plan','Copied an independent plan for every starting test.');
  title.focus({preventScroll:true});
  title.scrollIntoView({block:'nearest'});
 };
}
