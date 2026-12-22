import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { TOOL_DIRS, ENERGY_TOOL_DIRS } from './tool-dirs.mjs';
import { experiments } from '../lab/dist/shared/catalog.js';
import { SUITE_CATALOG, filterCatalog, filtersToSearch, normaliseText, parseFilters, searchHref, toolHref } from '../assets/suite-catalog.js';

test('Tools and Explore link to the Volvelle library without a second catalogue entry or studio download', () => {
  for (const page of ['home', 'explore']) {
    const html = fs.readFileSync(new URL(`../${page}/index.html`, import.meta.url), 'utf8');
    // The shared footer names every site. It is not a catalogue entry.
    const links = [...html.replace(/<nav class="mg-sites"[\s\S]*?<\/nav>/, '').matchAll(/<a\b[^>]*href="\/volvelle\/"[^>]*>([\s\S]*?)<\/a>/g)];
    assert.equal(links.length, 1);
    assert.match(links[0][1].replace(/<[^>]+>/g, ''), /Volvelle\s+Visual library/i);
    assert.doesNotMatch(html, /(?:src|href)="\/volvelle\/.+?\.js"/);
  }
  assert.ok(!SUITE_CATALOG.some(tool => toolHref(tool) === '/volvelle/'));
});

test('the directory counts the active tools, and READMEs point to the live inventory', () => {
  const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const visible = read('explore/index.html').match(/data-result-count>([^<]+)</)?.[1];
  assert.equal(visible, filterCatalog().length + ' tools');
  for (const file of ['README.md','lab/README.md']) {
    const intro = read(file).split('\n## ')[0];
    assert.ok(intro.includes('https://tools.matthewgarner.me/explore/'), file);
    assert.doesNotMatch(intro, /\b\d+\s+(?:active\s+)?(?:tools|models|workbenches|figures|experiments)\b/i,
      file + ' should link to the generated counts');
  }
});

test('workbench links use the public name, including after a search or returning via an old bookmark', () => {
  const link = '?type=workbench';
  const original = parseFilters('?type=scaffold');
  assert.deepEqual(parseFilters(link), original);
  assert.equal(filtersToSearch(original), link);
  assert.equal(filtersToSearch({ ...original, q: 'plan' }), '?q=plan&type=workbench');
  assert.deepEqual(filterCatalog(parseFilters(link)), filterCatalog().filter(tool => tool.room === 'workbench'));
});

test('catalogue represents every existing tool once, with stable routes and separate type and maturity', () => {
  assert.equal(new Set(SUITE_CATALOG.map(t => t.id)).size, SUITE_CATALOG.length);
  assert.equal(new Set(SUITE_CATALOG.map(t => toolHref(t))).size, SUITE_CATALOG.length);
  for (const [source, routes] of [['product', TOOL_DIRS], ['energy', ENERGY_TOOL_DIRS], ['lab', experiments.map(t => t.route)]]) {
    assert.deepEqual(SUITE_CATALOG.filter(t => t.source === source).map(t => t.route).sort(), [...routes].sort());
  }
  for (const tool of SUITE_CATALOG) {
    assert.match(tool.id, /^(product|energy|lab):[a-z][a-z-]*$/);
    assert.ok(tool.type && tool.maturity && tool.domains.length);
    const folder = tool.source === 'lab' ? 'lab/dist/' : tool.source === 'energy' ? 'energy/' : '';
    assert.ok(fs.existsSync(new URL(`../${folder}${tool.route}/index.html`, import.meta.url)), `Page exists: ${tool.id}`);
  }
});

test('active results exclude archives; archive discovery retains merged identities and destinations', () => {
  const active = filterCatalog();
  const archived = filterCatalog({ maturity: 'archived' });
  assert.equal(active.length + archived.length, SUITE_CATALOG.length);
  assert.ok(active.every(t => t.status === 'active'));
  for (const original of experiments.filter(t => t.status)) {
    const entry = archived.find(t => t.route === original.route);
    assert.equal(entry.status, original.status);
    assert.equal(entry.mergedInto, original.mergedInto);
    assert.equal(entry.archiveReason, original.archiveReason);
  }
  assert.ok(filterCatalog({ domain: 'energy' }).some(t => t.id === 'lab:flexibility'));
  assert.ok(filterCatalog({ domain: 'energy', maturity: 'experimental' }).some(t => t.id === 'lab:accuracy'));
});

test('search is case and accent insensitive, combines words, and composes with domain/type/maturity', () => {
  assert.equal(normaliseText('ÉNERGY’s'), "energy's");
  assert.deepEqual(filterCatalog({ q: 'BÁTTÉRY' }), filterCatalog({ q: 'battery' }));
  assert.deepEqual(filterCatalog({ q: 'BATTERY warranty' }).map(t => t.id), ['energy:cycles']);
  assert.deepEqual(filterCatalog({ q: 'battery', domain: 'product' }).map(t=>t.id), ['lab:accuracy']);
  assert.deepEqual(filterCatalog({ q: 'battery', type: 'calculator' }).map(t => t.id), ['energy:cycles']);
  assert.ok(filterCatalog({ maturity: 'established' }).every(t => t.source !== 'lab'));
  assert.equal(filterCatalog({ q: '    ' }).length, filterCatalog().length);
  assert.equal(filterCatalog({ q: '<img src=x onerror=alert(1)>' }).length, 0);
});

