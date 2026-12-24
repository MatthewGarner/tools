import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {project} from '../project.js';
import {renderCausalField as renderOst} from '../render-causal-field.js';
import {renderDeliveryLens as renderMap} from '../render-delivery-lens.js';

const ctx = (extra = {}) => ({
  colors: {card:'#fff', border:'#ddd', ink:'#222', muted:'#667', accent:'#08c',
    bg:'#f7f8f6', err:'#b33', status:{done:'#1D7A3E', doing:'#0C7FAE', risk:'#9A6A00', blocked:'#B3403A'}},
  measure: t => t.length * 7,
  ...extra,
});
const DOC = [
  'title: Q3 retention',
  'outcome: Improve 90-day retention',
  '  Readers lose their place between sessions',
  '    Reading reminders [testing]',
  '      ? users want to be interrupted',
  '    Resume where you left off [delivering]',
  '      ? freezes reduce churn [holds]',
  '  Choosing the next book is work',
  '  Orphan feature [delivering]',
].join('\n');
const run = (renderer, doc = DOC, extra = {}) => {
  const m = parse(doc);
  return renderer(m, project(m), ctx(extra));
};

test('Delivery Lens: derived readiness columns, audit facts, and no-why integrity stay explicit', () => {
  const svg = run(renderMap);
  assert.match(svg, /^<svg[\s\S]*<\/svg>$/);
  assert.ok(!svg.includes('NaN'));
  assert.ok(svg.includes('>Delivering<') && svg.includes('>Testing<') && svg.includes('>No active solution<'));
  assert.ok(svg.includes('Resume where you left off'));
  assert.ok(svg.includes('Choosing the next book is work'), 'unaddressed opportunity remains named');
  assert.ok(svg.includes('No assumption tested yet'), 'reading reminders flagged');
  assert.ok(svg.includes('>No opportunity behind it<') && svg.includes('data-readiness-integrity="exception"'), 'orphan remains a factual exception');
  assert.doesNotMatch(svg, /\bNOW\b|\bNEXT\b|\bLATER\b/, 'delivery readiness is not a timeline');
});

test('Delivery Lens: a deeper unaddressed opportunity keeps its authored identity', () => {
  const doc = [
    'outcome: O',
    '  Big need',
    '    Addressed sub',
    '      Fix [delivering]',
    '    Ignored sub',
  ].join('\n');
  const svg = run(renderMap, doc);
  assert.ok(svg.includes('Ignored sub'), 'named row, never a generic placeholder');
  assert.match(svg, /data-readiness-column="unaddressed"/);
  assert.ok(svg.includes('Addressed sub'), 'its causal sibling remains represented in the path');
});

test('Delivery Lens: broken assumption stays an alert fact in error colour', () => {
  const doc = 'outcome: O\n  Need\n    Shaky [delivering]\n      ? belief [broken]';
  const svg = run(renderMap, doc);
  assert.ok(svg.includes('Rests on a broken assumption'));
  assert.ok(svg.includes('#b33'), 'err colour used');
});

test('Delivery Lens: broken-assumption solution stays a live, editable ledger row', () => {
  const doc = 'outcome: O\n  Need\n    Shaky [delivering]\n      ? belief [broken]';
  const svg = run(renderMap, doc, {edit: true});
  assert.ok(svg.includes('Rests on a broken assumption'), 'badge stays legible');
  assert.ok(svg.includes('data-edit="cardmenu-solution"') && svg.includes('data-edit="label"'),
    'stays fully editable without turning a live claim into a ghost');
  assert.ok(!svg.includes('worldState'), 'never roadmap\'s worldState vocabulary');
});

