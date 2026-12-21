import {markdownBlock} from '../assets/markdown-block.js';
import {fence} from './notation.js';
import {catalog,specimen,guide} from './catalog.js';
import {additions} from './gallery-index.js';
import {examples,prompts} from './diagrams/examples.js';
import {calculationTypes} from './metric-info.js';

// Keep the multi-block Markdown visible in the calculation pages even before
// scripts load. The guide test compares these notes to their textareas.
const notes={
 metrics:[
  '```volvelle-metrics',
  'id: staffing',
  'title: The rota',
  'Hours available = Volunteers * Shift',
  'Volunteers = 12 person',
  'Shift = 4 hours/person',
  '```',
  '',
  '```volvelle-metrics',
  'id: cover',
  'title: The current plan',
  'Hours spare = Capacity - Demand',
  'Capacity = 40 hours live [[#staffing]]',
  'Demand = 42 hours',
  '```',
  '',
  '```volvelle-metrics',
  'id: approved',
  'title: At the January review',
  'Hours spare = Capacity - Demand',
  'Capacity = 40 hours pinned [[#staffing]]',
  'Demand = 42 hours',
  '```'
 ].join('\n'),
 decision:[
  '```volvelle-metrics',
  'id: busy',
  'title: Ten recent Saturdays',
  'Busy share = Busy / Observed',
  'Busy = 6 days',
  'Observed = 10 days',
  '```',
  '',
  '```volvelle-decision',
  'title: Weekend cover',
  'Hire?',
  '  Book cover: -500',
  '    Demand',
  '      Busy (p=30% live [[#busy]]): 2000',
  '      Quiet (p=rest): 100',
  '  Rotate: 250',
  '  Wait: 100',
  '```'
 ].join('\n')
};

const meaning={
 loop:'An odd number of reversals makes a loop balancing. The signs describe a hypothesis about cause and effect.',
 fermi:'The limits come from combining the input ranges. They carry no probability. Keep zero out of a divisor.',
 influence:'Each arrow to a choice represents information available at that point. The map leaves probabilities and payoffs open.',
 frontier:'One option dominates another when it is at least as good on both axes and better on one. Ties stay together. Only the listed options are available.',
 boundary:'The chart weights each pair of outcomes by one common probability. A crossing matters only where the highest benefit or lowest cost changes hands.',
 scenarios:'Every difference uses the first value as its baseline. The scenarios have no assigned probabilities.',
 waterfall:'The running balance adds each signed change in order. Use up to six decimal places and keep amounts within ±10¹⁵.',
 distribution:'The mean weights each outcome by its probability. The median is the first outcome where the cumulative probability reaches 50%.',
 histogram:'Each band includes its lower edge. Only the final band includes its upper edge. A wait of exactly 20 minutes belongs in the band starting at 20. Counts alone cannot tell us the exact median wait.',
 fan:'These bands join supplied percentiles. Enter them in increasing order for each equally spaced period.',
 regret:'In each state, regret is the gap to its best result. The smallest worst gap identifies the minimax regret option.',
 calibration:'Each point compares the forecast with the fraction of resolved cases that met the same rule for yes.',
 sensitivity:'The chart ranks absolute differences between supplied outcomes. Calculate both cases yourself using the same baseline.',
 forecast:'The Brier score is the average squared distance between a probability and its outcome, one for yes or zero for no. Lower is better.',
 network:'Each stage follows the latest prerequisite stage. A downstream task counts once however many paths lead to it. Stages have no durations.',
 evidence:'Support and objections reflect the writer’s judgement. Counting entries says nothing about their strength.',
 cascade:'Read down from the aim to see the choices it requires. Read back up to test how each choice supports the one above. Each alternative records what you would give up.',
 capability:'Use 0 for absent, 1 for ad hoc, 2 for repeatable and 3 for reliable. A gap means the current level is below the requirement for that cell. Unknowns count separately.',
 allocation:'Add the work in each column. Capacity minus assigned work gives the spare amount. A negative result is an overrun. A surplus elsewhere cannot cancel it.',
 matrix:'Multiply each rating by its share of the weight and add the results. Enter cost as value for money so higher remains better. A veto excludes an option without changing its score. Equal leaders tie.',
 causal:'A shared cause can influence both the exposure and the outcome through separate paths. Examine the assumptions behind each arrow before attributing an effect.',
 sequence:'The same actors can hand work back and forth. Follow the numbered arrows in order. The distance between messages carries no timing information.',
 worlds:'The signals help you tell four situations apart. Responses describe what you would do in each situation. The axes need no probabilities.',
 options:'An option is available through its closing date. Compare the cost of keeping each choice open with the evidence you expect before its deadline.',
 stock:'Closing stock equals the opening amount plus inflows minus outflows. Express every flow as a total for this period.',
 behaviour:'Periods are spaced evenly in the order supplied. Use the same interval throughout so slopes stay comparable.',
 intervention:'The links describe a proposed mechanism. The checks give you a way to look for both benefits and side effects.',
 hypotheses:'The symbols record judgements. A challenge can distinguish explanations without assigning a probability to either.',
 critical:'The longest chain of prerequisites sets the earliest finish. Slack shows how long a task can slip before it delays that finish.',
 metrics:'A metric tree shows how measures combine. Use a metric pressure test in Tools to explore how chasing a target changes behaviour. The first equation publishes the result. Each live input follows its linked result, while a pin keeps the number written beside the link. This guide resolves only blocks in the same note.',
 decision:'The metric provides a probability between 0 and 1. Each choice adds its cost to the probability-weighted payoffs. The largest expected value leads here. A minimum target reverses the comparison at every choice. Only the blocks in this note can supply inputs.'
};
const calculationHints={
 metrics:'Give each tree a unique id: and write the output first. Use spaces around +, -, * or /. Give numbers units such as hours/person. Link to a tree with a saved value and live [[#id]] or pinned [[#id]].',
 decision:'Put a metric and a decision in the same note. Indent by two spaces per level. Write (p=30% live [[#busy]]) for a linked chance or use pinned to keep the saved 30%. Use p=rest for the remaining probability. Replace the currency line with min: hours or max: people to choose a unit and goal.'
};
export const isNote=tool=>calculationTypes.includes(tool);
export const isCore=tool=>Object.hasOwn(catalog,tool);

