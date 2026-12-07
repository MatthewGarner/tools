/* The `## rank` section of DSL.md. Rank has no DSL parser, so dev/dsl-doc.test.mjs (which discovers parse.js files and
   needs a linked nav entry for each) cannot bind it without bending its rules. This file binds it instead: the worked
   table imports through parseUnitsPaste with nothing skipped, flagged or unmatched, plans without error, and every
   header word the prose lists is the parser's own, in both directions. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseUnitsPaste, planUnits, ROLE_WORDS, WEEK_UNITS_REFUSED, readValue, readWeeks} from '../rank/units.js';

const md = readFileSync(new URL('../DSL.md', import.meta.url), 'utf8');
const section = md.slice(md.indexOf('\n## rank\n')).split('\n---')[0];
const table = (/```table tool=rank\s*\n([\s\S]*?)```/.exec(section) || [])[1];

test('the rank section has a worked table', () => assert.ok(table, 'a ```table tool=rank block'));

test('the worked table imports every row with nothing skipped, flagged, unmatched or ignored', () => {
  const r = parseUnitsPaste(table);
  assert.equal(r.items.length, 7);
  assert.deepEqual([r.bad, r.fix, r.unmatched, r.ignored, r.missing], [[], [], [], [], []]);
  assert.equal(r.unitError, null);
  assert.ok(r.items.some(i => readValue(i.v)?.hi === 0 && r.items.some(o => o.needs === i.name)), 'a zero-value enabler another row needs');
  assert.ok(r.items.some(i => /-/.test(i.w)), 'a range in days, converted');
  assert.ok(r.notes.some(n => /Days are converted to weeks at 5 days a week/.test(n)) && r.notes.some(n => /£k/.test(n)));
  for(const i of r.items){ assert.ok(readValue(i.v), i.name + ' value'); assert.ok(readWeeks(i.w), i.name + ' weeks'); }
});

test('the worked table plans without error', () => {
  const r = parseUnitsPaste(table);
  const plan = planUnits({items: r.items.map(i => ({...i})), cap: 12});
  assert.deepEqual(plan.warnings, [], 'no warnings');
  assert.equal(plan.readable, 7, 'every row readable');
  assert.equal(plan.items.length, 7);
});

const listed = role => {
  const line = section.split('\n').find(l => l.startsWith('- **' + role + ':**'));
  assert.ok(line, 'a bullet for ' + role);
  return [...line.matchAll(/`([^`]+)`/g)].map(m => m[1]);
};
for(const [role, key] of [['Name', 'name'], ['Value', 'v'], ['Weeks', 'w'], ['Needs', 'needs']]){
  test(`the header words listed for ${role} are the parser's own`, () => assert.deepEqual(listed(role).sort(), [...ROLE_WORDS[key]].sort()));
}
test('the units the prose says are refused are the parser\'s own', () => {
  const para = section.split('\n\n').find(p => /is\s+refused/.test(p));
  const named = [...para.matchAll(/`([^`]+)`/g)].map(m => m[1]).filter(w => /^[a-z]+$/.test(w));
  const plural = WEEK_UNITS_REFUSED.filter(w => w.endsWith('s'));
  assert.deepEqual(plural.filter(w => named.includes(w)).sort(), plural.sort());
});
