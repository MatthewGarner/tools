/* Page budgets count uncompressed first-load resources. WEIGHT_DEBUG also
   estimates transfer one resource at a time and lists offline release sizes. */
import {gzipSync} from 'node:zlib';
import {workers} from './gen-sw.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {TOOL_DIRS} from './tool-dirs.mjs';
import {STANDARD_REGISTRY,loadDefinitions} from './embed-registry.mjs';
import {FONT_FACES} from '../assets/chapter-fonts.js';
import {COMPATIBILITY_MODULES, moduleGraph as walkModules, unalias} from './module-graph.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const read = p => readFileSync(join(ROOT, p), 'utf8');
const size = p => statSync(join(ROOT, p)).size;
const ARTICLE_TOOLS=JSON.parse(read('embed/catalogue.json')).tools;

function resolveRef(fromDir, ref){
  if(ref.startsWith('/')) return ref.slice(1);
  const parts = (fromDir + '/' + ref).split('/');
  const out = [];
  for(const part of parts){
    if(part === '.' || part === '') continue;
    else if(part === '..') out.pop();
    else out.push(part);
  }
  return unalias(out.join('/'));
}
function moduleGraph(entry, seen = new Set(), skip = new Set()){
  return walkModules(new URL('../', import.meta.url), entry, seen, skip);
}
// Fetched on first use, not at load: the Your work panel. Budgets measure first paint; the chunk has its own cap.
// Likewise Roadmap's importer, fetched when the import box opens, and the assistant round trip's modules: the brief builder
// (File > Copy syntax for an assistant), Paste source, and the line shown when most of a pasted document was not read.
// Roadmap's Needs… checklist and the needs/fixed tag writers load when those card-menu rows are used.
// Roadmap's palette menu loads when Appearance first opens, and its snapshot differ when a baseline is first chosen.
// And Rank's pounds-and-weeks mode (rank/units-app.js and what only it imports), fetched when the mode is first opened.
// And the link-safety keeper (assets/keep-draft.js), fetched only when a document arrives through a link.
// And the update notice (assets/update-notice.js), fetched only when a new release is waiting,
// and Timeline's Forecast dialogs (timeline/forecast/dialogs.js), fetched when the first one opens.
// Planner loads only on explicit entry or when reading a shared planning session.
// Timeline's first forecast does not need CodeMirror until editing or opening an authoring view.
// Paths and Proxy Hunt fetch their editors on first edit or explicit source access.
// The Volvelle bridge loads on File > Open in Volvelle or an explicit return visit.
// The editable Markdown dialog and its styles load on the first export.
// The Volvelle browser suite checks this on every tool that offers the action.
// Rank defers assets/handoff.js too. Shared URL plumbing counts against its
// page allowance here, keeping the same adapter budget across all four tools.
const REVIEWS=['assets/workshop-review.js','duel/brief.js','gauge/brief.js','premortem/brief.js','rank/brief.js'];
const LAZY = new Set([...REVIEWS,'assets/markdown-export.js','assets/volvelle-link.js','paths/editor.js', 'proxy/editor.js', 'timeline/editor.js', 'roadmap/planning/app.js', 'assets/slide-delivery.js', 'assets/tool-work.js', 'roadmap/import.js', 'assets/assistant-copy.js', 'assets/assistant-paste.js', 'assets/assistant-unread.js', 'roadmap/needs-menu.js', 'roadmap/edit-links.js', 'assets/appearance-menu.js', 'roadmap/diff.js', 'rank/units-app.js', 'timeline/after-menu.js', 'timeline/before-menu.js', 'assets/keep-draft.js', 'assets/update-notice.js', 'timeline/forecast/dialogs.js', 'timeline/forecast/pages.js']);
// Tree fetches this calculation and its controls on opening Value of information.
const INFORMATION='tree/information-view.js';
// A tree with its estimates is a document. Its reader and the panel under the picture load for one.
const TREE_DOCUMENT=['decisions/tree-document.js','decisions/tree-panel.js','decisions/link-estimate.js','decisions/linked/examples.js'];
for(const file of TREE_DOCUMENT)LAZY.add(file);
const ROADMAP_TEXT='roadmap/markdown.js';
LAZY.add(ROADMAP_TEXT);
LAZY.add(INFORMATION);
const FUNDING='bets/funding-view.js';
LAZY.add(FUNDING);
const FUNDING_NOTE='bets/funding-record.js';
LAZY.add(FUNDING_NOTE);
LAZY.add('bets/funding-inputs.js');
LAZY.add('decisions/funding-review-page.js');
// Only when arriving with a specific problem or developing an existing figure.
LAZY.add('rank/decision-start.js');
LAZY.add('rank/challenge.js');
LAZY.add('assets/figure-entry-dialog.js');
// Copy PNG is Volvelle's figure, fetched once the page is drawn.
const COPY_TOOLS=['why','map','wardley'];
for(const tool of COPY_TOOLS)LAZY.add(tool+'/slide.js');
// A reader choosing another layout may ask for the rest of a renderer.
// A worker is an opening cost only when the tool asks for one.
const ARTICLE_CHUNKS={'embed/runtime/preview-type.js':23_000,'volvelle/figures/paths.js':250000,'volvelle/figures/timeline.js':87600,'embed/runtime/projector.js':3000};
for(const file of Object.keys(ARTICLE_CHUNKS))LAZY.add(file);
function pageLoad(page, skip = LAZY){
  const dir = page.split('/').slice(0, -1).join('/');
  const html = read(page);
  const files = new Set([page]);
  for(const m of html.matchAll(/<script[^>]*src="([^"]+)"/g))
    moduleGraph(resolveRef(dir, m[1]), files, skip);
  for(const m of html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g))
    files.add(resolveRef(dir, m[1]));
  // Count CSS-local font files too: the shared identity must not hide its
  // cold-load cost behind @font-face declarations.
  for(const file of files){
    if(!file.endsWith('.css')) continue;
    for(const match of read(file).matchAll(/url\(['"]?([^'")]+\.woff2)(?:['"])?\)/g)){
      if(!/^(?:https?:|data:)/.test(match[1])) files.add(resolveRef(file.split('/').slice(0,-1).join('/'),match[1]));
    }
  }
  // volvelle/headings.css declares the same Newsreader face later, so browsers fetch only its full font.
  if(files.has('volvelle/headings.css')) files.delete('assets/identity/fonts/newsreader-latin-standard-normal.woff2');
  // Chapter eagerly fetches its local registry before measuring live or export text.
  if(files.has('assets/chapter-font-loader.js'))
    for(const face of FONT_FACES) files.add('assets/fonts/' + face.file);
  if(page.startsWith('embed/')){
    // The article host uses CSS imports and frozen FontFace URLs in its entry.
    for(const file of files){if(file.endsWith('.css'))for(const m of read(file).matchAll(/@import\s+['"]([^'"]+)['"]/g))files.add(resolveRef(file.split('/').slice(0,-1).join('/'),m[1]));}
    // The live entry declares required local fonts even when a renderer
    // receives its faces through a helper rather than importing the registry.
    if(files.has('assets/chapter-fonts.js')||[...files].some(f=>f.endsWith('/entry.js')&&read(f).includes('fonts:[')))for(const face of FONT_FACES)files.add('assets/fonts/'+face.file);
  }
  return files;
}

