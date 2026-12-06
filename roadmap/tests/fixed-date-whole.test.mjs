/* A fixed date is never split inside the date: when "Fixed 28 Jun 2027" must break, it breaks after "Fixed". */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {layoutChapter} from '../chapter-layout.js';

const measure = (t, font) => t.length * 0.56 * +font.match(/([\d.]+)px/)[1];
for(const style of ['grid', 'board', 'focus', 'register']){
  test(style + ': a narrow card keeps the fixed date whole', () => {
    const m = parse('style: ' + style + '\nhorizons: quarterly from Q1 2027 x4, Later, Not planned\nQ1 2027\nPlatform: Accessibility audit fixes [fixed: 2027-06-28]\n');
    for(const width of [900, 1100, 1440]){
      const lay = layoutChapter(m, {measure, width});
      const fixed = lay.rows.flatMap(r => r.blocks).filter(b => b.kind === 'fixed');
      assert.ok(fixed.length, style + ' ' + width);
      for(const b of fixed) assert.ok(b.lines.length === 1 || (b.lines[0] === 'Fixed' && (b.lines.length === 2 ? b.lines[1] === '28 Jun 2027' : width < 1000)), style + ' ' + width + ': ' + JSON.stringify(b.lines));
    }
  });
}

test('lane names across the top of a stacked grid use the face of the side rail (the display serif)', () => {
  const src = n => 'horizons: quarterly from Q1 2027 x' + n + ', Later\nQ1 2027\nPlatform: A\nSocial: B\n';
  const face = n => {
    const lay = layoutChapter(parse(src(n)), {measure, width: 1184, edit: true});
    return lay.sections.find(s => s.lane === 'Platform' && s.label)?.label.family;
  };
  assert.equal(face(2), face(6), 'rail layout and stacked layout name lanes in one face');
});

test('the Board tint marks the plan\'s last horizon only, not whichever column ends a window', () => {
  const src = 'style: board\nhorizons: quarterly from Q1 2027 x4, Later\nQ1 2027\nA\nLater\nB\n';
  const m = parse(src);
  const tints = lay => lay.panels.filter(p => p.role === 'tint').length;
  assert.equal(tints(layoutChapter(m, {measure, width: 1440, boardWindow: {indices: [0, 1, 2, 3]}})), 0);
  assert.equal(tints(layoutChapter(m, {measure, width: 1440, boardWindow: {indices: [1, 2, 3, 4]}})), 1);
});
