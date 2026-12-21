import {compareExperiments} from '../experiment-model.js';
import {surveyDecision,survey,surveyRule} from './trial.js';

// Quote the actual copy. The worked example and a decision reopened for
// further analysis must agree on uncertainty, eligibility and units.
export function priceSurvey(m){
 return compareExperiments({Survey:surveyDecision(m)},{note:'Survey',dayCost:0,tests:[survey]});
}

const qty=n=>n+(n===1?' ride':' rides');
const percent=x=>Number((100*x).toFixed(1))+'%';
export function describeSurvey(m){
 const {now,tests:[test]}=priceSurvey(m);
 const {net,signals,evsi,afterFee}=test;
 const answer=net===0?'Surveying and deciding now tie':net>0?'Surveying gains '+qty(net):'Surveying loses '+qty(-net);
 const reports=signals.map((s,i)=>{
  const response=s.action??'Tie · '+s.winners.join(' or ');
  return (i?'Quiet':'Busy')+' report ('+percent(s.chance)+') · '+response+'. Chance of a busy market after this report is '+percent(s.posterior)+'.';
 });
 return [
  answer+' on average',
  surveyRule,
  ...reports,
  'Weight the best response to each report by its chance. This adds '+qty(evsi)+' before the cost. After paying it, expect '+qty(afterFee)+' against '+now.best+' if you decide now.'
 ];
}
