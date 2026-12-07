import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';

const SPEC = [
  'title: Q3 retention',
  'outcome: Improve 90-day retention',
  '  Readers lose their place between sessions',
  '    Users don\'t open the app at work',
  '      Reading reminders [testing]',
  '        ? users want to be interrupted [testing]',
  '        ? reading time is detectable [holds]',
  '    Resume where you left off [delivering]',
  '  Choosing the next book is work',
].join('\n');

test('spec tree parses with inferred kinds', () => {
  const m = parse(SPEC);
  assert.equal(m.title, 'Q3 retention');
  assert.equal(m.outcomes.length, 1);
  const out = m.outcomes[0];
  assert.equal(out.kind, 'outcome');
  assert.equal(out.label, 'Improve 90-day retention');
  const opp = out.children[0];
  assert.equal(opp.kind, 'opportunity');
  const sub = opp.children[0];
  assert.equal(sub.kind, 'opportunity');
  const smart = sub.children[0];
  assert.equal(smart.kind, 'solution');
  assert.equal(smart.status, 'testing');
  assert.equal(smart.children.length, 2);
  assert.equal(smart.children[0].kind, 'assumption');
  assert.equal(smart.children[0].status, 'testing');
  assert.equal(smart.children[1].status, 'holds');
  const freeze = opp.children[1];
  assert.equal(freeze.kind, 'solution');
  assert.equal(freeze.status, 'delivering');
  assert.equal(out.children[1].kind, 'opportunity');
  assert.equal(m.warnings.length, 0);
  assert.equal(smart.srcLine, 4);
});

test('solution-hood requires a status tag; untagged stays opportunity', () => {
  const m = parse('outcome: O\n  Need\n    Nice idea without tag');
  assert.equal(m.outcomes[0].children[0].children[0].kind, 'opportunity');
});

test('assumption without tag defaults to untested', () => {
  const m = parse('outcome: O\n  Need\n    Sol [candidate]\n      ? something we believe');
  assert.equal(m.outcomes[0].children[0].children[0].children[0].status, 'untested');
});

test('? outside a solution kept but warned', () => {
  const m = parse('outcome: O\n  Need\n    ? floating doubt');
  assert.ok(m.warnings.some(w => w.includes('assumption')));
  assert.equal(m.outcomes[0].children[0].children[0].kind, 'assumption');
});

test('solution nested under solution warned', () => {
  const m = parse('outcome: O\n  Need\n    Sol [testing]\n      Sub-sol [candidate]');
  assert.ok(m.warnings.some(w => w.includes('under')));
});

/* Natural status words are aliases of the five canonical solution statuses and are
   stored as the canonical word; the source keeps what the author typed. */
const ALIASES = {
  delivering: ['building', 'in progress', 'in-progress', 'wip', 'doing', 'started'],
  candidate: ['idea', 'proposed', 'backlog', 'todo', 'to do', 'planned'],
  shipped: ['live', 'done', 'released', 'launched', 'complete', 'completed'],
  testing: ['experiment', 'trial', 'pilot', 'test'],
  parked: ['paused', 'on hold', 'on-hold', 'shelved', 'dropped'],
};
for(const [canonical, words] of Object.entries(ALIASES)){
  for(const word of words){
    test('status alias [' + word + '] is a ' + canonical + ' solution, silently', () => {
      for(const typed of [word, word.toUpperCase(), word[0].toUpperCase() + word.slice(1)]){
        const m = parse('outcome: O\n  Need\n    Sol [' + typed + ']');
        const sol = m.outcomes[0].children[0].children[0];
        assert.equal(sol.kind, 'solution', typed);
        assert.equal(sol.status, canonical, typed);
        assert.deepEqual(m.warnings, [], typed);
      }
    });
  }
}

test('no alias is already a canonical status of either vocabulary', () => {
  const taken = new Set(['candidate', 'testing', 'delivering', 'shipped', 'parked', 'untested', 'holds', 'broken']);
  for(const words of Object.values(ALIASES)) for(const w of words) assert.ok(!taken.has(w), w);
});

test('an alias on an assumption line is still an unknown assumption status', () => {
  const m = parse('outcome: O\n  Need\n    Sol [candidate]\n      ? belief [done]');
  const a = m.outcomes[0].children[0].children[0].children[0];
  assert.equal(a.status, 'untested');
  assert.ok(m.warnings.some(w => w.includes('unknown assumption status [done]')));
});

test('unknown trailing status stays a solution, read as candidate, with a warning; assumptions stay attached', () => {
  const m = parse('outcome: O\n  Need\n    Sol [foo]\n      ? belief');
  const sol = m.outcomes[0].children[0].children[0];
  assert.equal(sol.kind, 'solution');
  assert.equal(sol.status, 'candidate');
  assert.equal(sol.children[0].kind, 'assumption');
  assert.deepEqual(m.warnings, ['line 3: unknown status [foo]. The tool reads it as candidate. Use candidate, testing, delivering, shipped or parked.']);
});

/* Which bracket is the status: the first known one anywhere, else one that ends the line; any other is label text. */
const line3 = text => { const m = parse('outcome: O\n  Need\n    ' + text); return {m, n: m.outcomes[0].children[0].children[0]}; };

test('a bracket that is not a status is label text: no rewrite, no warning', () => {
  const {m, n} = line3('Fix the [iOS] crash on the store page');
  assert.equal(n.kind, 'opportunity');
  assert.equal(n.label, 'Fix the [iOS] crash on the store page');
  assert.deepEqual(m.warnings, []);
  const a = parse('outcome: O\n  Need\n    Sol [candidate]\n      ? Works on [iOS] too').outcomes[0].children[0].children[0].children[0];
  assert.deepEqual([a.kind, a.status, a.label], ['assumption', 'untested', 'Works on [iOS] too']);
});

