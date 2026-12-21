import {normaliseText,searchTerms} from './suite-catalog.js';

// Catalogue metadata belongs to the two search pages. Keep both independent
// of the decision workspaces, and never carry a search term to an example.
export const workedDecisions = {href:'/decisions/',title:'Multi-part decisions',detail:'Start with a risk, priorities or a capacity limit.'};
const examples = [
  ['', workedDecisions.title, workedDecisions.detail, 'worked examples cases new multipart multiple figures'],
  ['/rank/#offers','Compare job offers','Weigh growth, flexibility and team fit.', 'jobs priorities preferences careers career offer personal choices'],
  ['/rank/#capacity','Allocate team capacity','Choose work that fits the available weeks.', 'limited time work plan planning dependencies allocation'],
  ['metrics/#new','Build an estimate','Combine two inputs or start with one number.', 'assumption calculate metric'],
  ['linked/#new','Is it worth the risk?','Start your own choice with a chance of success.', 'start new risk uncertain launch service'],
  ['linked/', 'Linked decisions', 'See when new evidence changes a decision.', 'assumptions notes metrics live pinned choices staffing book cover link evidence'],
  ['metrics/', 'Metric trees', 'Check whether a rota covers the hours you need.', 'build draw capacity volunteers staffing calculations linked inputs'],
  ['launch/', 'Launch or wait?', 'Find out whether a pilot is worth running.', 'price test product experiment value information reading club retention conversion assumptions'],
  ['service/', 'Plan a bus service', 'Balance the number of rides against waiting times.', 'saturday buses service planning routes allocation constraints waiting demand trade-offs regret frontier compare scenarios boundary estimates robustness timetable'],
  ['#funding', 'Choose what to fund', 'Compare investments under a fixed budget.', 'funding bets portfolio allocation editions prerequisites'],
  ['register/', 'Decision register', 'Review past decisions and compare forecasts across notes.', 'history register scoring brier predictions due dates outcomes calibration records judgement'],
  ['#review', 'Review a funding decision', 'Compare the original forecasts with receipts.', 'review outcomes spending waterfall editions'],
  ['linked/#switch','What could change the choice?','Compare two futures for evening opening.', 'friday switch tradeoffs assumptions risk value evidence worth learning'],
  ['linked/#simulation', 'Simulate uncertain inputs', 'See how often a decision changes when estimates move together.', 'monte carlo correlated risk seed histogram simulation expected regret'],
  ['linked/#target', 'Work backwards from a target', 'Find a tested level that holds up across scenarios.', 'goal seek limits feasibility robustness optimisation decision'],
  ['linked/#experiments', 'Compare experiments', 'Choose which test is worth the time and cost.', 'value information sample size pilot cost delay reliability second follow-up test stop stopping'],
  ['linked/#festival', 'Choose a festival venue', 'See how a mixed survey result changes which venue to book.', 'festival tickets experiments attendance multi outcome report venue hall survey waitlist evidence'],
  ['linked/#open', 'Open linked notes', 'Check connections between your own Markdown notes.', 'local files inputs dependencies markdown calculations across'],
  ['#reopen', 'Reopen a funding note', 'Review your chosen bets or recalculate a portfolio.', 'open markdown file'],
].map(([path,title,detail,keywords])=>({href:path.startsWith('/')?path:'/decisions/'+path,title,detail,text:normaliseText([title,detail,keywords].join(' '))}));

export function findExamples(query) {
  const terms=searchTerms(query);
  if(!terms.length)return [];
  return examples.filter(item=>terms.every(term=>item.text.includes(term)));
}
