/* Scaffold-parity gate: every tool page must carry the PWA head block. A page once
   shipped without it (the "wardley shipped unstyled" class of bug), so this makes the
   invariant self-enforcing at node-test time instead of relying on a Playwright pass
   to catch it. Reference shape: timeline/index.html for the tools origin,
   energy/merit-order/index.html for the energy origin (own
   manifest link, apple-touch-icon, ../ prefixed on energy). Kept to what's
   genuinely required of every tool — not over-fit to any one tool's extras. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';
import {TOOL_DIRS, ENERGY_TOOL_DIRS, BINDERS, ENERGY_INSTRUMENTS} from './tool-dirs.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const read = p => readFileSync(join(ROOT, p), 'utf8');

function assertScaffold(html, who, manifestHref){
  assert.match(html, new RegExp('<link rel="manifest" href="' + manifestHref.replace(/\./g, '\\.') + '"'),
    who + ': missing rel="manifest" href="' + manifestHref + '"');
  assert.match(html, /<link rel="apple-touch-icon" href="[^"]+">/, who + ': missing apple-touch-icon');
  assert.match(html, /<meta name="theme-color"[^>]*>/, who + ': missing at least one theme-color meta');
  assert.match(html, /<meta name="apple-mobile-web-app-capable" content="yes">/,
    who + ': missing apple-mobile-web-app-capable');
  assert.match(html, /<script src="[^"]*\/pwa\.js" defer><\/script>/, who + ': missing the SW registration (pwa.js)');
}

test('every tools-origin page carries the PWA head block', () => {
  for(const dir of TOOL_DIRS)
    assertScaffold(read(dir + '/index.html'), dir, '/manifest.webmanifest');
});

test('every energy-origin page carries the PWA head block', () => {
  for(const dir of ENERGY_TOOL_DIRS)
    assertScaffold(read('energy/' + dir + '/index.html'), 'energy/' + dir, '../manifest.webmanifest');
});

/* Header anatomy (2026-12-07): no tool page carries a kicker line above its title, and none
   calls paintKicker. The one exception is the Case file binder, which keeps its kicker. */
const KICKER_SLOT = /<p class="kicker"/;
test('no tools-origin page has a kicker slot or a paintKicker call, except the Case file binder', () => {
  for(const dir of TOOL_DIRS){
    const html = read(dir + '/index.html');
    if(dir==='timeline')assert.match(html, /data-visual-family="observatory"/);
    if(BINDERS.includes(dir)){
      assert.match(html, /<p class="kicker" id="kicker"><span class="num">Binder<\/span> — /, dir + ': the binder keeps its kicker');
      assert.match(read(dir+'/index.html'),/data-visual-family="chapter-review"/);
      assert.match(read(dir+'/render.js'),/m\.decision\|\|m\.unresolved/);
      continue;
    }
    assert.doesNotMatch(html, KICKER_SLOT, dir + ': a tool page has no kicker slot above its h1');
    assert.doesNotMatch(read(dir + '/app.js'), /paintKicker|\$\('kicker'\)/, dir + ': app.js must not paint a kicker');
  }
  assert.doesNotMatch(read('assets/verdict.js'), /paintKicker|vkick/, 'the shared painter no longer has a kicker or a Verdict eyebrow');
});

test('every tools-origin page carries exactly one primary button', () => {
  for(const dir of TOOL_DIRS){
    const html = read(dir + '/index.html');
    // Reader-facing metrics are optional: structural counts do not justify a
    // mandatory strip in every tool or export. Primary-action hierarchy does.
    /* Red discipline: the brand fill is the page's ONE forward action. Several
       tools are multi-surface (gauge's console, premortem's wizard) and those
       surfaces are mutually exclusive, so the cap is per surface, not per file
       — hence a ceiling rather than an equality. */
    const primaries = (html.match(/class="btn[^"]*\bprimary\b/g) || []).length;
    assert.ok(primaries >= 1, dir + ': no .btn.primary — every page needs one forward action');
    assert.ok(primaries <= 4, dir + ': ' + primaries + ' primary buttons is past any surface count');
  }
});

