import {productNames} from './tool-names.js';
/* Public catalogue metadata. Model state and storage never enter discovery URLs. */
export const DOMAINS = { product: 'Product', energy: 'Energy', teams: 'Teams & organisations', systems: 'Systems', ideas: 'Ideas' };
export const TYPES = { artefact: 'Artefact', calculator: 'Calculator', model: 'Model', workshop: 'Workshop', scaffold: 'Workbench', binder: 'Decision record' };
export const MATURITIES = { established: 'Established', experimental: 'Experimental', archived: 'Archived' };

/* Lab rooms and featured order come from dev/generate-catalogue.mjs. */
export const ROOMS = { instrument: 'Instruments', model: 'Models', workbench: 'Workbenches' };
export const JOBS = {
  size: { title: 'Size it', order: ['product:fermi', 'product:gauge'] },
  choose: { title: 'Choose', order: ['product:rank', 'product:duel', 'product:tree', 'product:bets', 'product:map'] },
  plan: { title: 'Plan it', order: ['product:roadmap', 'product:timeline', 'product:paths'] },
  test: { title: 'Test the argument', order: ['product:premortem', 'product:why', 'product:proxy', 'product:wardley'] },
  case: { title: 'Make the case', order: ['product:case'] },
};
const jobOf = Object.fromEntries(Object.entries(JOBS).flatMap(([job, { order }]) => order.map(id => [id, job])));
const FEATURED = { 'product:fermi': 1, 'product:rank': 2, 'product:roadmap': 3, 'product:premortem': 4, 'product:case': 5, 'product:flow': 1, 'product:alarm': 2 };

// Tool IDs and routes stay stable. Legacy labels are searchable aliases only.
const product = [
  ['roadmap', 'Sort work into now, next and later, spot when you’ve promised too much, then export the slides.', 'artefact', 'conditional roadmap planning priorities portfolio'],
  ['timeline', 'Give each milestone a P50 to P90 range, link what depends on what, and see how the plan has moved.', 'artefact', 'delivery forecast planning dates p50 p90 risk'],
  ['bets', 'Write each initiative as a bet: what you stake, the odds and what it pays back.', 'artefact', 'probability expected value concentration'],
  ['rank', 'Score your initiatives, then see which ranks hold when the weights and scores change.', 'calculator', 'prioritisation priorities decision sensitivity work capacity'],
  ['duel', 'Rank a list that’s too long to sort in one go, two options at a time.', 'workshop', 'prioritisation priorities duel pairwise comparison'],
  ['map', 'Place assumptions, stakeholders or risks on two axes. Where they land suggests what to do next.', 'artefact', 'matrix quadrants prioritisation'],
  ['tree', 'Lay out your options, chances and payoffs, with ranges where you’re unsure, and see the expected value of each choice.', 'artefact', 'decision uncertainty risk'],
  ['why', 'Connect a goal to the opportunities, solutions and assumptions under it, then check what’s ready to deliver.', 'artefact', 'strategy evidence outcomes opportunities solutions ost why causal tree'],
  ['wardley', 'Map what users need and how mature each part is, then decide what to build, buy or treat as a commodity.', 'artefact', 'strategy dependency mapping'],
  ['premortem', 'Imagine the project has already failed. List the reasons, estimate each risk and agree what to do about it.', 'workshop', 'risk expected value register'],
  ['fermi', 'Answer a big question from a few rough ranges, and see which inputs matter most.', 'calculator', 'estimation uncertainty sensitivity'],
  ['gauge', 'Everyone estimates privately. Reveal the answers together, talk about the gaps, then go again.', 'workshop', 'delphi estimation calibration gauge group private estimates consensus'],
  ['alarm', 'See why even a good detector can raise mostly false alarms when real problems are rare.', 'model', 'probability false positives monitoring bayes'],
  ['flow', 'See why a busy team is a slow one. Change demand, team size and work in progress, and watch the queue.', 'model', 'queues capacity little law'],
  ['signal-vs-noise', 'Manage a team whose numbers jump around at random, and see how reacting to them adds more variation.', 'model', 'deming tampering regression mean'],
  ['paths', 'Plan around the questions you haven’t answered yet, and see the work each answer adds or removes.', 'artefact', 'paths decision learning uncertainty options work backwards ripple branches'],
  ['proxy', 'Find out how chasing a metric could hurt the outcome it’s meant to serve.', 'artefact', 'measurement incentives goodhart proxy hunt target'],
  ['case', 'Record what you decided, the alternatives and the evidence behind it.', 'binder', 'case file evidence decision exhibits record reasoning'],
].map(([route, description, type, keywords]) => {
  const title=productNames[route], id = `product:${route}`;
  return { id, route, title, description, type, keywords, domains: ['alarm','flow','signal-vs-noise','why','wardley'].includes(route)?['product','systems']:['product'], maturity: 'established', status: 'active', source: 'product',
    room: jobOf[id] ? 'instrument' : 'model', ...(jobOf[id] ? { job: jobOf[id] } : {}), ...(FEATURED[id] ? { featured: FEATURED[id] } : {}) };
});

