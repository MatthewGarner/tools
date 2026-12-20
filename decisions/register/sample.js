// Generate the examples with the same writers as the tools themselves.
import {readingClubSample} from '../../volvelle/launch-model.js';
import {calculationsIn,resolveCalculations} from '../../volvelle/metric-decision.js';
import {records,recordDecision,reviewDecision} from '../../volvelle/decision-record.js';
import {editionTrial} from '../../bets/funding-inputs.js';
import {candidates,chooseFunding} from '../../bets/funding.js';
import {fundingRecord} from '../../bets/funding-record.js';
import {openReview,appendReview} from '../../volvelle/funding-review.js';
import {markdownBlock} from '../../assets/markdown-block.js';

const event='At least 50 orders in the weekly report';
const block=lines=>markdownBlock('volvelle-forecast','as-of: 2027-07-16\nyes: '+event+'\n'+lines.join('\n'));
export function samples(){
 const source=[markdownBlock('volvelle-metrics','id: demand\nChance = 0.6'),
  markdownBlock('volvelle-decision','title: Weekend delivery\nGo?\n  Hire: -500\n    Orders\n      Busy (p=30% live [[#demand]]): 2000\n      Quiet (p=rest): 100\n  Wait: 250')
 ].join('\n\n');
 const entry=resolveCalculations(new Map([['Delivery',calculationsIn(source)]])).at(-1);
 const saved=recordDecision(source,entry,{action:'Wait',reason:'The courier needed a non-refundable deposit.',
  criterion:'A second courier offers a smaller deposit.',made:'2027-06-04',review:'2027-06-11',chance:'70',event});
 const reviewed=reviewDecision(saved,entry,records(saved,entry)[0],{when:'2027-06-12',status:'yes',
  evidence:'57 orders in the weekly report.',reflection:'The deposit would have used the whole reserve.',judgement:'Yes'});
 const delivery=recordDecision(reviewed,entry,{action:'Hire',reason:'We can now cancel with 24 hours’ notice.',
  criterion:'The courier changes its cancellation terms.',made:'2027-07-12',review:'2027-07-23'});
 const trial=editionTrial(11);
 const proposal=fundingRecord({...trial,result:chooseFunding(candidates(trial.model),trial.rules)});
 const funding=appendReview(openReview(proposal),{date:'2027-07-14',confirmed:true,
  values:[{spent:'3',received:'0'},{spent:'4',received:''},{spent:'5',received:'20'}],
  evidence:'July receipts. We are still waiting for one statement.',judgement:'Still unsure',next:'Ask for monthly statements.'});
 const forecasts=block([
  'forecast 2027-06-11 80% for 2027-06-18','result 2027-06-18 no on 2027-06-19 | 42 orders.',
  'forecast 2027-06-18 60% for 2027-06-25','result 2027-06-25 yes on 2027-06-26 | 52 orders.',
  'forecast 2027-06-25 50% for 2027-07-02','result 2027-07-02 void on 2027-07-03 | The shop closed for repairs.',
  'forecast 2027-07-09 75% for 2027-07-16'
 ])+'\n\n'+block(['forecast 2027-06-04 55% for 2027-06-18','result 2027-06-18 no on 2027-06-19 | 42 orders.']);
 return {asOf:'2027-07-16',notes:[['Reading club',readingClubSample()],['Weekend delivery',delivery],
  ['Publishing budget',funding.markdown],['Weekly orders',forecasts]]};
}
