/* Register lens `group: status`: Blocked, At risk, In progress, Not started, Done. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {registerStatusGroups} from '../cond-parts.js';
import {renderChapter, renderChapterPages} from '../chapter-svg.js';
import {layoutChapter} from '../chapter-layout.js';
import {setGroup} from '../edit-targets.js';

const visible = s => s.replace(/<desc>[\s\S]*?<\/desc>|<title>[\s\S]*?<\/title>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const ctx = {today: '2027-01-10'};
const SRC = `title: Lantern
date: 2027-01-10
horizons: quarterly from Q1 2027 x4
Q1 2027
Core: Resume where you left off [in progress] -- top fix
Growth: Referral flow [at risk]
Platform: Sync engine rewrite [at risk] x2
Q2 2027
Platform: Offline downloads [needs: Sync engine rewrite]
Growth: Publisher licensing sign-off [blocked]
Q3 2027
Core: Book clubs
Core: Old groundwork [done]
Q4 2027
Growth: Publisher storefront [needs: Publisher licensing sign-off]
Platform: Data export [fixed: 2027-11-30] [needs: Sync engine rewrite]`;

test('group: status parses, with no warning on a register, and the near-miss warning names all three', () => {
  const m = parse('style: register\ngroup: status\n' + SRC);
  assert.equal(m.group, 'status');
  assert.deepEqual(m.warnings.filter(w => /group/.test(w)), []);
  assert.match(parse('style: register\ngroup: sideways\nNOW\nA').warnings[0], /wants lane, outcome or status/);
  assert.ok(parse('style: board\ngroup: status\nNOW\nA').warnings.includes('group: only affects the register view'));
});

test('sections come in attention order, empty ones omitted, rows keep horizon then source order', () => {
  const m = parse('style: register\ngroup: status\n' + SRC);
  const groups = registerStatusGroups(m, m.items);
  assert.deepEqual(groups.map(g => [g.label, g.items.map(i => i.title)]), [
    ['Blocked', ['Publisher licensing sign-off']],
    ['At risk', ['Referral flow', 'Sync engine rewrite']],
    ['In progress', ['Resume where you left off']],
    ['Not started', ['Offline downloads', 'Book clubs', 'Publisher storefront', 'Data export']],
    ['Done', ['Old groundwork']],
  ]);
  const few = parse('style: register\ngroup: status\nNOW\nA [blocked]\nB');
  assert.deepEqual(registerStatusGroups(few, few.items).map(g => g.label), ['Blocked', 'Not started']);
});

const registers = (extra = '') => parse('style: register\ngroup: status\n' + SRC + extra);
test('the register draws the section headers and every row, live, narrow and as slides', () => {
  const m = registers();
  const outputs = {wide: [renderChapter(m, ctx)], narrow: [renderChapter(m, {...ctx, width: 360})], slides: renderChapterPages(m, ctx).pages};
  const heads = ['Blocked', 'At risk', 'In progress', 'Not started', 'Done'];
  for(const [name, svgs] of Object.entries(outputs)){
    const all = visible(svgs.join(' '));
    for(const h of heads) assert.ok(all.includes(h), name + ': ' + h);
    for(const t of ['Publisher licensing sign-off', 'Data export', 'Old groundwork']) assert.ok(all.includes(t), name + ': ' + t);
    assert.ok(all.includes('needs Sync engine rewrite (at risk)') && all.includes('Fixed 30 Nov 2027'), name + ': needs and fixed');
    assert.ok(all.includes('Q4 2027') && all.includes('Q2 2027'), name + ': each row names its horizon');
    /* sections run in attention order on every page (slides paginate by horizon window, each slide regrouped) */
    for(const svg of svgs){
      const text = visible(svg), order = heads.map(h => text.indexOf(h)).filter(v => v >= 0);
      assert.deepEqual(order, [...order].sort((a, b) => a - b), name + ' order');
    }
  }
});

test('the layout fits: nothing overlaps, and a lane-grouped register is unchanged', () => {
  const lane = parse('style: register\n' + SRC);
  assert.equal(parse('style: register\ngroup: lane\n' + SRC).group, 'lane');
  assert.ok(!visible(renderChapter(lane, ctx)).includes('Not started'));
  for(const width of [1440, 360]){
    const L = layoutChapter(registers(), {...ctx, width}), base = layoutChapter(lane, {...ctx, width});
    assert.ok(L.fits || !base.fits, width + ' fits');
    for(const r of L.rows){
      const ranges = r.blocks.filter(b => b.x === undefined || b.x === 0).map(b => [b.y, b.y + b.lines.length * b.step]).sort((a, b) => a[0] - b[0]);
      for(let i = 1; i < ranges.length; i++) assert.ok(ranges[i][0] >= ranges[i - 1][1] - 0.01, width + ': overlap in ' + r.item.title);
    }
  }
});

test('setGroup writes group: status and clears it again for the default', () => {
  assert.equal(setGroup('style: register\nNOW\nA', 'status'), 'style: register\ngroup: status\nNOW\nA');
  assert.equal(setGroup('style: register\ngroup: status\nNOW\nA', 'lane'), 'style: register\nNOW\nA');
});