const energy = [
  ['cycles', 'Cycle budget', "A battery's life: what one cycle costs each year, and whether wear or the warranty sets that price.", 'calculator', 'battery bess degradation storage warranty cycle augmentation'],
  ['risk', 'Risk transfer', 'Take one uncertain year for a battery, and compare going merchant with a floor, a toll or insurance.', 'model', 'battery bess revenue contract route market'],
  ['frequency', 'Frequency & inertia', 'Trip a generator, then see how inertia and batteries hold up the grid’s frequency.', 'model', 'battery bess grid rocof response'],
  ['merit-order', 'Merit order', 'A day of power prices: which plant sets each hour, and what a battery earns buying cheap and selling dear.', 'model', 'electricity market dispatch supply battery storage price'],
].map(([route, title, description, type, keywords]) => ({ id: `energy:${route}`, route, title, description, type, keywords, domains: ['energy'], maturity: 'established', status: 'active', source: 'energy', room: 'model' }));

// figure-catalogue:start
const directory = {
  why: ["Opportunity tree"],
  map: ["Assumption map"],
  paths: ["Conditional plan"],
  roadmap: ["Roadmap"],
  timeline: ["Timeline"],
  tree: ["Decision tree"],
  wardley: ["Wardley map"],
  bets: ["Portfolio of bets"],
  case: ["Decision brief"],
  loop: ["Causal loop","/volvelle/guide.html#loop","Does a change build on itself or push back?"],
  fermi: ["Fermi estimate","/volvelle/guide.html#fermi","How many people might ride on Saturday?"],
  frontier: ["Trade-off frontier","/volvelle/guide.html#frontier","Which options give more for less?"],
  boundary: ["Decision boundary","/volvelle/guide.html#boundary","When would a different option win?"],
  network: ["Dependency network","/volvelle/guide.html#network","What has to happen before we start?"],
  influence: ["Influence diagram","/volvelle/guide.html#influence","What will we know before deciding?"],
  scenarios: ["Scenario comparison","/volvelle/guide.html#scenarios","What could change the baseline?"],
  waterfall: ["Waterfall chart","/volvelle/guide.html#waterfall","Why did the result differ from our forecast?"],
  distribution: ["Probability distribution","/volvelle/guide.html#distribution","How likely is each outcome?"],
  histogram: ["Histogram","/volvelle/guide.html#histogram","How many observations fall in each range?"],
  fan: ["Fan chart","/volvelle/guide.html#fan","How wide could the forecast range become?"],
  regret: ["Regret matrix","/volvelle/guide.html#regret","Which option limits the worst shortfall?"],
  calibration: ["Calibration plot","/volvelle/guide.html#calibration","How often do our 70% forecasts come true?"],
  sensitivity: ["Sensitivity chart","/volvelle/guide.html#sensitivity","Which assumption moves our result most?"],
  forecast: ["Forecast record","/volvelle/guide.html#forecast","How did our forecasts turn out?"],
  evidence: ["Evidence map","/volvelle/guide.html#evidence","What supports or challenges this claim?"],
  cascade: ["Strategy choice cascade","/volvelle/guide.html#cascade","What will we choose, and what will we give up?"],
  capability: ["Capability heatmap","/volvelle/guide.html#capability","Where do our capabilities fall short?"],
  allocation: ["Resource allocation","/volvelle/guide.html#allocation","Where does assigned work exceed capacity?"],
  matrix: ["Weighted decision matrix","/volvelle/guide.html#matrix","Which eligible option scores highest?"],
  causal: ["Causal graph","/volvelle/guide.html#causal","What else could explain the effect?"],
  sequence: ["Event sequence","/volvelle/guide.html#sequence","Who hands what to whom, in what order?"],
  worlds: ["Scenario matrix","/volvelle/guide.html#worlds","How would our plan change across four futures?"],
  options: ["Option windows","/volvelle/guide.html#options","Which choices expire while we wait?"],
  stock: ["Stock and flow","/volvelle/guide.html#stock","How do inflows and outflows change the balance?"],
  behaviour: ["Behaviour over time","/volvelle/guide.html#behaviour","When did the trend change direction?"],
  intervention: ["Intervention map","/volvelle/guide.html#intervention","How could this change help or backfire?"],
  hypotheses: ["Competing hypotheses","/volvelle/guide.html#hypotheses","Which explanations fit the evidence?"],
  critical: ["Critical path","/volvelle/guide.html#critical","Which tasks set the earliest finish?"],
  metrics: ["Metric tree","/decisions/metrics/","How do individual measures add up?"],
  decision: ["Linked decision","/decisions/linked/","Would fresh evidence change our choice?"],
};
// figure-catalogue:end