// Per-page code and content. Shared allowances are applied once in effectiveLimit.
// roadmap +1_500, gauge +2_000, tree +400, proxy +1_800 and timeline +1_500 with the editor: the shared one-surface workspace (assets/workspace.css), 2026-12-24
// Printing (assets/print-artefact.js and its sheet) loads on every page with exports, after first paint: up to +10_500, 2026-12-24
// Up to +3_200: view tabs, the phone masthead and document buttons in the title row (assets/workspace.js, tool-shell.css), 2026-12-24
// signal-vs-noise +2_100, wardley +3_900: the verdict's decline is drawn once, and a changed stage slides to its place (decline.js, settle.js), 2026-12-26
// tree +10_700, map +9_300, gauge +9_900, premortem +22_000 (the shared motion file is new there): a change is shown as the move it is, when it is on screen (assets/change.js, reroute.js, glide.js, converge.js, arrive.js), 2026-12-26
// tree and its article +4_200, wardley +6_400, flow +500: drawings that show their finding (odds as thickness and one value scale; labels placed clear of lines, which follow a dragged part; Flow redraws while a slider moves), 2026-12-24
// Up to +1_000 each on nine pages: a refresh keeps the chosen view (assets/last-view.js) and nothing jumps while a page loads (assets/page.css data-boot), 2026-12-25
const PAGES = {
  'embed/v1/flow/index.html': 92_100, // +52_100: the two house faces, as every later embed has
  'explore/index.html': 91_000,
  'backup/index.html': 75_000,
  'privacy/index.html': 75_000,
  'home/index.html': 55_300,
  'decisions/index.html': 48_000,
  'models/index.html': 88_000,
  'fermi/index.html': 345_300,
  'rank/index.html': 152_700,
  'flow/index.html': 180_900, // Includes the simulation worker and sequencing code
  'alarm/index.html': 131_500,
  'case/index.html': 617_300, // Includes multi-page slide delivery and the field names shared with Volvelle and Obsidian
  'duel/index.html': 93_000,
  'premortem/index.html': 163_000,
  'signal-vs-noise/index.html': 122_800,
  'roadmap/index.html': 935_300, // +4_000: column:, the colour of Spotlight's side column (setting, picker, contrast)
  'why/index.html': 750_000,
  'tree/index.html': 739_200, // +2_500: one-surface layout and clear card rows (tree/style.css, tree/render-density.js), 2026-12-24; +3_600: the shared number reader and exact averages (assets/amounts.js, averages.js, normal.js); +2_500: flips, slider and targets work from the average of a range (tree/engine.js, tree/format.js); +7_000: a goal with its own unit (tree/parse.js) and the hooks that open a linked decision's estimates (tree/app.js); +200: a link that arrives while a draft saves is kept (assets/series.js); +300: “verdict: auto” is told apart from no verdict (assets/verdict-core.js); +1_000: another tool's setting is not read as an option (assets/other-settings.js); +11_500: what each range is worth finding out (tree/worth.js, tree/worth-view.js), 2026-12-23
  'map/index.html': 607_400,
  'gauge/index.html': 684_200, // +200: a tie in chips or first choices is named, and round 2 counts a question that came apart (gauge/engine.js)
  'timeline/index.html': 782_500,
  'wardley/index.html': 588_400,
  'bets/index.html': 716_100,
  'energy/index.html': 40_000,
  'energy/risk/index.html': 548_300,
  'energy/cycles/index.html': 193_000, // 2026-12: the life instrument; no editor or worker (was 598_800)
  'energy/frequency/index.html': 166_800, // 2026-12: the trip instrument, with the shared instrument sheet (was 144_100)
  'energy/merit-order/index.html': 202_000, // 2026-12: the day instrument, plus Intraday's daylight and evening peak
  'paths/index.html': 1_061_500,
  'proxy/index.html': 536_700, // +200: saved Intraday copies open in Merit order (assets/recent-store.js)
};
// timeline +11_500: finishes that wait on the same work read together (timeline/shared.js and the inverse normal it uses)
// timeline +2_000: chances read off a derived finish's own curve, and late work held open (timeline/derive.js, mergebias.js)
// bets +3_200: the average and the worst 5% of runs, on every Bets view
// timeline +2_000: an exact day's chance counts in full, and work that started early is named (timeline/derive.js, mergebias.js)
// bets +1_400: amounts in k, M and B read in the board's unit (bets/parse.js), +1_000: the board fits a pane a little short of its width (bets/render.js); tree +400: "800-900k" shares its k (tree/parse.js)
// bets +5_400, tree +4_100: the shared number reader and exact averages (assets/amounts.js, averages.js, normal.js)
const ARTICLE_BUDGETS={roadmap:326000,timeline:292300,case:215000,paths:217500,bets:210800,tree:185200};   // tree +1000: a card's label is fitted to its card; +2500: the average of a ranged probability, and moving a range to one
for(const tool of ARTICLE_TOOLS)PAGES[tool.route.slice(1)+'index.html']=ARTICLE_BUDGETS[tool.id]??(tool.id.startsWith('lab-')?130000:165000);

