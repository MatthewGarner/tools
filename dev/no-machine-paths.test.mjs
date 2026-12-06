/* A browser suite must run on any machine. A builder's debugging screenshot written to a path that exists only on
   one Mac passed the local gate and failed CI (2026-12-06, layout.mjs). Evidence goes under the run's own
   evidence folder, never to an absolute path. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const DIR = fileURLToPath(new URL('./pw/', import.meta.url));
export const MACHINE_PATH = /(['"`])\/(?:private\/tmp|Users|home|var\/folders)\//;

test('no browser suite names a path on one machine', () => {
  const hits = [];
  for(const name of readdirSync(DIR).filter(n => n.endsWith('.mjs'))){
    readFileSync(DIR + name, 'utf8').split('\n').forEach((line, i) => {
      if(MACHINE_PATH.test(line)) hits.push(name + ':' + (i + 1));
    });
  }
  assert.deepEqual(hits, []);
});

test('the pattern catches the line that failed CI', () => {
  assert.ok(MACHINE_PATH.test("await page.screenshot({path: '/private/tmp/x/scratchpad/shot.png'});"));
  assert.ok(!MACHINE_PATH.test("await page.screenshot({path: join(evidence, 'shot.png')});"));
});
