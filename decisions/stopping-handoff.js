// Share the policy wording between the browser and a portable note.
import {action,chances,days,experimentTree,percent,experimentAmount,objective,signalName} from './experiment-handoff.js';

export function finding(plan,money){
 const leaders=plan.leaders.join(' or ');
 if(plan.action==='act')return 'Act now. No sequence earns back its cost.';
 if(plan.action==='tie')return 'Acting now ties with starting with '+leaders+'.';
 return 'Start with '+leaders+' · '+money(plan.gain)+(plan.min?' saved over acting now':' above acting now');
}
export function terms(row,money){
 return percent(row.repeatChance)+' chance of a second test. Expect '+money(row.cost)+' in fees and '+money(row.delay)+' for waiting over '+days(row.days)+' on average. Allow up to '+days(row.maxDays)+'.';
}
function belief(c,s){
 return c.outcomes?chances(c,s.posterior):c.first+' '+percent(s.posterior);
}
export function responses(model,row,money){
 const {choice:c,tests}=model;
 const test=tests.find(t=>t.name===row.name);
 return test.signals.map((s,i)=>{
  const label=signalName(c,test,i);
  if(!s.chance)return {label,likelihood:'Impossible',decision:'No action required.'};
  const {next,leaders,bestNet,alternatives}=row.branches[i];
  const likelihood=percent(s.chance)+' likely',posterior=belief(c,s);
  const now=action(model,s)+' · '+money(s.best);
  const quotes=alternatives.map(q=>q.name+' · '+money(q.evsi)+' information − '+money(q.cost)+' fee − '+money(q.delay)+' delay = '+money(q.net));
  if(!next)return {label,likelihood,posterior,quotes,decision:'Stop · '+now,
   reason:bestNet===0?'A follow-up only breaks even.':'The best follow-up loses '+money(-bestNet)+' on average.'};
  const second=tests.find(t=>t.name===next.name);
  const outcomes=next.signals.map((r,j)=>{
   const name=signalName(c,second,j);
   return r.chance?name+' ('+percent(r.chance)+') → '+action(model,r)+' · '+money(r.best)+' · '+belief(c,r):name+' · Impossible';
  });
  return {label,likelihood,posterior,quotes,outcomes,decision:'Run '+next.name,
   reason:'Stopping now gives '+now+'. Testing adds '+money(next.net)+' after costs.'+
    (leaders.length>1?' Tied follow-ups · '+leaders.join(' / ')+'.':'')};
 });
}
export const assumption='Use fresh samples. For each true outcome the second test must have the same report rates whatever the first test reported. Keep payoffs and the cost per day fixed. Stop after the second report.';
export const rule='After each first report, update the chances and price each other test against stopping. Use a follow-up only for a positive net gain. For equal gains prefer fewer days, then a smaller fee, then the first listed. Add the probability-weighted gains to the first test’s standalone gain. Amounts are rounded for display.';

export function stoppingBrief(model,plan,source=''){
 const money=experimentAmount(model.currency);
 const safe=s=>s.replace(/[\\*_<>`\[\]#!|~]/g,'\\$&');
 const lines=['# '+safe(model.title)+' · When to stop','',safe(finding(plan,money)),'',
  safe('Acting now gives '+action(model,model.now)+' · '+money(model.now.best)+'. Keeping the option of a second test adds '+money(plan.improvement)+' over the best single step, including acting now.'),'',
  objective(model),'',assumption,'',rule,''];
 try{lines.push(experimentTree(model,source,plan),'')}
 catch{lines.push('The fixed tree cannot represent these labels or preserve this comparison exactly. Use the plan below.','')}
 for(const row of plan.rows){
  lines.push('## '+safe('First · '+row.name),'',safe(terms(row,money)),'',
   safe('Expected value after costs · '+money(row.afterFee)+'. Gain over acting now · '+money(row.net)+'.'),'');
  for(const r of responses(model,row,money)){
   lines.push('### '+safe(r.label+' · '+r.likelihood),'',safe(r.decision),'');
   if(!r.reason)continue;
   lines.push(safe(r.posterior),'',safe(r.reason),'',...r.quotes.map(q=>'- '+safe(q)),'');
   if(r.outcomes)lines.push('After the second report, choose once. Values are before test costs.','',...r.outcomes.map(q=>'- '+safe(q)),'');
  }
 }
 return lines.join('\n');
}