function labEntry(route,title,description,type,caption,domains,{status='active',...details}={}) {
  return {
    id:'lab:'+route, route, title, description, type, keywords:route+' '+caption, domains,
    maturity:['archived','merged'].includes(status) ? 'archived' : 'experimental',
    status, source:'lab', room:type==='scaffold' ? 'workbench' : 'model', ...details,
  };
}
// lab-catalogue:start
const lab = [
  labEntry("authority","Decision authority","Move who knows and who decides. See which decisions wait and which ones clash.","model","Know → decide → consequence",["teams","systems"]),
  labEntry("context","Report context","Pass facts up through three reports, and find the missing one that changes the decision.","model","Fact → summary → decision",["teams","systems"],{"featured":6}),
  labEntry("consistency","Team consistency","Choose what every team does the same way, then weigh smoother handoffs against local workarounds.","model","Local fit / shared interfaces",["teams","systems"]),
  labEntry("alignment","Plan alignment","Everyone agreed the plan. Disturb it, and see how different their reasons were.","model","Same plan / different reasons",["teams","product"]),
  labEntry("possibilities","Work prerequisites","Do the work that’s ready now, or clear what blocks the better options. See where each one leaves you.","model","Enable → open → deliver",["teams","product"]),
  labEntry("clocks","Organisation clocks","Shift when teams discover, review, fund and deliver. See when evidence arrives in time to change anything.","model","Learn → review → fund → act",["teams","systems"]),
  labEntry("commitment","Commitment spiral","Can a team promise so much that it delivers less? Run the weeks and find out.","model","Demand → pressure → rework",["teams","systems"],{"featured":3}),
  labEntry("teams","Team boundaries","Move skills between teams, and watch the same work take a different route.","model","Capability → boundary → work",["teams"],{"featured":5}),
  labEntry("exploration","Exploration versus delivery","Split limited effort between learning about the problem and building a response.","model","LEARN / BUILD",["product","teams"],{"status":"archived","archiveReason":"This allocation model is being reconsidered around hypotheses and evidence."}),
  labEntry("flexibility","Battery flexibility","Promise your battery’s power before you know what prices and offers come next.","model","Power · energy · promises battery bess decisions energy",["energy","systems"]),
  labEntry("delay","Feedback delay","Keep the water level steady when the reading you get is already out of date.","model","Move now → see later",["systems"],{"featured":4}),
  labEntry("exceptions","Exception upkeep","Say yes to a special request, then see what it costs to look after in later quarters.","model","TAILORED → STANDARD → RETIRED",["teams","systems"]),
  labEntry("knowledge","Specialist cover","Your specialist is going to be away. Choose when to coach their cover.","model","Coach now / capacity later",["teams"]),
  labEntry("local","Local wins, collective losses","Change what one team does, and see who pays for it.","model","OWN / SHARED / EFFECTS",["teams","systems"],{"status":"archived","archiveReason":"The fixed payoff assumptions carry too much of the lesson in this version."}),
  labEntry("predictions","Forecast feedback","What happens when everyone acts on the same forecast? Their choices move the price it predicted.","model","FORECAST → RESPONSE → PRICE",["systems"]),
  labEntry("accuracy","Forecast accuracy","Keep a forecast just as accurate, move its errors around, and see which decisions change.","model","SAME ERRORS / DIFFERENT LOSS battery bess decisions energy",["energy","product"]),
  labEntry("reliability","Dependency reliability","Map what a service depends on, and see which failures your backup really covers.","model","Primary + backup → service",["systems"]),
  labEntry("adoption","Adoption network","Some changes only pay off once enough other people join in. Choose a pilot and see if it spreads.","model","WHO SWITCHES FIRST?",["product","systems"]),
  labEntry("reframe","Reframing workbench","Describe the same problem several ways, and see what each version suggests you do next.","scaffold","One situation / several frames",["ideas"]),
  labEntry("mixer","Possibility mixer","Combine ingredients into ideas, map them, and find the gaps you haven’t explored.","scaffold","COMBINE → MAP → DEVELOP",["ideas"]),
  labEntry("constraints","Constraint playground","Imagine a limit has gone, or flipped. Then bring the useful part back to the real world.","scaffold","REMOVE / REVERSE / EXAGGERATE",["ideas"]),
  labEntry("analogy","Analogy workshop","Borrow how something works in another field, then find where the comparison breaks.","scaffold","Source ↔ situation",["ideas"]),
  labEntry("interventions","Intervention workbench","Choose a cause and effect to change, and say what you’d expect to see if it works.","scaffold","CLAIM → TEST → LEARN",["ideas","systems"]),
  labEntry("answers","Three genuinely different answers","Come up with answers that work in different ways before you compare them.","scaffold","ANSWER A / B / WILDCARD",["ideas"],{"status":"merged","archiveReason":"Three Answers now shares alternatives, borrowed strengths and comparison criteria in the Alternatives workbench.","mergedInto":"objections"}),
  labEntry("objections","Alternatives workbench","Start with an idea, an objection or a disagreement, and compare different ways to make it work.","scaffold","OPTIONS → COMPARE → TEST",["ideas"]),
  labEntry("territory","Unexplored territory","Map ideas by the need they meet and how they work, then look into the empty spaces.","scaffold","NEEDS × MECHANISMS",["ideas"],{"status":"merged","archiveReason":"Territory now maps the same concepts that you generate and develop in Possibility mixer.","mergedInto":"mixer"}),
  labEntry("scenes","Scene-first invention","Invent something for one person, at one moment, who doesn’t have the full picture.","scaffold","BEFORE → MOMENT → AFTER",["ideas"]),
  labEntry("family","Idea family tree","Branch and combine ideas without losing track of where they came from.","scaffold","PARENT → BRANCH → COMBINATION",["ideas"],{"status":"merged","archiveReason":"Branching and ancestry now live inside the working tools. Copy Family Tree work into Alternatives to keep developing its branches.","mergedInto":"objections"}),
  labEntry("questions","Questions before answers","Ask a few more questions before you settle on an answer.","scaffold","FACT / CAUSE / VALUE / DESIGN",["ideas"],{"status":"merged","archiveReason":"Questions now connect directly to frames in the Reframing workbench.","mergedInto":"reframe"}),
  labEntry("disagreement","Productive disagreement","Take two opposing proposals and protect what’s good in both.","scaffold","TWO BENEFITS / A NEW APPROACH",["ideas"],{"status":"merged","archiveReason":"Disagreement now carries protected intentions into the shared Alternatives workbench.","mergedInto":"objections"}),
];
// lab-catalogue:end

