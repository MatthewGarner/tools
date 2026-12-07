import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {evaluate, oversizedUrlWarning} from '../evaluate.js';
import {enumeratePlans} from '../plans.js';

function one(model, code, line, phase, message){
  const found = model.warnings.filter(w => w.code === code);
  assert.equal(found.length, 1, `${code} should fire exactly once`);
  assert.equal(found[0].line, line, `${code} line`);
  assert.equal(found[0].phase, phase, `${code} phase`);
  if(message) assert.equal(found[0].message, message);
}

const complete = (name, extra = '') => `decision ${name}:\n  question: ${name}?\n  signal: signal\n  owner: owner\n  answer-by: 2026-12-15${extra}`;

test('every parse warning has its owning phase, exact source line and dedupe key', () => {
  let model = parse('NOW\ndecision Coach Pricing Plan Q1:');
  one(model, 'invalid-decision-heading', 2, 'parse', 'line 2: "decision Coach Pricing Plan Q1:" is not a valid decision heading. Use one word with letters, numbers or hyphens, such as "decision coach-pricing-plan-q1:". Its indented lines are ignored.');

  model = parse('NOW\n\tCore: A');
  one(model, 'tab-indent', 2, 'parse', 'line 2: tab used for indentation. It is read as 2 spaces. Replace it with 2 spaces.');
  model = parse('NOW\n   Core: A');
  one(model, 'odd-indent', 2, 'parse', 'line 2: item is indented by 3 spaces. It is read as 2 spaces. Use 2 spaces.');
  model = parse('decision groups:\n    question: q');
  one(model, 'odd-indent', 2, 'parse', 'line 2: decision field is indented by 4 spaces. It is read as 2 spaces. Use 2 spaces.');
  model = parse('title: x\ndate: off\ntoday: 2026-08-10\n  Core: Resume position fix');
  one(model, 'item-before-period', 4, 'parse', 'line 4: "Core: Resume position fix" appears before any period. It is kept in the first period, "Now". Add a period heading above it.');

  model = parse('decision groups:\n  question: q\n  signal: s\n  owner: o\n  answer-by: 2026-12-15\n  measure: x');
  one(model, 'unknown-decision-field', 6, 'parse', 'line 6: unknown decision field "measure:". The field is ignored. Use question / signal / reading / learn / enough / owner / answer-by / when / assume / answer.');
  model = parse('decision groups:\n  question: q\n  signal: s\n  owner: first\n  answer-by: 2026-12-15\n  owner: second');
  one(model, 'duplicate-decision-field', 6, 'parse', 'line 6: second "owner:" field is ignored. The value on line 4 is kept. Keep one "owner:" field.');
  model = parse(`${complete('groups')}\n  answer: yes\n  answer: yes`);
  one(model, 'repeated-answer', 7, 'parse', 'line 7: decision "groups" has a second "Answer: yes". The answer on line 6 is kept. Keep one answer.');
  model = parse(`${complete('groups')}\n  answer: yes\n  answer: no`);
  one(model, 'conflicting-answers', 7, 'parse', 'line 7: decision "groups" has both "Answer: yes" and "Answer: no". No answer is used. Keep one answer.');

  model = parse('title: x\ndate: 10/08/2026');
  one(model, 'invalid-date', 2, 'parse', 'line 2: date "10/08/2026" is not valid. Use YYYY-MM-DD or "off". The date is ignored.');
  model = parse('title: x\ndate: off\ntoday: 2026-02-30');
  one(model, 'invalid-today', 3, 'parse', 'line 3: today "2026-02-30" is not a valid date. Use YYYY-MM-DD. The date is ignored.');
  model = parse('decision groups:\n  question: q\n  signal: s\n  owner: o\n  answer-by: 2026-02-30');
  one(model, 'invalid-due-date', 5, 'parse', 'line 5: answer-by "2026-02-30" is not a valid date. Use YYYY-MM-DD. The due date is ignored.');
  model = parse(`${complete('groups')}\n  answer: yes 15-12-2026`);
  one(model, 'invalid-answer-date', 6, 'parse', 'line 6: answer date "15-12-2026" is not valid. Use YYYY-MM-DD. The answer date is ignored.');
  model = parse(`${complete('groups')}\n  answer: maybe`);
  one(model, 'invalid-answer-value', 6, 'parse', 'line 6: answer "maybe" is not valid. Use "yes" or "no". The answer is ignored.');
  model = parse(`${complete('groups')}\n  assume: yes 15-12-2026`);
  one(model, 'invalid-assumption-date', 6, 'parse', 'line 6: assumption date "15-12-2026" is not valid. Use YYYY-MM-DD. The assumption is ignored.');

  model = parse(`${complete('groups')}\nNOW\n  Core: Bad [if groups not]`);
  one(model, 'malformed-condition', 7, 'parse', 'line 7: condition "[if groups not]" cannot be read. Use "[if groups]" or "[if not groups]". The item is labelled "Condition needs fixing".');
  model = parse(`${complete('groups')}\n${complete('pricing')}\n${complete('reminders')}\nNOW\n  Core: Bad [if groups and pricing or reminders]`);
  one(model, 'mixed-condition', 17, 'parse', 'line 17: condition "[if groups and pricing or reminders]" mixes "and" and "or". Use one operator, or split it into two items. The item is labelled "Condition needs fixing".');
  model = parse('NOW\n  Core: A [planned]');
  one(model, 'unknown-item-tag', 2, 'parse', 'line 2: unknown tag "[planned]". The tag is ignored. Use done / doing / risk / blocked.');
  model = parse('NOW\n  Core: A [doing] [blocked]');
  one(model, 'duplicate-status', 2, 'parse', 'line 2: both "[doing]" and "[blocked]" are present. "[blocked]" is used because it appears last. Keep one status.');
  model = parse(`${complete('groups')}\n${complete('pricing')}\nNOW\n  Core: A [if groups] [if pricing]`);
  one(model, 'duplicate-condition', 12, 'parse', 'line 12: second condition "[if pricing]" is ignored. "[if groups]" appears first. Keep one condition.');
  model = parse('Later\n  Core: A\nLater');
  one(model, 'duplicate-period', 3, 'parse', 'line 3: period "Later" already appears on line 1. Items below continue in the existing "Later" period. Keep one heading.');
  model = parse('Later\n  Core: A\ndecision later work');
  one(model, 'invalid-period-heading', 3, 'parse', 'line 3: "decision later work" cannot be used as a period heading. It is kept as an item in "Later". Use a heading that does not begin with "decision".');
  model = parse('Later\ndecisionx:');
  one(model, 'invalid-decision-heading', 2, 'parse', 'line 2: "decisionx:" is not a valid decision heading. Use one word with letters, numbers or hyphens, such as "decision coach-pricing:".');
  model = parse('style: banana');
  one(model, 'invalid-style', 1, 'parse', 'line 1: style "banana" is not valid. Use "brief", "question", "conditions", "agenda", "tree" or "plans". The style is read as "brief".');
  assert.equal(model.style, 'brief');
  model = parse('style: brief');
  assert.equal(model.style, 'brief');
  model = parse('style: question');
  assert.equal(model.style, 'question');
  model = parse('style: conditions');
  assert.equal(model.style, 'conditions');
  model = parse('style: agenda');
  assert.equal(model.style, 'agenda');
  model = parse('style: overview');
  assert.equal(model.style, 'overview');
  model = parse('style: plans');
  assert.equal(model.style, 'plans');
  assert.equal(model.warnings.length, 0);
  model = parse('style: dependencies');
  assert.equal(model.style, 'dependencies');
  assert.equal(model.warnings.length, 0);
  model = parse('accent: red');
  one(model, 'invalid-accent', 1, 'parse', 'line 1: accent "red" is not a valid 6-digit hex colour. The accent is ignored.');
  model = parse('Later\n  title: Research');
  one(model, 'setting-in-item-position', 2, 'parse', 'line 2: "title: Research" read as the title setting, not an item in a lane called "title". Move settings above the first period, or rename the lane.');
  model = parse('Later\n  Research follow-up');
  one(model, 'unmatched-line', 2, 'parse', 'line 2: "Research follow-up" cannot be read as a setting, decision or period. It is kept as an item in "Later". Use "Lane: Title" for an item.');
});

