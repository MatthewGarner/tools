/* Text an author or an assistant writes must be read as meant, or warned about by
   line number. Each case here is a line the parser used to reinterpret silently. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';

const codes = model => model.warnings.map(w => w.code);
const find = (model, code) => model.warnings.filter(w => w.code === code);
const D = (name, extra = '') => `decision ${name}:\n  question: ${name}?\n  signal: s\n  owner: o\n  answer-by: 2027-01-01${extra}\n`;

test('P1: column-0 items under a period are items, never periods', () => {
  const model = parse('title: Roadmap\nNOW\nCore: Resume fix [doing]\nGrowth: Club challenges\nNEXT\nPlatform: Moderation -- note -> https://example.com');
  assert.deepEqual(model.periods.map(p => p.name), ['NOW', 'NEXT']);
  assert.deepEqual(model.items.map(i => [i.period, i.lane, i.title, i.status]),
    [['NOW', 'Core', 'Resume fix', 'doing'], ['NOW', 'Growth', 'Club challenges', null], ['NEXT', 'Platform', 'Moderation', null]]);
  assert.equal(model.items[2].url, 'https://example.com');
  assert.equal(model.items[2].note, 'note');
  assert.deepEqual(model.warnings, []);
});

test('P1: a column-0 item with no period above it is warned, with the line and what to write', () => {
  const model = parse('title: x\ndate: off\ntoday: 2026-12-05\nCore: Resume fix [doing]');
  const [w] = find(model, 'item-before-period');
  assert.equal(w.line, 4);
  assert.equal(w.message, 'line 4: "Core: Resume fix" looks like an item but has no period above it. Add a period line such as NOW first.');
  assert.equal(model.periods.length, 1);
  assert.equal(model.items.length, 1);
  assert.equal(model.items[0].lane, 'Core');
});

test('P1: Markdown bullets and numbering are stripped; a # heading is the title or a period, with a note', () => {
  const model = parse('# Q1 roadmap\n\n## Now\n- Forecasting: retrain model\n* Trading: auto-bids\n1. Platform: SCADA v2\n## Next\n  - Core: later thing');
  assert.equal(model.title, 'Q1 roadmap');
  assert.deepEqual(model.periods.map(p => p.name), ['Now', 'Next']);
  assert.deepEqual(model.items.map(i => [i.period, i.lane, i.title]),
    [['Now', 'Forecasting', 'retrain model'], ['Now', 'Trading', 'auto-bids'], ['Now', 'Platform', 'SCADA v2'], ['Next', 'Core', 'later thing']]);
  const notes = find(model, 'markdown-heading');
  assert.equal(notes.length, 3);
  assert.equal(notes[0].message, 'line 1: "# Q1 roadmap" read as the title — write "title: Q1 roadmap" to say so directly');
  assert.equal(notes[1].message, 'line 3: "## Now" read as the period "Now" — write the period name on its own line, without "#"');
});

test('P1: a # heading does not overwrite an existing title', () => {
  const model = parse('title: Mine\n# Other\nNOW\n  A: b');
  assert.equal(model.title, 'Mine');
  assert.deepEqual(model.periods.map(p => p.name), ['Other', 'NOW']);
});

test('P1: a long or sentence-like column-0 line read as a period is warned', () => {
  let model = parse('Battery optimiser roadmap - Q1 (draft, Matt)\n  Core: A');
  let [w] = find(model, 'long-period-heading');
  assert.equal(w.line, 1);
  assert.equal(w.message, 'line 1: "Battery optimiser roadmap - Q1 (draft, Matt)" was read as a period heading — if it is the plan\'s title, write "title: Battery optimiser roadmap - Q1 (draft, Matt)"; otherwise shorten it');
  model = parse('Ship it now.\n  Core: A');
  assert.equal(find(model, 'long-period-heading').length, 1);
  model = parse('NOW\n  Core: A\nQ1 2027\n  Core: B\nLater:\n  Core: C');
  assert.equal(find(model, 'long-period-heading').length, 0);
});

test('P1: spaced status tags are unknown tags and the warning says which one to use', () => {
  const model = parse('NOW\n  Forecasting: retrain [in progress]');
  const [w] = find(model, 'unknown-item-tag');
  assert.equal(w.message, 'line 2: unknown tag "[in progress]" — tag ignored; use done / doing / risk / blocked ("[doing]" is the nearest to "in progress")');
  assert.equal(model.items[0].status, null);
});

test('P2: a malformed line inside a decision block does not end the block', () => {
  const model = parse('decision forecast:\n  question: does it beat the old one?\n  owner - Priya (DS)\n  answer by: 2027-01-31\n  Signal: MAE\n  owner: Priya\nNOW\n  Core: A [if forecast]');
  const d = model.decisions[0];
  assert.equal(d.answerBy, '2027-01-31');
  assert.equal(d.signal, 'MAE');
  assert.equal(d.owner, 'Priya');
  assert.equal(model.items.length, 1);
  assert.deepEqual(model.items.map(i => i.lane), ['Core']);
  const [w] = find(model, 'malformed-decision-field');
  assert.equal(w.line, 3);
  assert.equal(w.message, 'line 3: "owner - Priya (DS)" is not a decision field — line skipped; write "owner: Priya (DS)"');
});

test('P2: unknown keys in a block are warned and skipped, and the block goes on', () => {
  const model = parse('decision a:\n  question: q\n  Because: reasons\n  signal: s\n  owner: o\n  answer-by: 2027-01-01\nNOW\n  X: y [if a]');
  assert.equal(model.decisions[0].signal, 's');
  assert.equal(model.decisions[0].owner, 'o');
  assert.equal(model.items.length, 1);
  assert.equal(find(model, 'unknown-decision-field').length, 1);
});

test('P2: an invalid decision heading is warned once, with a suggested name, and its fields are swallowed', () => {
  const model = parse('NOW\n  Core: A\ndecision Trader Trial:\n  question: will traders trust it\n  owner: Tom\nNEXT\n  Core: B');
  assert.deepEqual(model.items.map(i => i.title), ['A', 'B']);
  assert.equal(model.decisions.length, 0);
  const found = find(model, 'invalid-decision-heading');
  assert.equal(found.length, 1);
  assert.equal(found[0].message, 'line 3: "decision Trader Trial:" is not a valid decision heading — use one word with letters, numbers or hyphens, such as "decision trader-trial:"; its indented lines are ignored');
  assert.equal(codes(model).filter(c => c === 'unknown-decision-field').length, 0);
});

test('P3: "->" starts a link only when a URL, site path or bare domain follows', () => {
  let model = parse('NOW\n  Platform: Migrate SCADA v1 -> v2 [if f]\n  Platform: Docs -> /docs/start\n  Platform: Site -> example.com/x\n  Platform: Web -> https://example.com/a -- why');
  assert.equal(model.items[0].title, 'Migrate SCADA v1 -> v2');
  assert.equal(model.items[0].url, null);
  assert.equal(model.items[0].condition.source, 'f');
  assert.deepEqual([model.items[1].title, model.items[1].url], ['Docs', '/docs/start']);
  assert.deepEqual([model.items[2].title, model.items[2].url], ['Site', 'example.com/x']);
  assert.deepEqual([model.items[3].title, model.items[3].url, model.items[3].note], ['Web', 'https://example.com/a', 'why']);
  model = parse('NOW\n  A: Rename FFR -- DC -> DM products');
  assert.deepEqual([model.items[0].title, model.items[0].note, model.items[0].url], ['Rename FFR', 'DC -> DM products', null]);
});

test('P12a: an implicit period adopted by a later heading is not reported as a duplicate of itself', () => {
  const model = parse('  Core: stray\nNOW\n  Core: A');
  assert.equal(find(model, 'duplicate-period').length, 0);
  assert.equal(model.periods.length, 1);
  assert.deepEqual(model.items.map(i => i.period), ['Now', 'Now']);
});

test('P12b: an answered decision nothing depends on is not nagged; an open one is', () => {
  let model = parse(D('a', '\n  answer: yes 2026-12-01') + 'NOW\n  X: y');
  assert.equal(find(model, 'unused-decision').length, 0);
  model = parse(D('a') + 'NOW\n  X: y');
  assert.equal(find(model, 'unused-decision').length, 1);
});

test('P12c: two statuses on one item keep the last and say so', () => {
  const model = parse('NOW\n  A: b [doing] [risk]');
  assert.equal(model.items[0].status, 'risk');
  assert.equal(find(model, 'duplicate-status').length, 1);
});

test('P2: an inspector edit after a skipped line in a block finds the fields past it', async () => {
  const {setAnswerBy} = await import('../edit-targets.js');
  const text = 'decision a:\n  question: q\n  owner - Priya\n  answer by: 2027-01-31\n  signal: s\nNOW\n  X: y [if a]';
  const ops = setAnswerBy(text, 0, '2027-02-14');
  assert.deepEqual(ops.map(op => op.line), [3], 'rewrites the spaced answer-by line instead of adding a second one');
});
