/* Browser suites run on a Mac locally and on Linux in CI. A bare 'Meta+…' chord is Command on the Mac and
   nothing on Linux, so the keystroke is skipped there and the typing that follows lands wherever the caret
   was. On 2026-12-06 that left 'spread: 40..95' in the middle of a comment on CI only. Use
   'ControlOrMeta+…' (select all, end of document), or branch on process.platform on the same line. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';

const DIR = new URL('./pw/', import.meta.url);

test('no browser suite presses a Mac-only key chord', () => {
  const bad = [];
  for(const name of readdirSync(DIR).filter(f => f.endsWith('.mjs'))){
    readFileSync(new URL(name, DIR), 'utf8').split('\n').forEach((line, i) => {
      if(/['"`]Meta\+/.test(line) && !line.includes('process.platform')) bad.push(name + ':' + (i + 1));
    });
  }
  assert.deepEqual(bad, []);
});
