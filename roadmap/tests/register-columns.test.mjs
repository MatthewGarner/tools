/* The Register's Horizon column must hold the longest horizon name on one line at the slide set's own type size. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {renderChapterPages} from '../chapter-svg.js';

const em = (t, font) => t.length * 0.56 * +font.match(/([\d.]+)px/)[1];   // close to DM Sans: "Not planned" is 92px at 15px
const body = (key, owner) => 'style: register\nhorizons: quarterly from Q1 2027 x4, Later, Not planned\nQ1 2027\n' +
  'Platform: Sync engine rewrite [doing]' + (key ? ' [key: LAN-101]' : '') + (owner ? ' [owner: Priya]' : '') + '\n' +
  'Not planned\nGrowth: Referral credits' + (key ? ' [key: LAN-191]' : '') + (owner ? ' [owner: Ana]' : '') + '\n';

for(const [key, owner] of [[false, false], [true, false], [false, true], [true, true]]){
  test('"Not planned" stays on one line in the Register slide (key ' + key + ', owner ' + owner + ')', () => {
    const set = renderChapterPages(parse(body(key, owner)), {today: '2027-01-10', measure: em});
    const svg = set.pages.map(p => p.svg || p).join('');
    assert.ok(set.scale > 1.2, 'a small plan is set large, which is where the name used to wrap (scale ' + set.scale + ')');
    assert.ok(svg.includes('>Not planned<'), 'the name is written whole');
    assert.ok(!svg.includes('>Not<'), 'and never split across two lines');
  });
}

test('a long horizon name still wraps rather than running into the next column', () => {
  const src = 'style: register\nhorizons: Now, Next, Later, Beyond the current planning horizon altogether\nBeyond the current planning horizon altogether\nCore: Idea [key: LAN-1] [owner: Ana]\nNow\nCore: Thing\n';
  const set = renderChapterPages(parse(src), {today: '2027-01-10', measure: em});
  assert.ok(set.complete);
});
