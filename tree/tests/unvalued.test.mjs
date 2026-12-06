/* A tree whose outcomes have no values yet names no choice and states no expected value, anywhere it is drawn. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {evaluate} from '../engine.js';
import {render, treeVerdictParts} from '../render.js';
import {unvalued} from '../comparison.js';
import {applies} from '../edit-targets.js';

const CTX = {colors: {card: '#fff', border: '#ddd', ink: '#222', muted: '#667', accent: '#08c', bg: '#f7f8f6', err: '#b33', brandText: '#D62015'},
  measure: t => String(t).length * 7, today: '2026-12-06'};
const texts = svg => [...svg.matchAll(/>([^<>]+)</g)].map(x => x[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')).join(' | ');
const BARE = 'Build or buy\n  Build in house\n  Buy a licence\n  Wait a quarter';
const INTENTS = [
  {intent: 'native'}, {intent: 'presentation'}, {intent: 'live-wide', edit: true},
  {intent: 'live-narrow', width: 390}, {intent: 'live-narrow', width: 390, edit: true},
];
const CLAIMS = /RECOMMENDED|EXPECTED|ALTERNATIVE|\bEV\b|CHOSEN|ON POLICY|P10|P90|£0|too close|higher expected|Choose |MEAN EV|WIN RATE|CLOSEST DECISION FLIP|WHAT WOULD FLIP|simulations/;

test('unvalued: true only when there is a root and every leaf has no value', () => {
  assert.equal(unvalued(parse(BARE)), true);
  assert.equal(unvalued(parse('')), false);
  assert.equal(unvalued(parse('R\n  A: 1\n  B')), false);
  assert.equal(unvalued(parse('R\n  A: 0\n  B: 0')), false, 'a typed 0 is a value');
  assert.equal(unvalued(parse('R\n  A\n    X (p=0.5)\n    Y (p=rest)\n  B')), true);
});

test('unvalued: no drawing, in any intent, names a choice or states an expected value', () => {
  const m = parse(BARE), r = evaluate(m);
  for(const ctx of INTENTS){
    const svg = render(m, r, {...CTX, ...ctx}), t = texts(svg);
    assert.doesNotMatch(t, CLAIMS, JSON.stringify(ctx) + ': ' + t);
    assert.match(t.replace(/ \| /g, ' '), /No values yet\. Give each outcome a value to compare the options\./, JSON.stringify(ctx));   // a narrow picture wraps it
    assert.doesNotMatch(svg, /data-policy-state="recommended"/, JSON.stringify(ctx));
    assert.doesNotMatch(svg, /stroke-width="2\.5"|data-policy-state="alternative"|stroke-dasharray="4,3"|stroke-width="2"/, JSON.stringify(ctx) + ': no path drawn as chosen or as an alternative');
    if(ctx.intent !== 'presentation') assert.equal((t.match(/no value/g) || []).length, 3, JSON.stringify(ctx) + ': each leaf says so');
  }
});

test('unvalued: the narrow layout leaves no hole where the recommended box was', () => {
  const bare = parse(BARE), valued = parse('Build or buy\n  Build in house: 1\n  Buy a licence: 2\n  Wait a quarter: 3');
  const y = (m, n) => +(render(m, evaluate(m), {...CTX, intent: 'live-narrow', width: 390}).match(/data-memo-row="1"[^>]*><rect x="\d+" y="([\d.]+)"/)[1]);
  assert.ok(y(bare) < y(valued), 'first row starts higher than under the 38px box: ' + y(bare) + ' vs ' + y(valued));
});

test('unvalued: a leaf with no value says so in muted text and stays an edit target, and the typed value is a normal tree', () => {
  const m = parse(BARE), r = evaluate(m);
  const svg = render(m, r, {...CTX, intent: 'live-wide', edit: true});
  assert.match(svg, /data-edit="value" data-line="1" data-raw=""[^>]*>no value</);
  assert.doesNotMatch(svg, /data-edit="value"[^>]*data-hot/);
  const next = applies.value('  Build in house', '', '40k');
  assert.equal(next, '  Build in house: 40k');
  const m2 = parse(BARE.replace('  Build in house', next)), r2 = evaluate(m2);
  assert.equal(unvalued(m2), false);
  assert.match(treeVerdictParts(m2, r2).line, /^Choose Build in house — expected value £40k/);
});

test('unvalued: some leaves unvalued shows "no value" instead of £0 and recommends as before', () => {
  const m = parse('Build or buy\n  Build in house: 40k\n  Buy a licence'), r = evaluate(m);
  for(const ctx of INTENTS.filter(c => c.intent !== 'presentation')){
    const t = texts(render(m, r, {...CTX, ...ctx}));
    assert.match(t, /no value/, JSON.stringify(ctx));
    assert.ok(!t.split(' | ').includes('£0'), JSON.stringify(ctx) + ': the unvalued leaf is not drawn as £0: ' + t);
    assert.match(t, /Choose Build in house/, JSON.stringify(ctx));
  }
  const zero = texts(render(parse('R\n  A: 0\n  B: 0'), evaluate(parse('R\n  A: 0\n  B: 0')), {...CTX, intent: 'native'}));
  assert.doesNotMatch(zero, /no value/);
  assert.match(zero, /£0/);
});

test('unvalued: an authored verdict still wins and the rest of the page is still neutral', () => {
  const m = parse('verdict: Still gathering quotes\n' + BARE), r = evaluate(m);
  for(const ctx of INTENTS){
    const t = texts(render(m, r, {...CTX, ...ctx}));
    assert.match(t, /Still gathering quotes/, JSON.stringify(ctx));
    assert.doesNotMatch(t, CLAIMS, JSON.stringify(ctx));
  }
});

test('unvalued: a chance root with no values states no expected value either', () => {
  const m = parse('Launch\n  Hit (p=0.4)\n  Miss (p=rest)'), r = evaluate(m);
  for(const ctx of INTENTS.filter(c => c.intent !== 'presentation')){
    assert.doesNotMatch(texts(render(m, r, {...CTX, ...ctx})), /EXPECTED|\bEV\b|£0|CHOSEN|ON POLICY/, JSON.stringify(ctx));
  }
});

test('unvalued: the dense register (many outcomes) has no expected-value column and no policy status', () => {
  const src = 'Pick\n' + [1,2,3,4,5,6,7,8,9,10].map(n => '  Option ' + n + '\n    Outcome (p=rest)').join('\n');
  const m = parse(src), r = evaluate(m);
  const svg = render(m, r, {...CTX, intent: 'native'}), t = texts(svg);
  assert.match(t, /OPTIONS REGISTER/, 'this tree is dense enough for the register');
  assert.doesNotMatch(t, /EXPECTED|POLICY STATUS|ALTERNATIVE|CHOSEN|ON POLICY|\bEV\b|£0/, t);
});