function effectiveLimit(page, files){
  const directory = ['home/index.html', 'energy/index.html', 'explore/index.html'].includes(page);
  const allowances = [
    // 2026-12: Newsreader cut to reading sizes (132k to 52k); pages with large serif headings keep the full font.
    ['assets/identity/identity.css', 100_500],
    ['volvelle/headings.css', 80_500],
    ['assets/recent-ui.js', directory ? 23_000 : 15_000],
    ['assets/work-metadata.js', 8_000],
    ['assets/template-ui.js', 10_000],
    ['assets/tool-shell.js', 25_000],
    // The older Chapter pages already count both fonts in their base page
    // allowance. Other tools formerly counted just DM Sans (56k).
    ['assets/identity-tools.css', files.has('assets/chapter-font-loader.js') ? 0 : 56_000],
    ['assets/house-font.js', 79_000],
    ['assets/visual-type.css', files.has('assets/chapter-font-loader.js')?4_000:27_000],
    ['assets/face.js', 2_200],
    ['assets/workspace.js', 1_000],
    ['assets/palette-wiring.js', 1_500],
    ['assets/visual-paint.js', 1_000],
    ['assets/instrument-scene.js', 1_500],
    // Live articles now name both typefaces, even without importing the
    // Chapter helper. Charge their four files once and cap the total here.
    ['embed/runtime/mount.js', files.has('assets/chapter-fonts.js')?0:79_000],
    ['assets/verdict-svg.js', 1_100],   // 2026-12: headlines break into even lines and never part a number from its unit
    ['assets/typography.js', 5_000],
    ['assets/visual-type.js', 6_000],
    ['assets/schemes.js', 6_000],
    ['assets/visits.js', 1_200],   // 2026-12: the page-visit count, its script tag and the Privacy link
  ];
  return allowances.reduce((total, [file, bytes]) => total + (files.has(file) ? bytes : 0), PAGES[page]);
}

