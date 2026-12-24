/* The same input written another way gives the same answer. Each tool gets a set of random models, and each model is
   rewritten in ways that cannot matter: number format, units, order, a shared cost, or the goal turned round. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse as readTree, parseMoney} from '../tree/parse.js';
import {evaluate} from '../tree/engine.js';
import {parse as readBets} from '../bets/parse.js';
import {simulate as runBets} from '../bets/engine.js';
import {planUnits, readValue} from '../rank/units.js';
import {simulate as runRank} from '../rank/engine.js';
import {exposure, newEntry} from '../premortem/register.js';
import {parse as readPlan, parseDate, dayToISO} from '../timeline/parse.js';
import {mergeBias} from '../timeline/mergebias.js';
import {parse as readFormula, tokenize, collectVars, effDist, summariseEstimate} from '../fermi/engine.js';
import {runDeal, DEFAULTS} from '../energy/risk/deal.js';
import {dispatch} from '../energy/merit-order/engine.js';
import {parse as readDiagram} from '../volvelle/diagrams/index.js';

function source(seed){
  const u = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const pick = (a, b) => a + Math.floor(u() * (b - a + 1));
  return {u, pick, shuffle: list => { const a = [...list]; for(let i = a.length - 1; i > 0; i--){ const j = pick(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; }};
}
const near = (a, b, tolerance, why) => assert.ok(Math.abs(a - b) <= tolerance * Math.max(1, Math.abs(a), Math.abs(b)), why + ': ' + a + ' against ' + b);
const commas = n => n.toLocaleString('en-US');

test('a letter on the second number covers both, in every reader of a range', () => {
  const spellings = ['800-900k', '800k-900k', '£800-900k', '800 to 900k', '800–900k', '800,000-900,000'];
  const bet = text => { const b = readBets('G\n  a: stake ' + text + ', odds 20 to 40%, payoff 1').groups[0].bets[0]; return {lo: b.stake[0], hi: b.stake[1]}; };
  const fermi = text => { const r = readDiagram('volvelle-fermi', 'title: X\nTotal = A * B\nA = ' + text + '\nB = 1').rows.find(x => x.name === 'A'); return {lo: r.lo, hi: r.hi}; };
  for(const text of spellings){
    assert.deepEqual(parseMoney(text), {lo: 8e5, hi: 9e5}, 'Tree ' + text);
    const {lo, hi} = readValue(text); assert.deepEqual({lo, hi}, {lo: 8e5, hi: 9e5}, 'Rank ' + text);
    if(!text.includes('£')) assert.deepEqual(bet(text), {lo: 8e5, hi: 9e5}, 'Bets ' + text);
  }
  assert.deepEqual(fermi('800 .. 900k'), {lo: 8e5, hi: 9e5});
  assert.deepEqual(fermi('30 .. 50%'), {lo: 0.3, hi: 0.5});
  /* it covers both only while the range still reads low to high */
  assert.deepEqual(parseMoney('500-2k'), {lo: 500, hi: 2000});
  assert.deepEqual(readValue('500-2k'), {lo: 500, hi: 2000, symbol: ''});
  assert.deepEqual(bet('500-2k'), {lo: 500, hi: 2000});
  assert.deepEqual(fermi('500 .. 2k'), {lo: 500, hi: 2000});
  assert.deepEqual(parseMoney('-150 to -100k'), {lo: -150000, hi: -100000});
  assert.deepEqual(parseMoney('0-5M'), {lo: 0, hi: 5e6});
});

