/* The front door is two pages generated from the catalogue: `/` (Tools: seven pictured tools in three jobs,
   a list of eight more, collection links and Search) and `/models/` (the character-select device with two classes,
   Models and Energy). The contract worth pinning is data and routing, not markup: every entry has a room,
   the featured set is capped, a catalogue title is the page's own name, every current tool is reachable
   from one of the two pages, and the routes that make `/` the front door, `/models/` a real directory and
   `/product/` a redirect exist in vercel.json AND in the local server. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {SUITE_CATALOG, ROOMS, JOBS, filterCatalog, parseFilters, toolHref} from '../assets/suite-catalog.js';
import {findFigures} from '../assets/suite-catalog.js';
import {allFigures,additions,lessonURL} from '../volvelle/gallery-index.js';
import {catalog} from '../volvelle/catalog.js';
import {findExamples} from '../assets/decision-examples.js';
import {TOOLS_DOOR} from './door-catalogue.mjs';
import {SHELL_MANIFEST} from './shell-manifest.mjs';
import {SKETCHES} from './front-door-art.mjs';
import {STATS} from './front-door-stats.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const vercel = JSON.parse(readFileSync(ROOT + 'vercel.json', 'utf8'));
const current = SUITE_CATALOG.filter(t => t.maturity !== 'archived');
const page = readFileSync(ROOT + 'home/index.html', 'utf8');
const models = readFileSync(ROOT + 'models/index.html', 'utf8');

test('a problem or figure finds its worked decision without including a search in the link', () => {
  assert.deepEqual(findExamples(''), []);
  for (const [query, path] of [['bus service','service/'],['demand estimates','service/'],['second test','linked/#experiments'],['festival survey','linked/#festival'],['value of a pilot','launch/'],['Draw a metric tree','metrics/'],['Link evidence to a decision','linked/'],['funding','#funding'],['waterfall','#review'],['open linked notes','linked/#open'],['review past decisions','register/'],['compare forecasts','register/']]) {
    assert.ok(findExamples(query).some(item => item.href === '/decisions/' + path), query);
  }
});

test('every catalogue entry has a room, instruments have a job, and the job table agrees', () => {
  for (const tool of SUITE_CATALOG) {
    assert.ok(Object.hasOwn(ROOMS, tool.room), `${tool.id} room ${tool.room}`);
    if (tool.room === 'instrument') assert.ok(Object.hasOwn(JOBS, tool.job), `${tool.id} job ${tool.job}`);
    else assert.equal(tool.job, undefined, `${tool.id} is not an instrument, so it has no job`);
  }
  assert.deepEqual(Object.keys(JOBS), ['size', 'choose', 'plan', 'test', 'case']);
  for (const [job, {order}] of Object.entries(JOBS)) {
    assert.deepEqual(order.map(id => SUITE_CATALOG.find(t => t.id === id)?.job), order.map(() => job), `${job} order lists exactly its tools`);
  }
  const listed = Object.values(JOBS).flatMap(j => j.order);
  assert.deepEqual(SUITE_CATALOG.filter(t => t.room === 'instrument').map(t => t.id).sort(), [...listed].sort());
});

test('rooms hold the right entries: 15 instruments, the 7 current scaffolds as workbenches, the rest models', () => {
  const by = room => current.filter(t => t.room === room);
  assert.equal(by('instrument').length, 15);
  assert.ok(by('instrument').every(t => t.source === 'product'));
  assert.deepEqual(by('workbench').map(t => t.id).sort(), SUITE_CATALOG.filter(t => t.type === 'scaffold' && t.maturity !== 'archived').map(t => t.id).sort());
  assert.equal(by('workbench').length, 7);
  assert.equal(by('model').length, 23, '19 models plus the 4 Energy tools');
  assert.ok(['product:alarm', 'product:flow', 'product:signal-vs-noise'].every(id => by('model').some(t => t.id === id)));
  assert.equal(by('model').filter(t => t.source === 'energy').length, 4);
});

test('featured is exactly 5 instruments and 6 models, each numbered once, one flagship per job', () => {
  const featured = room => current.filter(t => t.room === room && t.featured !== undefined);
  assert.equal(featured('instrument').length, 5);
  assert.equal(featured('model').length, 6);
  assert.equal(SUITE_CATALOG.filter(t => t.featured !== undefined && t.room === 'workbench').length, 0);
  for (const room of ['instrument', 'model']) {
    const numbers = featured(room).map(t => t.featured).sort((a, b) => a - b);
    assert.deepEqual(numbers, numbers.map((_, i) => i + 1), `${room} featured numbers run 1..n`);
  }
  assert.deepEqual(featured('instrument').map(t => t.job).sort(), ['case', 'choose', 'plan', 'size', 'test']);
  assert.deepEqual(featured('instrument').sort((a, b) => a.featured - b.featured).map(t => t.route), ['fermi', 'rank', 'roadmap', 'premortem', 'case']);
  assert.deepEqual(featured('model').sort((a, b) => a.featured - b.featured).map(t => t.id),
    ['product:flow', 'product:alarm', 'lab:commitment', 'lab:delay', 'lab:teams', 'lab:context']);
  assert.ok(current.every(t => t.featured === undefined || Number.isInteger(t.featured) && t.featured > 0));
});

test('a catalogue title is that page\'s own name in the shell manifest', () => {
  const nonLab = SUITE_CATALOG.filter(t => t.source !== 'lab');
  assert.equal(nonLab.length, 22);
  for (const tool of nonLab) {
    assert.ok(SHELL_MANIFEST[tool.route], `${tool.id} has a manifest entry`);
    assert.equal(tool.title, SHELL_MANIFEST[tool.route].name, `${tool.id} title vs header name`);
  }
});

/* The links each generated page carries, read back out of the markup. */
const linksOf = html => [...html.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)].map(m => m[1]);
const hrefs = linksOf(page), modelHrefs = linksOf(models);
const section = (html, re) => (html.match(re) || [''])[0];