const compressed = new Map();
function transfer(file){
  if(!compressed.has(file))
    compressed.set(file, Math.min(size(file), gzipSync(readFileSync(join(ROOT, file))).byteLength));
  return compressed.get(file);
}
function measurePage(page, files, label = page){
  const bytes = [...files].reduce((total, f) => total + size(f), 0);
  const limit = effectiveLimit(page, files);
  if(process.env.WEIGHT_DEBUG){
    const gzip = [...files].reduce((total, f) => total + transfer(f), 0);
    console.error(label.padEnd(36), bytes, '/', limit, 'slack', limit - bytes, 'gzip', gzip);
  }
  return {bytes, limit};
}

test('the editable Markdown export remains a small on-demand addition', () => {
  for(const tool of ['map','paths','tree','why','wardley','roadmap','timeline','bets','case']){
    const cold=pageLoad(tool+'/index.html');
    const extra=[...moduleGraph('assets/markdown-export.js')].filter(f=>!cold.has(f));
    const bytes=extra.reduce((n,f)=>n+size(f),0);
    assert.ok(bytes<=5500,tool+' Markdown export: '+bytes+' bytes');
  }
});

test('article readers keep extra layouts and the optional worker off the default path',async()=>{
  const definitions=await loadDefinitions(ROOT);
  for(const {id,definition} of definitions){
    const page='embed/'+id+'/index.html',cold=pageLoad(page);
    for(const file of Object.keys(ARTICLE_CHUNKS))assert.ok(!cold.has(file),id+' eagerly imports '+file);
    if(definition.worker){
      const {bytes,limit}=measurePage(page,moduleGraph('embed/runtime/projector.js',cold));
      assert.ok(bytes<=limit,id+' with worker adds up to '+bytes+' bytes');
    }
  }
  for(const [entry,limit] of Object.entries(ARTICLE_CHUNKS)){
    const tool=entry.split('/').pop().replace('.js','');
    const cold=entry.startsWith('embed/runtime/')?moduleGraph('embed/runtime/mount.js',new Set(),LAZY):pageLoad('embed/'+tool+'/index.html');
    const extra=[...moduleGraph(entry)].filter(f=>!cold.has(f));
    const bytes=extra.reduce((sum,file)=>sum+size(file),0);
    assert.ok(bytes<=limit,entry+' adds '+bytes+' bytes');
  }
});

test('per-page load stays under budget', () => {
  const over = [];
  for(const page of Object.keys(PAGES)){
    const {bytes, limit} = measurePage(page, pageLoad(page));
    if(bytes > limit) over.push(page + ': ' + bytes + ' bytes > budget ' + limit);
  }
  assert.deepEqual(over, []);
});