// Vocabulary for a job someone wants to do. Keep this explicit: adding the same
// broad terms to every tool would make an intent search as long as the catalogue.
const INTENT_TERMS = {
  'product:roadmap': 'priorities priority planning capacity schedule backlog now next later',
  'product:timeline': 'milestone milestones deadline deadlines dependency dependencies sequence schedule',
  'product:rank': 'prioritise prioritize compare comparison choice options tradeoffs weights scoring criteria',
  'product:duel': 'preferences preference choose choices voting prioritise prioritize',
  'product:map': 'portfolio compare comparison options positioning landscape',
  'product:tree': 'compare uncertain outcomes choices choose scenarios consequence consequences probability probabilities sensitivity break even',
  'product:why': 'assumptions hypothesis hypotheses challenge reasoning goals strategy',
  'product:premortem': 'risks mitigation mitigations prevent failures failure modes',
  'product:fermi': 'estimate estimates estimating assumptions range cost drivers',
  'product:gauge': 'estimate estimates estimating independent judgement together',
  'product:flow': 'workload bottleneck capacity lead time waiting queue',
  'product:signal-vs-noise': 'variation random randomness measurement overreact reaction',
  'energy:risk': 'contract hedging volatility downside merchant',
  'lab:commitment': 'overload burnout overtime promises pressure deadlines rework',
  'lab:teams': 'team organisation organization structure handoff handoffs capabilities skills workflow',
  'lab:exceptions': 'customisation customization debt maintenance workload capacity',
  'lab:knowledge': 'coaching training absence coverage bottleneck bus factor skills',
  'lab:reliability': 'failure dependencies outage outages resilience availability backups redundancy scenarios comparison',
  'lab:adoption': 'pilot network networks uptake rollout coordination change',
  'lab:reframe': 'problem framing question questions assumptions challenge perspective root cause',
  'lab:mixer': 'brainstorm brainstorming ideation possibilities concepts combinations creativity',
  'lab:constraints': 'limitation limits feasibility assumptions counterfactual what if practical',
  'lab:analogy': 'analogies inspiration mechanism mechanisms comparison',
  'lab:interventions': 'experiment experiments hypothesis hypotheses test testing evidence causal observation observations results review',
  'lab:objections': 'options alternatives comparison criteria tradeoffs constraints unknowns evidence experiment experiments test testing hypothesis hypotheses',
  'lab:scenes': 'scenario scenarios storyboard user journey rehearsal experiment experiments test testing hypothesis hypotheses assumptions',
};
export const SUITE_CATALOG = [...product, ...energy, ...lab].map(tool => ({
  ...tool,
  method: tool.title,
  figure: tool.source === 'product' && Object.hasOwn(directory,tool.route) && !directory[tool.route][1],
  keywords: [tool.keywords, INTENT_TERMS[tool.id], tool.type].join(' '),
}));
export const DEFAULT_FILTERS = Object.freeze({ q: '', domain: '', type: '', maturity: '', favourites: '' });

