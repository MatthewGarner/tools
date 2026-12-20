/* Public catalogue metadata. Model state and storage never enter discovery URLs. */
export const DOMAINS = { product: 'Product', energy: 'Energy', teams: 'Teams & organisations', systems: 'Systems', ideas: 'Ideas' };
export const TYPES = { artefact: 'Artefact', calculator: 'Calculator', model: 'Model', workshop: 'Workshop', scaffold: 'Workbench', binder: 'Decision record' };
export const MATURITIES = { established: 'Established', experimental: 'Experimental', archived: 'Archived' };

/* The front door's rooms (`room`), the five jobs an instrument does (`job`) and which entries are
   pictured there (`featured`, an order number within its room). Lab entries get theirs from
   dev/generate-catalogue.mjs with the rest of the Lab block. The front page is generated from these. */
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

// Keep tool IDs, routes, shell names and favourite keys stable. A figure is
// a capability of an entry, independent of how the tool works.
const figures = {
  tree:'Decision tree', why:'Opportunity tree', map:'Assumption map',
  wardley:'Wardley map', paths:'Conditional plan', case:'Decision brief',
  bets:'Portfolio of bets', roadmap:'Roadmap', timeline:'Timeline',
};
const methods = {
  ...figures, rank:'Prioritisation', duel:'Pairwise ranking', fermi:'Fermi estimation',
  gauge:'Group estimates', proxy:'Metric pressure test',
};
const product = [
  ['roadmap', 'Roadmap', 'Arrange work across now, next and later, set WIP limits and export the plan.', 'artefact', 'planning priorities portfolio'],
  ['timeline', 'Timeline', 'Map milestones with P50 to P90 ranges and dependencies. Compare how the plan has moved.', 'artefact', 'planning dates p50 p90 risk'],
  ['bets', 'Bets', 'Compare stakes, odds and payoffs across a portfolio of bets.', 'artefact', 'probability expected value concentration'],
  ['rank', 'Rank', 'Rank initiatives and see which ranks stay stable when the weights and scores vary.', 'calculator', 'prioritisation priorities decision sensitivity work capacity'],
  ['duel', 'Duel', 'Compare options in pairs when the list is too long to rank at once.', 'workshop', 'prioritisation priorities pairwise comparison'],
  ['map', 'Map', 'Place assumptions or other items on two axes and read the zone each one lands in.', 'artefact', 'matrix quadrants prioritisation'],
  ['tree', 'Tree', 'Draw a decision tree with ranges for probabilities and payoffs. The tool calculates the expected value of each option.', 'artefact', 'decision uncertainty risk'],
  ['why', 'Why', 'Write one tree of outcomes, opportunities, solutions and assumptions. See it as a Causal Tree or a Delivery Lens.', 'artefact', 'strategy evidence outcomes opportunities solutions ost'],
  ['wardley', 'Wardley', 'Map a value chain and its evolution to decide what to build, buy or commoditise.', 'artefact', 'strategy dependency mapping'],
  ['premortem', 'Premortem', 'Assume a project failed. List the reasons, estimate each risk and choose actions.', 'workshop', 'risk expected value register'],
  ['fermi', 'Fermi', 'Estimate a quantity from ranges and see which inputs matter most.', 'calculator', 'estimation uncertainty sensitivity'],
  ['gauge', 'Gauge', 'Collect private estimates from a group, compare the ranges and run a second round.', 'workshop', 'delphi estimation calibration group private estimates consensus'],
  ['alarm', 'Alarm', 'See how the base rate changes the share of alarms that are false.', 'model', 'probability false positives monitoring bayes'],
  ['flow', 'Flow', 'See how work in progress, throughput and demand change waiting time.', 'model', 'queues capacity little law'],
  ['signal-vs-noise', 'Signal vs noise', 'Respond to results that change at random and see how your actions add variation.', 'model', 'deming tampering regression mean'],
  ['paths', 'Paths', 'Show the open questions in a plan, and the work that each answer adds or removes.', 'artefact', 'decision learning uncertainty options work backwards ripple branches'],
  ['proxy', 'Proxy Hunt', 'Test whether pressure on a metric can harm the outcome that it serves.', 'artefact', 'measurement incentives goodhart proxy target'],
  ['case', 'Case file', 'Collect tool links, a decision question and a verdict in one case.', 'binder', 'evidence decision exhibits record reasoning'],
].map(([route, title, description, type, keywords]) => {
  const id = `product:${route}`;
  return { id, route, title, description, type, keywords, domains: ['alarm','flow','signal-vs-noise','why','wardley'].includes(route)?['product','systems']:['product'], maturity: 'established', status: 'active', source: 'product',
    room: jobOf[id] ? 'instrument' : 'model', ...(jobOf[id] ? { job: jobOf[id] } : {}), ...(FEATURED[id] ? { featured: FEATURED[id] } : {}) };
});

