import {test} from 'node:test';
import assert from 'node:assert/strict';
import {copyMarkdown} from '../assets/markdown-copy.js';
import {roadmapToMarkdown} from '../roadmap/markdown.js';
import {parse} from '../roadmap/parse.js';
import {decodeHash} from '../assets/series.js';

test('Markdown includes only a link that can reopen this revision', async () => {
  globalThis.location = new URL('https://example.org/roadmap/#stale');
  let copy, status;
  Object.defineProperty(navigator, 'clipboard', {value: {async writeText(t){ copy = t; }}});
  const state = {t: 'NOW\nRead offline', e: 0, b: 2};
  const run = maxLength => copyMarkdown({state, maxLength, say: t => status = t,
    render: href => roadmapToMarkdown(parse(state.t), {href})});
  await run();
  assert.deepEqual(await decodeHash(copy.match(/#(z:[\w-]+)/)[1]), state);
  await run(1);
  assert.match(copy, /Read offline/);
  assert.doesNotMatch(copy, /Live roadmap|stale/);
  assert.match(status, /link unavailable/);
});
