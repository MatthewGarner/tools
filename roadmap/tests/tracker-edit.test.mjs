/* Every path that rewrites an item's line keeps [key: …] and [owner: …] intact, and the two setters write them. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {setOwner, setKey, setNeeds, setFixed} from '../edit-links.js';
import {applies, addStatus, clearStatus, moveHorizon, setSpan, setSpanStart, setLane, setNote, addNote, setCondition, clearCondition, resolveBet} from '../edit-targets.js';
import {moveItem} from '../edit.js';
import {roadmapToPathsStarter, roadmapConditionalityHealth} from '../handoff-paths.js';

const TAGS = '[key: LAN-101] [owner: Priya Shah]';
const doc = line => 'horizons: quarterly from Q1 2027 x4\nQ1 2027\nPlatform: Sync ' + line + '\nQ2 2027\nOther';
const keeps = (text, line = 2) => {
  const m = parse(text), it = m.items.find(i => i.srcLine === line) || m.items[0];
  assert.equal(it.key, 'LAN-101', text);
  assert.equal(it.owner, 'Priya Shah', text);
  return it;
};
const L = 2;

test('rename keeps key and owner', () => {
  const line = 'Platform: Sync ' + TAGS + ' [doing] x2 -- note';
  const out = applies.title(line, 'Sync', 'Sync engine rewrite');
  assert.equal(out, 'Platform: Sync engine rewrite ' + TAGS + ' [doing] x2 -- note');
  const it = keeps('horizons: quarterly from Q1 2027 x4\nQ1 2027\n' + out);
  assert.equal(it.title, 'Sync engine rewrite');
  assert.equal(it.status, 'doing');
  assert.equal(it.span, 2);
});

test('the status menu keeps key and owner: set, cycle, clear', () => {
  const t = doc(TAGS);
  const added = addStatus(t, L, 'risk');
  assert.equal(keeps(added).status, 'risk');
  assert.equal(keeps(doc(TAGS + ' [doing]')).status, 'doing');
  const cycled = doc(TAGS + ' [doing]').split('\n').map((l, i) => i === L ? applies.status(l, 'doing', 'blocked') : l).join('\n');
  assert.equal(keeps(cycled).status, 'blocked');
  assert.equal(keeps(clearStatus(doc(TAGS + ' [doing]'), L)).status, null);
});

test('the Needs checklist keeps key and owner', () => {
  const t = doc(TAGS + ' [doing]');
  const added = setNeeds(t, L, ['Other']);
  assert.equal(keeps(added).needRefs[0], 'Other');
  assert.equal(keeps(setNeeds(added, L, [])).needRefs.length, 0);
  const byKey = setNeeds(t, L, ['LAN-9']);
  assert.match(byKey, /\[key: LAN-101\] \[owner: Priya Shah\] \[doing\] \[needs: LAN-9\]/);
});

test('the fixed date editor keeps key and owner', () => {
  const t = setFixed(doc(TAGS), L, '2027-03-31');
  assert.equal(keeps(t).fixed.iso, '2027-03-31');
  assert.equal(keeps(setFixed(t, L, '')).fixed, null);
});

test('moving an item between horizons, with and without a lane change, keeps key and owner', () => {
  const t = doc(TAGS + ' x2 -- n');
  const moved = moveHorizon(t, L, 'Q2 2027');
  assert.ok(moved);
  const m = parse(moved);
  assert.equal(m.items.find(i => i.title === 'Sync').h, 1);
  const sync = m.items.find(i => i.title === 'Sync');
  assert.equal(sync.key, 'LAN-101'); assert.equal(sync.owner, 'Priya Shah'); assert.equal(sync.declaredSpan, 2);
  const lane = moveItem(t, parse(t), L, {h: 1, lane: 'Growth', beforeLine: null});
  const g = parse(lane.text).items.find(i => i.title === 'Sync');
  assert.equal(g.lane, 'Growth'); assert.equal(g.key, 'LAN-101'); assert.equal(g.owner, 'Priya Shah');
});

test('span edits keep key and owner', () => {
  const t = doc(TAGS + ' x2 -- n');
  assert.equal(keeps(setSpan(t, L, 3)).declaredSpan, 3);
  assert.equal(keeps(setSpan(t, L, 1)).declaredSpan, 1);
  const wide = 'horizons: quarterly from Q1 2027 x4\nQ1 2027\nOther\nQ2 2027\nPlatform: Sync ' + TAGS + ' x2';
  const m = parse(wide);
  const out = setSpanStart(wide, 4, 0, m);
  const it = parse(out).items.find(i => i.title === 'Sync');
  assert.equal(it.key, 'LAN-101'); assert.equal(it.owner, 'Priya Shah'); assert.equal(it.h, 0); assert.equal(it.declaredSpan, 3);
});

test('lane, note and condition edits keep key and owner', () => {
  const t = doc(TAGS + ' -- n');
  assert.equal(keeps(setLane(t, L, 'Growth')).lane, 'Growth');
  assert.equal(keeps(setNote(t, L, 'new note')).note, 'new note');
  assert.equal(keeps(setNote(t, L, '')).note, '');
  assert.equal(keeps(addNote(doc(TAGS), L, 'fresh')).note, 'fresh');
  const withBet = 'horizons: quarterly from Q1 2027 x4\nQ1 2027\nPlatform: Sync ' + TAGS + '\nQ2 2027\nOther [bet: x]';
  const cond = setCondition(withBet, 2, 'x', 'if');
  assert.equal(keeps(cond).cond.name, 'x');
  assert.equal(keeps(clearCondition(cond, 2)).cond, null);
  const bet = doc(TAGS + ' [bet: b]');
  assert.equal(keeps(resolveBet(bet, L, 'won')).bet.outcome, 'won');
});

test('setOwner and setKey write, replace and clear a tag; nothing else on the line moves', () => {
  const bare = doc('[doing] x2 -- n');
  assert.equal(setOwner(bare, L, 'Priya'), doc('[doing] [owner: Priya] x2 -- n'));
  assert.equal(setKey(bare, L, 'LAN-1'), doc('[doing] [key: LAN-1] x2 -- n'));
  const both = setKey(setOwner(bare, L, 'Priya'), L, 'LAN-1');
  assert.equal(both, doc('[doing] [owner: Priya] [key: LAN-1] x2 -- n'));
  assert.equal(setOwner(both, L, 'Sam'), doc('[doing] [owner: Sam] [key: LAN-1] x2 -- n'), 'rewritten where it stood');
  assert.equal(setOwner(both, L, ''), doc('[doing] [key: LAN-1] x2 -- n'));
  assert.equal(setKey(both, L, '  '), doc('[doing] [owner: Priya] x2 -- n'));
  assert.equal(setOwner(doc('x'), L, ''), doc('x'), 'clearing what is not there changes nothing');
  assert.equal(setOwner(doc('-> https://example.com/a'), L, 'Sam'), doc('[owner: Sam] -> https://example.com/a'));
});

test('setOwner and setKey refuse what would break the line', () => {
  const t = doc('[doing]');
  for(const bad of ['a]b', 'a [b', 'a -- b', 'a -> b', 'a\nb']) assert.equal(setOwner(t, L, bad), t, bad);
  for(const bad of ['a b', 'x'.repeat(33), 'a]b']) assert.equal(setKey(t, L, bad), t, bad);
  assert.equal(setOwner(t, 99, 'Sam'), t);
});

test('the Paths starter hands a keyed or owned roadmap off as before, leaving the tags out and saying so', () => {
  const ok = 'NOW\nA [bet: x]\nNEXT\nB [if x]';
  const plain = roadmapToPathsStarter(parse(ok));
  assert.ok(plain);
  assert.equal(roadmapConditionalityHealth(parse(ok)).dropsTags, undefined);
  const tagged = parse('NOW\nA [bet: x] [key: LAN-1] [owner: Sam]\nNEXT\nB [if x] [owner: Ana]');
  const text = roadmapToPathsStarter(tagged);
  assert.equal(text, plain);
  assert.doesNotMatch(text, /LAN-1|Sam|Ana/);
  assert.equal(roadmapConditionalityHealth(tagged).dropsTags, true);
});
