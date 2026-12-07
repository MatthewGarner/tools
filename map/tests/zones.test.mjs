import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PRESETS, PRESET_NAMES, resolve, zoneFor, ruleHolds, zonePolygon, paintOrder, effectiveBoundaries, labelAnchors} from '../zones.js';

const blank = () => ({title:'', palette:'ocean', accent:null, preset:null,
  axes:{x:null, y:null}, grid:null, cellNames:[], ruleZones:[], items:[], warnings:[]});

test('six presets exist with axes, fields, advice, verdict', () => {
  assert.deepEqual(PRESET_NAMES, ['assumptions', 'stakeholders', 'futures', 'risk', 'skills', 'rag']);
  for(const p of Object.values(PRESETS)){
    assert.ok(p.axes.x.label && p.axes.y.label);
    assert.ok(typeof p.verdict === 'function' && typeof p.flag === 'function');
  }
});

/* Swiss 6b: every preset verdict returns {line, fig}, and the figure must appear
   VERBATIM in the line — markFigure splits on it, so a paraphrase silently drops
   the brand mark. The empty map has no figure to name. */
test('every preset verdict returns {line, fig} with the figure verbatim in the line', () => {
  const st = {placed: 4, total: 4,
    byZone: new Map([['test first', [1, 2]], ['manage closely', [1, 2]], ['severe', [{label: 'X'}, {}]],
      ['bus factor', [1, 2]], ['watermelon watch', [1, 2]], ['Scenario A', [1]], ['Scenario B', [1]]]),
    flagged: [1]};
  for(const [name, p] of Object.entries(PRESETS)){
    const v = p.verdict(st);
    assert.equal(typeof v.line, 'string', name);
    assert.ok(v.line.length > 10, name);
    assert.ok(v.fig && v.line.includes(v.fig), name + ': ' + v.fig + ' not in ' + v.line);
    const empty = p.verdict({placed: 0, total: 0, byZone: new Map(), flagged: []});
    assert.equal(empty.fig, '', name + ': an empty map names no figure');
  }
});

test('skills preset (#69): bus-factor corner, backup flag, verdict', () => {
  const m = {preset: 'skills', grid: null, cellNames: [], ruleZones: [], axes: {}, warnings: []};
  const r = resolve({...m});
  assert.equal(zoneFor(r, 20, 90).name, 'bus factor');
  assert.equal(zoneFor(r, 40, 90).name, 'thin');
  assert.equal(zoneFor(r, 80, 20).name, 'covered');
  const def = PRESETS.skills;
  assert.ok(def.flag({fields: []}, 'bus factor'));
  assert.equal(def.flag({fields: [{key: 'backup', val: 'Jo'}]}, 'bus factor'), null);
  const v = def.verdict({placed: 3, byZone: new Map([['bus factor', [1, 2]]]), flagged: [1]});
  assert.match(v.line, /^2 of 3 skills are a bus-factor risk. 1 has no backup named\.$/);
  assert.equal(v.fig, '2 of 3');
});

test('rag preset (#70): watermelon corner, green flag, verdict', () => {
  const m = {preset: 'rag', grid: null, cellNames: [], ruleZones: [], axes: {}, warnings: []};
  const r = resolve({...m});
  assert.equal(zoneFor(r, 25, 30).name, 'watermelon watch');
  assert.equal(zoneFor(r, 30, 70).name, 'verify');
  assert.equal(zoneFor(r, 80, 30).name, 'trust the colour');
  const def = PRESETS.rag;
  assert.ok(def.flag({fields: [{key: 'reported', val: 'Green'}]}, 'watermelon watch'));
  assert.equal(def.flag({fields: [{key: 'reported', val: 'red'}]}, 'watermelon watch'), null);
  const v = def.verdict({placed: 6, byZone: new Map([['watermelon watch', [1]]]), flagged: [1]});
  assert.match(v.line, /^1 of 6 workstreams is in watermelon watch. 1 reported green\.$/);
  assert.equal(v.fig, '1 of 6');
});