test('Paths and Proxy Hunt defer the editor and bound the complete authoring load',()=>{
  // +200: work passed on by another page saves at once (assets/mobile.js).
  // Proxy +200: the shared footer row of sites.
  // Proxy's wrapped receipt header and measured number labels add <1 kB to the full path.
  for(const [tool,extra] of [['paths',18400],['proxy',52800]]){
    const page=tool+'/index.html';
    const cold=pageLoad(page);
    assert.ok(!cold.has('assets/vendor/codemirror.js'));
    const full=pageLoad(page,new Set([...LAZY].filter(f=>f!==tool+'/editor.js')));
    assert.ok(full.has('assets/vendor/codemirror.js'));
    const {bytes,limit}=measurePage(page,full,tool+' (with editor)');
    assert.ok(bytes<=limit+extra,tool+' with editor: '+bytes+' > '+(limit+extra));
  }
});

test('Timeline loads the source editor separately and bounds the authoring path',()=>{
  const page='timeline/index.html',cold=pageLoad(page);
  assert.ok(!cold.has('assets/vendor/codemirror.js'));
  const full=pageLoad(page,new Set([...LAZY].filter(f=>f!=='timeline/editor.js')));
  const {bytes,limit}=measurePage(page,full,'timeline (with editor)');
  // Decision chart, scenario controls and background search add about 70k uncompressed.
  // +2_000: late work and skewed finishes (timeline/derive.js, mergebias.js).
  // +12_000: finishes that wait on the same work read together (timeline/shared.js and the inverse normal it uses).
  // +2_000: an exact day's chance counts in full, and work that started early is named.
  // +1_100: print sheets for the summary and the detail (assets/print-artefact.js).
  // +9_400: a tested change shown as a move (timeline/forecast/slip.js, assets/change.js), 2026-12-26.
  assert.ok(bytes<=limit+107500,'Timeline with editor: '+bytes);
});

test('a folded Roadmap link saves the editor cost', () => {
  const page = 'roadmap/index.html';
  const files = pageLoad(page, new Set([...LAZY, 'roadmap/editor.js']));
  assert.ok(!files.has('assets/vendor/codemirror.js'));
  const {bytes, limit} = measurePage(page, files, 'roadmap (folded link)');
  assert.ok(bytes <= limit - size('assets/vendor/codemirror.js'));
});

if(process.env.WEIGHT_DEBUG){
  for(const {file, count, bytes} of workers()) console.error(file, count, 'offline responses,', bytes, 'raw bytes');
}

test('the copied slide is fetched after first paint, and the chunk stays small', () => {
  for(const tool of COPY_TOOLS){
    const cold = pageLoad(tool + '/index.html');
    const chunk = [...moduleGraph(tool + '/slide.js')].filter(f => !cold.has(f));
    assert.ok(chunk.includes('volvelle/slide.js'), tool);
    const bytes = chunk.reduce((a, f) => a + size(f), 0);
    assert.ok(bytes <= 50_000, tool + ': ' + bytes + ' bytes (' + chunk.join(', ') + ')');
  }
});

test('the Your work panel chunk stays small', () => {
  const chunk = [...moduleGraph('assets/tool-work.js')].filter(f => !pageLoad('alarm/index.html').has(f));
  const bytes = chunk.reduce((a, f) => a + size(f), 0);
  // tool-work.js 13.3k + work-store 7.3k + work-metadata 6.2k + work-actions 2.8k + saved-work-keys and
  // work-reference 2k = 31.6k; recent-ui, template-store and series are already in first paint.
  assert.ok(bytes <= 33_000, 'Your work chunk is ' + bytes + ' bytes (' + chunk.join(', ') + ')');
});

test('decision tree information and test settings stay in a small optional module',()=>{
  const page='tree/index.html', cold=pageLoad(page);
  const full=pageLoad(page,new Set([...LAZY].filter(path=>path!==INFORMATION)));
  const chunk=[...full].filter(f=>!cold.has(f));
  assert.deepEqual(chunk.sort(),[INFORMATION,'tree/information.js']);
  const bytes=chunk.reduce((sum,f)=>sum+size(f),0);
  assert.ok(bytes<=18_000,'Tree value of information weighs '+bytes+' bytes');
});

test('an ordinary tree never pays for the estimates of a linked one',()=>{
  const page='tree/index.html', cold=pageLoad(page);
  assert.deepEqual([...cold].filter(f=>f.startsWith('decisions/')||f.startsWith('volvelle/metric')),[]);
  const full=pageLoad(page,new Set([...LAZY].filter(path=>!TREE_DOCUMENT.slice(0,2).includes(path))));
  const chunk=[...full].filter(f=>!cold.has(f)),bytes=chunk.reduce((sum,f)=>sum+size(f),0);
  // Every dialog and analysis counts here, though each loads when it is opened.
  assert.ok(bytes<=760_000,'A linked decision adds '+bytes+' bytes');
});

