/* One name for a decision, one fallback title, and an example and blank that are never stale.
   Each case is a reader-facing inconsistency the audit found across the views. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {project} from '../project.js';
import {verdict} from '../verdict.js';
import {enumeratePlans} from '../plans.js';
import {planCellDisplay, renderPlans, renderPlansNarrow} from '../render-plans.js';
import {treeProjection} from '../tree.js';
import {treeLayout} from '../layout-tree.js';
import {renderTree, renderOutline} from '../render-tree.js';
import {overviewProjection, decisionImpactProjection} from '../overview.js';
import {renderOverview, renderOverviewNarrow} from '../render-overview.js';
import {renderConditions} from '../render-conditions.js';
import {renderDependencies} from '../render-dependencies.js';
import {renderQuestionLens} from '../render-question-lens.js';
import {learningAgendaProjection} from '../learning-agenda.js';
import {renderLearningAgenda} from '../render-learning-agenda.js';

const measure = text => String(text).length * 7;
const colors = {bg:'#FBFBFA', card:'#F4F4F1', ink:'#111111', muted:'#6B6B68', border:'#D9D9D5',
  accent:'#1F4FD8', accentInk:'#1A44C2', err:'#B3403A'};
const block = (name, extra = '', due = '2026-12-15') =>
  `decision ${name}:\n  question: Does ${name} hold?\n  signal: s\n  owner: o\n  answer-by: ${due}${extra}\n`;

/* ---- P7: what a plan header says ---- */

const plansDoc = 'today: 2026-12-20\n' + block('bm-registration', '\n  assume: yes 2026-12-16') +
  block('trial') + block('settled', '\n  answer: yes 2026-12-01') +
  'NOW\n  Core: Needs registration [if bm-registration]\n  Core: Needs trial [if trial]\n  Core: Needs settled [if settled]';

test('P7: a plan header calls a supposition "If", an assumption in force "Assumed", and a recorded answer "Answer"', () => {
  const plans = enumeratePlans(parse(plansDoc), '2026-12-20');
  const headers = new Set(plans.worlds.plans.flatMap(plan => plan.assignments.flatMap(a => a.contextLabels)));
  assert.ok(headers.has('Bm registration — Assumed yes'));
  assert.ok(headers.has('Bm registration — If no'), 'the opposite of an assumption is only a supposition');
  assert.ok(headers.has('Trial — If yes') && headers.has('Trial — If no'));
  assert.ok(headers.has('Settled — Answer: yes'), 'a recorded answer is still an answer');
  assert.equal([...headers].filter(label => /Answer: (yes|no)$/.test(label) && !label.startsWith('Settled')).length, 0,
    'no supposition is dressed as an answer');
});

test('P7: inside one plan the item labels follow that plan\'s own header', () => {
  const full = enumeratePlans(parse(plansDoc), '2026-12-20');
  const registration = full.items.find(item => item.title === 'Needs registration');
  for(const plan of full.worlds.plans){
    const header = plan.assignments[0].contextLabels.find(label => label.startsWith('Bm registration'));
    const cell = planCellDisplay(full, plan, registration.identity).label;
    if(header.endsWith('Assumed yes')) assert.equal(cell, 'Following an assumed yes');
    else assert.ok(!/assumed/i.test(cell), `${header} must not sit over "${cell}"`);
  }
});

/* ---- P9: one display name ---- */

const docNamed = 'today: 2026-12-20\n' + block('bm-registration', '', '2026-12-15') +
  'NOW\n  Core: Done thing [done]\n  Core: A [if bm-registration]\n  Core: B [if bm-registration]\n  Core: C';

test('P9: the verdict, the plan header, the tree and the outline name a decision the same way', () => {
  const projection = project(parse(docNamed), '2026-12-20');
  const line = verdict(projection).line;
  assert.match(line, /^The bm registration answer is 5 days overdue/);
  assert.doesNotMatch(line, /bm-registration/);
  const tree = treeProjection(projection);
  const svg = renderTree(tree, treeLayout(tree, {width:1160, measure}),
    {colors, measure, dark:false, today:'2026-12-20', projection});
  assert.match(svg, />Bm registration</);
  assert.doesNotMatch(svg, /Bm-registration|bm-registration —/);
  const outline = renderOutline(tree, {colors, measure, dark:false, today:'2026-12-20', projection, width:360});
  assert.match(outline, /Bm registration/);
  assert.doesNotMatch(outline, />Bm-registration|>bm-registration/);
  const plans = renderPlans(projection, {colors, measure, dark:false, today:'2026-12-20', projection, width:1160});
  assert.match(plans, /Bm registration — If yes/);
  assert.doesNotMatch(plans, /Bm-registration|bm-registration —/);
});

test('P9: the inspector, overview sentences and conditions chart use the same display name', () => {
  const projection = project(parse(docNamed), '2026-12-20');
  const overview = overviewProjection(projection);
  const waiting = overview.items.find(item => item.title === 'A');
  assert.equal(waiting.displayState.sentence, 'Waiting — Bm registration = yes');
  for(const svg of [renderConditions(overview, {colors, measure, width:1160}),
    renderDependencies(overview, {colors, measure, width:1160, selectedKey:'bm-registration'})]){
    assert.match(svg, /Bm registration/);
    assert.doesNotMatch(svg, /Bm-registration/);
  }
});

test('P9: the reach verdict says it counts the open items, which exclude done ones', () => {
  const projection = project(parse(docNamed), '2026-12-20');
  assert.equal(projection.items.length, 4);
  const overdueFree = project(parse(docNamed.replace('2026-12-15', '2027-01-15')), '2026-12-20');
  assert.deepEqual(verdict(overdueFree), {
    line:'Two of the three open items depend on the bm registration answer, due 15 January.',
    fig:'Two of the three',
  });
});

/* ---- P11: one fallback title ---- */

test('P11: an untitled plan carries one title in every view, with the view as a separate label', () => {
  const doc = block('a') + 'NOW\n  Core: X [if a]';
  const projection = project(parse(doc), '2026-12-01');
  const overview = overviewProjection(projection);
  const impact = decisionImpactProjection(parse(doc), projection, 'a');
  const tree = treeProjection(projection);
  const ctx = {colors, measure, dark:false, today:'2026-12-01', projection};
  const svgs = {
    tree:renderTree(tree, treeLayout(tree, {width:1160, measure}), ctx),
    outline:renderOutline(tree, {...ctx, width:360}),
    plans:renderPlans(projection, {...ctx, width:1160}),
    plansNarrow:renderPlansNarrow(projection, {...ctx, width:390}),
    overview:renderOverview(overview, {colors, measure, width:1160}),
    overviewNarrow:renderOverviewNarrow(overview, {colors, measure, width:390}),
    conditions:renderConditions(overview, {colors, measure, width:1160}),
    dependencies:renderDependencies(overview, {colors, measure, width:1160, selectedKey:'a'}),
    lens:renderQuestionLens(overview, {colors, measure, width:1160, selectedKey:'a', impact}),
    agenda:renderLearningAgenda(learningAgendaProjection(parse(doc), projection), {colors, measure, width:1160}),
  };
  for(const [name, svg] of Object.entries(svgs)){
    assert.match(svg, /Untitled paths/, `${name} names the plan "Untitled paths"`);
    assert.doesNotMatch(svg, /Roadmap overview|Roadmap questions|Roadmap dependencies|Roadmap — |Paths — /,
      `${name} must not invent another title`);
  }
});