const energy = [
  ['cycles', 'Cycle budget', "A battery's life: what one cycle costs each year, and whether wear or the warranty sets that price.", 'calculator', 'battery bess degradation storage warranty cycle augmentation'],
  ['risk', 'Risk transfer', 'Compare merchant, floor, toll and insure as payoffs on the same uncertain year.', 'model', 'battery bess revenue contract route market'],
  ['frequency', 'Frequency & inertia', 'Trip a generator. See the effect of inertia, RoCoF and battery response.', 'model', 'battery bess grid rocof response'],
  ['merit-order', 'Merit order', 'A day of power prices: which plant sets each hour, and what a battery earns buying cheap and selling dear.', 'model', 'electricity market dispatch supply battery storage price'],
].map(([route, title, description, type, keywords]) => ({ id: `energy:${route}`, route, title, description, type, keywords, domains: ['energy'], maturity: 'established', status: 'active', source: 'energy', room: 'model' }));

// lab-catalogue:start
const lab = [
  {"id":"lab:authority","route":"authority","title":"Decision authority","description":"Move information and authority. See which decisions wait or conflict.","type":"model","keywords":"authority KNOW → DECIDE → CONSEQUENCE","domains":["teams","systems"],"maturity":"experimental","status":"active","source":"lab","room":"model"},
  {"id":"lab:context","route":"context","title":"Report context","description":"Carry facts through three reports. See which omission changes a decision.","type":"model","keywords":"context FACT → SUMMARY → DECISION","domains":["teams","systems"],"maturity":"experimental","status":"active","source":"lab","room":"model","featured":6},
  {"id":"lab:consistency","route":"consistency","title":"Team consistency","description":"Choose what teams standardise. Compare handoffs with local workarounds.","type":"model","keywords":"consistency LOCAL FIT / SHARED INTERFACES","domains":["teams","systems"],"maturity":"experimental","status":"active","source":"lab","room":"model"},
  {"id":"lab:alignment","route":"alignment","title":"Plan alignment","description":"Disturb an agreed plan. See the different reasoning under it.","type":"model","keywords":"alignment SAME PLAN / DIFFERENT REASONS","domains":["teams","product"],"maturity":"experimental","status":"active","source":"lab","room":"model"},
  {"id":"lab:possibilities","route":"possibilities","title":"Work prerequisites","description":"Do available work, or remove what blocks better options. See the options change.","type":"model","keywords":"possibilities ENABLE → OPEN → DELIVER","domains":["teams","product"],"maturity":"experimental","status":"active","source":"lab","room":"model"},
  {"id":"lab:clocks","route":"clocks","title":"Organisation clocks","description":"Move discovery, review, funding and delivery windows. See when evidence can change work.","type":"model","keywords":"clocks LEARN → REVIEW → FUND → ACT","domains":["teams","systems"],"maturity":"experimental","status":"active","source":"lab","room":"model"},
  {"id":"lab:commitment","route":"commitment","title":"Commitment spiral","description":"Test whether too many promises reduce the ability of a team to deliver.","type":"model","keywords":"commitment Demand → pressure → rework","domains":["teams","systems"],"maturity":"experimental","status":"active","source":"lab","room":"model","featured":3},
  {"id":"lab:teams","route":"teams","title":"Team boundaries","description":"Move capabilities across team boundaries. See the work take a different route.","type":"model","keywords":"teams Capability → boundary → work","domains":["teams"],"maturity":"experimental","status":"active","source":"lab","room":"model","featured":5},
  {"id":"lab:exploration","route":"exploration","title":"Exploration versus delivery","description":"Spend limited effort learning about the problem or building a response.","type":"model","keywords":"exploration LEARN / BUILD","domains":["product","teams"],"maturity":"archived","status":"archived","source":"lab","room":"model","archiveReason":"This allocation model is being reconsidered around hypotheses and evidence."},
  {"id":"lab:flexibility","route":"flexibility","title":"Battery flexibility","description":"Make battery promises before you see later prices and offers.","type":"model","keywords":"flexibility Power · energy · promises battery bess decisions energy","domains":["energy","systems"],"maturity":"experimental","status":"active","source":"lab","room":"model"},
  {"id":"lab:delay","route":"delay","title":"Feedback delay","description":"Keep a level steady when the instrument shows an earlier level.","type":"model","keywords":"delay Move now → see later","domains":["systems"],"maturity":"experimental","status":"active","source":"lab","room":"model","featured":4},
  {"id":"lab:exceptions","route":"exceptions","title":"Exception upkeep","description":"Accept an exception. See the upkeep it adds in later quarters.","type":"model","keywords":"exceptions TAILORED → STANDARD → RETIRED","domains":["teams","systems"],"maturity":"experimental","status":"active","source":"lab","room":"model"},
  {"id":"lab:knowledge","route":"knowledge","title":"Specialist cover","description":"Move a coaching period before or after a specialist is absent.","type":"model","keywords":"knowledge Coach now / capacity later","domains":["teams"],"maturity":"experimental","status":"active","source":"lab","room":"model"},
  {"id":"lab:local","route":"local","title":"Local wins, collective losses","description":"Change one team’s action and watch who absorbs the consequences.","type":"model","keywords":"local OWN / SHARED / EFFECTS","domains":["teams","systems"],"maturity":"archived","status":"archived","source":"lab","room":"model","archiveReason":"The fixed payoff assumptions carry too much of the lesson in this version."},
  {"id":"lab:predictions","route":"predictions","title":"Forecast feedback","description":"Participants act on a shared forecast. Their actions change the price it predicts.","type":"model","keywords":"predictions FORECAST → RESPONSE → PRICE","domains":["systems"],"maturity":"experimental","status":"active","source":"lab","room":"model"},
  {"id":"lab:accuracy","route":"accuracy","title":"Forecast accuracy","description":"Keep the forecast accuracy the same. Change the decisions.","type":"model","keywords":"accuracy SAME ERRORS / DIFFERENT LOSS battery bess decisions energy","domains":["energy","product"],"maturity":"experimental","status":"active","source":"lab","room":"model"},
  {"id":"lab:reliability","route":"reliability","title":"Dependency reliability","description":"Build a dependency map. See which failures a backup covers.","type":"model","keywords":"reliability Primary + backup → service","domains":["systems"],"maturity":"experimental","status":"active","source":"lab","room":"model"},
  {"id":"lab:adoption","route":"adoption","title":"Adoption network","description":"A change can be useful only when enough other people use it.","type":"model","keywords":"adoption WHO SWITCHES FIRST?","domains":["product","systems"],"maturity":"experimental","status":"active","source":"lab","room":"model"},
  {"id":"lab:reframe","route":"reframe","title":"Reframing workbench","description":"Describe the same problem in different ways. See which next move each way gives.","type":"scaffold","keywords":"reframe One situation / several frames","domains":["ideas"],"maturity":"experimental","status":"active","source":"lab","room":"workbench"},
  {"id":"lab:mixer","route":"mixer","title":"Possibility mixer","description":"Combine ingredients and map your concepts. Find the spaces that you have not explored.","type":"scaffold","keywords":"mixer COMBINE → MAP → DEVELOP","domains":["ideas"],"maturity":"experimental","status":"active","source":"lab","room":"workbench"},
  {"id":"lab:constraints","route":"constraints","title":"Constraint playground","description":"Imagine that a limit changes. Bring the useful part back to the real situation.","type":"scaffold","keywords":"constraints REMOVE / REVERSE / EXAGGERATE","domains":["ideas"],"maturity":"experimental","status":"active","source":"lab","room":"workbench"},
  {"id":"lab:analogy","route":"analogy","title":"Analogy workshop","description":"Borrow a mechanism from another field. Find where the comparison fails.","type":"scaffold","keywords":"analogy Source ↔ situation","domains":["ideas"],"maturity":"experimental","status":"active","source":"lab","room":"workbench"},
  {"id":"lab:interventions","route":"interventions","title":"Intervention workbench","description":"Choose a causal relationship to change. State the observation that you expect.","type":"scaffold","keywords":"interventions CLAIM → TEST → LEARN","domains":["ideas","systems"],"maturity":"experimental","status":"active","source":"lab","room":"workbench"},
  {"id":"lab:answers","route":"answers","title":"Three genuinely different answers","description":"Generate alternatives with different mechanisms before comparing them.","type":"scaffold","keywords":"answers ANSWER A / B / WILDCARD","domains":["ideas"],"maturity":"archived","status":"merged","source":"lab","room":"workbench","archiveReason":"Three Answers now shares alternatives, borrowed strengths and comparison criteria in the Alternatives workbench.","mergedInto":"objections"},
  {"id":"lab:objections","route":"objections","title":"Alternatives workbench","description":"Start with an idea, an objection or a disagreement. Compare different ways to make it work.","type":"scaffold","keywords":"objections OPTIONS → COMPARE → TEST","domains":["ideas"],"maturity":"experimental","status":"active","source":"lab","room":"workbench"},
  {"id":"lab:territory","route":"territory","title":"Unexplored territory","description":"Map ideas by needs and mechanisms. Investigate empty combinations.","type":"scaffold","keywords":"territory NEEDS × MECHANISMS","domains":["ideas"],"maturity":"archived","status":"merged","source":"lab","room":"workbench","archiveReason":"Territory now maps the same concepts that you generate and develop in Possibility mixer.","mergedInto":"mixer"},
  {"id":"lab:scenes","route":"scenes","title":"Scene-first invention","description":"Invent for one person at one moment, with partial information.","type":"scaffold","keywords":"scenes BEFORE → MOMENT → AFTER","domains":["ideas"],"maturity":"experimental","status":"active","source":"lab","room":"workbench"},
  {"id":"lab:family","route":"family","title":"Idea family tree","description":"Keep alternatives connected without losing their differences.","type":"scaffold","keywords":"family PARENT → BRANCH → COMBINATION","domains":["ideas"],"maturity":"archived","status":"merged","source":"lab","room":"workbench","archiveReason":"Branching and ancestry now live inside the working tools. Copy Family Tree work into Alternatives to keep developing its branches.","mergedInto":"objections"},
  {"id":"lab:questions","route":"questions","title":"Questions before answers","description":"Expand the questions that could open different approaches.","type":"scaffold","keywords":"questions FACT / CAUSE / VALUE / DESIGN","domains":["ideas"],"maturity":"archived","status":"merged","source":"lab","room":"workbench","archiveReason":"Questions now connect directly to frames in the Reframing workbench.","mergedInto":"reframe"},
  {"id":"lab:disagreement","route":"disagreement","title":"Productive disagreement","description":"Protect the useful intentions inside two opposing proposals.","type":"scaffold","keywords":"disagreement TWO BENEFITS / A NEW APPROACH","domains":["ideas"],"maturity":"archived","status":"merged","source":"lab","room":"workbench","archiveReason":"Disagreement now carries protected intentions into the shared Alternatives workbench.","mergedInto":"objections"},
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
  method: tool.source === 'product' ? methods[tool.route] || tool.title : tool.title,
  figure: tool.source === 'product' && Object.hasOwn(figures,tool.route),
  keywords: [tool.keywords, INTENT_TERMS[tool.id], tool.type].join(' '),
}));
export const DEFAULT_FILTERS = Object.freeze({ q: '', domain: '', type: '', maturity: '', favourites: '' });

