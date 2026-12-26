/* CI splits the longest suites by tool and packs the pieces into jobs from CI_SECONDS and
   TOOL_SECONDS, measured on GitHub's runner. Refresh both, and dev/pw/tool-floors.json,
   with `node dev/ci-timings.mjs <run id>` after a full run.
   Local runs use a work-stealing pool ordered by SUITE_SECONDS instead. */
export const ALL_SUITES = [
  'standard-embeds.mjs',
  'lab-article-origin.mjs',
  'lab-migration.mjs',
  'backup.mjs',
  'suite.mjs',
  'templates.mjs',
  'identity.mjs',
  'front-door.mjs',
  'steady.mjs',
  'lab-phone.mjs',
  'smoke.mjs',
  'gauge.mjs',
  'timeline.mjs',
  'check-eip.mjs',
  'tool-shell-pages-1.mjs',
  'tool-shell-pages-4.mjs',
  'links.mjs',
  'mobile.mjs',
  'pwa.mjs',
  'pwa-upgrade.mjs',
  'recent-work.mjs',
  'chapter-interactions.mjs',
  'roadmap-planning.mjs',
  'export-fidelity.mjs',
  'design-bar.mjs',
  'tool-shell-pages-2.mjs',
  'motion.mjs',
  'webkit.mjs',
  'check.mjs',
  'paths-budget.mjs',
  'map.mjs',
  'volvelle.mjs',
  'tool-shell-pages-3.mjs',
  'chapter.mjs',
  'energy-design-bar.mjs',
  'workshop-design.mjs',
  'first-screen.mjs',
  'tool-shell.mjs',
  'layout.mjs',
  'signal.mjs',
  'frequency.mjs',
  'case.mjs',
  'proxy.mjs',
  'assistant-roundtrip.mjs',
  'untouched.mjs',
];

export const WEBKIT_SUITES = ['webkit.mjs'];

/* Measured seconds per suite on GitHub's runner, Actions run 51570084316 (2026-12-24). */
export const CI_SECONDS = {
  'layout.mjs': 537,
  'untouched.mjs': 407,
  'smoke.mjs': 337,
  'mobile.mjs': 335,
  'check-eip.mjs': 327,
  'first-screen.mjs': 243,
  'links.mjs': 188,
  'tool-shell.mjs': 155,
  'chapter.mjs': 151,
  'assistant-roundtrip.mjs': 145,
  'volvelle.mjs': 136,
  'webkit.mjs': 96,
  'gauge.mjs': 83,
  'motion.mjs': 82,
  'energy-design-bar.mjs': 78,
  'check.mjs': 64,
  'export-fidelity.mjs': 62,
  'roadmap-planning.mjs': 55,
  'tool-shell-pages-1.mjs': 52,
  'recent-work.mjs': 51,
  'suite.mjs': 48,
  'tool-shell-pages-2.mjs': 46,
  'chapter-interactions.mjs': 45,
  'front-door.mjs': 45,
  'steady.mjs': 90,   // a first estimate; replace it with the next measured run
  'standard-embeds.mjs': 41,
  'timeline.mjs': 39,
  'tool-shell-pages-3.mjs': 39,
  'lab-phone.mjs': 38,
  'design-bar.mjs': 34,
  'tool-shell-pages-4.mjs': 34,
  'pwa.mjs': 33,
  'paths-budget.mjs': 32,
  'workshop-design.mjs': 31,
  'map.mjs': 25,
  'templates.mjs': 25,
  'frequency.mjs': 19,
  'case.mjs': 15,
  'identity.mjs': 12,
  'proxy.mjs': 7,
  'signal.mjs': 6,
  'backup.mjs': 4,
  'lab-migration.mjs': 4,
  'pwa-upgrade.mjs': 4,
  'lab-article-origin.mjs': 3,
};

/* Seconds per tool inside the suites long enough to split, from the same run. A split suite
   runs as several parts, each driving its own tools through the TEST_TOOLS filter, so one
   slow suite no longer sets the length of the whole run. `shared` is the checks that belong
   to no tool: exactly one part of a full run carries them. */