test('warning dedupe suppresses a diagnostic genuinely emitted twice with one key', () => {
  const model = parse('NOW\n  Core: A [planned] [planned]');
  const warnings = model.warnings.filter(w => w.code === 'unknown-item-tag');
  assert.equal(warnings.length, 1);
  assert.deepEqual({code:warnings[0].code, line:warnings[0].line, subject:warnings[0].subject},
    {code:'unknown-item-tag', line:2, subject:'planned'});
});

test('every build warning has its owning phase, exact source line and dedupe key', () => {
  let model = parse(`${complete('groups')}\n${complete('groups')}`);
  one(model, 'duplicate-decision', 6, 'build', 'line 6: decision "groups" is already declared on line 1. The second declaration is ignored. Keep one declaration.');
  model = parse('decision groups:');
  one(model, 'missing-question', 1, 'build', 'line 1: decision "groups" has no question. Add "question:" below its heading.');
  one(model, 'missing-signal', 1, 'build', 'line 1: decision "groups" has no signal. Add "signal:" to say what answers it.');
  one(model, 'missing-owner', 1, 'build', 'line 1: decision "groups" has no owner. Add "owner:" to say who answers it.');
  one(model, 'missing-due-date', 1, 'build', 'line 1: decision "groups" has no due date. Add "answer-by:".');

  model = parse('NOW\n  Core: A [if group]\n' + complete('groups'));
  one(model, 'unknown-item-decision', 2, 'build', 'line 2: no decision named "group". The nearest name is "groups". The item is labelled "Condition needs fixing".');
  model = parse(`${complete('pricing', '\n  when: group')}\n${complete('groups')}`);
  one(model, 'unknown-when-decision', 6, 'build', 'line 6: no decision named "group". "pricing" is labelled "Condition needs fixing". Correct the name.');
  model = parse('NOW\n  Core: A [if groups]\n' + complete('groups'));
  one(model, 'decision-after-use', 2, 'build', 'line 2: "groups" is used before its declaration on line 3. Move the decision above this item.');
  model = parse(`${complete('groups', '\n  when: pricing')}\n${complete('pricing', '\n  when: groups')}`);
  one(model, 'when-cycle', 1, 'build', 'lines 1 and 7: "groups" and "pricing" depend on each other. Neither question can open. Remove one "when:" dependency.');
  model = parse(complete('groups'));
  one(model, 'unused-decision', 1, 'build', 'line 1: nothing depends on decision "groups". Use it in an item condition, or remove it.');
});