test('Tree: number format, order, units, a shared cost and the goal', () => {
  const {u, pick, shuffle} = source(41);
  const plain = {amount: String, range: (a, b) => a === b ? String(a) : a + ' to ' + b, chance: p => p + '%', goal: 'max', top: 0};
  const write = (options, f) => 'title: X\n' + f.goal + ': £\nGo?' + (f.top ? ': ' + f.top : '') + '\n' + options.map(o => '  ' + o.name + ': ' + f.amount(o.cost) + '\n' +
    o.ends.map((e, i) => '    ' + e.name + ' (p=' + (f.rest && i === o.ends.length - 1 ? 'rest' : f.chance(e.p)) + '): ' + f.range(e.lo, e.hi) + '\n').join('')).join('');
  const answer = text => { const m = readTree(text), {stats} = evaluate(m, {sims: 500, scanFlips: false}); return [stats.get(m.root).mean, new Map(m.root.children.map(c => [c.label, stats.get(c).mean]))]; };
  for(let k = 0; k < 40; k++){
    const options = Array.from({length: pick(2, 4)}, (_, i) => {
      const p = pick(5, 60), q = pick(5, 30), end = (name, p) => { const lo = pick(1, 400) * 1000, hi = lo + pick(0, 300) * 1000; return u() < 0.3 ? {name, p, lo: -hi, hi: -lo} : {name, p, lo, hi}; };
      return {name: 'Option ' + i, cost: -pick(1, 90) * 1000, ends: [end('Good', p), end('Fair', q), end('Poor', 100 - p - q)]};
    });
    const [root, each] = answer(write(options, plain));
    const same = (why, f, list = options, scale = 1, shift = 0) => {
      const [r, e] = answer(write(list, {...plain, ...f}));
      near(root * scale + shift, r, 1e-9, why);
      for(const [name, v] of each) near(v * scale, e.get(name), 1e-9, why + ', ' + name);
    };
    same('k', {amount: n => n / 1000 + 'k', range: (a, b) => a === b ? a / 1000 + 'k' : a / 1000 + ' to ' + b / 1000 + 'k'});
    same('commas', {range: (a, b) => a === b ? commas(a) : commas(a) + ' to ' + commas(b)});
    same('decimal chances', {chance: p => String(p / 100)});
    same('rest', {rest: true});
    same('high to low', {range: (a, b) => a === b ? String(a) : b + ' to ' + a});
    same('order', {}, shuffle(options).map(o => ({...o, ends: shuffle(o.ends)})));
    same('thousands', {amount: n => String(n / 1000), range: (a, b) => a === b ? String(a / 1000) : a / 1000 + ' to ' + b / 1000}, options, 1 / 1000);
    same('shared cost', {top: 7000}, options, 1, 7000);
    same('min of the negatives', {goal: 'min'}, options.map(o => ({...o, cost: -o.cost, ends: o.ends.map(e => ({...e, lo: -e.hi, hi: -e.lo}))})), -1);
  }
});

test('Bets: number format, the board’s unit and the order of bets', () => {
  const {pick, shuffle} = source(42);
  const write = (bets, unit, f, dash = '-') => 'unit: ' + unit + '\nG\n' + bets.map(b => '  ' + b.name + ': ' + ['stake', 'odds', 'payoff'].map(k => k + ' ' + (k === 'odds' ? b[k].join(dash) + '%' : b[k].map(f).join(dash))).join(', ')).join('\n');
  const run = text => { const m = readBets(text); assert.deepEqual(m.warnings, []); return runBets(m, {nsim: 8000}).portfolio; };
  for(let k = 0; k < 12; k++){
    const bets = Array.from({length: pick(1, 5)}, (_, i) => { const s = pick(1, 100), o = pick(5, 70), p = pick(20, 900); return {name: 'B' + i, stake: [s, s + pick(1, 60)], odds: [o, o + pick(1, 25)], payoff: [p, p * pick(2, 4)]}; });
    const base = run(write(bets, '£k', String)), wide = base.p90 - base.p10;
    const same = (why, text, scale, tolerance) => { const r = run(text); for(const f of ['p10', 'p50', 'p90', 'mean']) assert.ok(Math.abs(base[f] - r[f] / scale) <= tolerance * wide, why + ' ' + f + ': ' + base[f] + ' against ' + r[f] / scale); };
    same('k on a £k board', write(bets, '£k', n => n + 'k'), 1, 0);
    same('to', write(bets, '£k', String, ' to '), 1, 0);
    same('pounds', write(bets, '£', n => commas(n * 1000)), 1000, 1e-3);
    same('k on a £ board', write(bets, '£', n => n + 'k'), 1000, 1e-3);
    same('order', write(shuffle(bets), '£k', String), 1, 0.08);   // other draws, so only as close as 8,000 runs allow
  }
});