export const TOOL_SECONDS = {
  'layout.mjs': {"roadmap":88,"tree":36,"why":33,"map":39,"wardley":21,"bets":49,"gauge":37,"timeline":44,"case":32,"paths":114,"proxy":42,"shared":0},
  'untouched.mjs': {"roadmap":35,"tree":34,"why":38,"map":36,"wardley":40,"bets":32,"gauge":32,"timeline":30,"case":29,"paths":40,"proxy":33,"premortem":20,"shared":3},
  'check-eip.mjs': {"tree":42,"why":47,"roadmap":124,"map":18,"wardley":21,"timeline":14,"bets":26,"gauge":17,"paths":13,"shared":2},
  'smoke.mjs': {"fermi":29,"rank":56,"roadmap":19,"why":11,"tree":10,"map":12,"gauge":14,"flow":15,"timeline":56,"wardley":19,"alarm":13,"duel":8,"premortem":11,"bets":12,"signal-vs-noise":3,"case":4,"paths":7,"proxy":11,"energy/cycles":6,"energy/risk":8,"energy/frequency":4,"energy/merit-order":4,"shared":4},
  'mobile.mjs': {"fermi":6,"rank":10,"roadmap":35,"why":34,"tree":28,"map":17,"gauge":17,"flow":4,"timeline":23,"wardley":22,"alarm":8,"duel":3,"premortem":8,"bets":23,"signal-vs-noise":17,"case":15,"paths":23,"proxy":19,"energy/cycles":5,"energy/risk":5,"energy/frequency":2,"energy/merit-order":5,"shared":2},
  'first-screen.mjs': {"fermi":11,"rank":10,"roadmap":11,"why":11,"tree":11,"map":13,"gauge":10,"flow":10,"timeline":15,"wardley":13,"alarm":9,"duel":9,"premortem":10,"bets":13,"signal-vs-noise":9,"case":10,"paths":11,"proxy":8,"energy/cycles":10,"energy/risk":10,"energy/frequency":9,"energy/merit-order":11,"shared":9},
  'links.mjs': {"roadmap":17,"tree":18,"why":17,"map":15,"wardley":13,"bets":18,"gauge":14,"timeline":18,"case":16,"paths":16,"proxy":17,"duel":2,"rank":6,"shared":0},
};

/* Parts aim for this many seconds. One tool is never divided, so a tool that takes longer sets the pace. */
export const PART_SECONDS = 90;

/* The free plan runs 20 jobs at once, and a pull-request run and a main run can overlap. */
export const MAX_CI_JOBS = 12;

/* Suites running side by side in one job. GitHub's runner has four cores and these suites mostly wait on timers. */
export const CI_LANES = 3;

/* Work that measures frames or response times as they happen, by suite: every tool ('all') or the named ones,
   which then get a part of their own. In CI it runs alone, before its job starts other pieces side by side,
   so a busy neighbour cannot change what it measures. */
export const SOLO = {'motion.mjs': 'all', 'paths-budget.mjs': 'all', 'smoke.mjs': ['rank']};

/* How long a job takes: its solo work in turn, then the rest across the lanes. */
export function jobSeconds(units){
  const solo = units.filter(u => u.solo), rest = units.filter(u => !u.solo), sum = list => list.reduce((n, u) => n + u.seconds, 0);
  return sum(solo) + Math.max(0, sum(rest) / CI_LANES, ...rest.map(u => u.seconds));
}

const heaviestFirst = seconds => (a, b) => seconds(b) - seconds(a) || (a < b ? -1 : a > b ? 1 : 0);

/* Longest-first into `count` bins, always the least loaded; deterministic for any input order. */
function pack(items, count, seconds){
  const bins = Array.from({length: count}, () => ({load: 0, items: []}));
  for(const item of items){
    const bin = bins.reduce((best, b) => b.load < best.load ? b : best);
    bin.items.push(item);
    bin.load += seconds(item);
  }
  return bins.filter(b => b.items.length);
}

/* One schedulable piece of work: a whole suite, or some of a long suite's tools.
   `tools` is the TEST_TOOLS filter (null runs everything) and `shared` asks a filtered run for the
   checks that belong to no tool. `selected` is a pull request's affected tools; empty means a full run. */
export function suiteUnits(suite, selected = [], {seconds = CI_SECONDS, toolSeconds = TOOL_SECONDS, supported} = {}){
  if(typeof seconds[suite] !== 'number') throw new Error('No CI seconds for suite ' + suite);
  const full = !selected.length;
  const tools = supported && (full ? supported : supported.filter(t => selected.includes(t)));
  const alone = SOLO[suite];
  const whole = {suite, tools: full || !tools?.length ? null : [...tools], shared: false, solo: !!alone, seconds: seconds[suite]};
  const times = toolSeconds[suite];
  if(!times || !tools?.length) return [whole];
  for(const t of tools) if(typeof times[t] !== 'number') throw new Error('No CI seconds for ' + t + ' in ' + suite);
  const cost = t => times[t], sum = list => list.reduce((n, t) => n + cost(t), 0);
  const quiet = Array.isArray(alone) ? tools.filter(t => alone.includes(t)) : [];
  const others = tools.filter(t => !quiet.includes(t));
  const bins = others.length ? pack([...others].sort(heaviestFirst(cost)), Math.min(others.length, Math.ceil(sum(others) / PART_SECONDS)), cost) : [];
  const parts = [...bins.map(b => b.items), ...(quiet.length ? [quiet] : [])];
  return parts.map((items, i) => {
    const shared = full && i === 0;
    return {suite, ...(parts.length > 1 && {part: (i + 1) + '/' + parts.length}), tools: full && parts.length === 1 ? null : [...items].sort(),
      shared: shared && parts.length > 1, solo: items === quiet || alone === 'all', seconds: sum(items) + (shared ? times.shared ?? 0 : 0)};
  });
}

