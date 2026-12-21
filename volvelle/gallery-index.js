import {catalog,ids} from './catalog.js';

// Static miniatures keep the gallery independent of calculation engines.
export const additions={
 loop:['Causal loop','Does a change build on itself or push back?','map'],
 fermi:['Fermi estimate','How many people might ride on Saturday?','paths'],
 frontier:['Trade-off frontier','Which options give more for less?','roadmap'],
 boundary:['Decision boundary','When would a different option win?','paths'],
 network:['Dependency network','What has to happen before we start?','why'],
 influence:['Influence diagram','What will we know before deciding?','roadmap'],
 scenarios:['Scenario comparison','What could change the baseline?','map'],
 waterfall:['Waterfall chart','Why did the result differ from our forecast?','why'],
 distribution:['Probability distribution','How likely is each outcome?','map'],
 histogram:['Histogram','How many observations fall in each range?','map'],
 fan:['Fan chart','How wide could the forecast range become?','why'],
 regret:['Regret matrix','Which option limits the worst shortfall?','paths'],
 calibration:['Calibration plot','How often do our 70% forecasts come true?','roadmap'],
 sensitivity:['Sensitivity chart','Which assumption moves our result most?','paths'],
 forecast:['Forecast record','How did our forecasts turn out?','why'],
 evidence:['Evidence map','What supports or challenges this claim?','why'],
 cascade:['Strategy choice cascade','What will we choose, and what will we give up?','why'],
 capability:['Capability heatmap','Where do our capabilities fall short?','map'],
 allocation:['Resource allocation','Where does assigned work exceed capacity?','roadmap'],
 matrix:['Weighted decision matrix','Which eligible option scores highest?','paths'],
 causal:['Causal graph','What else could explain the effect?','why'],
 sequence:['Event sequence','Who hands what to whom, in what order?','timeline'],
 worlds:['Scenario matrix','How would our plan change across four futures?','paths'],
 options:['Option windows','Which choices expire while we wait?','roadmap'],
 stock:['Stock and flow','How do inflows and outflows change the balance?','map'],
 behaviour:['Behaviour over time','When did the trend change direction?','roadmap'],
 intervention:['Intervention map','How could this change help or backfire?','why'],
 hypotheses:['Competing hypotheses','Which explanations fit the evidence?','paths'],
 critical:['Critical path','Which tasks set the earliest finish?','map'],
 metrics:['Metric tree','How do individual measures add up?','map','/decisions/metrics/'],
 decision:['Linked decision','Would fresh evidence change our choice?','paths','/decisions/linked/']
};
export const allFigures=[...ids,...Object.keys(additions)];
export const lessonURL=tool=>'./guide.html#'+tool;
const synonyms={
  regret:'maximin minimax downside',distribution:'risk chance probability',histogram:'bands bins counts grouped frequency samples simulations wait times',fan:'uncertainty forecast prediction intervals',calibration:'forecast probability accuracy',
  why:'causal tree',roadmap:'conditional roadmap',map:'risk assumptions priority',tree:'expected value probability outcome cost',wardley:'strategy evolution value chain',bets:'invest allocate funding risk',case:'case file decision record memo approve',paths:'decision paths conditional if then plan',
  timeline:'dates delivery forecast schedule',metrics:'kpi driver formula',decision:'calculation compare assumptions',loop:'feedback cause effect',frontier:'pareto tradeoff risk return',boundary:'threshold break even',
  sensitivity:'tornado what if',forecast:'brier predictions',network:'dependencies prerequisites',fermi:'market size',waterfall:'bridge difference variance',
  cascade:'strategic choices tradeoffs trade offs where to play how to win',capability:'gaps heat map skills maturity readiness coverage',
  allocation:'capacity utilisation workload staffing resources budget',matrix:'multi criteria multicriteria mcda weighted score veto scorecard',
  causal:'causality dag shared causes confounding directed acyclic exposure outcome mediation',
  sequence:'sequence diagram order handoffs participants actors messages request response',
  worlds:'scenario planning four futures uncertainties 2x2 quadrant early warning',
  options:'options expiry deadline window option value holding costs real options reversibility',
  stock:'balance stock flow',behaviour:'behavior trends change over time',critical:'longest path dependencies schedule',hypotheses:'explanations evidence',intervention:'leverage impact'
};
const clean=t=>t.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();

export function figureMatches(tool,query){
 const t=catalog[tool];
 const labels=t?[t.name,t.question,t.caption,t.label]:additions[tool].slice(0,2);
 const text=clean([...labels,tool,synonyms[tool]||''].join(' '));
 return clean(query).split(' ').every(word=>text.includes(word));
}
