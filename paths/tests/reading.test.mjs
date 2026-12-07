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
  assert.equal(notes[0].message, 'line 1: "# Q1 roadmap" read as the title. Write "title: Q1 roadmap" to say so directly.');
  assert.equal(notes[1].message, 'line 3: "## Now" read as the period "Now". Write the period name on its own line, without "#".');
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
  assert.equal(w.message, 'line 1: "Battery optimiser roadmap - Q1 (draft, Matt)" was read as a period heading. If it is the title of the plan, write "title: Battery optimiser roadmap - Q1 (draft, Matt)". If not, shorten it.');
  model = parse('Ship it now.\n  Core: A');
  assert.equal(find(model, 'long-period-heading').length, 1);
  model = parse('NOW\n  Core: A\nQ1 2027\n  Core: B\nLater:\n  Core: C');
  assert.equal(find(model, 'long-period-heading').length, 0);
});

test('P2: a malformed line inside a decision block does not end the block', () => {
  const model = parse('decision forecast:\n  question: does it beat the old one?\n  who knows\n  answer by: 2027-01-31\n  Signal: MAE\n  owner: Priya\nNOW\n  Core: A [if forecast]');
  const d = model.decisions[0];
  assert.equal(d.answerBy, '2027-01-31');
  assert.equal(d.signal, 'MAE');
  assert.equal(d.owner, 'Priya');
  assert.equal(model.items.length, 1);
  assert.deepEqual(model.items.map(i => i.lane), ['Core']);
  const [w] = find(model, 'malformed-decision-field');
  assert.equal(w.line, 3);
  assert.equal(w.message, 'line 3: "who knows" is not a decision field. The line is skipped. Use "field: value", such as "owner: Priya".');
});

test('P2: unknown keys in a block are warned and skipped, and the block goes on', () => {
  const model = parse('decision a:\n  question: q\n  Because: reasons\n  signal: s\n  owner: o\n  answer-by: 2027-01-01\nNOW\n  X: y [if a]');
  assert.equal(model.decisions[0].signal, 's');
  assert.equal(model.decisions[0].owner, 'o');
  assert.equal(model.items.length, 1);
  assert.equal(find(model, 'unknown-decision-field').length, 1);
});

