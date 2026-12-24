import {test} from 'node:test';
import assert from 'node:assert/strict';
import {copeland, impliedOrder, loopCycle, loops, settledness, verdictCopy, verdictParts} from '../engine.js';
const d = (a, b, w) => ({a, b, w});

test('copeland: wins minus losses', () => {
  // 0 beats 1 and 2; 1 beats 2 → scores [2, 0, -2]
  assert.deepEqual(copeland(3, [d(0,1,0), d(0,2,0), d(1,2,1)]), [2, 0, -2]);
});

test('superseded duels are excluded', () => {
  const ds = [{a:0,b:1,w:0,sup:true}, d(0,1,1)];
  assert.deepEqual(copeland(2, ds), [-1, 1]);
});

test('impliedOrder: competition ranking on ties', () => {
  // 0>1, 2>3 — two winners tied at 1, two losers tied at 3
  const o = impliedOrder(4, [d(0,1,0), d(2,3,2)]);
  assert.deepEqual(o.map(r => r.rank), [1, 1, 3, 3]);
});

test('loops: planted 3-cycle found with its triangle', () => {
  const l = loops(4, [d(0,1,0), d(1,2,1), d(2,0,2), d(0,3,0), d(1,3,1), d(2,3,2)]);
  assert.equal(l.length, 1);
  assert.deepEqual([...l[0].members].sort(), [0, 1, 2]);
  assert.deepEqual(l[0].triangles, [[0, 1, 2]]);
});

test('loops: 5-knot reported as one SCC with all its triangles', () => {
  // pentagon 0>1>2>3>4>0 plus chords 0>2, 1>3, 2>4 → one SCC of 5
  const ds = [d(0,1,0), d(1,2,1), d(2,3,2), d(3,4,3), d(4,0,4), d(0,2,0), d(1,3,1), d(2,4,2)];
  const l = loops(5, ds);
  assert.equal(l.length, 1);
  assert.equal(l[0].members.length, 5);
  assert.ok(l[0].triangles.length >= 1);        // e.g. 2>4>0>2 via 4>0, 0>2
});

test('loopCycle follows real observed edges when a loop has no triangle', () => {
  const ring = [d(0,1,0), d(1,2,1), d(2,3,2), d(3,0,3)];
  const found = loops(4, ring);
  assert.equal(found[0].triangles.length, 0);
  assert.deepEqual(loopCycle(found[0].members, ring), [0, 1, 2, 3]);
});

test('loops excludes SCCs made only of contradictory pair re-duels', () => {
  const contradictory = [d(0,1,0), d(0,1,1), d(0,2,0), d(0,2,2)];
  assert.deepEqual(loops(3, contradictory), []);
});

test('no loop in a transitive tournament', () => {
  assert.equal(loops(3, [d(0,1,0), d(0,2,0), d(1,2,1)]).length, 0);
});

test('settledness: undueled adjacency is mushy (spec: settled iff neighbours directly duelled)', () => {
  // 0 beat both 1 and 2; 1 vs 2 never duelled → the 1–2 tie is mushy, but 0 is a
  // clear first (an end whose only neighbour it duelled) → settled. The plan's
  // draft asserted s[0] mushy; the spec sentence (line 53) wins, so 0 is settled.
  const s = settledness(3, [d(0,1,0), d(0,2,0)]);
  assert.equal(s[0], 'settled');
  assert.equal(s[1], 'mushy');
  assert.equal(s[2], 'mushy');
});

test('verdict copy names the loop', () => {
  const v = verdictCopy(
    impliedOrder(3, [d(0,1,0), d(1,2,1), d(2,0,2)]),
    null, loops(3, [d(0,1,0), d(1,2,1), d(2,0,2)]), 0);
  assert.match(v, /loop|criteria/i);
});

test('verdictParts: the key figure is the loop count, or the duels still owed', () => {
  const ls = loops(3, [d(0,1,0), d(1,2,1), d(2,0,2)]);
  const looped = verdictParts(impliedOrder(3, [d(0,1,0), d(1,2,1), d(2,0,2)]), null, ls, 0);
  assert.equal(looped.fig, '1 loop');
  assert.ok(looped.line.includes(looped.fig));

  const prov = verdictParts(impliedOrder(4, [d(0,1,0)]), settledness(4, [d(0,1,0)]), [], 5);
  assert.equal(prov.fig, '5 more comparisons');
  assert.ok(prov.line.includes(prov.fig));

  // no number to quote: an empty line-up, and a fully settled order
  assert.equal(verdictParts([], null, [], 0).fig, '');
  assert.equal(verdictParts(impliedOrder(3, [d(0,1,0), d(1,2,1), d(0,2,0)]),
    ['settled', 'settled', 'settled'], [], 0).fig, '');

  // verdictCopy stays the plain line
  assert.equal(verdictCopy(impliedOrder(4, [d(0,1,0)]), settledness(4, [d(0,1,0)]), [], 5), prov.line);
});

