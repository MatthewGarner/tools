/* Agenda section notes ("Still unanswered. Test the assumed direction." and the rest) are one line of 10px text;
   at phone width two of them ran past the drawing's right edge. Every text box must sit inside the drawing. */
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {learningAgendaProjection} from '../learning-agenda.js';
import {parse} from '../parse.js';
import {project} from '../project.js';
import {renderLearningAgenda, renderLearningAgendaNarrow} from '../render-learning-agenda.js';
import {svgTexts, boxesNear} from '../../dev/svg-geometry.mjs';

const colors = {bg: '#FBFBFA', card: '#F4F4F1', ink: '#111111', muted: '#6B6B68', border: '#D9D9D5', accent: '#1F4FD8', accentInk: '#1A44C2', err: '#B3403A', urgent: '#B3403A'};
const measure = (text, font) => String(text).length * +String(font).match(/([\d.]+)px/)[1] * 0.55;   // a plain-sans stand-in
const decision = (name, extra = '') => `decision ${name}:\n  question: Does ${name} hold?\n  signal: measurable ${name}\n  reading: current ${name}\n  owner: ${name} owner\n  answer-by: 2026-08-10${extra}\n`;
const source = 'title: Parallel Lantern\ndate: 2026-08-11\nverdict: Keep both routes reversible\n' +
  decision('pricing') + decision('groups', '\n  assume: no 2026-08-11') + decision('settled', '\n  answer: yes 2026-08-10 -- experiment HBT-42') +
  decision('host', '\n  answer: yes 2026-08-10') + decision('pending') + decision('later-question', '\n  when: pending') + decision('retired-question', '\n  when: not host') +
  'decision repair:\n  question: Repair this?\n  answer-by: 2026-08-10\n' +
  'NOW\n  Core: Shared foundation [doing]\n  Growth: Price route [if pricing]\nNEXT\n  Core: Joint route [if pricing and groups]\n  Growth: Either experiment [if pricing or groups]\nLATER\n  Core: Fixed-fee route [unless pricing]\n  Growth: Historical launch [if settled] [done]';
const model = parse(source);
const view = learningAgendaProjection(model, project(model, '2026-08-11'));

for(const width of [390, 360, 320]) for(const selectedKey of [undefined, 'groups', 'settled', 'pricing', 'pending']){
  test(`agenda at ${width}px (selected ${selectedKey ?? 'none'}): no text runs past the drawing's edges`, () => {
    const svg = renderLearningAgendaNarrow(view, {colors, measure, width, selectedKey});
    const W = +svg.match(/<svg[^>]* width="([\d.]+)"/)[1];
    const out = svgTexts(svg, (t, size, wt) => measure(t, size + 'px'))
      .filter(t => t.x0 < -0.5 || t.x1 > W + 0.5).map(t => `"${t.text.slice(0, 40)}" ${t.x0.toFixed(0)}..${t.x1.toFixed(0)} of ${W}`);
    assert.deepEqual(out, []);
  });
}

test('agenda at desktop width: no text runs past the drawing either', () => {
  for(const selectedKey of [undefined, 'groups', 'settled']){
    const svg = renderLearningAgenda(view, {colors, measure, width: 1160, selectedKey});
    const W = +svg.match(/<svg[^>]* width="([\d.]+)"/)[1];
    assert.deepEqual(svgTexts(svg, (t, size) => measure(t, size + 'px')).filter(t => t.x1 > W + 0.5).map(t => t.text), []);
  }
});

/* a field label (DECISION, CURRENT STATE, NEXT ACTION, ENOUGH TO DECIDE...) must not be overprinted by its value:
   no two text boxes of the agenda may intersect, in any card, at any width */
for(const [name, width, draw] of [['390', 390, renderLearningAgendaNarrow], ['360', 360, renderLearningAgendaNarrow], ['320', 320, renderLearningAgendaNarrow], ['wide 1160', 1160, renderLearningAgenda]])
  for(const selectedKey of [undefined, 'groups', 'settled', 'pricing'])
    test(`agenda at ${name}px (selected ${selectedKey ?? 'none'}): no text overprints another`, () => {
      const svg = draw(view, {colors, measure, width, selectedKey});
      const texts = svgTexts(svg, (t, size) => measure(t, size + 'px'));
      const hits = [];
      texts.forEach((a, i) => texts.slice(i + 1).forEach(b => { if(boxesNear(a, b, -0.5)) hits.push(`"${a.text.slice(0, 20)}" y${a.y0.toFixed(0)}..${a.y1.toFixed(0)} / "${b.text.slice(0, 20)}" y${b.y0.toFixed(0)}..${b.y1.toFixed(0)}`); }));
      assert.deepEqual(hits, []);
    });
