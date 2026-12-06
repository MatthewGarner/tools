/* In the live view the key is a link, and its focus ring (2px, offset 2px) must not touch the separator dot after it. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {layoutChapter} from '../chapter-layout.js';

const measure = t => [...t].reduce((w, c) => w + (c === ' ' ? 3 : 7), 0);
const doc = style => 'style: ' + style + '\nlinks: https://tracker.example/browse/{key}\nNOW\nPlatform: Sync [key: LAN-101] [owner: Priya]\nPlatform: Plain [key: LAN-102] [owner: Sam] -> https://example.com\n';
const gap = (lay, key) => {
  const row = lay.rows.find(r => r.item.key === key);
  const k = row.blocks.find(b => b.kind === 'key'), o = row.blocks.find(b => b.kind === 'owner');
  return o.x - Math.max(...k.lines.map(t => measure(t)));
};
const RING = 4;   // outline 2px + offset 2px, as .preview svg a:focus-visible draws it

for(const style of ['grid', 'board', 'focus']){
  test(style + ': the live key link has room for its focus ring before the separator, and a slide does not change', () => {
    const live = layoutChapter(parse(doc(style)), {measure, edit: true});
    assert.ok(gap(live, 'LAN-101') >= RING + 3, 'ring clears the dot by at least 3px (gap ' + gap(live, 'LAN-101') + ')');
    assert.ok(gap(live, 'LAN-102') >= RING + 3, 'a key linking to the item\'s own address is a link too');
    assert.equal(gap(layoutChapter(parse(doc(style)), {measure}), 'LAN-101'), 3, 'with no editing the gap stays one space');
    assert.equal(gap(layoutChapter(parse(doc(style)), {measure, slide: true, edit: true}), 'LAN-101'), 3, 'a slide is never the live view');
  });
}
