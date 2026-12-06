/* The dependency diagnosis in the verdict ladder. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, roadmapVerdict} from '../parse.js';
import {resolveVerdict} from '../../assets/verdict-core.js';

const v = text => roadmapVerdict(parse(text, {today: '2027-01-10'}));

test('items waiting on something blocked: the verdict names it and how many wait', () => {
  const r = v('NOW\nSync engine rewrite [blocked]\nNEXT\nA [needs: Sync engine rewrite]\nB [needs: Sync engine rewrite]');
  assert.equal(r.line, '2 items wait on Sync engine rewrite, which is blocked.');
  assert.equal(r.fig, '2 items');
});

test('at risk reads "at risk"; one waiter is singular', () => {
  const r = v('NOW\nSync [risk]\nNEXT\nA [needs: Sync]');
  assert.equal(r.line, '1 item waits on Sync, which is at risk.');
});

test('with several flagged needs, the one with most dependents speaks and the others are counted', () => {
  const r = v('NOW\nSync [risk]\nLicence [blocked]\nStore [blocked]\nNEXT\nA [needs: Licence]\nB [needs: Sync]\nC [needs: Sync]\nD [needs: Store]');
  assert.equal(r.line, '2 items wait on Sync, which is at risk — 2 other flagged items also hold up work.');
  const one = v('NOW\nSync [risk]\nLicence [blocked]\nNEXT\nA [needs: Licence]\nB [needs: Sync]\nC [needs: Sync]');
  assert.equal(one.line, '2 items wait on Sync, which is at risk — 1 other flagged item also holds up work.');
});

test('a tie on dependents goes to the earlier line', () => {
  const r = v('NOW\nSync [risk]\nLicence [blocked]\nNEXT\nA [needs: Licence]\nB [needs: Sync]');
  assert.match(r.line, /^1 item waits on Sync, which is at risk/);
});

test('only not-done dependents count; a done dependent, a done need and an unflagged need say nothing', () => {
  assert.equal(v('NOW\nSync [blocked]\nNEXT\nA [done] [needs: Sync]').line.includes('wait'), false);
  assert.equal(v('NOW\nSync [done]\nNEXT\nA [needs: Sync]').line.includes('wait'), false);
  assert.equal(v('NOW\nSync [doing]\nNEXT\nA [needs: Sync]').line.includes('wait'), false);
  const mixed = v('NOW\nSync [blocked]\nNEXT\nA [done] [needs: Sync]\nB [needs: Sync]');
  assert.equal(mixed.line, '1 item waits on Sync, which is blocked.');
});

test('a dependent that never runs in this world does not count', () => {
  const r = v('NOW\nBase [bet: b lost]\nSync [blocked]\nNEXT\nA [if b] [needs: Sync]');
  assert.equal(r.line.includes('wait'), false);
});

test('a link inside a cycle is unresolved and speaks for nothing', () => {
  const r = v('NOW\nA [blocked] [needs: B]\nB [needs: A]');
  assert.equal(r.line.includes('wait'), false);
});

test('it outranks the WIP breach', () => {
  const r = v('wip: 2\nNOW\nSync [blocked]\nX\nY\nNEXT\nA [needs: Sync]');
  assert.equal(r.line, '1 item waits on Sync, which is blocked.');
});

test('an authored verdict: still wins, exactly as before', () => {
  const m = parse('verdict: Our line\nNOW\nSync [blocked]\nNEXT\nA [needs: Sync]');
  const auto = roadmapVerdict(m);
  assert.equal(resolveVerdict(m.verdict, auto).line, 'Our line');
  const off = parse('verdict: off\nNOW\nSync [blocked]\nNEXT\nA [needs: Sync]');
  assert.equal(resolveVerdict(off.verdict, roadmapVerdict(off)).line, '');
});

test('a document with no needs gets exactly the verdict it got before', () => {
  assert.equal(v('NOW\nA [blocked]\nB\nNEXT\nC').line, '1 of 2 items in Now is flagged — the risk sits inside what you\'ve already committed.');
  assert.equal(v('NOW\nA\nB\nNEXT\nC').line, '2 of 3 items sit in Now — the rest is shaped, not committed.');
  assert.equal(v('NOW\nA [doing] [needs: A]').line.includes('wait'), false, 'a self-need is ignored');
});