test('Rank: units of value and time, the order of rows, and all weights doubled', () => {
  const {u, pick, shuffle} = source(43);
  const chosen = r => r.rows.filter(x => x.inPlan).map(x => x.name).sort().join();
  for(let k = 0; k < 6; k++){
    const items = Array.from({length: pick(3, 7)}, (_, i) => { const v = pick(5, 300), w = pick(1, 8); return {name: 'I' + i, v: v + 'k-' + (v + pick(0, 300)) + 'k', w: w + '-' + (w + pick(0, 5)), needs: i && u() < 0.25 ? 'I' + pick(0, i - 1) : ''}; }), cap = pick(4, 16);
    const plan = chosen(planUnits({items, cap}));
    assert.equal(chosen(planUnits({items: items.map(x => ({...x, v: x.v.replace(/(\d+)k/g, (_, n) => commas(n * 1000))})), cap})), plan);
    assert.equal(chosen(planUnits({items: items.map(x => ({...x, w: x.w.split('-').map(n => n * 2).join('-')})), cap: cap * 2})), plan);
    assert.equal(chosen(planUnits({items: shuffle(items), cap})), plan);
    const state = {criteria: [1, 2, 3].map(i => ({name: 'c' + i, w: pick(1, 10)})), effort: {name: 'E', w: 1}, k: 2, ww: 30, sw: 1,
      items: Array.from({length: 6}, (_, i) => ({name: 'i' + i, s: [pick(1, 10), pick(1, 10), pick(1, 10)], e: pick(1, 10)}))};
    const tops = s => runRank(s, {nsim: 4000}).stats.map(x => x.ptop);
    assert.deepEqual(tops({...state, criteria: state.criteria.map(c => ({...c, w: c.w * 2}))}), tops(state));
  }
});

test('Premortem: £k against £, and the total is the sum of the risks', () => {
  const {pick} = source(44);
  for(let k = 0; k < 20; k++){
    const risks = Array.from({length: pick(1, 6)}, (_, i) => { const p = pick(0, 60), m = pick(0, 300); return newEntry('r' + i, {p: [p, p + pick(0, 40)], impact: [m, m + pick(0, 500)]}); });
    const a = exposure(risks), b = exposure(risks.map(r => ({...r, impact: r.impact.map(v => v * 1000)})));
    near(a.portfolio.mean * 1000, b.portfolio.mean, 1e-9, 'average');
    near(a.portfolio.loss.tail * 1000, b.portfolio.loss.tail, 1e-9, 'worst 5%');
    near(risks.reduce((t, r) => t + a.get(r.id).mean, 0), a.portfolio.mean, 1e-9, 'sum');
  }
});

test('Timeline: days against weeks, the dash, the order of lines, and every date moved', () => {
  const {pick, shuffle} = source(45), today = parseDate('2026-06-01'), iso = dayToISO;
  const read = (lines, now = today) => { const m = readPlan('today: ' + iso(now) + '\n' + lines.join('\n'), {today: now}), b = mergeBias(m, now); return {pAll: b.pAll, d80: b.d80 - now}; };
  for(let k = 0; k < 12; k++){
    const a = pick(20, 60), rows = ['Core: Base ' + iso(today + a) + '..' + iso(today + a + pick(5, 60)), 'Venue ' + iso(today + pick(100, 300)) + ' [fixed]'];
    for(let i = 0; i < 3; i++){ const w = pick(1, 6), s = today + pick(30, 200); rows.push('L' + i + ': T' + i + (i ? ' [after: Base] [takes: ' + w * 7 + 'd..' + (w + pick(1, 5)) * 7 + 'd]' : ' ' + iso(s) + '..' + iso(s + pick(5, 90)))); }
    const base = read(rows);
    const same = (why, r, slack = 0) => { near(base.pAll, r.pAll, slack ? 0.002 : 1e-9, why); assert.ok(Math.abs(base.d80 - r.d80) <= slack, why + ' 80% date'); };
    same('weeks', read(rows.map(r => r.replace(/takes: (\d+)d\.\.(\d+)d/, (_, x, y) => 'takes: ' + x / 7 + 'w..' + y / 7 + 'w'))));
    same('dash', read(rows.map(r => r.replace('..', ' – '))));
    same('order', read(shuffle(rows)), 1);                   // shared work is read over an even spread of cases set out in line order
    same('30 days later', read(rows.map(r => r.replace(/\d{4}-\d\d-\d\d/g, d => iso(parseDate(d) + 30))), today + 30));
  }
});

