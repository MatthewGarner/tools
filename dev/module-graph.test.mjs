import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, writeFileSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {moduleGraph} from './module-graph.mjs';

test('a lazy allowance cannot hide the same dependency on an eager path', t => {
  const dir = mkdtempSync(join(tmpdir(), 'load-path-'));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  const graph = source => {
    writeFileSync(join(dir, 'app.js'), source);
    return moduleGraph(pathToFileURL(dir + '/'), 'app.js', new Set(), new Set(['chunk.js']));
  };
  writeFileSync(join(dir, 'chunk.js'), 'export const value = 1;');
  const lazy = "import('./chunk.js?v=1')";
  assert.equal(graph(lazy).has('chunk.js'), false);
  for(const eager of ["import './chunk.js'", "import{value}from'./chunk.js'", "export * from './chunk.js'",
    "new Worker(new URL('./chunk.js', import.meta.url))"]){
    assert.ok(graph(lazy + ';' + eager).has('chunk.js'), eager);
  }
});