export function normaliseText(value) {
  return String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase('en').replace(/[’‘]/g, "'");
}

export function parseFilters(search = '') {
  const params = new URLSearchParams(search);
  // Public links use the same name as the catalogue. Lab data still uses scaffold.
  if (params.get('type') === 'workbench') params.set('type', 'scaffold');
  const member = (name, choices) => Object.hasOwn(choices, params.get(name)) ? params.get(name) : '';
  return { q: (params.get('q') ?? '').slice(0, 200), domain: member('domain', DOMAINS), type: member('type', TYPES), maturity: member('maturity', MATURITIES), favourites: params.get('favourites') === '1' ? '1' : '' };
}

export function filtersToSearch(filters, search = '') {
  const params = new URLSearchParams(search);
  const safe = parseFilters(new URLSearchParams(filters));
  for (const key of Object.keys(DEFAULT_FILTERS)) {
    const value = safe[key].trim();
    if (value) params.set(key, key === 'type' && value === 'scaffold' ? 'workbench' : value); else params.delete(key);
  }
  const query = params.toString();
  return query ? `?${query}` : '';
}

export function searchTerms(query) {
  const words = normaliseText(query).match(/[\p{L}\p{N}]+/gu) || [];
  const terms = words.filter(word => !/^(a|an|the|my|i|we|to|for|how|can|do|of|what|with|show|me|make|run)$/.test(word));
  // Punctuation and query fragments cannot turn a failed search into “all”.
  if (!terms.length && query.trim()) terms.push(normaliseText(query.trim()));
  return terms;
}