/* ---- scheduler ---- */
import {budget, minDuels, nextPair} from '../engine.js';

test('budget: round-robin under 8, 2.5n above', () => {
  assert.equal(budget(6), 15);
  assert.equal(budget(12), 30);
  assert.equal(minDuels(12), 18);
});

test('scheduler closes the triangle before anything else', () => {
  // 0>1, 1>2 observed; 0–2 must come next (transitivity test)
  assert.deepEqual(nextPair(9, [d(0,1,0), d(1,2,1)]), [0, 2]);
});

test('scheduler is deterministic and never repeats a live pair', () => {
  const duels = [];
  const seen = new Set();
  for(let i = 0; i < budget(9); i++){
    const p = nextPair(9, duels);
    assert.ok(p, 'pair served within budget');
    const key = p.join('-');
    assert.ok(!seen.has(key), 'no repeat: ' + key);
    seen.add(key);
    duels.push(d(p[0], p[1], p[0]));       // first item always wins → transitive, no loops
  }
  assert.equal(nextPair(9, duels), null);                       // budget reached
  assert.ok(nextPair(9, duels, {force: true}));                 // but force keeps serving
});

test('n ≤ 7 serves every pair exactly once', () => {
  const duels = [];
  let p;
  while((p = nextPair(5, duels))) duels.push(d(p[0], p[1], p[1]));
  assert.equal(duels.length, 10);           // 5·4/2
});

test('re-duel after supersede is served again', () => {
  const duels = [{a:0,b:1,w:0,sup:true}];
  const p = nextPair(3, duels);
  assert.deepEqual(p, [0, 1]);              // superseded pair counts as unduelled
});

test('checked adjacencies do not settle an unfinished round robin', () => {
  const v = verdictParts([{idx: 2}, {idx: 0}, {idx: 1}], ['settled', 'settled', 'settled'], [], 1);
  assert.match(v.line, /1 comparison remains/);
  assert.doesNotMatch(v.line, /order is settled/);
});

test('impliedOrder: a tie is ordered by who beat whom, and stays a tie', () => {
  /* 1 beat 0; 0 beat 2; 3 beat 1; 2 and 3 have not met. Scores: 0 → 0, 1 → 0, 2 → −1, 3 → +1 */
  const o = impliedOrder(4, [d(0, 1, 1), d(0, 2, 0), d(1, 3, 3)]);
  assert.deepEqual(o.map(x => x.idx), [3, 1, 0, 2]);
  assert.deepEqual(o.map(x => x.rank), [1, 2, 2, 4], 'the level scores still share a rank');
});
test('impliedOrder: a circle of ties keeps the order the items were entered in', () => {
  assert.deepEqual(impliedOrder(3, [d(0, 1, 0), d(1, 2, 1), d(2, 0, 2)]).map(x => x.idx), [0, 1, 2]);
});
test('impliedOrder: two level items that met are never listed loser first, whatever else is level', () => {
  let seed = 5; const u = () => (seed = seed * 48271 % 2147483647) / 2147483647;
  let checked = 0;
  for(let k = 0; k < 400; k++){
    const n = 4 + Math.floor(u() * 4), duels = [];
    for(let a = 0; a < n; a++) for(let b = a + 1; b < n; b++) if(u() < .5) duels.push(d(a, b, u() < .5 ? a : b));
    const o = impliedOrder(n, duels), level = new Map();
    o.forEach((x, i) => level.set(x.score, [...(level.get(x.score) || []), x.idx]));
    for(const g of level.values()) if(g.length === 2){
      const met = duels.find(x => g.includes(x.a) && g.includes(x.b));
      if(met){ checked++; assert.equal(g[0], met.w); }
    }
  }
  assert.ok(checked > 100, String(checked));
});

test('the line names what came first, and stops short of it while first place is shared', () => {
  const items = ['Alpha', 'Beta', 'Gamma'], line = (duels, left) => verdictParts(impliedOrder(3, duels), settledness(3, duels), [], left, items);
  const d = (a, b, w) => ({a, b, w});
  assert.deepEqual(line([d(0,1,0), d(1,2,1), d(0,2,0)], 0), {line: 'Alpha comes first. Each option beat the one below it.', fig: 'Alpha'});
  assert.equal(line([d(0,1,0), d(1,2,1)], 1).line, 'Alpha comes first. 1 comparison remains.');
  assert.doesNotMatch(line([], 5).line, /Alpha/);
});