export const unitName = unit => unit.suite + (unit.part ? ' [' + unit.part + ']' : '');

/* WebKit needs system libraries that Chromium does not, so its suites share one job with the portable
   reader checks (PORTABLE_SECONDS of work, run in that job's other lanes). */
export const PORTABLE_SECONDS = 145;

/* Longest-first, each unit to the least-loaded job among those it does not make the slowest. Enough jobs that each lane holds about
   PART_SECONDS, up to the limit. */
export function packUnits(units, maxJobs = MAX_CI_JOBS){
  if(!units.length) return [];
  const webkit = units.filter(u => WEBKIT_SUITES.includes(u.suite));
  const rest = units.filter(u => !WEBKIT_SUITES.includes(u.suite));
  const weight = u => u.seconds * (u.solo ? CI_LANES : 1);   // solo work holds every lane
  const order = [...rest].sort((a, b) => weight(b) - weight(a) || (unitName(a) < unitName(b) ? -1 : 1));
  const total = rest.reduce((n, u) => n + weight(u), 0);
  const count = Math.min(maxJobs - (webkit.length ? 1 : 0), rest.length, Math.ceil(total / (PART_SECONDS * CI_LANES)));
  const jobs = Array.from({length: count}, () => []);
  const load = job => job.reduce((n, u) => n + weight(u), 0);
  for(const unit of order){
    const slowest = Math.max(...jobs.map(jobSeconds));
    let best = null;
    for(const job of jobs){
      const score = [Math.max(slowest, jobSeconds([...job, unit])), load(job)];
      if(!best || score[0] < best.score[0] || (score[0] === best.score[0] && score[1] < best.score[1])) best = {job, score};
    }
    best.job.push(unit);
  }
  const filled = jobs.filter(j => j.length).sort((a, b) => jobSeconds(b) - jobSeconds(a));
  return webkit.length ? [webkit, ...filled] : filled;
}

/* Local ordering hints, not CI budgets. CI packing uses the measured run above. */
export const SUITE_SECONDS = {
  'standard-embeds.mjs': 30,
  'lab-article-origin.mjs': 10,
  'lab-migration.mjs': 10,
  'backup.mjs': 10,
  'suite.mjs': 30, // Initial consolidation journey hint; revise from measured gate.
  'recent-work.mjs': 60,
  'front-door.mjs': 30, 'steady.mjs': 90,
  'lab-phone.mjs': 15,
  'templates.mjs': 20,
  // Initial ordering hints for the design-bar regressions; refine from the complete gate.
  'identity.mjs': 12, 'design-bar.mjs': 10, 'energy-design-bar.mjs': 12, 'workshop-design.mjs': 25, 'first-screen.mjs': 50, 'tool-shell.mjs': 110, 'tool-shell-pages-1.mjs': 70, 'tool-shell-pages-2.mjs': 70, 'tool-shell-pages-3.mjs': 70, 'tool-shell-pages-4.mjs': 90,
  // Initial ordering hints for Chapter; update from the first complete gate run.
  'chapter.mjs': 45, 'chapter-interactions.mjs': 20, 'roadmap-planning.mjs': 25, 'timeline.mjs': 20, 'export-fidelity.mjs': 50,
  'smoke.mjs': 147, 'check-eip.mjs': 208, 'paths-budget.mjs': 28, 'mobile.mjs': 170, 'motion.mjs': 56,
  'layout.mjs': 103, 'webkit.mjs': 56, 'gauge.mjs': 27, 'check.mjs': 30,
  'pwa.mjs': 15, 'pwa-upgrade.mjs': 4, 'signal.mjs': 4, 'map.mjs': 5, 'volvelle.mjs': 7, 'case.mjs': 3, 'proxy.mjs': 6, 'assistant-roundtrip.mjs': 60, 'untouched.mjs': 200, 'links.mjs': 134,
'frequency.mjs': 10,
};