// Include figures without a catalogue tool. Prefer a full editor when
// one exists and otherwise open the figure's own lesson in Volvelle.
export function findFigures(query) {
  const terms=searchTerms(query).filter(term=>!['draw','find','sketch','visualise','visualize','figure','figures','diagram','diagrams'].includes(term));
  if(!terms.length)return [];
  const hits=[];
  for(const [title,href,detail] of Object.values(directory)){
    if(!href)continue;
    const name=normaliseText(title);
    if(terms.every(term=>name.includes(term)))hits.push({title,href,detail});
  }
  return hits;
}

export function filterCatalog(filters = DEFAULT_FILTERS, entries = SUITE_CATALOG, favourites = []) {
  const safe = parseFilters(new URLSearchParams(filters));
  const terms = searchTerms(safe.q);
  const selected = new Set(favourites);
  return entries.filter(tool => {
    if (safe.favourites && !selected.has(tool.id)) return false;
    if (safe.domain && !tool.domains.includes(safe.domain)) return false;
    if (safe.type && tool.type !== safe.type) return false;
    if (safe.maturity ? tool.maturity !== safe.maturity : tool.maturity === 'archived') return false;
    const text = normaliseText([tool.title, tool.description, tool.keywords, ...tool.domains.map(c => DOMAINS[c]), TYPES[tool.type]].join(' '));
    return terms.every(term => {
      if (/^(draw|diagram|figure|visuali[sz]e|sketch)s?$/.test(term)) return tool.figure;
      if (/^workbench(es)?$/.test(term)) return tool.type === 'scaffold';
      if (/^(workshop|model)s?$/.test(term) && terms.length === 1) return term.startsWith(tool.type);
      return text.includes(term);
    });
  });
}

// A search can ask to edit the drawing or test the decision. Carry only
// that choice, never the search text, a copy of the draft or a sample.
export function searchHref(tool, query, hostname) {
  const url = toolHref(tool, hostname);
  if (tool.id !== 'product:tree' || !query.trim()) return url;
  const q = normaliseText(query);
  if (/\b(compare|uncertain|outcomes|sensitivity|probabilities|expected value|break.even)\b/.test(q)) return url+'?focus=compare';
  return url+'?focus=source';
}

// Energy keeps its established host-local routes. Previews always stay local.
export function toolHref(tool, hostname = '') {
  const prefix = tool.source === 'lab' ? '/lab/' : tool.source === 'energy' && hostname !== 'energy.matthewgarner.me' ? '/energy/' : '/';
  return `${prefix}${tool.route}/`;
}
