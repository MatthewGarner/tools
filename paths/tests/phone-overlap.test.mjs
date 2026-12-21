/* On a phone, header and row text must not be drawn over other text. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {project} from '../project.js';
import {learningAgendaProjection} from '../learning-agenda.js';
import {renderLearningAgendaNarrow} from '../render-learning-agenda.js';
import {renderPlansNarrow, renderPlans} from '../render-plans.js';

const measure = text => String(text).length * 7;
const colors = {bg:'#FBFBFA', card:'#F4F4F1', ink:'#111111', muted:'#6B6B68', border:'#D9D9D5',
  accent:'#1F4FD8', accentInk:'#1A44C2', err:'#B3403A'};
const decision = 'decision a:\n  question: Does a hold?\n  signal: s\n  owner: o\n  answer-by: 2027-01-31\n  learn: l\n  enough: e\n';

const texts = svg => [...svg.matchAll(/<text ([^>]*)>([^<]*)<\/text>/g)].map(m => ({
  x:Number(/\bx="([^"]+)"/.exec(m[1])[1]), y:Number(/\by="([^"]+)"/.exec(m[1])[1]),
  size:Number(/font-size="([^"]+)"/.exec(m[1])?.[1] || 12), anchor:/text-anchor="(\w+)"/.exec(m[1])?.[1] || 'start', text:m[2]}));

test('P6: the phone agenda header says the date once when it is also the evaluation day', () => {
  const doc = `title: Fleet optimiser H1 2027 plan\ndate: 2026-12-05\ntoday: 2026-12-05\n${decision}NOW\n  Core: X [if a]`;
  const model = parse(doc);
  const svg = renderLearningAgendaNarrow(learningAgendaProjection(model, project(model, '2026-12-05')), {colors, measure, width:390});
  const header = /<g data-kind="agenda-header">([\s\S]*?)<\/g>/.exec(svg)[1];
  assert.equal(texts(header).filter(t => t.text.includes('2026-12-05')).length, 1);
});

test('P6: when the evaluation day differs, the title starts below both date lines', () => {
  const doc = `title: Fleet optimiser H1 2027 plan\ndate: 2026-12-01\ntoday: 2026-12-05\n${decision}NOW\n  Core: X [if a]`;
  const model = parse(doc);
  const svg = renderLearningAgendaNarrow(learningAgendaProjection(model, project(model, '2026-12-05')), {colors, measure, width:390});
  const header = texts(/<g data-kind="agenda-header">([\s\S]*?)<\/g>/.exec(svg)[1]);
  const evaluated = header.find(t => t.text.startsWith('EVALUATED'));
  const title = header.find(t => t.text.startsWith('Fleet'));
  assert.ok(evaluated && title);
  assert.ok(title.y - title.size * 0.75 > evaluated.y + 2,
    `title top ${title.y - title.size * 0.75} must clear the evaluated line baseline ${evaluated.y}`);
});

test('P16: a long period heading is clipped so it never runs under the status tag, phone and wide', () => {
  const period = 'Battery optimiser roadmap first half of the year (draft, Matt)';
  const doc = `${decision}${period}\n  Platform: migrate SCADA integration to the new vendor interface [done]\n  Core: Y [if a]`;
  const projection = project(parse(doc), '2026-12-05');
  for(const [svg, width] of [[renderPlansNarrow(projection, {colors, measure, dark:false, today:'2026-12-05', projection, width:390}), 390],
    [renderPlans(projection, {colors, measure, dark:false, today:'2026-12-05', projection, width:1160}), 1160]]){
    const all = texts(svg);
    const done = all.find(t => t.text === 'DONE');
    assert.ok(done, 'the status tag is drawn');
    const sameLine = all.filter(t => t !== done && Math.abs(t.y - done.y) < 2 && t.anchor === 'start' && t.size === 12);
    assert.ok(sameLine.length, 'the period label shares the line');
    for(const label of sameLine){
      assert.ok(label.x + measure(label.text) < done.x - measure('DONE') - 4,
        `"${label.text}" ends before the DONE tag (width ${width})`);
    }
  }
});