test('Delivery Lens: healthy rows do not inherit broken-assumption alert treatment', () => {
  const svg = run(renderMap);   // DOC: testing+untested, delivering+holds, delivering+no-why — no broken assumption anywhere
  assert.ok(svg.includes('No assumption tested yet'));
  assert.ok(svg.includes('No opportunity behind it'));
  assert.doesNotMatch(svg, /#b33/, 'no-why is an integrity fact; only a broken claim earns alert colour');
  assert.doesNotMatch(svg, /data-readiness-audit="broken assumption"/);
  assert.doesNotMatch(svg, /stroke-dasharray/, 'readiness remains a ruled ledger, not a ghost-card view');
});

test('Delivery Lens: no-why + broken-assumption composite keeps both facts', () => {
  const doc = 'outcome: O\n  Orphan [delivering]\n    ? belief [broken]';
  const svg = run(renderMap, doc);
  assert.ok(svg.includes('>No opportunity behind it<') && svg.includes('data-readiness-integrity="exception"'));
  assert.ok(svg.includes('Rests on a broken assumption'), 'broken assumption kept');
  assert.match(svg, /data-readiness-column="no-why"/);
});

test('Causal Tree: rooted cards retain claims and wrap authored long assumptions', () => {
  const svg = run(renderOst, DOC + '\n  Extra need\n    Extra fix [testing]\n      ? a deliberately long assumption whose authored words must wrap within the assumption rail');
  assert.match(svg, /^<svg[\s\S]*<\/svg>$/);
  assert.ok(!svg.includes('NaN'));
  for(const stage of ['outcome','opportunity','solution','assumption']) assert.ok(svg.includes('data-causal-stage="' + stage + '"'));
  assert.ok(svg.includes('>Delivering<') && svg.includes('>Testing<') && svg.includes('>Holds<'));
  const wrapped = [...svg.split('data-causal-node="13"').at(-1).matchAll(/font-size="13" font-weight="500"[^>]*>([^<]*)</g)].map(m => m[1]);
  assert.ok(wrapped.length > 2 && wrapped.every(line => line.length * 7 <= 224 - 28 - 26), 'each line fits its column');
  assert.match(wrapped.join(' '), /a deliberately long assumption whose authored words must wrap within the assumption rail/);
  assert.ok(!svg.includes('>a deliberately long assumption whose authored words must wrap within the assumption rail<'), 'row wrapped, not overflowing');
  assert.equal((svg.match(/<rect[^>]*stroke-dasharray/g) || []).length, (svg.match(/>No solution yet</g) || []).length, 'only an opportunity nobody has answered is a dashed card');
  for(const [link, work] of svg.matchAll(/<path data-causal-link="[^"]*" data-causal-work="(\d+)"[^>]*>/g))
    assert.equal(/stroke-dasharray/.test(link), work === '0', 'a branch is dashed exactly when no work is under way on it');
});

test('Causal Tree: state remains explicit in wide and phone layouts without ornamental fills', () => {
  const m = parse(DOC);
  for(const [name, extra] of [['wide', {}], ['phone', {width: 380}]]){
    const svg = renderOst(m, project(m), {...ctx(), ...extra});
    assert.ok(svg.includes('data-causal-state="delivering"'), name + ': delivering remains explicit');
    assert.ok(svg.includes('data-causal-state="holds"'), name + ': assumption claim remains explicit');
    assert.doesNotMatch(svg, /rx="0" fill="#[\da-fA-F]+1F"/, name + ': no decorative state tint');
  }
});

test('Causal Tree: state control has a separate full-height edit target', () => {
  const m = parse(DOC);
  const svg = renderOst(m, project(m), ctx({edit: true}));
  assert.match(svg, /<rect data-edit="status"[^>]*data-hit=""[^>]*height="44"/);
  assert.match(svg, /<text data-causal-state="testing"[^>]*>Testing<\/text>/);
});

test('Causal Tree: minimal token contexts do not leak undefined paint', () => {
  const svg = run(renderOst);
  assert.ok(!svg.includes('undefined'));
  assert.ok(svg.includes('>Delivering<'));
});

test('Causal Tree: only a broken claim earns error colour', () => {
  const svg = run(renderOst, DOC, {colors: {card:'#fff', border:'#ddd', ink:'#222', muted:'#667',
    accent:'#08c', bg:'#f7f8f6', err:'#b33',
    status:{done:'#3a3', doing:'#0C7FAE', risk:'#9A6A00', blocked:'#B3403A'}}});
  assert.doesNotMatch(svg, /#3a3/);
  const broken = run(renderOst, 'outcome: O\n  N\n    S [delivering]\n      ? B [broken]');
  assert.match(broken, /fill="#b33"[^>]*>Broken<\/text>/);
});

test('Causal Tree: shipped claims stay legible and authored text escapes in both views', () => {
  const doc = 'outcome: O\n  Need & <more>\n    Old thing [shipped]\n    Live [delivering]';
  const ost = run(renderOst, doc);
  assert.ok(ost.includes('>Shipped<'));
  assert.ok(ost.includes('Need &amp; &lt;more&gt;'));
  assert.ok(run(renderMap, doc).includes('Need &amp; &lt;more&gt;'));
});

test('Delivery Lens: standard fixture retains its semantic columns and source-node rows', () => {
  const ctxBase = {
    colors: {card:'#fff',border:'#ddd',ink:'#222',muted:'#667',accent:'#08c',bg:'#f7f8f6',
      err:'#b33', status:{done:'#1D7A3E',doing:'#1F4FD8',risk:'#9A6A00',blocked:'#B3403A'},
      statusInk:{done:'#1C753C',doing:'#1A44C2',risk:'#8E6200',blocked:'#B3403A'}, accentInk:'#0A6C94',
      brand:'#E2231A', brandText:'#D62015'},
    measure: (t) => t.length * 7,
  };
  const doc = 'title: T\noutcome: Retention\n  Losing your place\n    Reading reminders [testing]\n      ? wanted\n' +
    '    Resume where you left off [delivering]\n      ? works [holds]\n  Choosing is work\n  Orphan [delivering]';
  const m = parse(doc);
  const pr = project(m);
  const svg = renderMap(m, pr, {...ctxBase});
  for(const column of ['delivering', 'testing', 'unaddressed', 'no-why']) assert.match(svg, new RegExp('data-readiness-column="' + column + '"'));
  for(const item of [...pr.now, ...pr.next, ...pr.later, ...pr.noWhy]) assert.match(svg, new RegExp('data-readiness-node="' + item.node.srcLine + '"'));
});

test('Causal Tree: a branch is as thick as the work under way on it, all the way back to the outcome', () => {
  const svg = run(renderOst, 'outcome: O\n  Busy\n    A [delivering]\n    B [testing]\n    C [candidate]\n  Quiet\n    D [parked]\n  Empty');
  const work = Object.fromEntries([...svg.matchAll(/data-causal-link="(\d+:\d+)" data-causal-work="(\d+)"[^>]*stroke-width="([\d.]+)"/g)].map(m => [m[1], [Number(m[2]), Number(m[3])]]));
  assert.deepEqual(work, {'0:1': [2, 6], '1:2': [1, 3.5], '1:3': [1, 3.5], '1:4': [0, 1.25], '0:5': [0, 1.25], '5:6': [0, 1.25], '0:7': [0, 1.25]});
  assert.match(svg, /data-causal-key=""/, 'the drawing says how to read it');
  assert.doesNotMatch(run(renderOst, 'outcome: O\n  Need\n    A [candidate]'), /data-causal-key/, 'and says nothing when there is no work to read');
});

test('palette shifts the paper for both projections while readiness stays semantically restrained', () => {
  const doc = 'palette: ember\noutcome: O\n  Need\n    Fix [delivering]';
  const field = run(renderOst, doc);
  const ledger = run(renderMap, doc);
  assert.ok(field.includes('fill="#FBF4EC"'));
  assert.ok(ledger.includes('fill="#FBF4EC"'));
  assert.match(field, /<path data-causal-link="2:3"[^>]*stroke="#B04E1E"/i, 'the accent marks committed work');
  assert.match(field, /<path data-causal-link="1:2"[^>]*stroke="#B04E1E"/i, 'and the branch that leads to it');
  assert.doesNotMatch(ledger, /#B04E1E/);
});

/* The in-node note is a pointer, never the message: the full text lives in the warnings list. */
test('Causal Tree: a source warning inside a node is a short pointer that always fits the node', () => {
  const doc = 'outcome: O\n  Need\n    A solution with a long enough name to wrap [mystery-status-with-a-very-long-word]\n      ? belief held by readers\n  Other need\n    ? stray assumption here';
  const m = parse(doc);
  for(const [name, extra] of [['wide', {}], ['phone', {width: 375}]]){
    const svg = renderOst(m, project(m), ctx({...extra, measure: t => t.length * 6}));
    const notes = [...svg.matchAll(/data-causal-diagnostic-line="(\d+)"[^>]* x="([\d.]+)"[^>]*>([^<]*)</g)];
    assert.ok(notes.length >= 2, name + ': notes drawn');
    for(const [, , , text] of notes) assert.match(text, /^SOURCE WARNING · line \d+$/, name);
    assert.doesNotMatch(svg, /unknown status|is not under a solution|treated as/, name + ': full text stays in the list');
    for(const g of svg.split('<g data-causal-node').slice(1)){
      const w = +g.match(/data-causal-w="([\d.]+)"/)?.[1];
      if(!w) continue;
      for(const [, text] of g.matchAll(/data-causal-diagnostic-line[^>]*>([^<]*)</g)) assert.ok(text.length * 6 <= w - 12, name + ': ' + text);
    }
  }
});

test('Causal Tree: the live page gives a warning note its full sentence and a way to the source; exports stay bare', () => {
  const m = parse('outcome: O\n  Need\n    Sol [mystery]\n      ? belief');
  const live = renderOst(m, project(m), ctx({edit: true})), exported = renderOst(m, project(m), ctx());
  assert.match(live, /<title>unknown status \[mystery\]\. It is read as candidate\. Use candidate, testing, delivering, shipped or parked\.<\/title>/);
  assert.match(live, /<rect data-warn-source="2"[^>]*role="button"/);
  assert.doesNotMatch(exported, /<title>|data-warn-source/, 'no title or hit target in anything an export can reach');
  assert.match(exported, />SOURCE WARNING · line 3</);
});
