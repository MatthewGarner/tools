/* Status words people actually type: spaced forms and the "no status" words. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, isStatusWord} from '../parse.js';
import {applies, addStatus, clearStatus} from '../edit-targets.js';

const one = tag => parse('NOW\nCore: Thing [' + tag + ']');

test('spaced status words read as the status they spell, with no warning', () => {
  for(const [tag, status] of [['in progress', 'doing'], ['At Risk', 'risk'], ['complete', 'done'], ['completed', 'done']]){
    const m = one(tag);
    assert.equal(m.items[0].status, status, tag);
    assert.deepEqual(m.warnings, [], tag);
  }
});

test('extra inner spaces do not change a status word', () => {
  assert.equal(one('in   progress').items[0].status, 'doing');
});

test('words that mean "nothing to say" are accepted silently and write no status', () => {
  for(const tag of ['on track', 'not started', 'todo', 'to do', 'planned', 'To Do', 'not-started']){
    const m = one(tag);
    assert.equal(m.items[0].status, null, tag);
    assert.deepEqual(m.warnings, [], tag);
    assert.equal(m.items[0].title, 'Thing', tag);
  }
});

test('a quiet word never overrides a real status on the same line', () => {
  assert.equal(parse('NOW\nThing [at risk] [on track]').items[0].status, 'risk');
  assert.equal(parse('NOW\nThing [on track] [blocked]').items[0].status, 'blocked');
});

test('every existing alias still reads, and an unknown word still warns as before', () => {
  for(const [tag, status] of [['done','done'],['shipped','done'],['doing','doing'],['in-progress','doing'],['wip','doing'],['started','doing'],['risk','risk'],['at-risk','risk'],['blocked','blocked'],['stuck','blocked']])
    assert.equal(one(tag).items[0].status, status, tag);
  assert.deepEqual(one('maybe').warnings,
    ['line 2: unknown status [maybe]. The tool ignores it. Use done, doing, risk or blocked.']);
});

test('isStatusWord covers real and quiet words, nothing else', () => {
  assert.ok(isStatusWord('in progress') && isStatusWord('Todo') && isStatusWord('done'));
  assert.ok(!isStatusWord('bet: x') && !isStatusWord('if x') && !isStatusWord('maybe'));
});

test('editing: a spaced status is found, cycled and cleared like any other', () => {
  assert.equal(applies.status('Thing [in progress] x2', '', 'done'), 'Thing [done] x2');
  assert.equal(clearStatus('NOW\nThing [at risk] -- n', 1), 'NOW\nThing -- n');
});

test('editing: setting a status on a line holding only a quiet word replaces that word', () => {
  assert.equal(addStatus('NOW\nThing [todo] -- n', 1, 'doing'), 'NOW\nThing [doing] -- n');
});