test('`/` has three groups with seven cards, a "More tools" list of eight and five collections, written from TOOLS_DOOR', () => {
  const groups = [...page.matchAll(/<section class="tools-group"[\s\S]*?<\/section>/g)].map(m => m[0]);
  assert.deepEqual(groups.map(g => g.match(/<h2[^>]*>([^<]+)<\/h2>/)[1]), TOOLS_DOOR.groups.map(g => g.title));
  assert.deepEqual(groups.map(g => [...g.matchAll(/class="tools-card"/g)].length), [2, 3, 2]);
  const cards = groups.flatMap(g => [...new Set(linksOf(g).map(href => href.split('?')[0]))]);
  assert.deepEqual(cards, TOOLS_DOOR.groups.flatMap(g => g.tools.map(([id]) => toolHref(SUITE_CATALOG.find(t => t.id === id)))));
  assert.equal(cards.length, 7);
  assert.ok(hrefs.includes('/tree/?focus=source') && hrefs.includes('/tree/?focus=compare'));
  const more = section(page, /<section class="tools-more"[\s\S]*?<\/section>/);
  assert.match(more, /<h2[^>]*>More tools<\/h2>/);
  const moreLinks = [...more.matchAll(/<li><a href="([^"]+)">([^<]+)<\/a><span>([^<]+)<\/span><\/li>/g)];
  assert.deepEqual(moreLinks.map(m => m[1]), TOOLS_DOOR.more.map(([id]) => toolHref(SUITE_CATALOG.find(t => t.id === id))));
  assert.equal(moreLinks.length, 8);
  const rows = [...page.matchAll(/<nav class="tools-links"[^>]*>([\s\S]*?)<\/nav>/g)];
  assert.equal(rows.length, 1, 'one collection navigation');
  assert.deepEqual(linksOf(rows[0][1]), TOOLS_DOOR.links.map(([,href]) => href));
  assert.ok(rows[0][1].includes('<strong>Start a multi-part decision</strong>'));
  for(const [label,href] of TOOLS_DOOR.links.slice(1))assert.ok(rows[0][1].includes('<a href="'+href+'">'+label+'</a>'));
  assert.deepEqual(TOOLS_DOOR.links.map(l => l[1]), ['/decisions/', '/explore/?type=workshop', '/explore/?type=model', '/explore/?type=workbench', 'https://energy.matthewgarner.me/']);
  assert.equal(hrefs.filter(href => href === '/explore/').length, 1, 'Search has one destination');
  assert.match(page, /<h1>Tools<\/h1>/);
  assert.match(page, /class="tools-search" href="\/explore\/"/);
  assert.ok(!page.includes('door-class') && !page.includes('data-door-rooms'), 'the character-select device lives on /models/ only');
});

