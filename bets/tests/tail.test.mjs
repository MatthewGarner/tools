import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {simulate, markdown} from '../engine.js';
import {renderBoard} from '../render.js';
import {renderQuadrant} from '../render-quadrant.js';
import {renderBetsPresentation} from '../render-presentation.js';
import bets from '../../volvelle/figures/bets.js';
import {signNote} from '../format.js';

const colors = {ink: '#141b21', muted: '#5b6670', accent: '#c05621', accentInk: '#8e4a1e',
  bg: '#f7f8f6', card: '#ffffff', border: '#e2e5e1', err: '#b3403a', track: '#e7e9e5'};
const build = rows => parse('unit: £k\nBets\n' + rows.map(([n, s, o, p]) => `  ${n}: stake ${s}-${s}, odds ${o}-${o}%, payoff ${p}-${p}\n    kill: stop`).join('\n'));
const LONG = [['A', 100, 20, 700], ['B', 100, 20, 700], ['C', 100, 20, 700]];

/* Every win and loss pattern listed with its chance, worst first: no draws, and none of the tool's code. */
function exact(rows, shared){
  const cases = [];
  if(shared){
    const cuts = [0, ...new Set(rows.map(r => r[2] / 100)), 1].sort((a, b) => a - b);
    for(let i = 1; i < cuts.length; i++) if(cuts[i] > cuts[i - 1])
      cases.push([rows.reduce((t, [, s, o, p]) => t + (o / 100 >= cuts[i] - 1e-12 ? p : 0) - s, 0), cuts[i] - cuts[i - 1]]);
  } else for(let m = 0; m < 1 << rows.length; m++){
    let v = 0, pr = 1;
    rows.forEach(([, s, o, p], j) => { const win = m >> j & 1; v += (win ? p : 0) - s; pr *= win ? o / 100 : 1 - o / 100; });
    cases.push([v, pr]);
  }
  cases.sort((a, b) => a[0] - b[0]);
  let left = .05, tail = 0;
  for(const [v, pr] of cases){ const use = Math.min(left, pr); tail += v * use; left -= use; }
  return {mean: cases.reduce((t, [v, pr]) => t + v * pr, 0), tail: tail / .05};
}

test('the average and the worst 5% match every outcome counted by hand, in both scenarios', () => {
  const sets = [LONG, [['A', 900, 90, 1100]], [['A', 50, 60, 120], ['B', 200, 35, 700], ['C', 80, 80, 130], ['D', 400, 92, 520]]];
  for(const rows of sets){
    const sim = simulate(build(rows));
    for(const key of ['independent', 'shared']){
      const want = exact(rows, key === 'shared'), got = sim.scenarios[key], stakes = rows.reduce((t, r) => t + r[1], 0);
      assert.ok(Math.abs(got.mean - want.mean) < 1e-6, `${key} mean ${got.mean} against ${want.mean}`);
      assert.ok(Math.abs(got.tail - want.tail) < .02 * stakes, `${key} tail ${got.tail} against ${want.tail}`);
    }
  }
  assert.ok(Math.abs(exact(LONG, false).mean - 120) < 1e-9, 'three times 0.2 × 700 − 100');
});

test('the worst 5% shows a rare large loss that P10 to P90 miss', () => {
  const pf = simulate(build([['Safe', 900, 93, 1000]])).portfolio;
  assert.deepEqual([pf.p10, pf.p50, pf.p90], [100, 100, 100]);
  assert.equal(pf.tail, -900);
});

test('ranged bets: the average is the same in both scenarios, and the tail is the plain mean of the worst runs', () => {
  const m = parse('Bets\n  A: stake 80-120, odds 20-40%, payoff 300-600\n    kill: x\n  B: stake 10-30, odds 50-70%, payoff 40-90\n    kill: x');
  const s = simulate(m, {keepRuns: true});
  assert.equal(s.scenarios.shared.mean, s.scenarios.independent.mean);
  for(const key of ['independent', 'shared']){
    const runs = [...s.runs[key]].sort((a, b) => a - b), worst = runs.slice(0, runs.length / 20);
    assert.ok(Math.abs(s.scenarios[key].tail - worst.reduce((a, b) => a + b, 0) / worst.length) < 1e-9);
    assert.ok(Math.abs(s.scenarios[key].mean - runs.reduce((a, b) => a + b, 0) / runs.length) < 4);
  }
});

test('a middle and an average on opposite sides of zero are pointed out, and nothing else is', () => {
  assert.equal(signNote(simulate(build(LONG)).portfolio), 'Loses money in most runs, but makes 120 on average.');
  assert.equal(signNote(simulate(build([['A', 900, 80, 1000]])).portfolio), 'Makes money in most runs, but loses 100 on average.');
  assert.equal(signNote(simulate(build([['A', 100, 80, 200]])).portfolio), null);
  assert.equal(signNote(simulate(build([['A', 100, 50, 200]])).portfolio), null, 'an average of nothing');
  assert.equal(signNote(null), null);
});

test('every Bets surface prints both figures for both scenarios', () => {
  const m = build(LONG), sim = simulate(m);
  const plain = svg => svg.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const surfaces = {board: renderBoard(m, sim, {colors}), phone: renderBoard(m, sim, {colors, width: 380}),
    quadrant: renderQuadrant(m, sim, {colors}), 'phone quadrant': renderQuadrant(m, sim, {colors, width: 380}),
    slide: renderBetsPresentation(m, sim, {colors})};
  for(const [name, svg] of Object.entries(surfaces)){
    const text = plain(svg.replace(/<(title|desc)[^>]*>.*?<\/\1>/gs, ''));
    assert.equal(text.match(/average \+120/gi)?.length, 2, name);
    assert.equal(text.match(/worst 5% average −300/gi)?.length, 2, name);
  }
  const md = markdown(m, sim, '');
  assert.equal(md.match(/Average \*\*\+120 £k\*\* · Worst 5% of runs average \*\*−300 £k\*\*/g)?.length, 2);
  assert.match(md, /Loses money in most runs, but makes 120 on average\./);
});

test('Volvelle tells the author, and keeps the sentence out of the figure', () => {
  const figure = {tool: 'bets', source: 'Bets\n' + LONG.map(([n, s, o, p]) => `  ${n}: stake ${s}, odds ${o}%, payoff ${p}`).join('\n')}, seen = bets.inspect(figure);
  assert.ok(bets.notes(seen).some(n => n.message === 'Loses money in most runs, but makes 120 on average.'));
});

test('the readings end above the picture they head', () => {
  const rows = svg => [...svg.matchAll(/<text[^>]* y="([\d.]+)"[^>]*>([^<]*)/g)].map(m => [+m[1], m[2]]);
  const m = build(LONG), sim = simulate(m);
  for(const [svg, first] of [[renderQuadrant(m, sim, {colors}), /ODDS OF SUCCESS:/], [renderBoard(m, sim, {colors}), /^POSITION$/]]){
    const all = rows(svg), next = Math.min(...all.filter(r => first.test(r[1])).map(r => r[0]));
    const last = Math.max(...all.filter(r => /WORST 5%|ranges stay independent/.test(r[1])).map(r => r[0]));
    assert.ok(next - last >= 16, `${first}: ${last} then ${next}`);
  }
});