/* Swiss 6c — the same anatomy on the energy origin, in the ember ink, plus the
   two things that origin adds and the tools origin doesn't have: a masthead and
   a nav that prints the whole series on every page. A nav row is exactly the
   sort of markup that gets hand-copied and quietly drifts (one page missing an
   instrument, or two pages disagreeing about the order), so it is a gate. */
const energyPage = dir => read('energy/' + dir + '/index.html');
const ALL_ENERGY = [...ENERGY_TOOL_DIRS, null];   // null = the energy landing
const anyEnergyPage = dir => dir ? energyPage(dir) : read('energy/index.html');

test('the E-series numbering is contiguous, collision-free and covers the origin', () => {
  assert.deepEqual(Object.keys(ENERGY_INSTRUMENTS).sort(), [...ENERGY_TOOL_DIRS].sort(),
    'ENERGY_INSTRUMENTS must name every energy tool, and only those');
  assert.deepEqual(Object.values(ENERGY_INSTRUMENTS),
    ENERGY_TOOL_DIRS.map((_, i) => 'E' + (i + 1)),
    'the E-numbers must run E1..EN in the order ENERGY_TOOL_DIRS lists them');
});

test('every energy page has shared navigation; instruments retain their ordered local series', () => {
  for(const dir of ALL_ENERGY){
    const html = anyEnergyPage(dir);
    const who = 'energy/' + (dir || 'index.html');
    assert.match(html, /<div class="mg-masthead" role="banner">/, who + ': no shared masthead');
    assert.match(html, /<a data-suite-link="explore" href="https:\/\/tools\.matthewgarner\.me\/">Tools Lab<\/a>/, who + ': the shared masthead must link back to Tools Lab');
    /* every page lists every instrument, numbered, in the canonical order */
    const nav = (html.match(/<nav class="series"[\s\S]*?<\/nav>/) || [''])[0];
    if(!dir){ assert.equal(nav, '', 'catalogue rows replace the duplicate series nav'); continue; }
    assert.ok(nav, who + ': no series nav');
    const rows = [...nav.matchAll(/href="[^"]*?([a-z-]+)\/"([^>]*)><span class="enum">(E\d+)<\/span>/g)];
    assert.deepEqual(rows.map(r => r[1]), ENERGY_TOOL_DIRS, who + ': nav order/contents drifted');
    assert.deepEqual(rows.map(r => r[3]), ENERGY_TOOL_DIRS.map(d => ENERGY_INSTRUMENTS[d]),
      who + ': nav numbers drifted from ENERGY_INSTRUMENTS');
    const current = rows.filter(r => r[2].includes('aria-current="page"')).map(r => r[1]);
    assert.deepEqual(current, dir ? [dir] : [],
      who + ': exactly its own row is aria-current (the landing marks none)');
  }
});

test('every energy tool page carries the metrics row and one verdict, and no kicker', () => {
  for(const dir of ENERGY_TOOL_DIRS){
    const html = energyPage(dir), who = 'energy/' + dir;
    assert.doesNotMatch(html, KICKER_SLOT, who + ': an Energy page has no kicker slot');
    assert.match(html, /<div class="metrics" id="metrics"/, who + ': missing the metrics row');
    assert.match(html, /<div class="verdict-block" id="verdict"/, who + ': missing the verdict block');
    assert.equal((html.match(/class="verdict-block"/g) || []).length, 1, who + ': more than one verdict block');
    assert.match(html, /<section class="family"/, who + ': missing the ember-series family strip');
    // The shared identity owns the footer; its contract lives in identity.test.mjs.
    const js = read('energy/' + dir + '/app.js');
    assert.doesNotMatch(js, /paintKicker|\$\('kicker'\)/, who + ': app.js must not paint a kicker');
  }
});

test('every energy page links the shared origin chrome', () => {
  for(const dir of ALL_ENERGY){
    const html = anyEnergyPage(dir);
    assert.match(html, /<link rel="stylesheet" href="(?:\/|\.\.\/(?:\.\.\/)?)assets\/energy\.css">/,
      'energy/' + (dir || 'index.html') + ': does not link assets/energy.css');
  }
});
