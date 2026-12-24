import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {repositoryGraph,planChanges,dependencyEdges,changedPaths,expandTools,SUITES,SUITE_TOOLS,FILTER_TOOLS,toolPlan} from './test-plan.mjs';
import {createScope} from './pw/_scope.mjs';
import {matrixFor} from './ci-plan.mjs';

test('documentation is a path allowlist, not a Markdown extension exemption', () => {
  assert.equal(planChanges(['docs/agent/TESTING.md','README.md','PRODUCT.md','.github/pull_request_template.md']).mode,'docs');
  assert.equal(planChanges(['rank/README.md','energy/README.md']).mode,'docs');
  assert.equal(planChanges(['rank/example.md']).mode,'affected');
  const dsl = planChanges(['DSL.md']);
  assert.equal(dsl.mode, 'full', 'both offline workers pin the assistant brief');
  assert.ok(dsl.suites.includes('assistant-roundtrip.mjs') && dsl.suites.includes('pwa.mjs'));
  assert.equal(planChanges(['unknown.md']).mode,'full');
});
test('isolated calculator selects browser witnesses without unrelated editing journeys', () => {
  const plan=planChanges(['rank/engine.js']);
  assert.equal(plan.mode,'affected'); assert.deepEqual(plan.tools,['rank']);
  for(const suite of ['smoke.mjs','mobile.mjs','webkit.mjs']) assert.ok(plan.suites.includes(suite));
  for(const suite of ['check-eip.mjs','gauge.mjs','layout.mjs']) assert.ok(!plan.suites.includes(suite));
});
test('shared paths, unknown owners, removals and uncertain imports fail closed', () => {
  for(const path of ['assets/workspace.js','api/gauge/_lib.js','dev/pw/mobile.mjs','new-tool/app.js'])
    assert.equal(planChanges([path]).mode,'full',path);
  assert.equal(planChanges(['rank/app.js'],{deleted:['rank/app.js']}).mode,'full');
  assert.equal(planChanges(['rank/app.js'],{uncertain:'computed import'}).mode,'full');
});
test('consumer closure includes transitive imports and both handoff endpoints', () => {
  const graph=dependencyEdges([
    ['case/model.js',"import {read} from '../map/readout.js';"],
    ['roadmap/model.js',"export {read} from '../case/model.js';"],
    ['rank/style.css','@import url(../tree/style.css);'],
  ]);
  const affected=planChanges(['map/readout.js'],graph).tools;
  for(const tool of ['case','roadmap','paths','gauge','fermi']) assert.ok(affected.includes(tool),tool);
  assert.ok(planChanges(['tree/style.css'],graph).tools.includes('rank'));
  assert.ok(expandTools(['premortem'],graph.edges).includes('timeline'));
});
test('a tool referenced by shared code selects full rather than losing indirect consumers', () => {
  const graph=dependencyEdges([['assets/shared.js',"import '../rank/engine.js';"]]);
  assert.equal(planChanges(['rank/engine.js'],graph).mode,'full');
});
test('catalogue links and unrelated vendor imports do not fan out a tool edit', () => {
  const graph=dependencyEdges([
    ['home/index.html','<a href="/rank/">Rank</a>'],
    ['rank/app.js',"import '../roadmap/vendor/codemirror.js';"],
  ]);
  assert.equal(planChanges(['rank/engine.js'],graph).mode,'affected');
  assert.ok(!planChanges(['roadmap/parse.js'],graph).tools.includes('rank'));
  assert.ok(planChanges(['roadmap/vendor/codemirror.js'],graph).tools.includes('rank'));
});
test('computed imports refuse to guess dependency scope', () => {
  assert.ok(dependencyEdges([['rank/app.js','import(modulePath)']]).uncertain);
  assert.ok(dependencyEdges([['rank/app.js',"import('../tree/' + name + '.js')"]]).uncertain);
  assert.ok(dependencyEdges([['rank/app.js',"new Worker('../tree/' + name + '.js')"]]).uncertain);
  assert.ok(dependencyEdges([['rank/app.js','import(`../${tool}/app.js`)']]).uncertain);
});
test('comments cannot hide computed imports or workers from dependency selection', () => {
  const calls = [
    'import /* load */ (target)',
    'import // load\n(target)',
    'import // load\r(target)',
    'new /* load */ Worker(target)',
    'new // load\nWorker(target)',
    'new Worker /* load */ (target)',
    'new Worker // load\n(target)',
  ];
  for(const call of calls){
    const source = "const target = '../' + route + '/engine.js'; " + call;
    assert.doesNotThrow(() => new Function('route', source));
    const graph = dependencyEdges([['rank/app.js',source]]);
    // The consumer is unchanged: editing Tree must not silently omit Rank.
    assert.equal(planChanges(['tree/engine.js'],graph).mode,'full',call);
  }
  for(const call of [
    "import /* load */ ('../tree/engine.js')",
    "new /* load */ Worker /* start */ ('../tree/engine.js')",
  ]){
    const graph = dependencyEdges([['rank/app.js',call]]);
    assert.equal(graph.uncertain,undefined,call);
    assert.ok(planChanges(['tree/engine.js'],graph).tools.includes('rank'),call);
  }
});
test('verified generated workers do not turn an owned edit into global browser work', () => {
  const files=['rank/engine.js','home/sw.js'];
  assert.equal(planChanges(files).mode,'full');
  assert.equal(planChanges(files,{generated:['home/sw.js']}).mode,'affected');
  assert.equal(planChanges(['home/sw.js'],{generated:['home/sw.js']}).mode,'full');
});
test('suite metadata covers the executable chain, including every filterable suite', () => {
  assert.deepEqual(Object.keys(SUITE_TOOLS).sort(),[...SUITES].sort());
  for(const [suite,tools] of Object.entries(FILTER_TOOLS)){
    assert.ok(tools.length); assert.equal(new Set(tools).size,tools.length);
    assert.ok(tools.every(t=>SUITE_TOOLS[suite].includes(t)));
  }
  assert.throws(()=>toolPlan(['made-up-tool']),/Unknown tool/);
});
test('filtered coverage cannot be satisfied by unscoped metadata or another tool', () => {
  const scope=createScope(['rank','tree'],['rank']);
  scope.unscoped();scope.checked(); assert.throws(()=>scope.validate(),/rank/);
  assert.equal(scope.wants('tree'),false);scope.checked(); assert.throws(()=>scope.validate(),/rank/);
  assert.equal(scope.wants('rank'),true);scope.checked();scope.validate();
  assert.deepEqual(scope.counts,{rank:1});
});
test('full scopes require a witness for every owned tool, and focused empty scopes fail', () => {
  const scope=createScope(['rank','tree']);scope.wants('rank');scope.checked();
  assert.throws(()=>scope.validate(),/tree/);
  scope.wants('tree');scope.checked();scope.validate();
  assert.throws(()=>createScope(['rank'],['tree']),/no supported/);
});
test('a part of a split suite fails when one of its tools runs too few checks', () => {
  const run=(n,options)=>{const scope=createScope(['rank','tree'],['rank'],options);scope.wants('rank');for(let i=0;i<n;i++)scope.checked();return scope;};
  run(9,{floors:{rank:9,tree:9}}).validate();
  assert.throws(()=>run(8,{floors:{rank:9}}).validate(),/rank ran 8, floor 9/);
  // Only the part that carries the shared checks may count as unfocused, and it must run them.
  assert.equal(run(1,{}).focused,true);
  const shared=run(9,{shared:true,floors:{rank:9,shared:2}});
  assert.equal(shared.focused,false);
  assert.throws(()=>shared.validate(),/shared ran 0, floor 2/);
  shared.unscoped();shared.checked();shared.checked();shared.validate();
});
test('CI matrix neither duplicates nor loses selected suites or tools; no-work is explicit', () => {
  const unitsIn=job=>job.units?JSON.parse(job.units):[];
  // Each suite's tools must appear once across its parts. A suite with no filter appears once.
  const work=matrix=>matrix.flatMap(unitsIn).flatMap(u=>(u.tools??['whole']).map(t=>u.suite+' '+t)).sort();
  for(const plan of [planChanges(['assets/workspace.js']),planChanges(['rank/engine.js'])]){
    const matrix=matrixFor(plan),units=matrix.flatMap(unitsIn);
    assert.deepEqual([...new Set(units.map(u=>u.suite))].sort(),[...plan.suites].sort());
    assert.equal(new Set(work(matrix)).size,work(matrix).length);
    assert.equal(matrix.find(s=>s.webkit).browsers,'chromium webkit');
    if(plan.tools.length)assert.ok(units.every(u=>!u.shared&&(u.tools??[]).every(t=>plan.tools.includes(t))));
  }
  const full=matrixFor({mode:'full',files:[],tools:[],suites:SUITES,reasons:[]});
  assert.deepEqual([...new Set(full.flatMap(unitsIn).map(u=>u.suite))].sort(),[...SUITES].sort());
  for(const suite of SUITES){
    const parts=full.flatMap(unitsIn).filter(u=>u.suite===suite);
    if(parts.length===1)assert.deepEqual([parts[0].tools,parts[0].shared],[null,false],suite+' runs whole');
    else assert.deepEqual(parts.flatMap(u=>u.tools).sort(),[...FILTER_TOOLS[suite]].sort(),suite);
  }
  assert.equal(new Set(full.map(s=>s.name)).size,full.length);
  assert.deepEqual(full.filter(s=>s.browsers==='chromium webkit').map(s=>unitsIn(s).some(u=>u.suite==='webkit.mjs')),[true]);
  assert.ok(full.filter(s=>s.browsers==='chromium').every(s=>!s.webkit&&!unitsIn(s).some(u=>u.suite==='webkit.mjs')));
  assert.deepEqual(matrixFor(planChanges(['README.md'])).map(s=>s.units),['']);
  assert.throws(()=>matrixFor({mode:'oops',suites:[]}),/Invalid CI/);
  assert.throws(()=>matrixFor({mode:'full',suites:[],tools:[]}),/cover every suite/);
  assert.throws(()=>matrixFor({mode:'affected',suites:[],tools:['rank']}),/contain selected work/);
});
test('Git collection includes branch, staged, unstaged, untracked and both rename paths', () => {
  const cwd=mkdtempSync(join(tmpdir(),'test-plan-git-'));
  const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  try{
    git('init','-q');git('config','user.email','test@example.invalid');git('config','user.name','Test');
    for(const f of ['old.js','unstaged.js','staged.js','opposing.js'])writeFileSync(join(cwd,f),'initial');
    git('add','.');git('commit','-qm','base');const base=git('rev-parse','HEAD');
    writeFileSync(join(cwd,'branch.js'),'branch');git('add','.');git('commit','-qm','branch');
    git('mv','old.js','new.js');
    writeFileSync(join(cwd,'staged.js'),'staged');git('add','staged.js');
    writeFileSync(join(cwd,'unstaged.js'),'unstaged');
    writeFileSync(join(cwd,'opposing.js'),'staged change');git('add','opposing.js');
    writeFileSync(join(cwd,'opposing.js'),'initial');
    writeFileSync(join(cwd,'untracked\nfile.js'),'untracked');
    assert.deepEqual(changedPaths({base,cwd}).sort(),['branch.js','old.js','new.js','staged.js','unstaged.js','opposing.js','untracked\nfile.js'].sort());
    assert.deepEqual(changedPaths({base,cwd,local:false}),['branch.js']);
    assert.throws(()=>changedPaths({base:'missing-ref',cwd}));
  }finally{rmSync(cwd,{recursive:true,force:true});}
});

