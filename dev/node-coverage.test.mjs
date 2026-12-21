import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {matchesGlob} from 'node:path';
import {execFileSync} from 'node:child_process';
import {ROOT,nodeArgs,volvelleTests,integrationTests} from './test-plan.mjs';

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
 const plugin=JSON.parse(readFileSync(new URL('volvelle-markdown/package.json',import.meta.url))).scripts.test;
 for(const path of integrationTests){
  assert.ok(files.includes(path),path);
  const sub='dev/volvelle-markdown/';
  assert.ok(path.startsWith(sub)?
    workflow.includes('npm --prefix dev/volvelle-markdown test')&&plugin.split(/\s+/).includes(path.slice(sub.length)):
    workflow.split(/\s+/).includes(path),path+' must be run in integration CI');
  assert.ok(!volvelleTests.includes(path));
 }
});