test('shareable filters validate unknown values, retain unrelated query data, and round-trip Unicode safely', () => {
  assert.deepEqual(parseFilters('?domain=unknown&type=__proto__&maturity=merged'), { q: '', domain: '', type: '', maturity: '', favourites: '' });
  const filters = { q: 'café & batteries', domain: 'energy', type: 'model', maturity: 'experimental', favourites: '' };
  assert.deepEqual(parseFilters(filtersToSearch(filters)), filters);
  const params = new URLSearchParams(filtersToSearch({ q: '' }, '?q=old&domain=lab&from=bookmark'));
  assert.equal(params.get('from'), 'bookmark');
  assert.equal(params.has('q'), false);
  assert.equal(params.has('domain'), false);
  assert.equal(parseFilters(`?q=${'a'.repeat(300)}`).q.length, 200);
});

test('intent searches find relevant thinking jobs without matching every experimental tool', () => {
  const experimentalWork = ['lab:interventions', 'lab:objections', 'lab:scenes'];
  for (const q of ['experiment', 'experiments', 'test hypothesis', 'testing hypotheses']) {
    assert.deepEqual(filterCatalog({ q }).map(t => t.id), experimentalWork, q);
  }
  assert.deepEqual(filterCatalog({ q: 'compare criteria' }).map(t => t.id), ['product:rank', 'lab:objections']);
  assert.deepEqual(filterCatalog({ q: 'root cause' }).map(t => t.id), ['lab:reframe']);
  // Premortem already estimates risks; intent additions must retain that match.
  assert.deepEqual(filterCatalog({ q: 'estimate' }).map(t => t.id), ['product:premortem', 'product:fermi', 'product:gauge']);
  assert.deepEqual(filterCatalog({ q: 'test hypothesis', domain: 'systems' }).map(t => t.id), ['lab:interventions']);
});

test('problem and drawing requests address different controls on one decision tree', () => {
  for(const [q,focus] of [['How do I draw a decision tree?', 'source'], ['Compare uncertain outcomes', 'compare']]){
    const results = filterCatalog({ q });
    assert.deepEqual(results.map(t => t.method), ['Decision tree']);
    assert.equal(searchHref(results[0], q), '/tree/?focus=' + focus);
  }
  assert.deepEqual(filterCatalog({q:'figure'}).map(t=>t.route).sort(),
    ['bets','case','map','paths','roadmap','timeline','tree','wardley','why']);
  for(const [query, route] of [['Opportunity tree','why'],['Proxy Hunt','proxy'],['Gauge','gauge'],['pairwise comparison','duel'],
    ['Work backwards','paths'],['Draw an assumption map','map'],['Estimate together','gauge'],['reframe a problem','reframe'],['feedback delay','delay']]){
    assert.deepEqual(filterCatalog({q:query}).map(t=>t.route), [route],query);
  }
  assert.deepEqual(filterCatalog({q:'workshops'}).map(t=>t.route).sort(), ['duel','gauge','premortem']);
  assert.equal(filterCatalog({q:'workbenches'}).length,7);
  assert.ok(filterCatalog({q:'models'}).some(t=>t.route==='commitment'));
});

test('favourites compose with search and existing filters, keeping archived tools explicit', () => {
  const favourites = new Set(['product:roadmap', 'energy:cycles', 'lab:interventions', 'lab:questions', 'unknown:tool']);
  const find = filters => filterCatalog({ ...filters, favourites: '1' }, SUITE_CATALOG, favourites).map(t => t.id);
  assert.deepEqual(find({}), ['product:roadmap', 'energy:cycles', 'lab:interventions']);
  assert.deepEqual(find({ q: 'experiment' }), ['lab:interventions']);
  assert.deepEqual(find({ domain: 'energy', type: 'calculator' }), ['energy:cycles']);
  assert.deepEqual(find({ maturity: 'archived' }), ['lab:questions']);
  assert.deepEqual(find({ q: 'no-matches-here' }), []);
  assert.deepEqual(filterCatalog({ favourites: '1' }), []);
  assert.deepEqual(filterCatalog({}, SUITE_CATALOG, favourites), filterCatalog());
});

test('favourites URLs carry only the filter and preserve normal Back/reload filter state', () => {
  const filters = parseFilters('?q=test+hypothesis&favourites=1');
  assert.equal(filters.favourites, '1');assert.deepEqual(parseFilters(filtersToSearch(filters)), filters);
  assert.equal(filtersToSearch(filters), '?q=test+hypothesis&favourites=1');
  assert.equal(parseFilters('?favourites=product:roadmap').favourites, '');
  assert.equal(parseFilters('?favourites=true').favourites, '');
  assert.equal(filtersToSearch({}, '?favourites=1&from=bookmark'), '?from=bookmark');
});

test('Energy links respect its established host while local and preview browsing stays on origin', () => {
  const energy = SUITE_CATALOG.find(t => t.id === 'energy:risk');
  const lab = SUITE_CATALOG.find(t => t.id === 'lab:flexibility');
  const product = SUITE_CATALOG.find(t => t.id === 'product:roadmap');
  assert.equal(toolHref(energy, 'energy.matthewgarner.me'), '/risk/');
  for (const host of ['localhost', '127.0.0.1', 'preview.vercel.app', 'tools.matthewgarner.me']) assert.equal(toolHref(energy, host), '/energy/risk/');
  assert.equal(toolHref(lab, 'energy.matthewgarner.me'), '/lab/flexibility/');
  assert.equal(toolHref(product, 'energy.matthewgarner.me'), '/roadmap/');
});

test('static no-JS catalogue and the Lab metadata snapshot stay current', () => {
  execFileSync(process.execPath, ['dev/generate-catalogue.mjs', '--check'], { cwd: new URL('../', import.meta.url), encoding: 'utf8' });
  const html = fs.readFileSync(new URL('../explore/index.html', import.meta.url), 'utf8');
  for (const tool of SUITE_CATALOG) assert.ok(html.includes(`data-catalog-id="${tool.id}"`));
  assert.match(html, /<details[^>]*data-archive-list>/);
  assert.doesNotMatch(html, /<li[^>]*hidden/);
});
