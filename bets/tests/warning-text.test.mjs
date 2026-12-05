import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import * as format from '../format.js';

const warningText = w => (format.warningText ? format.warningText(w) : String(w));

test('a parser warning prints as "line N: message" with the editor line number', () => {
  const m = parse('Plan\n  A: stake 10, odds 30-50%, payoff 40\n    not a kill\n');
  assert.equal(m.warnings.length, 1);
  assert.equal(warningText(m.warnings[0]), 'line 3: ' + m.warnings[0].msg);
  assert.doesNotMatch(warningText(m.warnings[0]), /object/);
});

test('strings pass through; an entry with no usable line prints the message alone', () => {
  assert.equal(warningText('the simulation could not solve these numbers'), 'the simulation could not solve these numbers');
  assert.equal(warningText({line: null, msg: 'Duplicate bet name.'}), 'Duplicate bet name.');
  assert.equal(warningText({msg: 'Duplicate bet name.'}), 'Duplicate bet name.');
  assert.equal(warningText({line: 0, msg: 'x'}), 'x');
});
