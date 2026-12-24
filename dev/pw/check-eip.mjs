/* Edit-in-place browser checks, one file per tool in dev/pw/eip/.

   The files run one after another in one browser, never side by side: several checks depend on timing. Each file skips
   itself unless its tool is selected, so `--tool map --suites check-eip.mjs` still drives Map alone. */
import {tally} from './_harness.mjs';
import {scope, browser, results} from './eip/_shared.mjs';

for(const name of ['tree', 'why', 'roadmap', 'map', 'wardley', 'timeline', 'bets', 'gauge', 'paths', 'module'])
  await import('./eip/' + name + '.mjs');

console.log(results.join('\n'));
await browser.close();
scope.report('check-eip', {...tally(results), min: 537});   // ~90% of 598 measured 2026-08-16; the old 480 was ~90% of 536 and the suite has grown since
