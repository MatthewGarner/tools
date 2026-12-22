/* A setting another tool takes, written above the content of a tool that reads any line as content. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {check, render} from '../../volvelle/api.js';
import {parse as tree} from '../../tree/parse.js';
import {parse as why} from '../../why/parse.js';
import {parse as wardley} from '../../wardley/parse.js';
import {parse as map} from '../../map/parse.js';

const TOOLS = {
  tree: ['currency: $\nD\n  Repair: -5k\n  Replace: -10k', tree, m => [m.root.label, m.currency]],
  why: ['palette: ember\noutcome: Keep\n  Need\n    Fix [testing]', why, m => [m.outcomes.map(o => o.label), m.palette]],
  wardley: ['palette: ember\nanchor: Reader\nShop @ product\nReader -> Shop', wardley, m => [[...m.components.keys()], m.palette]],
  map: ['palette: ember\npreset: assumptions\nA @ 20,80', map, m => [m.items.map(i => i.label), m.palette]],
};
const SETTINGS = ['font: DM Sans', 'style: board', 'theme: dark', 'date: 2027-01-05', 'today: 2027-01-05 // pinned'];

for(const [tool, [body, parse, read]] of Object.entries(TOOLS)) test(tool + ' ignores a setting it does not take, says so, and draws the same figure', () => {
  const clean = parse('title: T\n' + body), svg = source => render({tool, source}, {today: '2026-12-22'}).svg;
  assert.deepEqual(clean.warnings, []);
  for(const setting of SETTINGS){
    const source = 'title: T\n' + setting + '\n' + body, m = parse(source);
    assert.deepEqual(read(m), read(clean), setting);
    assert.deepEqual(m.warnings, ['line 2: this tool has no "' + setting.split(':')[0] + ':" setting. The tool ignores the line.']);
    assert.equal(check({tool, source}).warnings.length, 1);
    assert.equal(svg(source), svg('title: T\n// a comment\n' + body), setting + ' leaves no mark on the figure');
  }
});

test('content that starts like a setting stays content', () => {
  const root = tree('Today: launch or wait?\n  Launch: 10\n  Wait: 5').root;
  assert.deepEqual([root.label, root.children.length], ['Today: launch or wait?', 2]);
  assert.equal(tree('Font: DM Sans\n  // costs\n  Buy: 10\n  Keep: 5').root.label, 'Font: DM Sans');
  assert.deepEqual(tree('Style: 10\nSubstance: 20').root.children.map(c => c.label), ['Style', 'Substance']);
  assert.deepEqual(tree('Submit bid: 10\nNo bid: 0').root.children.map(c => c.label), ['Submit bid', 'No bid']);
  assert.equal(map('preset: assumptions\nTheme: people share it').items.length, 1);
  assert.equal(map('preset: assumptions\nA @ 1,2\ntheme: dark').items.length, 2, 'only above the content');
  assert.equal(wardley('anchor: Reader\nStyle: guide @ product').components.size, 1);
  assert.equal(why('Date: when people book\n  Need').outcomes[0].label, 'Date: when people book');
});
