/* Tags are read from the head of an item line, before ` -- note` (or ` -> url`). Bracketed words in a note are
   words: the writers (card menus) already touch only the head, and a note that says "see the [needs: design] thread"
   must not record a need. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {setNeeds, setFixed, setKey, setOwner} from '../edit-links.js';
import {addStatus, clearStatus} from '../edit-targets.js';

const doc = tail => 'horizons: quarterly from Q1 2027 x4, Later\nQ1 2027\nPlatform: Design [key: LAN-1]\nQ2 2027\n' + tail;
const item = tail => parse(doc(tail)).items.find(i => i.title.startsWith('Thing'));

const NOTES = {
  needs: ['see the [needs: Design] thread', it => assert.deepEqual(it.needRefs, [])],
  key: ['see the [key: LAN-9] thread', it => assert.equal(it.key, null)],
  owner: ['see the [owner: Bob] thread', it => assert.equal(it.owner, null)],
  fixed: ['see the [fixed: 2027-05-01] thread', it => assert.equal(it.fixed, null)],
  status: ['see the [blocked] thread', it => assert.equal(it.status, null)],
  bet: ['the [bet: x] fork', it => assert.equal(it.bet, null)],
  condition: ['the [unless y] fork', it => assert.equal(it.cond, null)],
};
for(const [tag, [note, check]] of Object.entries(NOTES)){
  test('a [' + tag + '] inside a note stays note text', () => {
    const it = item('Thing -- ' + note);
    check(it);
    assert.equal(it.note, note);
  });
}

test('a bracketed word in a note raises no warning', () => {
  const m = parse(doc('Thing -- like a[0] or [see below]'));
  assert.deepEqual(m.warnings, []);
  assert.equal(m.items.find(i => i.title === 'Thing').note, 'like a[0] or [see below]');
});

test('tags before the note still count, with brackets in the note', () => {
  const it = item('Thing [doing] [key: LAN-9] [owner: Bob] [fixed: 2027-05-01] [needs: Design] -- see [needs: other] thread');
  assert.equal(it.status, 'doing');
  assert.equal(it.key, 'LAN-9');
  assert.equal(it.owner, 'Bob');
  assert.equal(it.fixed.iso, '2027-05-01');
  assert.deepEqual(it.needRefs, ['Design']);
  assert.equal(it.note, 'see [needs: other] thread');
});

test('tags are read before a link too, and an owner holding a note marker is still refused', () => {
  const it = item('Thing [doing] -> https://x.example/a');
  assert.equal(it.status, 'doing');
  const m = parse(doc('Thing [owner: Priya -- Sam]'));
  assert.ok(m.warnings.some(w => /owner cannot hold/.test(w)));
});

test('card-menu writes keep tags in the head and the note unchanged', () => {
  const src = 'NOW\nCore: Thing [doing] -- see the [needs: Design] thread\n';
  const notes = out => parse(out).items[0];
  for(const out of [setNeeds(src, 1, ['Design']), setFixed(src, 1, '2027-01-01'), setKey(src, 1, 'K-1'), setOwner(src, 1, 'Zed'),
    addStatus(src, 1, 'risk'), clearStatus(src, 1)]){
    assert.match(out, /-- see the \[needs: Design\] thread\n$/);
    assert.equal(notes(out).note, 'see the [needs: Design] thread');
  }
  assert.deepEqual(parse(setKey(src, 1, 'K-1')).items[0].needRefs, []);
  assert.equal(parse(setNeeds(src, 1, ['Design'])).items[0].needRefs.length, 1);
});

test('a colon after the note or link marker never makes a lane', () => {
  for(const line of ['Thing -- see: this', 'Thing [doing] -- see: this', 'Thing -> https://x.example/a: b']){
    const it = parse('NOW\n' + line).items[0];
    assert.equal(it.lane, '', line);
    assert.ok(it.title.startsWith('Thing'), line);
  }
  const it = parse('NOW\nCore: Thing -- see: this').items[0];
  assert.equal(it.lane, 'Core');
  assert.equal(it.note, 'see: this');
});