test('every instrument appears on `/`; every model and Energy tool is on `/models/`; workbenches are one link away', () => {
  const instruments = current.filter(t => t.room === 'instrument');
  assert.equal(instruments.length, 15);
  for (const tool of instruments) assert.equal(hrefs.filter(h => h.split('?')[0] === toolHref(tool)).length, tool.route === 'tree' ? 2 : 1, tool.id);
  assert.deepEqual([...TOOLS_DOOR.groups.flatMap(g => g.tools), ...TOOLS_DOOR.more].map(([id]) => id).sort(), instruments.map(t => t.id).sort(), 'the groups and the list hold exactly the 15 instruments');
  assert.equal(hrefs.filter(h => /^\/(lab|energy)\//.test(h)).length, 0, 'no model is linked from /');
  const mods = current.filter(t => t.room === 'model');
  assert.equal(mods.length, 23);
  for (const tool of mods) {
    const href = toolHref(tool);
    assert.equal(modelHrefs.filter(h => h === href).length, 2, `${tool.id}: its art link and its Open link, and nothing else, point at ${href}`);
    assert.ok(models.includes(`<a class="door-open" href="${href}" aria-label="Open ${tool.title.replace(/&/g, '&amp;')}">Open</a>`), `${tool.id} has an Open link that names it`);
  }
  assert.equal([...models.matchAll(/<li class="door-card"/g)].length, mods.length);
  assert.equal(current.filter(t => t.room === 'workbench').length, 7);
  assert.ok(hrefs.includes('/explore/?type=workbench'), 'the seven workbenches are reached through the Workbenches link');
});

test('`/models/` has two classes, Models (19) and Energy (4), in the catalogue\'s order with the flagship models first', () => {
  const sections = Object.fromEntries([...models.matchAll(/<section class="door-class" id="(\w+)"[\s\S]*?<\/section>/g)].map(m => [m[1], [...m[0].matchAll(/<li class="door-card" data-id="([^"]+)"/g)].map(x => x[1])]));
  assert.deepEqual(Object.keys(sections), ['models', 'energy']);
  // The tour has a separate Energy tab (including its calculator). Every
  // other model must appear in both the tour and the filtered catalogue.
  const chosen = filterCatalog(parseFilters('?type=model'));
  assert.deepEqual(new Set(sections.models), new Set(chosen.filter(t=>t.source!=='energy').map(t=>t.id)));
  assert.deepEqual(Object.values(sections).map(l => l.length), [19, 4]);
  assert.deepEqual(sections.models.slice(0, 6), ['product:flow', 'product:alarm', 'lab:context', 'lab:commitment', 'lab:teams', 'lab:delay'].sort((a, b) => current.find(t => t.id === a).featured - current.find(t => t.id === b).featured));
  assert.deepEqual(new Set(sections.energy), new Set(current.filter(t => t.source === 'energy').map(t => t.id)));
  assert.equal(new Set(Object.values(sections).flat()).size, 23, 'every model exactly once');
  assert.equal([...models.matchAll(/<section class="door-class"[^>]*data-line=/g)].length, 0, 'the classes carry no tagline');
  assert.ok(!models.includes('door-kicker') && !models.includes('door-stats'), 'a card is art, name, line and Open only');
});

test('every active catalogue entry has a sketch and all three stats; the stats stay out of the catalogue', () => {
  for (const tool of current) {
    assert.ok(SKETCHES[tool.route], `${tool.id} has a sketch`);
    const s = STATS[tool.id];
    assert.ok(s, `${tool.id} has stats`);
    assert.ok(typeof s.leaveWith === 'string' && s.leaveWith.trim().split(/\s+/).length <= 5, `${tool.id} leaveWith is at most five words`);
    assert.ok([1, 2, 3].includes(s.time) && [1, 2, 3].includes(s.players), `${tool.id} time and players are 1-3`);
    assert.ok(!('leaveWith' in tool), `${tool.id}: stats are generation-time only`);
  }
  assert.equal(new Set(current.map(t => STATS[t.id].leaveWith)).size, current.length, 'every line is different');
  assert.deepEqual(Object.keys(STATS).filter(id => !current.some(t => t.id === id)), [], 'no stats for a tool that is not active');
});

test('`/models/` links back to Tools, and `/` links on to Models, Energy, Workbenches and Search', () => {
  assert.ok(modelHrefs.includes('/explore/?type=model'), 'the tour links to the complete list of models');
  assert.ok(modelHrefs.includes('/'), 'the foot of /models/ links to /');
  assert.match(models, /<p class="door-foot"><a href="\/">Tools<\/a><\/p>/);
  assert.ok(models.includes('<script src="/assets/front-door-device.js"></script>'), '/models/ loads the device');
  assert.ok(!page.includes('front-door-device.js'), '/ does not load the device');
});

test('routing: `/` serves the front door, `/models/` is a real directory, `/product/` redirects to `/`, `/explore/` stays', () => {
  const rewrites = vercel.rewrites.filter(r => !r.has);
  assert.deepEqual(rewrites.find(r => r.source === '/'), {source: '/', destination: '/home/'});
  assert.equal(rewrites.some(r => r.source === '/product/'), false, '/product/ is no longer a rewrite');
  for (const source of ['/product', '/product/']) {
    assert.deepEqual(vercel.redirects.filter(r => r.source === source), [{source, destination: '/', permanent: false}], source);
  }
  assert.deepEqual(vercel.redirects.filter(r => r.source === '/models'), [{source: '/models', destination: '/models/', permanent: false}], 'bare /models canonicalises to /models/ on every host');
  assert.equal(rewrites.some(r => r.source.startsWith('/models') || r.destination.startsWith('/models')), false, '/models/ is a real directory, not a rewrite');
  assert.equal(vercel.rewrites.some(r => /^\/models/.test(r.source) && r.has), false, '/models/ is not tied to one host');
  assert.equal(rewrites.some(r => r.destination === '/explore/'), false, 'nothing rewrites to /explore/; it is a real directory');
});

async function withServer(fn) {
  const child = spawn(process.execPath, ['dev/serve.mjs', '0'], {cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit']});
  try {
    const port = await new Promise((resolve, reject) => {
      let out = '';
      child.stdout.on('data', d => { out += d; const m = out.match(/ on (\d+)/); if (m) resolve(Number(m[1])); });
      child.once('exit', code => reject(new Error('serve.mjs exited ' + code)));
    });
    await fn('http://127.0.0.1:' + port);
  } finally { child.kill(); }
}

test('the local server mirrors it: `/` is the front door, `/models/` is served, `/product/` and `/product` redirect', async () => {
  await withServer(async base => {
    const root = await fetch(base + '/');
    assert.equal(root.status, 200);
    assert.match(await root.text(), /class="tools-body"/);
    const mod = await fetch(base + '/models/');
    assert.equal(mod.status, 200);
    assert.match(await mod.text(), /data-door-rooms/);
    const bare = await fetch(base + '/models', {redirect: 'manual'});
    assert.ok([301, 302, 307, 308].includes(bare.status), '/models status ' + bare.status);
    assert.equal(bare.headers.get('location'), '/models/');
    for (const path of ['/product/', '/product']) {
      const r = await fetch(base + path, {redirect: 'manual'});
      assert.ok([301, 302, 307, 308].includes(r.status), path + ' status ' + r.status);
      assert.equal(r.headers.get('location'), '/', path);
    }
    assert.equal((await fetch(base + '/explore/')).status, 200);
    assert.match(await (await fetch(base + '/explore/')).text(), /data-explore-form/);
  });
});

test('on the Energy origin /models/ is served exactly as the other shared pages are (it is no Energy page)', async () => {
  const child = spawn(process.execPath, ['dev/serve.mjs', '0', '--origin=energy'], {cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit']});
  try {
    const port = await new Promise((resolve, reject) => {
      let out = '';
      child.stdout.on('data', d => { out += d; const m = out.match(/ on (\d+)/); if (m) resolve(Number(m[1])); });
      child.once('exit', code => reject(new Error('serve.mjs exited ' + code)));
    });
    const base = 'http://127.0.0.1:' + port;
    assert.equal((await fetch(base + '/models/')).status, (await fetch(base + '/explore/')).status, '/models/ and /explore/ behave alike');
    assert.equal((await fetch(base + '/')).status, 200);
    assert.match(await (await fetch(base + '/')).text(), /Ember series|energy/i, '/ on the Energy origin is still the Energy landing');
  } finally { child.kill(); }
});

test('the drawings are 160x100 critters painted with the seven page tokens only, in the page and in the art module', () => {
  const allowed = new Set(['ink', 'paper', 'surface', 'muted', 'line', 'accent', 'data']);
  for (const tool of current) {
    const art = SKETCHES[tool.route];
    for (const [, name] of art.matchAll(/var\(--([\w-]+)\)/g)) assert.ok(allowed.has(name), `${tool.route} paints with --${name}`);
    assert.ok(art.includes('var(--accent)'), `${tool.route} has an accent-coloured protagonist`);
    assert.ok(!/#[0-9a-f]{3,8}\b|rgb\(|font-family/i.test(art), `${tool.route} carries no literal colour or font`);
  }
  assert.equal([...page.matchAll(/<svg class="sketch"[^>]*viewBox="0 0 160 100"/g)].length, 7, 'each of the seven cards on / carries a 160x100 drawing');
  assert.equal([...models.matchAll(/<svg class="sketch"[^>]*viewBox="0 0 160 100"/g)].length, 23, 'each of the 23 cards on /models/ carries a 160x100 drawing');
  assert.ok(!/viewBox="0 0 120 44"/.test(page + models), 'no thin-line diagram is left');
});

test('Scene-first invention: the spotlight reads as light, not as a paper-coloured shadow', () => {
  const cone = SKETCHES.scenes.match(/<path d="M136 12L80 89h42z"[^>]*>/)?.[0] ?? '';
  assert.ok(cone && !cone.includes('var(--paper)'), cone);
});

test('the front-door styles scope the critter tokens to the drawings; arrival slides on wide screens and follows the scroll on phones', () => {
  const css = readFileSync(ROOT + 'assets/front-door.css', 'utf8'), js = readFileSync(ROOT + 'assets/front-door-device.js', 'utf8');
  assert.ok(/\.door svg\.sketch\s*\{[^}]*--accent:\s*var\(--mg-accent\)/.test(css), 'critter tokens map to the identity palette');
  assert.ok(!css.includes('--sketch-line') && !css.includes('door-draw') && !css.includes('@keyframes door-fade'), 'old sketch machinery is gone');
  assert.ok(!css.includes('door-hop'), 'the post-landing hop is gone (it read as a jump on phones)');
  assert.ok(css.includes('@keyframes door-slide') && /animation-timeline:\s*view\(inline\)/.test(css) && css.includes('@keyframes door-parallax'), 'wide screens slide, phones use a scroll-driven parallax');
  assert.ok(/\.door-art\s*\{\s*overflow:\s*clip;/.test(css), 'the art clips without becoming a scroller');
  assert.ok(!js.includes('pathLength'), 'no stroke-dash injection');
});

test('every gallery title is searchable from Tools with one route for each figure',()=>{
  for(const key of allFigures){
    if(catalog[key]){
      const q=catalog[key].name;
      assert.ok(filterCatalog({q}).some(t=>t.figure&&t.route===key),q);
      assert.deepEqual(findFigures(q),[],q+' already has its own editor');
    }else{
      const [title,,,editor]=additions[key];
      const expected=editor||new URL(lessonURL(key),'https://example.org/volvelle/').href.slice('https://example.org'.length);
      assert.deepEqual(findFigures(title).map(f=>f.href),[expected],title);
    }
  }
  assert.ok(page.includes(allFigures.length+' figures'));
  for(const query of ['new decision','start a multi-part decision','multipart decisions','worked decisions'])
    assert.equal(findExamples(query)[0].href,'/decisions/',query);
});

test('question searches lead to their editor and leave the named tree action unambiguous',()=>{
  // “Compare uncertain outcomes” explicitly opens the current Decision tree draft.
  assert.deepEqual(findExamples('Compare uncertain outcomes'),[]);
  // Search matches substrings. Adding “business service” also matched “bus service”.
  assert.deepEqual(findExamples('bus service').map(e=>e.href),['/decisions/service/']);
  for(const [query,href] of [['job offers','/rank/#offers'],['allocate team capacity','/rank/#capacity'],
    ['build an estimate','/decisions/metrics/#new'],['is it worth the risk','/decisions/linked/#new']])
    assert.ok(findExamples(query).some(e=>e.href===href),query);
});