test('Volvelle can link to a decision without loading its Tools workspace',()=>{
  for(const file of readdirSync(join(ROOT,'volvelle')).filter(f=>f.endsWith('.html'))){
    const graph=pageLoad('volvelle/'+file,new Set());
    assert.deepEqual([...graph].filter(f=>f.startsWith('decisions/')),[],file);
  }
});

test('worked decisions defer funding and note imports until a reader requests a trial',()=>{
  const page='decisions/index.html', cold=pageLoad(page),full=pageLoad(page,new Set());
  assert.deepEqual([...cold].filter(f=>f.startsWith('bets/')),[]);
  for(const file of [FUNDING,'bets/funding-inputs.js','decisions/funding-review-page.js','volvelle/funding-review.js']){
    assert.ok(full.has(file));
    assert.ok(!cold.has(file));
  }
});

test('Bets funds a subset only on request and keeps the comparison small',()=>{
  const page='bets/index.html', cold=pageLoad(page);
  const full=pageLoad(page,new Set([...LAZY].filter(path=>path!==FUNDING)));
  const chunk=[...full].filter(f=>!cold.has(f));
  assert.deepEqual(chunk.filter(f=>f.startsWith('bets/')).sort(),['bets/funding-summary.js',FUNDING,'bets/funding.js']);
  const bytes=chunk.reduce((sum,f)=>sum+size(f),0);
  assert.ok(bytes<=38_000,'Bets funding comparison weighs '+bytes+' bytes');
  // Saving a decision carries the full original terms. Only the Note
  // action should load its serializer, even after a custom selection.
  const saved=pageLoad(page,new Set([...LAZY].filter(path=>path!==FUNDING&&path!==FUNDING_NOTE)));
  const extra=[...saved].filter(f=>!full.has(f));
  assert.ok(extra.includes(FUNDING_NOTE));
  assert.ok(extra.reduce((n,f)=>n+size(f),0)<=6200);
});

test('workshop review loads on demand with only its own adapter',()=>{
  for(const tool of ['duel','gauge','premortem','rank']){
    const page=tool+'/index.html', cold=pageLoad(page);
    for(const part of REVIEWS)assert.ok(!cold.has(part),tool+' loaded '+part);
    const full=pageLoad(page,new Set([...LAZY].filter(path=>!REVIEWS.includes(path))));
    const chunk=[...full].filter(f=>!cold.has(f));
    assert.deepEqual(chunk.filter(f=>REVIEWS.includes(f)).sort(),['assets/workshop-review.js',tool+'/brief.js']);
    const bytes=chunk.reduce((sum,f)=>sum+size(f),0);
    assert.ok(bytes<=14000,tool+' brief review weighs '+bytes+' bytes');
  }
});

test('Roadmap defers the text export until Copy Markdown', () => {
  const cold=pageLoad('roadmap/index.html');
  const chunk=[...moduleGraph(ROADMAP_TEXT)].filter(file=>!cold.has(file));
  assert.deepEqual(chunk,[ROADMAP_TEXT]);
  assert.ok(size(ROADMAP_TEXT)<=5200); // includes the type directives for Markdown round trips
});

test('the Roadmap importer chunk stays small', () => {
  const chunk = [...moduleGraph('roadmap/import.js')].filter(f => !pageLoad('roadmap/index.html').has(f));
  const bytes = chunk.reduce((a, f) => a + size(f), 0);
  // import.js alone: 27.9k at first, 33.2k since 2026-12-06 (it reads Blocked by, Due and Status columns into needs, fixed dates
  // and status tags). parse.js, its only import, is already in first paint.
  assert.ok(bytes <= 35_000, 'Roadmap importer chunk is ' + bytes + ' bytes (' + chunk.join(', ') + ')');
});

test('the Roadmap card-menu editors (Needs… checklist, tag writers) stay a small lazy chunk', () => {
  const chunk = [...moduleGraph('roadmap/needs-menu.js'), ...moduleGraph('roadmap/edit-links.js')].filter((f, i, all) => all.indexOf(f) === i && !pageLoad('roadmap/index.html').has(f));
  const bytes = chunk.reduce((a, f) => a + size(f), 0);
  assert.ok(bytes <= 12_000, 'Roadmap editors chunk is ' + bytes + ' bytes (' + chunk.join(', ') + ')');
});

