/* One conservative selection policy for local work and CI. Unknown scope is full. */
import {execFileSync} from 'node:child_process';
import {readFileSync, existsSync, globSync} from 'node:fs';
import {posix, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {TOOL_DIRS, ENERGY_TOOL_DIRS} from './tool-dirs.mjs';
import {LAB_ROUTES} from './suite-pages.mjs';
import {HANDOFF_CONTRACTS} from './handoff-contracts.mjs';
import {workers} from './gen-sw.mjs';

export const ROOT = fileURLToPath(new URL('../', import.meta.url));
// Read the same simple node command used by npm and CI. Keep its globs
// intact for Node's own test runner in the full local gate.
const [node,...nodeArgs]=JSON.parse(readFileSync(join(ROOT,'package.json'))).scripts['test:node'].split(/\s+/);
if(node!=='node'||nodeArgs[0]!=='--test')throw Error('Expected a direct node --test command');
export {nodeArgs};

// These three require installed browsers or a built package. All other
// Volvelle tests run in the pure gate, however deeply nested.
export const integrationTests=[
  'dev/volvelle-markdown/plugin.test.mjs',
  'dev/volvelle-package/package.test.mjs',
  'dev/volvelle-package/reader.test.mjs',
];
const SPEC=['--test','--test-reporter=spec'];
// How CI runs them (dev/pw/run.mjs --portable), after the Markdown build. The
// plugin file drives two engines; complementary patterns run them side by
// side, and a test that names neither engine goes with the second.
export const PORTABLE_CHECKS=[
  {name:'plugin webkit',args:[...SPEC,'--test-name-pattern=^webkit','dev/volvelle-markdown/plugin.test.mjs']},
  {name:'plugin chromium and shared',args:[...SPEC,'--test-skip-pattern=^webkit','dev/volvelle-markdown/plugin.test.mjs']},
  {name:'package and reader',args:[...SPEC,'dev/volvelle-package/package.test.mjs','dev/volvelle-package/reader.test.mjs']},
];
export const volvelleTests=globSync(['volvelle/**/*.test.mjs','dev/volvelle-*/**/*.test.mjs'],
  {cwd:ROOT,exclude:['**/node_modules/**','**/dist/**']})
  .map(path=>path.replaceAll('\\','/')).filter(path=>!integrationTests.includes(path)).sort();
export const CORE_TOOLS = [...TOOL_DIRS, ...ENERGY_TOOL_DIRS.map(t => 'energy/' + t)];
export const TOOL_ROOTS = [...CORE_TOOLS, ...LAB_ROUTES.map(t => 'lab/dist/' + t)];
export const SUITES = JSON.parse(readFileSync(new URL('./pw/package.json', import.meta.url))).scripts.verify
  .split('&&').map(s => s.trim().replace(/^node\s+/, ''));

// These scripts implement per-tool scopes. Others remain whole integration journeys.
export const FILTER_TOOLS = {
  'smoke.mjs': CORE_TOOLS,
  'mobile.mjs': CORE_TOOLS,
  'untouched.mjs': ['roadmap','tree','why','map','wardley','bets','gauge','timeline','case','paths','proxy','premortem'],
  'links.mjs': ['roadmap','tree','why','map','wardley','bets','gauge','timeline','case','paths','proxy','duel','rank'],
  'webkit.mjs': CORE_TOOLS,
  'layout.mjs': ['roadmap','tree','why','map','wardley','bets','gauge','timeline','case','paths','proxy'],
  'check-eip.mjs': ['tree','why','roadmap','map','wardley','timeline','bets','gauge','paths'],
  'first-screen.mjs': CORE_TOOLS,
  'tool-shell.mjs': ['fermi','roadmap','alarm'],
  'tool-shell-pages-1.mjs': ['why','tree','map','wardley','bets'],
  'tool-shell-pages-2.mjs': ['paths','proxy','rank','duel','flow'],
  'tool-shell-pages-3.mjs': ['timeline','case','premortem','gauge','signal-vs-noise'],
  'tool-shell-pages-4.mjs': ['energy/cycles','energy/risk','energy/frequency','energy/merit-order'],
  'motion.mjs': ['alarm','flow','energy/merit-order','timeline','tree','why','roadmap','map','bets','gauge','wardley','energy/risk','energy/cycles'],
};
const all = TOOL_ROOTS;
export const SUITE_TOOLS = {
  ...FILTER_TOOLS,
  'standard-embeds.mjs': all,
  'lab-article-origin.mjs': LAB_ROUTES.map(t => 'lab/dist/' + t),
  'lab-migration.mjs': LAB_ROUTES.map(t => 'lab/dist/' + t),
  'backup.mjs': all, 'suite.mjs': all, 'recent-work.mjs': all, 'templates.mjs': all, 'identity.mjs': all, 'front-door.mjs': all, 'lab-phone.mjs': all,
  'design-bar.mjs': all,
  'energy-design-bar.mjs': ENERGY_TOOL_DIRS.map(t => 'energy/' + t),
  'workshop-design.mjs': ['flow','alarm','duel','premortem','gauge','rank','case'],
  'frequency.mjs': ['energy/frequency'],
  'check.mjs': ['roadmap'], 'chapter.mjs': ['roadmap','case'],
  'chapter-interactions.mjs': ['roadmap'], 'roadmap-planning.mjs': ['roadmap'], 'timeline.mjs': ['timeline'], 'export-fidelity.mjs': ['roadmap','timeline'],
  'paths-budget.mjs': ['paths'], 'map.mjs': ['map','gauge'], 'case.mjs': ['case'], 'proxy.mjs': ['proxy'],
  'volvelle.mjs': ['why','map','paths','roadmap','timeline','tree','wardley','bets','case'],
  'assistant-roundtrip.mjs': ['rank','proxy','roadmap','timeline','why','gauge','case'],
  'gauge.mjs': ['gauge','fermi'], 'signal.mjs': ['signal-vs-noise'],
  'pwa.mjs': CORE_TOOLS, 'pwa-upgrade.mjs': CORE_TOOLS,
};

export function toolId(value){
  let name = value.replace(/^\/+|\/+$/g, '').split('#')[0];
  if(ENERGY_TOOL_DIRS.includes(name)) name = 'energy/' + name;
  if(name.startsWith('lab/') && !name.startsWith('lab/dist/')) name = name.replace('lab/', 'lab/dist/');
  if(!TOOL_ROOTS.includes(name)) throw new Error('Unknown tool: ' + value);
  return name;
}
export function owner(path){ return TOOL_ROOTS.find(t => path.startsWith(t + '/')); }
const DOCS = new Set(['AGENTS.md','CLAUDE.md','PRODUCT.md','.github/pull_request_template.md','README.md','ARCHITECTURE.md','CONSOLIDATION.md','energy/README.md']);
export const isDocumentation = path => DOCS.has(path) || /^docs\/.*\.md$/.test(path) ||
  /^lab\/docs\/.*\.md$/.test(path) || (owner(path) && /\/(README|CONTEXT)\.md$/.test(path));

export function expandTools(tools, edges){
  const affected = new Set(tools);
  let changed = true;
  while(changed){
    changed = false;
    for(const [dependency, consumer] of edges)
      if(affected.has(dependency) && !affected.has(consumer)){ affected.add(consumer); changed = true; }
  }
  return [...affected].sort();
}

/* Literal references in JS, CSS and HTML, plus explicit URL handoffs. This is
   deliberately not advertised as a complete JS dependency parser. Computed
   imports, missing files, shared code and deletions choose the full gate. */
// Comments are valid between call tokens. Recognise that trivia without
// stripping comments from string literals, then inspect the complete operand.
const JS_TRIVIA = String.raw`(?:\s|/\*[\s\S]*?\*/|//[^\r\n\u2028\u2029]*(?:[\r\n\u2028\u2029]|$))`;
const IMPORT_CALL = new RegExp(String.raw`\bimport${JS_TRIVIA}*\(`, 'g');
const WORKER_CALL = new RegExp(String.raw`\bnew${JS_TRIVIA}+Worker${JS_TRIVIA}*\(`, 'g');

// Only expand loads with a bounded set of shipped targets. Match the
// operand at this call site, not the filename alone. If the loader or its
// guard changes, fall back to full coverage until the bound is reviewed.
function dynamicTargets(file,source,operand,files){
  if(file==='timeline/forecast/controller.js' &&
      operand.startsWith("'./dialogs.js'+(tries?'?retry='+tries:''))"))
    return files.filter(path=>path==='timeline/forecast/dialogs.js');
  if(file==='lab/dist/shared/article-import.js' &&
      operand.startsWith('`../../../embed/definitions/lab-${route}.js`)') &&
      source.includes("if(!/^[a-z][a-z-]*$/.test(route))throw"))
    return files.filter(path=>/^embed\/definitions\/lab-[a-z-]+\.js$/.test(path));
  if(file==='embed/runtime/project-worker.js' && operand.startsWith('url.href)') &&
      source.includes("if(url.origin!==location.origin || !url.pathname.includes('/embed/definitions/') || !url.pathname.endsWith('.js') || url.search || url.hash)"))
    return files.filter(path=>('/'+path).includes('/embed/definitions/')&&path.endsWith('.js'));
  return [];
}

export function dependencyEdges(sources){
  const paths = Array.from(sources, ([path]) => path);
  const edges = [], references = [];
  for(const [file, source] of sources){
    // Release manifests enumerate every asset; they are generated dependents,
    // not a reason that a calculator edit changes every other tool's behavior.
    if(['home/sw.js','energy/sw.js'].includes(file)) continue;
    for(const match of source.matchAll(IMPORT_CALL)){
      const operand = source.slice(match.index + match[0].length);
      if(!/^\s*(?:'[^']*'|"[^"]*"|`[^`$]*`)\s*\)/.test(operand)){
        const targets=dynamicTargets(file,source,operand,paths);
        if(!targets.length)return {edges, references, uncertain:file + ': computed or unrecognised import'};
        for(const target of targets)references.push([target,file]);
      }
    }
    for(const match of source.matchAll(WORKER_CALL)){
      const operand = source.slice(match.index + match[0].length);
      if(!/^\s*(?:new\s+URL\(\s*)?(?:'[^']*'|"[^"]*"|`[^`$]*`)\s*[,)]/.test(operand))
        return {edges, references, uncertain:file + ': computed or unrecognised worker'};
    }
    const addReference = ref => {
      ref = ref.split(/[?#]/)[0];
      if(!/^(?:\.{1,2}\/|\/(?!\/))/.test(ref) || !/\.(js|mjs|css|html|json|svg|png|woff2)$/.test(ref)) return;
      const target = ref.startsWith('/') ? ref.slice(1) : posix.normalize(posix.join(posix.dirname(file), ref));
      references.push([target,file]);
    };
    // CSS permits unquoted url() operands; quoted-string scanning alone drops
    // @import url(../another-tool/style.css) and its reverse dependency.
    for(const match of source.matchAll(/\burl\(\s*(?:(["'])(.*?)\1|([^\s)]+))\s*\)/g)) addReference(match[2] || match[3]);
    for(const match of source.matchAll(/["'`](\.{1,2}\/[^"'`\s<>]+|\/(?!\/)[^"'`\s<>]+)["'`]/g)){
      // Directory navigation links are not module dependencies. URL handoffs
      // are covered explicitly below; files propagate by their actual path.
      addReference(match[1]);
    }
  }
  for(const contract of HANDOFF_CONTRACTS){
    const [source,target] = contract.route.split(' → ');
    const from=toolId(source);
    // Decisions is a shared workspace. Changes there already run the full
    // gate. A change to either source must still exercise the whole journey.
    if(target==='/decisions/linked/'){
      if(!SUITE_TOOLS['volvelle.mjs']?.includes(from))edges.push([from,'*']);
      continue;
    }
    const to=toolId(target);
    edges.push([from, to], [to, from]);
  }
  return {edges, references};
}

export function planChanges(paths, {edges = [], references = [], deleted = [], generated = [], uncertain} = {}){
  const files = [...new Set(paths)].sort();
  const full = reason => ({mode:'full', files, tools:[], suites:SUITES, reasons:[reason]});
  if(uncertain) return full(uncertain);
  if(deleted.length) return full('Deleted or renamed paths: ' + deleted.join(', '));
  if(SUITES.some(s => !SUITE_TOOLS[s])) return full('A browser suite has no ownership metadata');
  if(!files.length) return {mode:'none', files, tools:[], suites:[], reasons:['No changes against the base or in the worktree']};
  if(files.every(isDocumentation)) return {mode:'docs', files, tools:[], suites:[], reasons:['Only allowlisted documentation changed']};
  const changed = new Set();
  for(const file of files){
    if(isDocumentation(file) || generated.includes(file)) continue;
    const tool = owner(file);
    if(!tool) return full('Shared, infrastructure or unknown path: ' + file);
    changed.add(tool);
  }
  if(!changed.size) return full('Generated files changed without an owned source change');
  // Start dependency propagation at changed FILES, not every file owned by
  // their tool. Roadmap's legacy CodeMirror URL is imported widely; changing
  // its parser must not pretend that the shared editor bundle also changed.
  const dependentFiles = expandTools(files.filter(f => !generated.includes(f)), references);
  for(const file of dependentFiles){
    if(files.includes(file)) continue;
    const tool = owner(file);
    if(!tool) return full('Changed file is consumed by shared code: ' + file);
    changed.add(tool);
  }
  const tools = expandTools(changed, edges);
  if(tools.includes('*')) return full('Affected tool is referenced by shared code or a catalogue page');
  const suites = SUITES.filter(s => SUITE_TOOLS[s].some(t => tools.includes(t)));
  if(tools.some(t => !suites.some(s => SUITE_TOOLS[s].includes(t)))) return full('Tool has no browser coverage');
  return {mode:'affected', files, tools, suites, reasons:[
    'Changed tools: ' + [...changed].join(', '),
    'Include consumers and both endpoints of registered handoffs',
    ...(generated.length ? ['Generated workers match their unchanged generator; Node and PWA checks still run'] : []),
  ]};
}

export function git(args, cwd = ROOT){ return execFileSync('git', args, {cwd, encoding:'utf8', stdio:['ignore','pipe','pipe']}); }
const lines = text => text.split('\0').filter(Boolean);
export function changedPaths({base = 'origin/main', head = 'HEAD', local = true, cwd = ROOT} = {}){
  const mergeBase = git(['merge-base', '--', base, head], cwd).trim();
  const files = lines(git(['diff','--name-only','--no-renames','-z',mergeBase,head,'--'], cwd));
  if(local){
    // Staged and unstaged edits can cancel in `diff HEAD`; both revisions
    // still need selection (and CI will test the committed result).
    files.push(...lines(git(['diff','--cached','--name-only','--no-renames','-z','--'], cwd)));
    files.push(...lines(git(['diff','--name-only','--no-renames','-z','--'], cwd)));
    files.push(...lines(git(['ls-files','--others','--exclude-standard','-z'], cwd)));
  }
  return [...new Set(files)];
}

export function repositoryGraph(files=[]){
  const tracked = lines(git(['ls-files','-z']));
  const sources = [...new Set([...tracked, ...files])].filter(file => !file.startsWith('dev/') && /\.(js|mjs|html|css)$/.test(file) &&
    !file.includes('/tests/') && !/\.test\.m?js$/.test(file) && !file.includes('/vendor/'))
    .map(file => [file, readFileSync(join(ROOT, file), 'utf8')]);
  return dependencyEdges(sources);
}

export function repositoryPlan(options = {}){
  const files = changedPaths(options);
  const deleted = files.filter(file => !existsSync(join(ROOT, file)));
  if(deleted.length) return planChanges(files, {deleted});
  if(files.every(isDocumentation))return planChanges(files);
  const graph = repositoryGraph(files);
  const generated = [];
  if(files.some(file => ['home/sw.js','energy/sw.js'].includes(file)) &&
      !files.some(file => ['dev/gen-sw.mjs','dev/sw-release.mjs'].includes(file))){
    for(const worker of workers())
      if(files.includes(worker.file) && readFileSync(join(ROOT, worker.file), 'utf8') === worker.source)
        generated.push(worker.file);
  }
  return planChanges(files, {...graph, generated});
}

export function toolPlan(names){
  const tools = names.map(toolId);
  const suites = SUITES.filter(s => SUITE_TOOLS[s]?.some(t => tools.includes(t)));
  return {mode:'focused', files:[], tools, suites, reasons:['Explicit local tool selection; not a complete change-impact check']};
}

if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href){
  const args = process.argv.slice(2), options = {};
  for(let i=0;i<args.length;i++){
    if(['--base','--head'].includes(args[i]) && (!args[i+1] || args[i+1].startsWith('--'))) throw new Error('Missing ref for ' + args[i]);
    if(args[i] === '--base') options.base = args[++i];
    else if(args[i] === '--head'){ options.head = args[++i]; options.local = false; }
    else if(args[i] !== '--json') throw new Error('Unknown option: ' + args[i]);
  }
  const plan = repositoryPlan(options);
  console.log(args.includes('--json') ? JSON.stringify(plan) : JSON.stringify(plan, null, 2));
}