test('a known status wins over other brackets; a closing bracket that is not known is the unknown tag', () => {
  let {m, n} = line3('Fix the [iOS] crash [shipped]');
  assert.deepEqual([n.kind, n.status, n.label, m.warnings.length], ['solution', 'shipped', 'Fix the [iOS] crash', 0]);
  ({m, n} = line3('Sync [building] stuff'));
  assert.deepEqual([n.kind, n.status], ['solution', 'delivering']);
  ({m, n} = line3('Fix [iOS] [foo]'));
  assert.deepEqual([n.kind, n.status, n.label], ['solution', 'candidate', 'Fix [iOS]']);
  assert.deepEqual(m.warnings, ['line 3: unknown status [foo]. The tool reads it as candidate. Use candidate, testing, delivering, shipped or parked.']);
  ({m, n} = line3('A [done] b [foo]'));
  assert.deepEqual([n.status, n.label, m.warnings.length], ['shipped', 'A  b [foo]', 0]);
});

test('assumption brackets follow the assumption words only', () => {
  const a = text => parse('outcome: O\n  Need\n    Sol [candidate]\n      ' + text).outcomes[0].children[0].children[0].children[0];
  assert.deepEqual([a('? Works on [iOS] [holds]').status, a('? Works on [iOS] [holds]').label], ['holds', 'Works on [iOS]']);
  assert.equal(a('? a [done] b').label, 'a [done] b');
  assert.equal(a('? a [broken] b').status, 'broken');
});

test('an outcome keeps unknown brackets in its label', () => {
  const m = parse('outcome: Grow [foo]');
  assert.deepEqual([m.outcomes[0].label, m.warnings.length], ['Grow [foo]', 0]);
});

test('the production repro document: both solutions are solutions, nothing else is warned', () => {
  const m = parse([
    'outcome: Readers finish more books',
    '  Opportunity: People forget where they stopped reading across their devices',
    '    Sync reading position across phone tablet and web automatically [building]',
    '      ? Readers actually switch devices in the middle of a single book',
    '    Send a gentle reminder when a book has been idle for a week [idea]',
    '  Opportunity: Starting the next book takes too long',
    '    Recommend a next book on the last page [shipped]'].join('\n'));
  assert.deepEqual(m.warnings, []);
  const [a, b] = m.outcomes[0].children[0].children;
  assert.deepEqual([a.kind, a.status, b.kind, b.status], ['solution', 'delivering', 'solution', 'candidate']);
  assert.equal(a.children[0].kind, 'assumption');
});

/* A leading "Opportunity:" / "Solution:" / "Assumption:" is not grammar. It is dropped from the
   displayed label only where it agrees with the kind the line already has. */
test('a leading kind label that agrees with the line is not part of the label', () => {
  const m = parse('outcome: O\n  Opportunity: Readers forget\n    solution:  Remind them [testing]\n      ? ASSUMPTION: they open it [holds]');
  const opp = m.outcomes[0].children[0];
  assert.equal(opp.label, 'Readers forget');
  assert.equal(opp.children[0].label, 'Remind them');
  assert.equal(opp.children[0].children[0].label, 'they open it');
  assert.deepEqual(m.warnings, []);
  assert.equal(opp.srcLine, 1);
});

test('a leading kind label that disagrees with the line stays visible, so the mismatch is seen', () => {
  const m = parse('outcome: O\n  Need\n    Solution: Remind them\n    Opportunity: Fix it [testing]');
  const [a, b] = m.outcomes[0].children[0].children;
  assert.equal(a.kind, 'opportunity'); assert.equal(a.label, 'Solution: Remind them');
  assert.equal(b.kind, 'solution'); assert.equal(b.label, 'Opportunity: Fix it');
});

test('a kind label with nothing after it is left alone', () => {
  const m = parse('outcome: O\n  Opportunity:');
  assert.equal(m.outcomes[0].children[0].label, 'Opportunity:');
});

test('untagged top-level treated as outcome and warned', () => {
  const m = parse('Just a line\n  Need');
  assert.equal(m.outcomes[0].kind, 'outcome');
  assert.equal(m.outcomes[0].label, 'Just a line');
  assert.ok(m.warnings.some(w => w.includes('outcome')));
});

test('multiple outcomes; config keys; comments', () => {
  const m = parse('palette: plum\naccent: #123ABC\n// c\noutcome: A\n  N1\noutcome: B\n  N2');
  assert.equal(m.outcomes.length, 2);
  assert.equal(m.palette, 'plum');
  assert.equal(m.accent, '#123ABC');
});

test('a line written twice under one parent warns on the second line, and both are kept', () => {
  const m = parse('outcome: O\n  Need\n    Sol [candidate]\n    sol [candidate]\n  Other\n    Sol [candidate]');
  assert.equal(m.outcomes[0].children[0].children.length, 2);
  assert.deepEqual(m.warnings, ['line 4: duplicate "sol" under "Need". It is already on line 3. The tool counts both. Rename one if they are different items.']);
});

test('a repeated outcome label warns too', () => {
  const m = parse('outcome: Grow\noutcome: grow');
  assert.equal(m.outcomes.length, 2);
  assert.equal(m.warnings.length, 1);
  assert.match(m.warnings[0], /^line 2: duplicate outcome "grow"\. It is already on line 1/);
});
