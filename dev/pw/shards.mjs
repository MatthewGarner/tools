/* CI packs the suites into jobs from CI_SECONDS, measured on GitHub's runner.
   Refresh the numbers with `node dev/ci-timings.mjs <run id>` after a full run.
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
  'tool-shell-pages-3.mjs',
  'chapter.mjs',
  'energy-design-bar.mjs',
  'workshop-design.mjs',
  'first-screen.mjs',
  'tool-shell.mjs',
  'layout.mjs',
  'signal.mjs',
  'intraday-export.mjs',
  'frequency.mjs',
  'case.mjs',
  'proxy.mjs',
  'assistant-roundtrip.mjs',
  'untouched.mjs',
];

export const WEBKIT_SUITES = ['webkit.mjs'];

/* Measured seconds per suite on GitHub's runner, Actions run 48401069761 (2026-12-09). */
export const CI_SECONDS = {
  'layout.mjs': 436,
  'untouched.mjs': 397,
  'smoke.mjs': 317,
  'check-eip.mjs': 314,
  'links.mjs': 303,
  'mobile.mjs': 297,
  'first-screen.mjs': 194,
  'assistant-roundtrip.mjs': 136,
  'tool-shell.mjs': 122,
  'energy-design-bar.mjs': 86,
  'webkit.mjs': 83,
  'chapter.mjs': 83,
  'motion.mjs': 76,
  'gauge.mjs': 71,
  'export-fidelity.mjs': 50,
  'tool-shell-pages-4.mjs': 50,
  'check.mjs': 49,
  'tool-shell-pages-1.mjs': 48,
  'tool-shell-pages-3.mjs': 35,
  'standard-embeds.mjs': 34,
  'tool-shell-pages-2.mjs': 34,
  'chapter-interactions.mjs': 34,
  'roadmap-planning.mjs': 50, // Initial estimate until the first full CI run.
  'suite.mjs': 31,
  'front-door.mjs': 29,
  'timeline.mjs': 24,
  'paths-budget.mjs': 24,
  'recent-work.mjs': 22,
  'pwa.mjs': 22,
  'map.mjs': 21,
  'templates.mjs': 20,
  'lab-phone.mjs': 17,
  'design-bar.mjs': 16,
  'workshop-design.mjs': 15,
  'frequency.mjs': 11,
  'case.mjs': 10,
  'identity.mjs': 9,
  'intraday-export.mjs': 9,
  'signal.mjs': 4,
  'proxy.mjs': 4,
  'lab-article-origin.mjs': 3,
  'backup.mjs': 3,
  'pwa-upgrade.mjs': 3,
  'lab-migration.mjs': 2,
};

/* The free plan runs 20 jobs at once, and a pull-request run and a main run can overlap. */
export const MAX_CI_JOBS = 12;

/* Longest-first packing into the least-loaded job; deterministic for any input order. */
export function packSuites(suites, seconds = CI_SECONDS, maxJobs = MAX_CI_JOBS){
  if(!suites.length) return [];
  for(const s of suites)
    if(typeof seconds[s] !== 'number') throw new Error('No CI seconds for suite ' + s);
  const total = suites.reduce((n, s) => n + seconds[s], 0);
  const longest = Math.max(...suites.map(s => seconds[s]));
  const count = Math.min(maxJobs, suites.length, Math.ceil(total / longest) + 1);
  const jobs = Array.from({length: count}, () => ({load: 0, suites: []}));
  const order = [...suites].sort((a, b) => seconds[b] - seconds[a] || (a < b ? -1 : a > b ? 1 : 0));
  for(const s of order){
    const job = jobs.reduce((best, j) => j.load < best.load ? j : best);
    job.suites.push(s);
    job.load += seconds[s];
  }
  return jobs.sort((a, b) => b.load - a.load).map(j => j.suites);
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
  'pwa.mjs': 15, 'pwa-upgrade.mjs': 4, 'signal.mjs': 4, 'map.mjs': 5, 'case.mjs': 3, 'proxy.mjs': 6, 'assistant-roundtrip.mjs': 60, 'untouched.mjs': 200, 'links.mjs': 134,
  'intraday-export.mjs': 24, 'frequency.mjs': 10,
};