test('rule evaluation: strict inequalities over x/y/x+y/x-y', () => {
  assert.ok(ruleHolds({expr:'x', op:'<', val:50}, 49, 0));
  assert.ok(!ruleHolds({expr:'x', op:'<', val:50}, 50, 0));   // boundary excluded
  assert.ok(ruleHolds({expr:'x+y', op:'>', val:120}, 70, 60));
  assert.ok(ruleHolds({expr:'x-y', op:'<', val:0}, 20, 80));
});

test('assumptions preset: corner rule wins, then band, then catch-all', () => {
  const r = resolve({...blank(), preset:'assumptions'});
  assert.equal(zoneFor(r, 20, 80).name, 'test first');
  assert.equal(zoneFor(r, 80, 80).name, 'keep an eye on');   // x+y>100, not corner
  assert.equal(zoneFor(r, 30, 30).name, 'safe enough');
  assert.equal(r.x.label, 'Evidence');
});

test('stakeholders preset: named 2x2 cells, 1,1 bottom-left', () => {
  const r = resolve({...blank(), preset:'stakeholders'});
  assert.equal(zoneFor(r, 20, 20).name, 'monitor');
  assert.equal(zoneFor(r, 80, 20).name, 'keep informed');
  assert.equal(zoneFor(r, 20, 80).name, 'keep satisfied');
  assert.equal(zoneFor(r, 80, 80).name, 'manage closely');
});

test('cell containment: right/top edges belong to the last cell', () => {
  const r = resolve({...blank(), grid:{cols:2, rows:2, srcLine:0}});
  assert.deepEqual([zoneFor(r, 100, 100).col, zoneFor(r, 100, 100).row], [2, 2]);
  assert.deepEqual([zoneFor(r, 0, 0).col, zoneFor(r, 0, 0).row], [1, 1]);
  assert.deepEqual([zoneFor(r, 50, 50).col, zoneFor(r, 50, 50).row], [2, 2]);
});

test('rules layered over a grid win; uncovered pure-grid points fall to cells', () => {
  const m = {...blank(), grid:{cols:2, rows:2, srcLine:0},
    ruleZones:[{name:'hot', rules:[{expr:'x+y', op:'>', val:150}], srcLine:1}]};
  const r = resolve(m);
  assert.equal(zoneFor(r, 90, 90).name, 'hot');
  assert.equal(zoneFor(r, 10, 10).kind, 'cell');
});

test('no grid, no rules → everything is unzoned', () => {
  const r = resolve(blank());
  assert.equal(zoneFor(r, 50, 50).kind, 'unzoned');
});

test('user rule zones replace a preset\'s rule zones wholesale', () => {
  const m = {...blank(), preset:'assumptions',
    ruleZones:[{name:'urgent', rules:[{expr:'y', op:'>', val:90}], srcLine:2}]};
  const r = resolve(m);
  assert.equal(zoneFor(r, 20, 95).name, 'urgent');
  assert.equal(zoneFor(r, 20, 80).kind, 'unzoned');   // preset zones gone
});

test('user grid overrides preset grid and drops preset cell names', () => {
  const m = {...blank(), preset:'stakeholders', grid:{cols:3, rows:3, srcLine:0}};
  const r = resolve(m);
  assert.equal(r.grid.cols, 3);
  assert.ok(r.zones.filter(z => z.kind === 'cell').every(z => z.anonymous));
});

test('user cell names merge over preset cell names per-cell', () => {
  const m = {...blank(), preset:'futures',
    cellNames:[{col:1, row:2, name:'Walled gardens', srcLine:3}]};
  const r = resolve(m);
  assert.equal(zoneFor(r, 20, 80).name, 'Walled gardens');
  assert.equal(zoneFor(r, 80, 80).name, 'Scenario B');
  assert.equal(zoneFor(r, 20, 80).srcLine, 3);
  assert.equal(zoneFor(r, 80, 80).srcLine, null);      // preset name → insert path for EIP
});

