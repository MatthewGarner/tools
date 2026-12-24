/* The complete Node suite, faster. `npm run test:node` runs the same files one at a
   time; this runs them side by side, then the wall-clock tests alone so that busy
   neighbours cannot trip a timing budget. Arguments and globs come from that script. */
import {spawnSync} from 'node:child_process';
import {globSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {ROOT, nodeArgs} from './test-plan.mjs';

/* A test file that reads the clock to judge speed. New ones are found by their own source. */
export const isTimed = source => /\bperformance\.now\(|\bprocess\.hrtime\b/.test(source);

export function nodeFiles(){
  const files = [...new Set(globSync(nodeArgs.filter(a => !a.startsWith('-')), {cwd: ROOT}))].sort();
  const timed = files.filter(f => isTimed(readFileSync(join(ROOT, f), 'utf8')));
  return {together: files.filter(f => !timed.includes(f)), timed};
}

if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href){
  const {together, timed} = nodeFiles();
  if(!together.length || !timed.length) throw new Error('A Node test group is empty');
  let failed = false;
  for(const [label, files, extra] of [['side by side', together, []], ['alone, timed', timed, ['--test-concurrency=1']]]){
    console.log(`Node tests ${label}: ${files.length} files`);
    if(spawnSync(process.execPath, ['--test', ...extra, ...files], {cwd: ROOT, stdio: 'inherit'}).status !== 0) failed = true;
  }
  process.exitCode = failed ? 1 : 0;
}
