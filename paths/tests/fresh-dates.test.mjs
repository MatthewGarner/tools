/* A new plan and the built-in example are never already stale: their dates are made from the day. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from '../parse.js';
import {project} from '../project.js';
import {verdict} from '../verdict.js';
import {starterFor, STARTER} from '../starter.js';
import {addDays, shiftDates} from '../dates.js';

test('P10: a blank plan gets a due date four weeks from the day it is made, and reads sensibly in a verdict', () => {
  for(const today of ['2026-12-05', '2028-02-10', '2031-07-31']){
    const src = starterFor(today);
    const model = parse(src);
    assert.deepEqual(model.warnings, []);
    assert.equal(model.decisions[0].answerBy, addDays(today, 28));
    const line = verdict(project(model, today)).line;
    assert.doesNotMatch(line, /overdue/);
    assert.match(line, /main question answer, due /);
  }
  assert.equal(addDays('2026-12-05', 28), '2027-01-02');
  assert.equal(STARTER, starterFor('2027-01-04'));
});

const LANTERN = readFileSync(new URL('../app.js', import.meta.url), 'utf8').match(/const LANTERN = `([\s\S]*?)`;/)[1];

test('P10: the Lantern example shows the state it was written to show on any day', () => {
  const lines = ['2026-08-10', '2026-12-05', '2028-02-29', '2031-01-01'].map(today => {
    const model = parse(shiftDates(LANTERN, '2026-08-10', today));
    assert.deepEqual(model.warnings, []);
    return verdict(project(model, today)).line;
  });
  assert.equal(new Set(lines).size, 1, lines.join('\n'));
  assert.equal(lines[0], 'The pricing answer is 9 days overdue; 1 item is following an assumed no.');
  assert.equal(shiftDates(LANTERN, '2026-08-10', '2026-08-10'), LANTERN, 'on its authoring day it is byte-identical');
});