test('P2: an invalid decision heading is warned once, with a suggested name, and its fields are swallowed', () => {
  const model = parse('NOW\n  Core: A\ndecision Trader Trial Pilot Plan:\n  question: will traders trust it\n  owner: Tom\nNEXT\n  Core: B');
  assert.deepEqual(model.items.map(i => i.title), ['A', 'B']);
  assert.equal(model.decisions.length, 0);
  const found = find(model, 'invalid-decision-heading');
  assert.equal(found.length, 1);
  assert.equal(found[0].message, 'line 3: "decision Trader Trial Pilot Plan:" is not a valid decision heading. Use one word with letters, numbers or hyphens, such as "decision trader-trial-pilot-plan:". Its indented lines are ignored.');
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

const MESSY = `Battery optimiser roadmap - Q1 (draft, Matt)

decision forecast:
  question: does new DA forecast beat old one?
  owner - Priya (DS)
  answer by: end of Jan
  Signal: MAE

decision Trader Trial:
  question: will traders trust auto rebids
  owner: Tom

NOW:
- Forecasting: retrain DA model (6wks, 2 DS) [in progress]
- Trading: auto-bid for FFR -> depends on forecast [if forecast]
    Platform: migrate SCADA integration v1 -> v2 [Done]

Next
  Trading: intraday re-optimisation [If Forecast]  -- £40k/yr uplift est.
  Trading: manual assistant [if not forecast or trader-trial]
  Platform: cycle limiter: warranty 1.5 cycles/day [blocked]
Later
  Trading: second market`;

test('P-R1: the first line, with no item under it, is the title', () => {
  const model = parse('Battery optimiser roadmap - Q1 (draft, Matt)\n\ndecision a:\n  question: q\nNOW\n  Core: x [if a]');
  assert.equal(model.title, 'Battery optimiser roadmap - Q1 (draft, Matt)');
  assert.deepEqual(model.periods.map(p => p.name), ['NOW']);
  const [w] = find(model, 'first-line-title');
  assert.equal(w.line, 1);
  assert.equal(w.message, 'line 1: "Battery optimiser roadmap - Q1 (draft, Matt)" read as the title. Write "title: Battery optimiser roadmap - Q1 (draft, Matt)" to say so directly.');
});

test('P-R1: a first period with items, a title line, a later empty period and a key line are untouched', () => {
  let model = parse('NOW\n  Core: A\nNEXT\n  Core: B');
  assert.equal(model.title, ''); assert.equal(find(model, 'first-line-title').length, 0);
  model = parse('Q1 plan\nCore: A');
  assert.equal(model.title, ''); assert.deepEqual(model.periods.map(p => p.name), ['Q1 plan']);
  model = parse('Q1 plan\n- Core: A');
  assert.equal(model.title, '');
  model = parse('title: Mine\nNOW\n  Core: A\nEmpty\nNEXT\n  Core: B');
  assert.equal(model.title, 'Mine'); assert.deepEqual(model.periods.map(p => p.name), ['NOW', 'Empty', 'NEXT']);
  model = parse('NOW\n  Core: A\nWhat is this\ndecision a:\n  question: q');
  assert.equal(model.title, ''); assert.deepEqual(model.periods.map(p => p.name), ['NOW', 'What is this']);
  model = parse('Roadmap:\ndecision a:\n  question: q');
  assert.equal(model.title, '');
  model = parse('Roadmap\ndate: 2027-01-04\nNOW\n  Core: A');
  assert.equal(model.title, 'Roadmap');
});

test('P-R2: natural status words are read as the status they mean, without a warning', () => {
  const cases = {'in progress':'doing', 'In-Progress':'doing', 'WIP':'doing', 'started':'doing', 'underway':'doing',
    'complete':'done', 'Completed':'done', 'shipped':'done', 'finished':'done', 'at risk':'risk', 'At-Risk':'risk',
    'on hold':'blocked', 'on-hold':'blocked', 'stuck':'blocked', 'Done':'done', 'doing':'doing'};
  for(const [tag, status] of Object.entries(cases)){
    const model = parse(`NOW\n  Core: A [${tag}]`);
    assert.equal(model.items[0].status, status, tag);
    assert.deepEqual(codes(model), [], tag);
  }
});

test('P-R2: an unknown tag keeps its warning, and a natural word still counts as a status for duplicates', () => {
  let model = parse('NOW\n  Core: A [planned]');
  assert.equal(find(model, 'unknown-item-tag')[0].message, 'line 2: unknown tag "[planned]". The tag is ignored. Use done / doing / risk / blocked.');
  model = parse('NOW\n  Core: A [in progress] [risk]');
  assert.equal(model.items[0].status, 'risk');
  assert.equal(find(model, 'duplicate-status')[0].message, 'line 2: both "[in progress]" and "[risk]" are present. "[risk]" is used because it appears last. Keep one status.');
});

test('P-R3: a decision named with up to three spaced words is read under its one-word id, with one warning', () => {
  const model = parse('NOW\n  Core: A [if Trader Trial]\n  Core: B [if not trader-trial]\n  Core: C [if forecast and trader trial]\ndecision forecast:\n  question: q\ndecision Trader Trial:\n  question: will traders trust it\n  owner: Tom');
  assert.deepEqual(model.decisions.map(d => d.key), ['forecast', 'trader-trial']);
  assert.equal(model.decisions[1].owner, 'Tom');
  const [w] = find(model, 'spaced-decision-name');
  assert.equal(w.line, 7);
  assert.equal(w.message, 'line 7: decision name "Trader Trial" is not one word. It is read as "trader-trial". Write "decision trader-trial:" to remove this warning.');
  assert.deepEqual(model.items.map(i => i.condition.valid), [true, true, true]);
  assert.deepEqual(model.items[0].condition.terms.map(t => t.key), ['trader-trial']);
  assert.deepEqual(model.items[2].condition.terms.map(t => t.key), ['forecast', 'trader-trial']);
  assert.equal(codes(model).includes('unknown-condition-term'), false);
  assert.equal(find(model, 'invalid-decision-heading').length, 0);
});

test('P-R3: four words, punctuation or an empty name keep the refusal', () => {
  for(const head of ['decision One Two Three Four:', 'decision Trader (Trial):', 'decision A, B:']){
    const model = parse(`NOW\n  Core: A\n${head}\n  question: q`);
    assert.equal(model.decisions.length, 0, head);
    assert.equal(find(model, 'invalid-decision-heading').length, 1, head);
  }
});

test('P-R4: a known field name followed by " - " or " = " is that field, with no warning', () => {
  const model = parse('decision a:\n  question: q\n  owner - Priya (DS)\n  Answer By = 2027-01-31\n  signal: s\n  what - ever\n  - dash\nNOW\n  X: y [if a]');
  const d = model.decisions[0];
  assert.equal(d.owner, 'Priya (DS)');
  assert.equal(d.answerBy, '2027-01-31');
  assert.deepEqual(find(model, 'malformed-decision-field').map(w => w.line), [6, 7]);
  assert.equal(find(model, 'malformed-decision-field')[0].message, 'line 6: "what - ever" is not a decision field. The line is skipped. Use "field: value", such as "owner: Priya".');
});

test('P-R1..R4: the audit\'s messy document reads as meant', () => {
  const model = parse(MESSY);
  assert.equal(model.title, 'Battery optimiser roadmap - Q1 (draft, Matt)');
  assert.equal(model.decisions[0].owner, 'Priya (DS)');
  assert.deepEqual(model.decisions.map(d => d.key), ['forecast', 'trader-trial']);
  assert.equal(model.items.find(i => i.srcLine === 13).status, 'doing');
  assert.deepEqual(find(model, 'first-line-title').concat(find(model, 'invalid-due-date'), find(model, 'spaced-decision-name')).map(w => w.line), [1, 6, 9]);
  assert.equal(codes(model).includes('unknown-item-tag'), false);
  assert.equal(codes(model).includes('malformed-decision-field'), false);
});

test('P-R4/R1: edits rewrite a dashed field in place and an inferred title line becomes the setting', async () => {
  const {setAnswerBy, setTitle} = await import('../edit-targets.js');
  const text = 'decision a:\n  question: q\n  answer by = end of Jan\n  signal: s\nNOW\n  X: y [if a]';
  const ops = setAnswerBy(text, 0, '2027-02-14');
  assert.deepEqual(ops, [{line:2, text:'  answer-by: 2027-02-14'}]);
  const doc = 'Battery roadmap\n\ndecision a:\n  question: q\nNOW\n  X: y [if a]';
  const titled = setTitle(doc, 'Battery plan');
  assert.deepEqual(titled, [{line:0, text:'title: Battery plan'}]);
  assert.equal(parse('title: Battery plan\n\ndecision a:\n  question: q\nNOW\n  X: y [if a]').periods.length, 1);
});

test('P-R1: a first line that is a period word stays a period, even with a decision straight after it', () => {
  for(const word of ['NOW', 'Next', 'Later', 'Q1', 'Q1 2027', 'H2', '2027', 'Backlog']){
    const model = parse(word + '\n\ndecision a:\n  question: q\nNEXT\n  Core: x [if a]');
    assert.equal(model.title, '', word + ' must not become the title');
    assert.equal(find(model, 'first-line-title').length, 0, word);
    assert.equal(model.periods[0].name, word);
  }
});
