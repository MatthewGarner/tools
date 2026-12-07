/* The editor's idea of a recognised tag comes from the parser, so they cannot drift. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse, classifyTag} from '../parse.js';

const md = readFileSync(new URL('../../DSL.md', import.meta.url), 'utf8');
const block = md.match(/```dsl tool=roadmap\n([\s\S]*?)```/)[1];
const tagsIn = text => [...text.matchAll(/\[([^\]]+)\]/g)].map(m => m[1]);

test('every tag form in the DSL.md roadmap example highlights as recognised', () => {
  const tags = tagsIn(block.split('\n').map(l => l.replace(/ -- .*$/, '')).join('\n'));
  assert.ok(tags.length >= 5, 'the example has tags: ' + tags.join(' | '));
  for(const t of tags) assert.ok(classifyTag(t), '[' + t + '] reads as recognised');
  assert.ok(tags.some(t => classifyTag(t) === 'needs') && tags.some(t => classifyTag(t) === 'fixed') && tags.some(t => classifyTag(t) === 'bet') && tags.some(t => classifyTag(t) === 'cond'));
});

test('classifyTag agrees with the parser: a tag is recognised exactly when the parser does not warn about it', () => {
  const forms = ['doing', 'in progress', 'on track', 'bet: retention', 'bet: retention won', 'if retention', 'unless retention', 'needs: Other', 'fixed: 2027-11-30', 'fixed: Nov 2027',
    'bet x', 'bet: two words', 'bet: won', 'if', 'if: x', 'if two words', 'needs', 'needs:', 'needs Other', 'fixed', 'fixed: tomorrow', 'fixed 2027-11-30', 'nonsense'];
  for(const t of forms){
    const needsBet = /^(if|unless)\b/i.test(t);
    const m = parse('NOW\n' + (needsBet ? 'Other [bet: retention]\n' : 'Other\n') + 'NEXT\nA [' + t + ']');
    const warned = m.warnings.some(w => /^line 4:/.test(w) && !/has no items that depend on it/.test(w));
    assert.equal(!!classifyTag(t), !warned, '[' + t + '] recognised=' + !!classifyTag(t) + ' warned=' + warned + ' ' + JSON.stringify(m.warnings));
  }
});
