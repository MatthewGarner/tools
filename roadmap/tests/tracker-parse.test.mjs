/* Tracker fields: [key: LAN-101], [owner: Priya] and the links: base address. Parse, warnings, needs by key. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, classifyTag} from '../parse.js';

const Q = body => 'horizons: quarterly from Q1 2027 x4\n' + body;

test('an item carries its key and owner and they leave the title', () => {
  const m = parse('NOW\nPlatform: Sync engine rewrite [doing] [key: LAN-101] [owner: Priya] -- note');
  const it = m.items[0];
  assert.equal(it.key, 'LAN-101');
  assert.equal(it.owner, 'Priya');
  assert.equal(it.title, 'Sync engine rewrite');
  assert.equal(it.status, 'doing');
  assert.equal(it.note, 'note');
  assert.deepEqual(m.warnings, []);
  const plain = parse('NOW\nA').items[0];
  assert.equal(plain.key, null);
  assert.equal(plain.owner, null);
});

test('owner is free text; key is one run of characters, at most 32', () => {
  assert.equal(parse('NOW\nA [owner: Priya Shah and Sam]').items[0].owner, 'Priya Shah and Sam');
  assert.equal(parse('NOW\nA [key: LAN-101/b]').items[0].key, 'LAN-101/b');
  const long = 'K'.repeat(33);
  const m = parse('NOW\nA [key: ' + long + ']');
  assert.equal(m.items[0].key, null);
  assert.match(m.warnings[0], /line 2: .*key.*32/i);
  assert.equal(parse('NOW\nA [key: ' + 'K'.repeat(32) + ']').items[0].key, 'K'.repeat(32));
  const spaced = parse('NOW\nA [key: LAN 101]');
  assert.equal(spaced.items[0].key, null);
  assert.match(spaced.warnings[0], /line 2: .*key.*one word/i);
});

test('a second key or owner on a line warns and the first wins; empty ones warn', () => {
  const m = parse('NOW\nA [key: A-1] [key: A-2] [owner: Priya] [owner: Sam]');
  assert.equal(m.items[0].key, 'A-1');
  assert.equal(m.items[0].owner, 'Priya');
  assert.equal(m.warnings.filter(w => /second \[key: A-2\]/.test(w)).length, 1);
  assert.equal(m.warnings.filter(w => /second \[owner: Sam\]/.test(w)).length, 1);
  const e = parse('NOW\nA [key:] [owner:]\nB [key] [owner]');
  assert.equal(e.warnings.filter(w => /names no key/.test(w)).length, 2);
  assert.equal(e.warnings.filter(w => /names no owner/.test(w)).length, 2);
  assert.ok(e.items.every(i => i.key === null && i.owner === null));
});

test('an owner that would break an edit (a note or link marker inside it) is refused', () => {
  const m = parse('NOW\nA [owner: Priya -- Sam]\nB [owner: Priya -> Sam]');
  assert.ok(m.items.every(i => i.owner === null));
  assert.equal(m.warnings.length, 2);
});

test('the near-miss forms [key LAN-101] and [owner Priya] say what was meant', () => {
  const m = parse('NOW\nA [key LAN-101] [owner Priya]');
  assert.equal(m.items[0].key, null);
  assert.equal(m.items[0].owner, null);
  assert.ok(m.warnings.some(w => /\[key LAN-101\]\. Write "\[key: LAN-101\]" instead/.test(w)), m.warnings.join('|'));
  assert.ok(m.warnings.some(w => /\[owner Priya\]\. Write "\[owner: Priya\]" instead/.test(w)), m.warnings.join('|'));
});

test('two items with the same key warn, naming both lines; the key still reads on both', () => {
  const m = parse('NOW\nA [key: LAN-1]\nB [key: lan-1]\nC [key: LAN-2]');
  assert.equal(m.warnings.length, 1);
  assert.match(m.warnings[0], /line 3: .*"lan-1".*line 2/);
  assert.deepEqual(m.items.map(i => i.key), ['LAN-1', 'lan-1', 'LAN-2']);
});

test('classifyTag recognises good key and owner tags and not the broken ones', () => {
  assert.equal(classifyTag('key: LAN-101'), 'key');
  assert.equal(classifyTag('owner: Priya'), 'owner');
  for(const bad of ['key', 'key:', 'key LAN-101', 'key: two words', 'owner', 'owner:', 'owner Priya', 'owner: a -- b']) assert.equal(classifyTag(bad), null, bad);
});

test('links: appends the encoded key, or fills {key}; only http(s) is taken', () => {
  const base = 'links: https://tracker.example.com/browse/\n';
  const a = parse(Q(base + 'Q1 2027\nA [key: LAN-101]\nB [key: a/b c]'));
  assert.equal(a.items[0].link, 'https://tracker.example.com/browse/LAN-101');
  assert.equal(a.items[0].url, null);
  assert.equal(a.warnings.length, 1, 'only the spaced key warns');
  const t = parse(Q('links: https://tracker.example.com/issue?id={key}&view={key}\nQ1 2027\nA [key: LAN-101]'));
  assert.equal(t.items[0].link, 'https://tracker.example.com/issue?id=LAN-101&view=LAN-101');
  const enc = parse(Q(base + 'Q1 2027\nA [key: A/B#1]'));
  assert.equal(enc.items[0].link, 'https://tracker.example.com/browse/A%2FB%231');
  for(const bad of ['ftp://x.example.com/', 'javascript:alert(1)', 'tracker.example.com/browse/', '', 'https://']){
    const m = parse(Q('links: ' + bad + '\nQ1 2027\nA [key: LAN-1]'));
    assert.equal(m.items[0].link, null, bad);
    assert.ok(m.warnings.some(w => /^line 2: links/.test(w)), bad + ' ' + m.warnings.join('|'));
  }
});

test('an item with its own -> url keeps it; an item with no key has no link from links:', () => {
  const m = parse(Q('links: https://tracker.example.com/browse/\nQ1 2027\nA [key: LAN-1] -> https://example.com/own\nB\nC [key: LAN-3]'));
  assert.equal(m.items[0].link, 'https://example.com/own');
  assert.equal(m.items[0].url, 'https://example.com/own');
  assert.equal(m.items[1].link, null);
  assert.equal(m.items[2].link, 'https://tracker.example.com/browse/LAN-3');
});

test('links: below the first header reads as a setting only when it is an address', () => {
  const m = parse('NOW\nlinks: https://tracker.example.com/browse/\nA [key: LAN-1]');
  assert.match(m.warnings[0], /links.*setting.*above the first horizon header/);
  assert.equal(m.items[0].link, 'https://tracker.example.com/browse/LAN-1');
  const lane = parse('NOW\nLinks: footers and nav');
  assert.equal(lane.items[0].lane, 'Links');
  assert.deepEqual(lane.warnings, []);
});

test('[needs: LAN-101] names an item by its key, before any title is tried', () => {
  const m = parse('NOW\nSync engine rewrite [key: LAN-101]\nNEXT\nOffline [needs: lan-101]');
  assert.deepEqual(m.warnings, []);
  assert.equal(m.items[1].needs[0].index, 0);
  assert.equal(m.items[1].needs[0].title, 'Sync engine rewrite');
  assert.equal(m.items[0].waiters.length, 1);
  const first = parse('NOW\nLAN-101\nSync [key: LAN-101]\nNEXT\nOffline [needs: LAN-101]');
  assert.equal(first.items[2].needs[0].index, 1, 'the key wins over an item titled the same');
});

test('a need on a key held by two items is ambiguous; a near-miss key is suggested', () => {
  const dup = parse('NOW\nA [key: X-1]\nB [key: X-1]\nNEXT\nC [needs: X-1]');
  assert.ok(dup.warnings.some(w => /line 5: "X-1" matches more than one item \(lines 2, 3\)\. The tool ignores the need/.test(w)), dup.warnings.join('|'));
  assert.equal(dup.items[2].needs.length, 0);
  const near = parse('NOW\nSync [key: LAN-101]\nNEXT\nC [needs: LAN-1O1]');
  assert.ok(near.warnings.some(w => /no item titled "LAN-1O1"\. Write "LAN-101" instead/.test(w)), near.warnings.join('|'));
});
