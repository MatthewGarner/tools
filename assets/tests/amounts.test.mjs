/* The number and range reader every calculator shares, and the tools that use it. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {readAmount, readAmounts} from '../amounts.js';
import {parse as readTree, parseMoney, parseProbability} from '../../tree/parse.js';
import {readRange} from '../../bets/parse.js';
import {readValue, readWeeks} from '../../rank/units.js';
import {parseNum} from '../../fermi/engine.js';

const ends = text => readAmounts(text)?.map(a => a.value) ?? null;

test('one amount: grouping, sign, currency and letter', () => {
  for(const [text, want] of [['5', 5], ['5.', 5], ['.5', .5], ['1,500', 1500], ['1,234,567', 1234567], ['1,50,000', 150000], ['1 500', 1500],
    ['1_500', 1500], ['1e3', 1000], ['2.5k', 2500], ['3M', 3e6], ['4 b', 4e9], ['−5', -5], ['£-5', -5], ['-£5k', -5000], ['5€', 5], ['0', 0]])
    assert.equal(readAmount(text)?.value, want, text);
  for(const text of ['', ' ', '1,5', '1,50', '12,34', '1234,567', '1,0000', '1 50', '1.2.3', '1,5.2', '--5', '5bn', 'k', '£', '£5€', '5%%', '5k%', '£5%', '2026-12-24', null, undefined])
    assert.equal(readAmount(text), null, JSON.stringify(text));
});

test('5t is read as trillions only where a tool asks for it', () => {
  assert.equal(readAmount('5t'), null);
  assert.equal(readAmount('5t', {trillions: true}).value, 5e12);
});

test('ranges: every separator, either sign, and the order kept', () => {
  for(const [text, want] of [['5-10', [5, 10]], ['5 – 10', [5, 10]], ['5—10', [5, 10]], ['5 to 10', [5, 10]], ['5 TO 10', [5, 10]], ['10-5', [10, 5]],
    ['-5-10', [-5, 10]], ['-5--1', [-5, -1]], ['−10 to −5', [-10, -5]], ['£5k-£10k', [5000, 10000]], ['800-900k', [8e5, 9e5]], ['500-2k', [500, 2000]],
    ['1e-3', [.001]], ['1e-3 to 1', [.001, 1]], ['1,000-2,000', [1000, 2000]]])
    assert.deepEqual(ends(text), want, text);
  for(const text of ['5-', '1-2-3', '1 to 2 to 3', '5 to', '1,5-2', '2026-12-24', '10:30']) assert.equal(ends(text), null, text);
  assert.deepEqual(readAmounts('30-50%').map(a => a.percent), [true, true]);
  assert.deepEqual(readAmounts('30%-50').map(a => a.percent), [true, false]);
});

test('every tool reads the same text as the same amount', () => {
  for(const [text, lo, hi = lo] of [['1,500', 1500], ['1 500', 1500], ['1,50,000', 150000], ['1.5m', 1.5e6], ['£1.5m', 1.5e6], ['2B', 2e9], ['£5k-£10k', 5000, 10000], ['5k – 10k', 5000, 10000], ['5 to 10', 5, 10]]){
    assert.deepEqual(parseMoney(text), {lo, hi}, 'Tree ' + text);
    const bet = readRange(text, '£'), rank = readValue(text);
    assert.deepEqual([bet.lo, bet.hi], [lo, hi], 'Bets ' + text);
    assert.deepEqual([rank.lo, rank.hi], [lo, hi], 'Rank ' + text);
    if(lo === hi) assert.equal(parseNum(text), lo, 'Fermi ' + text);
  }
  for(const text of ['1,5', '1,50', '12,34', '1234,567', '1,0000', '5bn']){
    assert.equal(parseMoney(text), null, 'Tree ' + text);
    assert.equal(readRange(text, '£'), null, 'Bets ' + text);
    assert.equal(readValue(text), null, 'Rank ' + text);
    assert.equal(readWeeks(text), null, 'Rank weeks ' + text);
    assert.ok(Number.isNaN(parseNum(text)), 'Fermi ' + text);
  }
  assert.equal(parseProbability('1,5%'), null);
});

test('Tree names a comma it cannot read instead of taking 1,5 as 15', () => {
  const {root, warnings} = readTree('Go?\n  A: 1,5\n  B: 1,500');
  assert.deepEqual(root.children.map(c => c.value.lo), [0, 1500]);
  assert.match(warnings[0], /^line 2: "1,5" can't be read as an amount/);
  assert.deepEqual(readTree('Go?\n  Meet 3, 4 and 5: 7\n  B: 1').warnings, []);
});

test('Bets reads a currency sign only when the amount is clear on its board', () => {
  assert.deepEqual(readRange('£5k-£10k', '£k'), {lo: 5, hi: 10, isRange: true, percent: false, text: '5–10'});
  assert.equal(readRange('£400', '£').lo, 400);
  assert.equal(readRange('£400', '£k'), null, 'could be 400 or 0.4 of the board’s units');
  assert.equal(readRange('$5k', '£k'), null, 'another currency');
  assert.equal(readRange('0.5-2.50', '£').text, '0.5–2.50');
});

test('no tool keeps its own table of k, M and B', () => {
  const files = execFileSync('git', ['ls-files', '*.js', ':!*/vendor/*', ':!embed/v1/*', ':!*/tests/*', ':!dev/*'], {cwd: new URL('../../', import.meta.url), encoding: 'utf8'}).trim().split('\n');
  assert.ok(files.length > 500);
  const own = files.filter(file => /\bk\s*:\s*(1e3|1000|1_000)\b/i.test(readFileSync(new URL('../../' + file, import.meta.url), 'utf8')));
  assert.deepEqual(own.filter(file => file !== 'assets/amounts.js'), [], 'read amounts through assets/amounts.js');
});
