import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,globSync} from 'node:fs';
import {matchesGlob} from 'node:path';
import {nodeFiles,isTimed} from './node-gate.mjs';
import {execFileSync} from 'node:child_process';
import {ROOT,nodeArgs,volvelleTests,integrationTests,PORTABLE_CHECKS} from './test-plan.mjs';

// Compare the actual entry points with the files on disk. Include new work
// before it is staged. A helper under tests/fixtures is not a test module.
function missing(files){
 const globs=nodeArgs.filter(a=>!a.startsWith('-'));
 const registered=new Set([...volvelleTests,...integrationTests]);
 return files.filter(path=>/(?:\.test\.[cm]?js|\/tests\/[^/]+\.mjs)$/.test(path)
  &&!globs.some(g=>matchesGlob(path,g))&&!registered.has(path));
}

test('every test module reaches the normal gate or a dedicated integration runner',()=>{
 const files=execFileSync('git',['ls-files','-co','--exclude-standard','-z'],{cwd:ROOT,encoding:'utf8'}).split('\0');
 assert.ok(files.includes('dev/volvelle.test.mjs'),'the nested entry point must ship');
 assert.ok(volvelleTests.some(file=>file.startsWith('volvelle/')),'empty library discovery');
 assert.deepEqual(missing(files),[]);
 assert.deepEqual(missing(['outside/new.test.mjs','demo/tests/fixtures/example.mjs']),['outside/new.test.mjs']);
 const workflow=readFileSync(new URL('../.github/workflows/verify.yml',import.meta.url),'utf8');
 assert.ok(workflow.includes('--portable'),'CI must run the portable checks');
 for(const path of integrationTests){
  assert.ok(files.includes(path),path);
  assert.ok(PORTABLE_CHECKS.some(check=>check.args.includes(path)),path+' must be run in integration CI');
  assert.ok(!volvelleTests.includes(path));
 }
});

test('splitting a test file by name drops nothing',()=>{
 // Each file runs whole, or once with a pattern and once with that same pattern skipped.
 for(const path of integrationTests){
  const filters=PORTABLE_CHECKS.filter(check=>check.args.includes(path))
   .map(check=>check.args.filter(arg=>/^--test-(?:name|skip)-pattern=/.test(arg)));
  if(filters.length===1){assert.deepEqual(filters,[[]],path);continue}
  assert.deepEqual(filters.map(f=>f.length),[1,1],path);
  const [only,skip]=filters.flat().sort();
  assert.equal(only.replace('--test-name-pattern=',''),skip.replace('--test-skip-pattern=',''),path);
 }
});

test('the side-by-side Node run covers every file of the serial one, and times nothing in company',()=>{
 const {together,timed}=nodeFiles();
 const globs=nodeArgs.filter(a=>!a.startsWith('-'));
 const serial=[...new Set(globSync(globs,{cwd:ROOT}))].sort();
 assert.deepEqual([...together,...timed].sort(),serial);
 assert.ok(timed.includes('dev/perf.test.mjs'));
 assert.ok(isTimed('const t = performance.'+'now();'));   // split, so this file is not itself timed
 assert.ok(!isTimed('const when = Date.now();'));
});
