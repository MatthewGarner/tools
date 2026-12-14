import assert from 'node:assert/strict';
import test from 'node:test';
import {activeCount, applyWorld, parse} from '../parse.js';
import {moveItem} from '../edit.js';
import {check, solve} from '../planning/planner.js';

const plan = body => parse('horizons: monthly from Jan 2027 x3\nwip: 3\n' + body);
const source = `horizons: monthly from Jan 2027 x3
wip: 3
Jan 2027
Sync rewrite [doing] [key:S] x2
Licensing [fixed: 2027-01-31] [key:L]
Reading reminders [key:R]
Feb 2027
Offline launch [key:O] [needs:L] [needs:S] [fixed: 2027-02-28]
Gifts [key:G]
Mar 2027
Library sign-in [key:I]`;

test('advance Library sign-in by displacing one item two months or two items one month', () => {
  const m = parse(source);
  const before = structuredClone(m);
  assert.deepEqual(check(m, {I:0}).counts, [4, 3, 0]);
  assert.deepEqual(check(m, {I:0, R:1}).counts, [3, 4, 0]);
  const result = solve(m, {I:0});
  assert.equal(result.limited, false);
  assert.deepEqual(result.options.map(o => o.moves), [{I:0, R:2}, {I:0, R:1, G:2}]);
  for(const {moves, counts} of result.options){
    let text = source;
    for(const [key, h] of Object.entries(moves)){
      const model = parse(text);
      const {srcLine, lane} = model.items.find(item => item.key === key);
      text = moveItem(text, model, srcLine, {h, lane}).text;
    }
    const edited = parse(text);
    assert.deepEqual(edited.warnings, []);
    assert.deepEqual(counts, edited.horizons.map((_, h) => activeCount(edited, h)));
    assert.deepEqual(check(edited), {problems:[], counts:[3, 3, 1]});
  }
  assert.deepEqual(m, before);
});

test('a same-month request binds a proposal, and protected work cannot be displaced', () => {
  const m = parse(source);
  assert.deepEqual(solve(m, {R:0}).options, [{moves:{}, counts:[3, 3, 1]}]);
  assert.deepEqual(solve(m, {I:0, G:1}).options.map(o => o.moves), [{I:0, R:2}]);
  assert.deepEqual(solve(m, {I:0}, ['G']).options.map(o => o.moves), [{I:0, R:2}]);
  assert.equal(solve(m, {I:0}, ['R']).options.length, 0);
  assert.equal(solve(m, {I:0, R:0}).options.length, 0);
  assert.match(check(m, {L:1}).problems.join(), /fixed/);
  assert.match(check(m, {S:1}).problems.join(), /progress/);
  assert.match(check(m, {R:1}, ['R']).problems.join(), /pinned/);
  assert.match(check(plan('Jan 2027\nPast [done] [key:P]'), {P:1}).problems.join(), /complete/);
});

test('reverse planning pulls only the prerequisites that would start too late', () => {
  const m = plan('Feb 2027\nReview [key:R] [needs:D]\nDesign [key:D]\nMar 2027\nUnrelated [key:U]\nLaunch [key:L] [needs:R]');
  assert.deepEqual(solve(m, {L:0}).options, [{moves:{R:0,D:0,L:0}, counts:[3, 0, 1]}]);
  assert.equal(solve(m, {L:0}, ['D']).options.length, 0);
  assert.deepEqual(solve(m, {L:1}).options, [{moves:{L:1}, counts:[0, 3, 1]}]);
});

test('declared spans cannot disappear beyond the board or a fixed month', () => {
  const m = plan('Feb 2027\nNew service [key:A] x2');
  assert.equal(solve(m, {A:2}).options.length, 0);
  assert.match(check(m, {A:2}).problems.join(), /beyond Mar/);
  assert.match(check(plan('Mar 2027\nOverhang [key:B] x2')).problems.join(), /beyond Mar/);
  assert.match(check(plan('Jan 2027\nOverrun [key:C] [fixed: Jan 2027] x2')).problems.join(), /fixed date/);
});

test('bet branches follow their declaration and unresolved work stays out of the commitment month', () => {
  const m = plan('Feb 2027\nExperiment [key:E] [bet: pilot]\nMar 2027\nExpand [if pilot] [key:X]\nRetire [unless pilot] [key:Y]');
  assert.deepEqual(check(m).counts, [0, 1, 2]);
  assert.equal(solve(m, {X:0}).options.length, 0);
  assert.deepEqual(solve(m, {X:1}).options[0].moves, {X:1});
  assert.equal(solve(m, {X:1, E:2}).options.length, 0);
  const lost = applyWorld(m, {pilot:'lost'});
  assert.deepEqual(check(lost).counts, [0, 1, 1]);
  assert.equal(solve(lost, {X:1}).options.length, 0);
});

test('unresolved references, cycles, duplicate keys and stale requests fail visibly', () => {
  for(const body of ['A [key:A] [needs:B]', 'A [key:A] [needs:B]\nB [key:B] [needs:A]', 'A [key:A]\nOther [key:a]']){
    const {problems, options} = solve(plan('Jan 2027\n' + body));
    assert.ok(problems.length);
    assert.deepEqual(options, []);
  }
  for(const moves of [{gone:0}, {I:4}, {I:1.5}, {I:'1'}, {I:-1}, {I:-1e12}]){
    const m = parse(source);
    assert.deepEqual(solve(m, moves).options, []);
    assert.ok(check(m, moves).problems.length);
  }
});

test('bounded search never certifies an incomplete search or returns unchecked schedules', () => {
  const rows = Array.from({length:18}, (_, i) => 'Work ' + i + ' [key:' + i + ']');
  const m = parse('horizons: monthly from Jan 2027 x6\nwip: 3\nJan 2027\n' + rows.join('\n'));
  const result = solve(m);
  assert.ok(result.limited);
  assert.ok(result.options.length <= 3);
  for(const o of result.options) assert.deepEqual(check(m, o.moves), {counts:o.counts, problems:[]});
});