test('out-of-range and gridless cell names warn and are ignored', () => {
  const m1 = {...blank(), grid:{cols:2, rows:2, srcLine:0}, cellNames:[{col:3, row:1, name:'X', srcLine:1}]};
  assert.ok(resolve(m1).warnings.some(w => w.includes('outside')));
  const m2 = {...blank(), cellNames:[{col:1, row:1, name:'X', srcLine:0}]};
  assert.ok(resolve(m2).warnings.some(w => w.includes('grid')));
});

test('custom mode without axis labels warns and defaults', () => {
  const r = resolve(blank());
  assert.equal(r.x.label, 'X');
  assert.ok(r.warnings.some(w => w.includes('x:')));
});

test('anonymous cells are named by address and flagged anonymous', () => {
  const r = resolve({...blank(), grid:{cols:2, rows:1, srcLine:0}});
  const cells = r.zones.filter(z => z.kind === 'cell');
  assert.deepEqual(cells.map(c => c.name), ['1,1', '2,1']);
  assert.ok(cells.every(c => c.anonymous));
});

test('zone polygons: cells are rects, rules are clipped convex polys', () => {
  const rGrid = resolve({...blank(), grid:{cols:2, rows:2, srcLine:0}});
  const cell = rGrid.zones.find(z => z.kind === 'cell' && z.col === 1 && z.row === 1);
  assert.deepEqual(zonePolygon(rGrid, cell), [[0,0],[50,0],[50,50],[0,50]]);
  const rRule = resolve({...blank(), ruleZones:[{name:'band', rules:[{expr:'x+y', op:'>', val:150}], srcLine:0}]});
  const poly = zonePolygon(rRule, rRule.zones[0]);
  assert.equal(poly.length, 3);   // triangle in the top-right corner
  for(const [x, y] of poly) assert.ok(x + y >= 149.9);
});

test('empty rule regions yield no polygon', () => {
  const r = resolve({...blank(), ruleZones:[{name:'nowhere', rules:[{expr:'x', op:'>', val:200}], srcLine:0}]});
  assert.equal(zonePolygon(r, r.zones[0]), null);
});

test('paint order: cells first, then rules lowest-precedence-first', () => {
  const m = {...blank(), grid:{cols:2, rows:2, srcLine:0},
    ruleZones:[{name:'a', rules:[{expr:'x', op:'<', val:30}], srcLine:1},
               {name:'b', rules:[{expr:'y', op:'>', val:70}], srcLine:2}]};
  const order = paintOrder(resolve(m)).map(e => e.zone.kind === 'cell' ? 'cell' : e.zone.name);
  assert.deepEqual(order, ['cell', 'cell', 'cell', 'cell', 'b', 'a']);
});

test('assumption-map hairlines only divide a changed decision zone', () => {
  const edges = effectiveBoundaries(resolve({...blank(), preset:'assumptions'}));
  const same = (a, b) => a.every((n, i) => Math.abs(n - b[i]) < 0.001);
  const has = (a, b) => edges.some(edge => (same(edge.from, a) && same(edge.to, b)) ||
    (same(edge.from, b) && same(edge.to, a)));
  assert.ok(has([0, 50], [50, 50]), 'test first ends at the horizontal midline');
  assert.ok(has([50, 50], [50, 100]), 'test first ends at the vertical midline');
  assert.ok(has([50, 50], [100, 0]), 'keep an eye on meets safe enough diagonally');
  assert.ok(!has([0, 100], [50, 50]),
    'the keep-an-eye-on rule is suppressed inside test first, so it has no visible diagonal there');
});

test('label anchors land inside their own zone', () => {
  const r = resolve({...blank(), preset:'assumptions'});
  const anchors = labelAnchors(r);
  for(const z of r.zones.filter(z => z.kind === 'rule')){
    const [ax, ay] = anchors.get(z.id);
    assert.equal(zoneFor(r, ax, ay).id, z.id, z.name);
  }
});

test('duplicate rule-zone names warn', () => {
  const m = {...blank(), ruleZones:[
    {name:'dup', rules:[{expr:'x', op:'<', val:50}], srcLine:0},
    {name:'dup', rules:[{expr:'x', op:'>', val:50}], srcLine:1}]};
  assert.ok(resolve(m).warnings.some(w => w.includes('dup')));
});