test('the Appearance menu stays a small lazy chunk on every page that has it', () => {
  const pages = ['roadmap/index.html', ...Object.keys(PAGES).filter(page => pageLoad(page).has('assets/palette-wiring.js'))];
  assert.ok(pages.length >= 6, 'Roadmap and the chart tools: ' + pages.join(', '));
  for(const page of pages){
    const chunk = [...moduleGraph('assets/appearance-menu.js')].filter(f => !pageLoad(page).has(f));
    const bytes = chunk.reduce((a, f) => a + size(f), 0);
    // Palette plus the three editable type roles, still fetched only on demand.
    assert.ok(chunk.reduce((n,f)=>n+transfer(f),0) <= 5_000, page + ' Appearance transfer');
    assert.ok(bytes <= 13_000, page + ' Appearance chunk is ' + bytes + ' bytes (' + chunk.join(', ') + ')');
  }
});

test('the link-safety keeper stays a small lazy chunk on every text tool', () => {
  const pages = Object.keys(PAGES).filter(page => pageLoad(page).has('assets/mobile.js'));
  assert.ok(pages.length >= 12, pages.join(', '));   // 12 since Risk became an instrument (2026-12)
  for(const page of pages){
    const chunk = [...moduleGraph('assets/keep-draft.js')].filter(f => !pageLoad(page).has(f));
    const bytes = chunk.reduce((a, f) => a + size(f), 0);
    /* 2026-12-12: keeps the earlier draft as a copy in Your work on a linked document's first edit, with the copy store where a page lacks it. */
    assert.ok(bytes <= 5_000, page + ' keeper chunk is ' + bytes + ' bytes (' + chunk.join(', ') + ')');
  }
});

test('native File actions defer the Volvelle bridge and never load the studio',()=>{
  for(const page of Object.keys(PAGES).filter(p=>read(p).includes('data-volvelle-return'))){
    const cold=pageLoad(page);
    assert.ok(!cold.has('assets/volvelle-link.js'));
    const chunk=[...moduleGraph('assets/volvelle-link.js')].filter(f=>!cold.has(f));
    assert.ok(chunk.reduce((n,f)=>n+size(f),0)<=4_000,page+': '+chunk.join(', '));
  }
});

test('the Forecast dialogs and the update notice stay small lazy chunks', () => {
  const dialogs = [...moduleGraph('timeline/forecast/dialogs.js')].filter(f => !pageLoad('timeline/index.html').has(f));
  /* 2026-12-15: every Forecast dialog, from Scenarios to Review changes. Actual 11.4k with the scenario library. */
  assert.ok(dialogs.reduce((a, f) => a + size(f), 0) <= 13_000, dialogs.join(', '));
  const withWorker = Object.keys(PAGES).filter(page => pageLoad(page).has('assets/pwa.js'));
  assert.ok(withWorker.length >= 20, withWorker.join(', '));
  for(const page of withWorker){
    const chunk = [...moduleGraph('assets/update-notice.js')].filter(f => !pageLoad(page).has(f));
    /* 2026-12-15: says a waiting release takes over once every page of the site is closed. Actual 1.4k. */
    assert.ok(chunk.reduce((a, f) => a + size(f), 0) <= 2_600, page + ': ' + chunk.join(', '));
  }
});

test('the Timeline Comes after… checklist stays a small lazy chunk', () => {
  const chunk = [...moduleGraph('timeline/after-menu.js')].filter(f => !pageLoad('timeline/index.html').has(f));
  const bytes = chunk.reduce((a, f) => a + size(f), 0);
  /* 2026-12-06: fetched when the card menu's Comes after… row opens (timeline/app.js imports it on demand). Actual 5.1k. */
  assert.ok(bytes <= 6_500, 'Timeline Comes after chunk is ' + bytes + ' bytes (' + chunk.join(', ') + ')');
});

test('the Forecast continuation page stays a small lazy chunk', () => {
  const chunk = [...moduleGraph('timeline/forecast/pages.js')].filter(f => !pageLoad('timeline/index.html').has(f));
  const bytes = chunk.reduce((a, f) => a + size(f), 0);
  /* 2026-12-15: fetched only when a plan leaves out more names than the export cover holds. Actual 2.0k. */
  assert.ok(bytes <= 3_000, 'Forecast continuation page chunk is ' + bytes + ' bytes (' + chunk.join(', ') + ')');
});

