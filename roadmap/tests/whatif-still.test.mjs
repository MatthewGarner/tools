/* A what-if preview moves nothing: every row, section, line and rule sits where the open view puts it, with the open view's
   words. Only paint changes (a met condition and the previewed bet take the accent; a dropped row stays struck and muted). */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse, applyWorld} from '../parse.js';
import {layoutChapter} from '../chapter-layout.js';
import {renderChapter, chapterColors} from '../chapter-svg.js';
import {PALETTES} from '../../assets/series.js';
import {chapterContrast} from '../../assets/chapter-colors.js';

const measure = (s, f) => String(s).length * (+f.match(/([\d.]+)px/)[1]) * .48;
const TODAY = '2026-09-04';
const READING = `title: Lantern / Product roadmap
style: focus
headline: Make reading a daily habit.
wip: 2
horizons: Now, Next, Later

NOW
Core: Resume where you left off [doing] -- the top-requested fix for a lost place
Growth: Referral flow [risk] -- waiting on app-store review
Platform: Sync engine rewrite

NEXT
Core: Reading reminders [bet: reminders] -- learn each reader's natural time of day
Growth: Home-screen widget gallery

LATER
Core: Reminder personalisation [if reminders]
Core: Digest emails [unless reminders] -- the fallback nudge channel
Core: Book clubs -- small groups, shared shelves`;
const LAUNCH = `title: Launch plan
horizons: quarterly from Q3 2026 x4
wip: 3

Q3 2026
Core: Pilot with ten teams [bet: pilot] [doing]
App: Reading reminders [bet: reminders] -- a note under the title
Infra: Sync engine rewrite [doing] x2

Q4 2026
App: Team shelves [bet: shelves] [if pilot]
App: Reminder personalisation [if reminders]
Core: Digest emails [unless reminders]
App: Roll out to every team [if shelves] [needs: Pilot with ten teams]

Q1 2027
Core: Paid plans [unless pilot]
Infra: Offline downloads`;
const PLANS = {reading: READING, launch: LAUNCH};

const snap = L => JSON.stringify({
  w: L.width, h: L.height,
  rows: L.rows.map(r => [r.item.title, r.x, r.y, r.w, r.h, r.blocks.map(b => [b.kind, b.text, b.x || 0, b.y, b.lines.join('|')])]),
  sections: L.sections.map(s => [s.name, s.x, s.y, s.w, s.h, s.label.lines.join('|')]),
  lines: L.lines, panels: L.panels, header: L.header.map(b => [b.text, b.x, b.y]),
  rules: (L.zoneRules || []).map(z => [z.x, z.y, z.y2, z.key]),
});
const widths = {phone: 390, wide: 1280};
/* the count line may follow the previewed world, but never takes more room than the open view's line */
const hints = L => L.sections.map(s => s.hint?.text || '');

test('a what-if preview lays out the same rows, sections, lines and words as the open view', () => {
  let previews = 0, counted = 0;
  for(const [name, src] of Object.entries(PLANS))
    for(const style of ['focus', 'board', 'grid', 'register'])
      for(const group of style === 'register' ? [undefined, 'status', 'outcome'] : [undefined])
        for(const [wname, width] of Object.entries(widths)){
          const open = {...parse(src), ...(group ? {group} : {})};
          const ctx = {measure, today: TODAY, width, style, edit: true, textModel: open, textBets: open.bets};
          const L0 = layoutChapter(open, ctx), base = snap(L0);
          for(const bet of Object.keys(open.bets))for(const world of ['won', 'lost']){
            if(open.bets[bet].effective !== 'unresolved') continue;
            const projected = applyWorld(open, {[bet]: world});
            const L1 = layoutChapter(projected, ctx);
            hints(L1).forEach((t, i) => { if(t !== hints(L0)[i]) counted++; });
            assert.equal(snap(L1), base, `${name} ${style} ${group || 'default'} ${wname}: previewing ${bet} ${world} moved something`);
            previews++;
          }
        }
  assert.ok(counted > 0, 'some preview changes a count line, so that exception is exercised');
  assert.equal(previews, 96, 'the sweep covers every plan, view, width, grouping, bet and world');
});

const tagText = (svg, text) => [...svg.matchAll(/<text[^>]*?fill="(#[0-9a-fA-F]{6})"[^>]*>([^<]*)<\/text>/g)].filter(m => m[2] === text).map(m => m[1]);
const titleEl = (svg, title) => svg.match(new RegExp('<text[^>]*data-raw="' + title + '"[^>]*>'))[0];

test('a met condition and the previewed bet take the accent off the rail and the rail ink on it; a dropped row stays struck and muted', () => {
  for(const palette of Object.keys(PALETTES))for(const dark of [false, true]){
    const open = parse(READING.replace('style: focus', 'style: board\npalette: ' + palette));
    const C = chapterColors(open, {dark});
    const lit = C.lit ?? C.accent;
    for(const ground of ['bg', 'tint', 'band'])assert.ok(chapterContrast(lit, C[ground]) >= 4.5, palette + (dark ? ' dark' : ' light') + ': a lit tag holds 4.5:1 on the ' + ground);
    for(const ground of ['bg', 'tint', 'band'])assert.ok(chapterContrast(lit, C[ground]) >= chapterContrast(C.muted, C[ground]) - .6, palette + (dark ? ' dark' : ' light') + ': a lit tag is not dimmer than a plain tag on the ' + ground);
    const won = applyWorld(open, {reminders: 'won'});
    const svg = renderChapter(won, {measure, today: TODAY, width: 1440, dark, edit: true, textModel: open, textBets: open.bets});
    assert.deepEqual(tagText(svg, 'if reminders'), [lit], 'met condition: accent');
    assert.deepEqual(tagText(svg, 'bet: reminders'), [lit], 'previewed bet: accent');
    assert.deepEqual(tagText(svg, 'unless reminders'), [C.muted], 'dropped row tag stays muted');
    const dropped = titleEl(svg, 'Digest emails');
    assert.match(dropped, /text-decoration="line-through"/);
    assert.ok(dropped.includes('fill="' + C.muted + '"'));
    const none = renderChapter(open, {measure, today: TODAY, width: 1440, dark, edit: true, textModel: open, textBets: open.bets});
    assert.deepEqual(tagText(none, 'if reminders'), [C.muted], 'no preview: the tag is as before');
  }
  // Spotlight's rail: the same tags stay in the rail ink, which holds contrast on the rail
  const open = parse(READING), C = chapterColors(open, {});
  const svg = renderChapter(applyWorld(open, {reminders: 'won'}), {measure, today: TODAY, width: 1280, edit: true, textModel: open, textBets: open.bets});
  assert.deepEqual(tagText(svg, 'if reminders'), [C.railInk]);
  assert.deepEqual(tagText(svg, 'bet: reminders'), [C.railInk]);
});