test('Fermi: order, brackets, units, and dividing against multiplying by the inverse', () => {
  const {pick} = source(46);
  const run = (formula, ranges) => { const ast = readFormula(tokenize(formula)), varNames = collectVars(ast, []); return summariseEstimate({ast, varNames, ranges, dists: Object.fromEntries(varNames.map(v => [v, effDist('auto', ...ranges[v])]))}, {seed: 1, n: 20000}); };
  for(let k = 0; k < 15; k++){
    const range = () => { const lo = pick(1, 50); return [lo, lo * pick(1, 5) + pick(0, 9)]; }, r = {a: range(), b: range(), c: range()}, times = (x, n) => x.map(v => v * n);
    const same = (why, x, y, scale = 1) => { for(const f of ['p10', 'p50', 'p90']) assert.ok(Math.abs(x[f] * scale - y[f]) <= 0.05 * Math.max(y.p90 - y.p10, 0.01 * y.p50), why + ' ' + f + ': ' + x[f] * scale + ' against ' + y[f]); };
    const base = run('a*b+c', r);
    same('order', base, run('c+b*a', r));
    same('brackets', base, run('((a)*(b))+c', r));
    same('thousands', base, run('a*b+c', {a: times(r.a, 1000), b: r.b, c: times(r.c, 1000)}), 1000);
    same('expanded', run('(a+b)*c', r), run('a*c+b*c', r));
    same('inverse', run('a/b', r), run('a*b', {a: r.a, b: [1 / r.b[1], 1 / r.b[0]]}));
  }
});

test('Risk: a floor with all the upside is insurance, and one with none is a toll', () => {
  const {pick} = source(47);
  for(let k = 0; k < 60; k++){
    const lo = pick(1, 24) * 5, p = {...DEFAULTS, lo, hi: lo + pick(1, 40) * 5, debt: pick(0, 30) * 5, F: pick(0, 30) * 5, ffee: pick(0, 20)};   // within reach of the largest payout limit
    const equal = (a, b, why) => { near(a.meanC, b.meanC, 1e-9, why); near(a.shortC, b.shortC, 1e-9, why); };
    equal(runDeal({...p, kind: 'floor', keep: 100}), runDeal({...p, kind: 'insure', A: p.F, L: 150, prem: p.ffee}), 'insurance');
    equal(runDeal({...p, kind: 'floor', keep: 0}), runDeal({...p, kind: 'toll', T: p.F, tfee: p.ffee}), 'toll');
    equal(runDeal({...p, kind: 'floor', lo: p.hi, hi: p.lo}), runDeal({...p, kind: 'floor'}), 'range high to low');
  }
});

test('Merit order: the order of plants, MW against GW, and a cost added to every plant', () => {
  const {pick, shuffle} = source(48);
  for(let k = 0; k < 100; k++){
    const plants = Array.from({length: pick(2, 9)}, (_, i) => ({name: 'P' + i, capacity: pick(1, 20), cost: i * 7 + pick(0, 6) - 10})), demand = pick(1, 90) / 2;
    const base = dispatch(plants, demand), other = dispatch(shuffle(plants), demand), mw = dispatch(plants.map(g => ({...g, capacity: g.capacity * 1000})), demand * 1000), dearer = dispatch(plants.map(g => ({...g, cost: g.cost + 5})), demand);
    assert.deepEqual([other.clearingPrice, other.marginalName, other.unmet], [base.clearingPrice, base.marginalName, base.unmet]);
    near(other.totalRent, base.totalRent, 1e-9, 'rent');
    assert.deepEqual([mw.clearingPrice, mw.marginalName], [base.clearingPrice, base.marginalName]); near(mw.totalRent, base.totalRent * 1000, 1e-9, 'rent in MW');
    assert.equal(dearer.clearingPrice, base.clearingPrice + 5); near(dearer.totalRent, base.totalRent, 1e-9, 'rent with a shared cost');
  }
});