export function referenceFor(tool){
 if(isCore(tool))return {...catalog[tool],hint:guide[tool],context:catalog[tool].body+' This example uses 5 January 2027 as its reporting date.',reference:'/DSL.md#'+tool};
 const [name,question]=additions[tool];
 const hint=isNote(tool)?calculationHints[tool]:prompts[tool][1];
 const limits=tool==='metrics'?'Up to 100 rows per tree. Use matching units for addition and subtraction.':
  tool==='decision'?'Use fixed amounts in one unit and fixed probabilities totalling 100% per chance.':
  tool==='causal'?'Use a connected graph without cycles. To describe feedback over time, use a causal loop.':
  tool==='sequence'?'Use two to six actors and up to 31 messages. Keep each message on one line.':
  tool==='worlds'?'Use two different uncertainties, two possible states of each, and one scenario for every combination.':
  tool==='options'?'Use one as-of date and real calendar dates in YYYY-MM-DD format. A single-day window has the same start and end.':
  tool==='cascade'?'One aim followed by four choices. Give each a distinct alternative.':
  tool==='capability'?'Use 1 to 6 columns and up to 16 capabilities. Each target must be known.':
  tool==='allocation'?'Use 1 to 6 resources and up to 16 work items. Keep non-negative amounts and totals within 15 digits at each column’s precision, up to six decimal places.':
  tool==='matrix'?'Use 2 to 6 criteria, weights with up to two decimal places and 2 to 12 options. Give whole ratings and scale limits between 0 and 100. Use at most one veto per option.':
  tool==='histogram'?'Use 1 to 32 bands totalling 1 to 1,000,000,000 observations. Give plain decimals with up to nine places. Keep edges within ±10¹⁵. The counts line can use 512 characters, other entries 240.':
  (tool==='forecast'?'Up to 32 forecasts.':'Up to 32 entries.')+' Up to 240 characters per entry and 12,000 per diagram.';
 return {name,question,hint,context:meaning[tool],limits,
  reference:isNote(tool)?'./REFERENCE.md#'+(tool==='metrics'?'metric-trees':'linked-decisions'):'./diagrams/README.md'};
}