test('every project warning has its owning phase, exact source line and dedupe key', () => {
  let model = evaluate(parse(`${complete('groups', '\n  assume: yes 2026-12-01')}\nNOW\n  Core: A [if groups]`), '2026-12-15');
  one(model, 'assumption-before-due', 6, 'project', 'line 6: the assumption for "groups" is not in force yet. It takes effect after the answer is due (15 December). To use it now, move "answer-by:" to a date before today.');
  model = evaluate(parse('decision groups:\n  question: q\n  signal: s\n  owner: o\n  assume: yes 2026-12-01\nNOW\n  Core: A [if groups]'), '2026-12-20');
  one(model, 'assumption-no-due', 5, 'project', 'line 5: the assumption for "groups" cannot start without an "answer-by:" date. Add one. The assumption is not used.');

  model = evaluate(parse(`${complete('groups')}\n${complete('pricing', '\n  when: groups\n  assume: yes 2026-12-20')}\nNOW\n  Core: A [if pricing]`), '2026-12-22');
  one(model, 'assumption-dormant', 12, 'project', 'line 12: assumption not used because "pricing" is not open yet. Remove it, or wait until the question opens.');
  model = evaluate(parse(`${complete('groups', '\n  answer: no')}\n${complete('pricing', '\n  when: groups\n  assume: yes 2026-12-20')}\nNOW\n  Core: A [if pricing]`), '2026-12-22');
  one(model, 'assumption-moot', 13, 'project', 'line 13: assumption not used. Pricing did not apply because Groups was no. Remove the assumption.');
  model = evaluate(parse(`${complete('groups', '\n  answer: yes\n  assume: no 2026-12-20')}\nNOW\n  Core: A [if groups]`), '2026-12-22');
  one(model, 'assumption-answered', 7, 'project', 'line 7: assumption not used because "groups" already has "Answer: yes". Remove the assumption.');

  model = evaluate(parse(`${complete('groups')}\n${complete('pricing', '\n  when: groups\n  answer: yes')}\nNOW\n  Core: A [if pricing]`), '2026-12-22');
  one(model, 'answer-dormant', 12, 'project', 'line 12: the answer for "pricing" is kept but not used. It is used when this question opens.');
  model = evaluate(parse(`${complete('groups', '\n  answer: no')}\n${complete('pricing', '\n  when: groups\n  answer: yes')}\nNOW\n  Core: A [if pricing]`), '2026-12-22');
  one(model, 'answer-moot', 13, 'project', 'line 13: the answer for "pricing" is kept but not used. Pricing did not apply because Groups was no. Remove the answer if you do not need it.');
  model = evaluate(parse(`${complete('groups', '\n  answer: no')}\nNOW\n  Core: Club challenges [if groups] [done]`), '2026-12-22');
  one(model, 'done-false-condition', 8, 'project', 'line 8: completed item "Club challenges" is labelled "Not needed". It is kept because "[done]" records finished work. Remove the condition if the item has no condition.');

  const blocks = Array.from({length:7}, (_, i) => complete(`q${i}`));
  model = enumeratePlans(parse(`${blocks.join('\n')}\nNOW\n  Core: A [if q0]`), '2026-12-22');
  one(model, 'possible-plan-refusal', null, 'project', '7 open questions make 128 combinations of answers. Answer one question, or use the Tree view.');
  const url = oversizedUrlWarning();
  assert.deepEqual(url, {phase:'project', code:'oversized-url-state', line:null, subject:'url-state',
    message:'This plan is too large to store in the URL. Shorten the notes or remove unused items before you share it.'});
});

test('a tab-indented paste is one warning for the document, naming how many lines and where', () => {
  const model = parse('NOW\n\tCore: A\n\tCore: B\n\tCore: C\n\tCore: D');
  const tabs = model.warnings.filter(w => w.code === 'tab-indent');
  assert.equal(tabs.length, 1);
  assert.equal(tabs[0].line, 2);
  assert.equal(tabs[0].message, 'line 2: tab used for indentation on 4 lines (lines 2 to 5). Each is read as 2 spaces. Replace each with 2 spaces.');
});

test('a 20,000-character line is quoted at about 60 characters in every Paths warning and health entry', () => {
  const model = parse('NOW\n  Core: A\ndecision ' + 'W'.repeat(20000) + ':\n  question: q?');
  assert.ok(model.warnings.length > 0);
  for(const w of model.warnings) assert.ok(w.message.length < 300, w.code + ' is ' + w.message.length + ' characters');
});
