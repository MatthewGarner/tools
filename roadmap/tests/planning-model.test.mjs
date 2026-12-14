import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanPlan, read, revise, counts, cut, review, changes, postponements} from '../planning/model.js';
import {example, history} from './fixtures/planning-example.js';
import {solve} from '../planning/planner.js';

const m = read(example.text);
const {facts} = cleanPlan(example);

test('the accepted source and decision history reflect each January alternative', () => {
  const {options} = solve(m, {LIB:0});
  assert.deepEqual(options.map(o => o.moves), [{LIB:0, READ:2}, {LIB:0, READ:1, GIFT:2}]);
  for (const option of options) {
    const next = read(revise(example.text, option));
    assert.deepEqual(counts(next), [3,3,1,2,1,1]);
    assert.deepEqual(changes(m,next).map(row => row.i.key).sort(), Object.keys(option.moves).sort());
  }
});

test('a school pilot keeps its prerequisites and a pinned pilot prevents cutting gifting', () => {
  assert.deepEqual(cut(m, [], ['SCHOOL'], true).remove, ['READ','STREAK','DIGEST']);
  assert.deepEqual(cut(m, [], ['GIFT'], false).remove, ['GIFT','FAMILY','SCHOOL']);
  assert.deepEqual(cut(m, ['SCHOOL'], ['GIFT'], false).blocked.map(i => i.key), ['SCHOOL']);
});

test('keeping only the experiment makes its missing follow-ups advisory', () => {
  const reduced = read(revise(example.text, cut(m, [], ['READ'], true)));
  assert.ok(reduced.items.some(i => i.key === 'READ'));
  assert.ok(!reduced.items.some(i => i.cond));
  assert.match(reduced.warnings.join(' '), /has no items that depend on it/);
});

test('review distinguishes conditional work, missing evidence, expiring assumptions and late decisions', () => {
  const inspect = plan => review(plan, facts, '2026-12-14');
  const r = inspect(m);
  assert.equal(r.worlds.length, 2);
  assert.equal(r.always.length, 8);
  assert.ok(!r.always.some(i => i.cond));
  assert.deepEqual(r.gaps.find(g => g.i.key === 'DIGEST').missing, ['owner','evidence']);
  assert.deepEqual(r.expired.map(g => g.i.key).sort(), ['LIB','READ']);
  const library = report => report.decisions.find(d => d.i.key === 'LIB');
  assert.equal(library(r).date, '2027-02-01');
  const earlier = library(inspect(read(revise(example.text, {moves:{LIB:0, READ:2}}))));
  assert.equal(earlier.date, '2026-12-04');
  assert.equal(earlier.late, true);
});

test('renaming library access does not hide either postponement', () => {
  assert.equal(postponements(history).get('LIB'), 2);
});

test('ambiguous keys and calendar dates cannot enter the shared plan', () => {
  for (const key of ['', '[key: LIB]']) {
    assert.throws(() => read(example.text.replace('[key: READ]', key)), /unique key/);
  }
  assert.throws(() => cleanPlan({...example, facts:{LIB:{review:'2027-02-31'}}}), /review date/);
});

test('the planner accepts a large, eight-quarter roadmap with two undated columns', () => {
  const text = ['horizons: quarterly from Q1 2027 x8, Later, Ideas','wip: 40',
    ...Array.from({length:8}, (_,q)=>['Q'+(1+q%4)+' '+(2027+Math.floor(q/4)),
      ...Array.from({length:15}, (_,n)=>'Team: Work '+n+' [key: T'+q+'-'+n+'] -- '+ 'A longer item note. '.repeat(6))]).flat(),
    'Ideas','Research [key: IDEA]'].join('\n');
  const model = read(text);
  assert.equal(model.items.length, 121);
  assert.equal(model.horizons.length, 10);
  const [option] = solve(model, {IDEA:1}).options;
  const moved = read(revise(text, option));
  assert.equal(counts(moved)[1],16);
  const report = review(moved,{IDEA:{lead:7}},'2026-12-14');
  assert.equal(report.decisions[0].date, '2027-03-25');
  assert.equal(review(model,{IDEA:{lead:7}}).decisions.length,0);
});

test('a qualitative plan can move into a missing section with the work limit disabled', () => {
  const text = 'wip: off\nNow\nProducts: Plan [key: XYZ]\nProducts: Build [key: ABC] [needs: XYZ]';
  const m = read(text);
  const [option] = solve(m,{ABC:2}).options;
  assert.deepEqual(counts(read(revise(text,option))),[1,0,1]);
  assert.equal(review(m,{ABC:{lead:7}}).decisions.length,0);
});

test('quarterly spans stay inside dated columns and work cannot spill into Later', () => {
  const m = read('horizons: quarterly from Q1 2027 x2, Later\nQ1 2027\nStudy [key: A] x2\nQ2 2027\nLaunch [key: B] [fixed: 2027-05-31]');
  assert.equal(solve(m,{A:0}).options.length,1);
  assert.equal(solve(m,{A:1}).options.length,0);
  assert.equal(solve(m,{A:2}).options.length,0);
});