test('each source tool exercises its handoff to the shared Decisions page',()=>{
  const graph=dependencyEdges([]);
  for(const file of ['tree/app.js','map/app.js','decisions/linked/index.html','decisions/figure-entry.js'])
    assert.ok(planChanges([file],graph).suites.includes('volvelle.mjs'),file);
  assert.equal(planChanges(['decisions/linked/index.html'],graph).mode,'full');
});

// The synthetic tests above stayed green when a single real import made
// every PR request the complete browser matrix, even a documentation edit.
test('the shipped graph scopes local changes and still follows dynamic loads',()=>{
 const graph=repositoryGraph();
 assert.equal(graph.uncertain,undefined,graph.uncertain);
 const owns=(source,consumer)=>graph.references.some(([a,b])=>a===source&&b===consumer);
 assert.ok(owns('embed/definitions/energy-risk.js','embed/runtime/project-worker.js'));
 assert.ok(owns('embed/definitions/lab-delay.js','lab/dist/shared/article-import.js'));
 assert.ok(owns('timeline/forecast/dialogs.js','timeline/forecast/controller.js'));
 const local=planChanges(['energy/risk/style.css'],graph);
 assert.equal(local.mode,'affected');
 assert.deepEqual(local.tools,['energy/risk']);
 assert.ok(local.suites.length>0&&local.suites.length<SUITES.length);
 assert.equal(planChanges(['energy/risk/deal.js'],graph).mode,'full','also used by an article');
 assert.equal(planChanges(['PRODUCT.md'],graph).mode,'docs');
});

test('an extra dynamic load in a known caller still forces full verification',()=>{
 for(const path of ['embed/runtime/project-worker.js','lab/dist/shared/article-import.js','timeline/forecast/controller.js']){
  const source=readFileSync(new URL('../'+path,import.meta.url),'utf8');
  const graph=dependencyEdges([[path,source+'\nimport(unknown)'],['embed/definitions/lab-delay.js',''],['timeline/forecast/dialogs.js','']]);
  assert.match(graph.uncertain,/computed/);
  assert.equal(planChanges(['energy/risk/style.css'],graph).mode,'full');
 }
});