// Each exercise uses the real example. Keep the answer tied to the
// inputs it explains when a reader has started writing their own version.
export const lessons={
 why:['? Readers want company','? Readers want company [broken]','Mark a belief as broken','If readers prefer to read alone, which solution loses its support?'],
 map:['@ 19,88','@ 80,88','Strengthen the evidence','Move the most important belief to the right. Notice how the testing priority changes.'],
 paths:['Do circles lift retention?','Do circles lift retention by five points?','Clarify the threshold','Make the size of the effect explicit in the first question. The second check still depends on it.'],
 roadmap:['Private invites [doing]','Private invites [blocked]','Block an invitation task','A status in square brackets changes the state of one piece of work.'],
 timeline:['[lead: 3d]','[lead: 7d]','Allow a week to prepare','The meeting stays fixed. How much sooner does the team need the evidence?'],
 tree:['p=40-55%','p=20%','Lower the chance to 20%','A lower chance of success can change the best option. The remainder adjusts automatically.'],
 wardley:['Invitations @ product','Invitations @ custom','Build invitations in house','Change the stage from a product to a custom component. Its dependencies stay connected.'],
 bets:['stake 12','stake 20','Raise the first stake','Commit another £8,000 to circles. Compare the total stake and chance of a loss.'],
 case:['review-by: 2027-02-26','review-by: 2027-02-12','Bring the review forward','Set an earlier review date while keeping the original decision intact.'],
 ...Object.fromEntries(Object.entries(prompts).map(([tool,[why,,action,before,after,feedback]])=>[tool,[before,after,action,why,feedback?.result]])),
 metrics:['Volunteers = 12 person','Volunteers = 10 person','Remove two volunteers','Compare the live plan with the pinned review.','Capacity falls from 48 to 40 hours. The pinned review stays two hours short.'],
 decision:['Busy = 6 days','Busy = 3 days','Try three busy days','See how a new reading changes the choice.','At 30%, cover earns £170 on average. Rotating earns £250.']
};

export function initial(tool){
 if(isNote(tool))return {tool,source:notes[tool]};
 if(Object.hasOwn(prompts,tool))return {tool,source:examples['volvelle-'+tool]};
 if(!isCore(tool))throw Error('Choose a supported figure.');
 const {source,view}=specimen(tool);
 return {tool,source,id:'pilot-'+tool,...(view?{view}:{})};
}

// A calculation exercise includes its inputs in the same Markdown note.
// Wrapping it in another block would hide every link from the reader.
export function guideMarkdown(figure){
 if(isNote(figure.tool))return figure.source;
 return isCore(figure.tool)?fence(figure):markdownBlock('volvelle-'+figure.tool,figure.source);
}

export function experiment(figure){
 const [from,to]=lessons[figure.tool];
 const i=figure.source.indexOf(from);
 if(i<0||i!==figure.source.lastIndexOf(from))return null;
 const original=initial(figure.tool).source;
 // Some exercises append a result or explain a specific calculated value.
 // Repeating them on a revised example could duplicate a forecast result
 // or give the wrong explanation for the writer’s own numbers.
 if(!isCore(figure.tool)&&figure.source!==original)return null;
 const line=text=>text.split('\n').find(row=>row.includes(from));
 if(isCore(figure.tool)&&line(figure.source)!==line(original))return null;
 return {...figure,source:figure.source.replace(from,to)};
}

// Commands contain only fixed identifiers and a literal example. Never
// interpolate an authored title or any pasted source into shell syntax.
export function commands(tool){
 const {id}=initial(tool);
 if(!id)return '';
 return [
  'volvelle describe '+tool,
  'volvelle check --figure '+id+' < note.md',
  "volvelle edit --figure "+id+" --set 'title=Pilot review' < note.md > review.md",
  'volvelle svg --figure '+id+' --article --width 660 < review.md > figure.svg'
 ].join('\n');
}
