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

/* Measured seconds per suite on GitHub's runner, Actions run 51544115872 (2026-12-24). */
export const CI_SECONDS = {
  'layout.mjs': 437,
  'untouched.mjs': 362,
  'check-eip.mjs': 294,
  'mobile.mjs': 272,
  'smoke.mjs': 255,
  'first-screen.mjs': 190,
  'links.mjs': 142,
  'tool-shell.mjs': 135,
  'assistant-roundtrip.mjs': 120,
  'volvelle.mjs': 114,
  'chapter.mjs': 98,
  'webkit.mjs': 85,
  'motion.mjs': 78,
  'gauge.mjs': 77,
  'energy-design-bar.mjs': 61,
  'export-fidelity.mjs': 55,
  'check.mjs': 53,
  'tool-shell-pages-1.mjs': 47,
  'tool-shell-pages-2.mjs': 41,
  'tool-shell-pages-3.mjs': 40,
  'chapter-interactions.mjs': 39,
  'timeline.mjs': 35,
  'roadmap-planning.mjs': 33,
  'suite.mjs': 31,
  'tool-shell-pages-4.mjs': 31,
  'workshop-design.mjs': 31,
  'front-door.mjs': 29,
  'lab-phone.mjs': 29,
  'paths-budget.mjs': 26,
  'recent-work.mjs': 26,
  'standard-embeds.mjs': 24,
  'pwa.mjs': 23,
  'map.mjs': 22,
  'templates.mjs': 19,
  'frequency.mjs': 17,
  'design-bar.mjs': 16,
  'case.mjs': 10,
  'identity.mjs': 8,
  'proxy.mjs': 5,
  'signal.mjs': 5,
  'pwa-upgrade.mjs': 3,
  'backup.mjs': 3,
  'lab-migration.mjs': 2,
  'lab-article-origin.mjs': 2,
};

/* Seconds per tool inside the suites long enough to split, from the same run. A split suite
   runs as several parts, each driving its own tools through the TEST_TOOLS filter, so one
   slow suite no longer sets the length of the whole run. `shared` is the checks that belong
   to no tool: exactly one part of a full run carries them. */
export const TOOL_SECONDS = {
  'layout.mjs': {"roadmap": 76, "tree": 33, "why": 31, "map": 34, "wardley": 18, "bets": 40, "gauge": 31, "timeline": 36, "case": 28, "paths": 76, "proxy": 37, "shared": 0},
  'untouched.mjs': {"roadmap": 33, "tree": 30, "why": 32, "map": 33, "wardley": 33, "bets": 31, "gauge": 29, "timeline": 28, "case": 26, "paths": 38, "proxy": 33, "premortem": 18, "shared": 0},
  'check-eip.mjs': {"tree": 31, "why": 41, "roadmap": 122, "map": 17, "wardley": 18, "timeline": 13, "bets": 23, "gauge": 17, "paths": 11, "shared": 1},
  'smoke.mjs': {"fermi": 25, "rank": 56, "roadmap": 17, "why": 10, "tree": 8, "map": 11, "gauge": 14, "flow": 8, "timeline": 38, "wardley": 20, "alarm": 11, "duel": 8, "premortem": 11, "bets": 12, "signal-vs-noise": 2, "case": 3, "paths": 6, "proxy": 10, "energy/cycles": 6, "energy/risk": 6, "energy/frequency": 4, "energy/merit-order": 3, "shared": 2},
  'mobile.mjs': {"fermi": 6, "rank": 9, "roadmap": 30, "why": 30, "tree": 25, "map": 16, "gauge": 16, "flow": 4, "timeline": 18, "wardley": 20, "alarm": 6, "duel": 3, "premortem": 8, "bets": 20, "signal-vs-noise": 16, "case": 14, "paths": 18, "proxy": 16, "energy/cycles": 4, "energy/risk": 4, "energy/frequency": 2, "energy/merit-order": 4, "shared": 0},
  'first-screen.mjs': {"fermi": 9, "rank": 9, "roadmap": 9, "why": 9, "tree": 9, "map": 9, "gauge": 9, "flow": 9, "timeline": 9, "wardley": 9, "alarm": 9, "duel": 9, "premortem": 9, "bets": 9, "signal-vs-noise": 9, "case": 9, "paths": 9, "proxy": 9, "energy/cycles": 9, "energy/risk": 9, "energy/frequency": 9, "energy/merit-order": 9, "shared": 9},
  'links.mjs': {"roadmap": 12, "tree": 14, "why": 13, "map": 12, "wardley": 12, "bets": 13, "gauge": 13, "timeline": 16, "case": 11, "paths": 14, "proxy": 15, "duel": 1, "rank": 5, "shared": 0},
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
  'front-door.mjs': 30,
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