test('the Timeline Due before… panel stays a small lazy chunk', () => {
  const chunk = [...moduleGraph('timeline/before-menu.js')].filter(f => !pageLoad('timeline/index.html').has(f));
  const bytes = chunk.reduce((a, f) => a + size(f), 0);
  /* 2026-12-06: fetched when the card menu's Due before… row opens (timeline/app.js imports it on demand). Actual 4.5k. */
  assert.ok(bytes <= 6_000, 'Timeline Due before chunk is ' + bytes + ' bytes (' + chunk.join(', ') + ')');
});

test('Rank decision examples stay optional and small',()=>{
  const file='rank/decision-start.js',cold=pageLoad('rank/index.html');
  const extras=[...moduleGraph(file,new Set(),new Set(['rank/challenge.js']))].filter(f=>!cold.has(f));
  assert.ok(!cold.has(file));
  const bytes=extras.reduce((n,f)=>n+size(f),0);
  assert.ok(bytes<=14_000,'Optional examples weigh '+bytes+' bytes ('+extras.join(', ')+')');
});

test('decision challenges stay off the opening path',()=>{
  const entry='rank/challenge.js';
  const base=moduleGraph('rank/decision-start.js',pageLoad('rank/index.html'),new Set([entry]));
  moduleGraph('rank/units-app.js',base);
  assert.ok(!base.has(entry));
  const extra=[...moduleGraph(entry)].filter(f=>!base.has(f));
  const bytes=extra.reduce((sum,f)=>sum+size(f),0);
  assert.ok(bytes<=26_000,'Rank challenge weighs '+bytes+' bytes ('+extra.join(', ')+')');
});

test('the Rank pounds-and-weeks chunk stays small', () => {
  const chunk = [...moduleGraph('rank/units-app.js')].filter(f => !pageLoad('rank/index.html').has(f));
  const bytes = chunk.reduce((a, f) => a + size(f), 0);
  /* 64k -> 76k 2026-12-06: the plan search (bestPlan), the safer-plan sentence, and the off-main-thread run (assets/sim-sequencer.js and sim-pending.js, shared with Bets and Tree). Actual 74.6k. This cap is the mode's own and loads only when the mode opens.
     76k -> 77k 2026-12-23: the method text says the plan uses medians and what that means. Actual 76.0k.
     77k -> 79k 2026-12-24: the number reader is shared with Tree, Bets and Fermi (assets/amounts.js). Actual 78.4k. */
  assert.ok(bytes <= 79_000, 'Rank units chunk is ' + bytes + ' bytes (' + chunk.join(', ') + ')');
});

test('no orphaned shipped modules', () => {
  const reachable = new Set();
  // The note readers and Volvelle gallery have their own startup checks.
  const entries=[...Object.keys(PAGES),'decisions/linked/index.html','decisions/metrics/index.html','decisions/register/index.html','volvelle/index.html'];
  for(const page of entries) for(const f of pageLoad(page, new Set())) reachable.add(f);
  ['home/sw.js', 'energy/sw.js', 'assets/pwa.js'].forEach(f => reachable.add(f));
  for(const file of COMPATIBILITY_MODULES) moduleGraph(file, reachable);
  // Explicit authoring and portable-export roots are consumed by the release
  // CLI/website, not the iframe. Walk their real imports instead of exempting JS.
  for(const entry of STANDARD_REGISTRY)moduleGraph(entry.file,reachable);
  for(const file of ['embed/core/legacy.js','embed/portable/definition.js','embed/portable/legacy.js'])moduleGraph(file,reachable);
  const orphans = [];
  const DIRS = [...TOOL_DIRS, 'energy', 'home', 'explore', 'backup', 'privacy', 'assets', 'embed'];
  for(const d of DIRS){
    (function walk(dir){
      for(const f of readdirSync(join(ROOT, dir))){
        if(f === 'tests' || f === 'node_modules' || (dir==='embed'&&f==='current')) continue;
        const rel = dir + '/' + f;
        if(statSync(join(ROOT, rel)).isDirectory()) walk(rel);
        else if(f.endsWith('.js') && !f.endsWith('.test.mjs') && !reachable.has(rel)) orphans.push(rel);
      }
    })(d);
  }
  assert.deepEqual(orphans, [], 'unreachable shipped modules: ' + orphans.join(', '));
});