export function normaliseText(value) {
  return String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase('en').replace(/[’‘]/g, "'");
}

export function parseFilters(search = '') {
  const params = new URLSearchParams(search);
  const member = (name, choices) => Object.hasOwn(choices, params.get(name)) ? params.get(name) : '';
  return { q: (params.get('q') ?? '').slice(0, 200), domain: member('domain', DOMAINS), type: member('type', TYPES), maturity: member('maturity', MATURITIES), favourites: params.get('favourites') === '1' ? '1' : '' };
}

export function filtersToSearch(filters, search = '') {
  const params = new URLSearchParams(search);
  const safe = parseFilters(new URLSearchParams(filters));
  for (const key of Object.keys(DEFAULT_FILTERS)) {
    const value = safe[key].trim();
    if (value) params.set(key, value); else params.delete(key);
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

export function filterCatalog(filters = DEFAULT_FILTERS, entries = SUITE_CATALOG, favourites = []) {
  const safe = parseFilters(new URLSearchParams(filters));
  const terms = searchTerms(safe.q);
  const selected = new Set(favourites);
  return entries.filter(tool => {
    if (safe.favourites && !selected.has(tool.id)) return false;
    if (safe.domain && !tool.domains.includes(safe.domain)) return false;
    if (safe.type && tool.type !== safe.type) return false;
    if (safe.maturity ? tool.maturity !== safe.maturity : tool.maturity === 'archived') return false;
    const text = normaliseText([tool.method, tool.title, tool.description, tool.keywords, ...tool.domains.map(c => DOMAINS[c]), TYPES[tool.type]].join(' '));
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
