/* Fixed dates through every surface: drawing, editing, Markdown, import, comparison, inspector, Paths. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {renderChapter, renderChapterPages, chapterColors} from '../chapter-svg.js';
import {chapterFacts} from '../chapter-layout.js';
import {setFixed, validators} from '../edit-targets.js';
import {roadmapToMarkdown} from '../markdown.js';
import {importRoadmap, markdownToRoadmapDsl} from '../import.js';
import {roadmapDiff} from '../diff.js';
import {inspectionFacts} from '../inspect-item.js';
import {roadmapToPathsStarter} from '../handoff-paths.js';

const visible = s => s.replace(/<desc>[\s\S]*?<\/desc>|<title>[\s\S]*?<\/title>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const ctx = {today: '2027-01-10'};
const SRC = `horizons: quarterly from Q1 2027 x4
Q1 2027
Platform: Sync engine rewrite [at risk] x2
Q4 2027
Growth: Data export [fixed: 2027-11-30] [needs: Sync engine rewrite]`;

/* ---------- drawing ---------- */

test('chapterFacts: a fixed date is a "Fixed 30 Nov 2027" fact; no date, no fact', () => {
  const m = parse(SRC);
  assert.deepEqual(chapterFacts(m, m.items[1]).filter(f => f.kind === 'fixed'), [{text: 'Fixed 30 Nov 2027', kind: 'fixed'}]);
  assert.equal(chapterFacts(m, m.items[0]).some(f => f.kind === 'fixed'), false);
});

test('every view, live and exported, wide and narrow, shows the date semibold in ink', () => {
  for(const style of ['grid', 'board', 'focus', 'register']){
    const m = parse('style: ' + style + '\n' + SRC), C = chapterColors(m, ctx);
    const outputs = {wide: renderChapter(m, ctx), narrow: renderChapter(m, {...ctx, width: 360}), slides: renderChapterPages(m, ctx).pages.join(' ')};
    for(const [name, svg] of Object.entries(outputs)){
      assert.ok(visible(svg).includes('Fixed 30 Nov 2027'), style + ' ' + name);
      const tag = (svg.match(/<text[^>]*>\s*Fixed 30 Nov 2027/) || [''])[0];
      assert.match(tag, /font-weight="600"/, style + ' ' + name + ' semibold');
      assert.ok(tag.includes('fill="' + C.ink + '"') || tag.includes('fill="' + C.railInk + '"'), style + ' ' + name + ' ink: ' + tag);
    }
  }
});

test('edit mode carries the raw date for the menu; read-only output does not', () => {
  const m = parse(SRC);
  assert.match(renderChapter(m, {...ctx, edit: true}), /data-fixed-raw="2027-11-30"/);
  assert.doesNotMatch(renderChapter(m, ctx), /data-fixed-raw/);
});

/* ---------- editing ---------- */

test('setFixed writes ISO after status/needs and before the span, whatever was typed', () => {
  assert.equal(setFixed('NOW\nOffline [at risk] [needs: Sync] x2 -- n -> https://example.com/a', 1, '30 Nov 2027'),
    'NOW\nOffline [at risk] [needs: Sync] [fixed: 2027-11-30] x2 -- n -> https://example.com/a');
  assert.equal(setFixed('NOW\nOffline', 1, 'Nov 2027'), 'NOW\nOffline [fixed: 2027-11]');
});

test('setFixed rewrites an existing tag in place, removes on empty, and ignores what is not a date', () => {
  const line = 'NOW\nOffline [fixed: 2027-01-31] [doing] -- n';
  assert.equal(setFixed(line, 1, '2027-02-28'), 'NOW\nOffline [fixed: 2027-02-28] [doing] -- n');
  assert.equal(setFixed(line, 1, ''), 'NOW\nOffline [doing] -- n');
  assert.equal(setFixed(line, 1, 'soonish'), line);
  assert.equal(setFixed('NOW\nOffline', 1, ''), 'NOW\nOffline');
  assert.equal(setFixed('NOW\nOffline', 9, '2027-01-01'), 'NOW\nOffline');
  assert.equal(setFixed('NOW\nOffline -- see [fixed: x]', 1, '2027-01-01'), 'NOW\nOffline [fixed: 2027-01-01] -- see [fixed: x]');
});

test('the validator accepts a readable date or nothing', () => {
  for(const ok of ['', '2027-11-30', '30 Nov 2027', 'Nov 2027']) assert.ok(validators.fixed(ok), ok);
  for(const bad of ['2027-02-30', 'tomorrow', '11/30/2027']) assert.ok(!validators.fixed(bad), bad);
});

/* ---------- Markdown, import ---------- */

test('Markdown carries the date as ISO and reads back to the same date', () => {
  const a = parse(SRC + '\nCore: Month only [fixed: Dec 2027]');
  const md = roadmapToMarkdown(a, {href: ''});
  assert.match(md, /\[fixed: 2027-11-30\]/);
  const b = parse(markdownToRoadmapDsl(md));
  assert.deepEqual(b.items.map(i => i.fixed && i.fixed.iso), a.items.map(i => i.fixed && i.fixed.iso));
  assert.doesNotMatch(roadmapToMarkdown(parse('NOW\nA'), {href: ''}), /fixed/);
});

const table = (head, rows) => ['| ' + head.join(' | ') + ' |', '|' + head.map(() => '---').join('|') + '|', ...rows.map(r => '| ' + r.join(' | ') + ' |')].join('\n');
const run = text => { const r = importRoadmap(text); return {r, m: parse(r.dsl, {today: '2027-01-10'})}; };

test('import: a Deadline column becomes fixed dates; a Due date column stays the period', () => {
  const {m} = run(table(['Item', 'Status', 'Quarter', 'Deadline'], [['Export', 'To do', 'Q4 2027', '2027-11-30'], ['Other', 'To do', 'Q4 2027', '']]));
  assert.deepEqual(m.warnings, []);
  assert.deepEqual(m.items.map(i => i.fixed && i.fixed.iso), ['2027-11-30', null]);
  const due = run(table(['Item', 'Status', 'Due date'], [['Export', 'To do', '2027-11-30']]));
  assert.deepEqual(due.m.items.map(i => i.fixed), [null]);
});

test('import: a Due date column named alongside a Sprint period is reported as not used, not taken as fixed', () => {
  const {r, m} = run(table(['Item', 'Sprint', 'Due date'], [['Export', 'Sprint 12', '2027-11-30']]));
  assert.deepEqual(m.items.map(i => i.fixed), [null]);
  assert.ok(r.report.some(e => /columns not used/.test(e.text) && /Due date/.test(e.text)), JSON.stringify(r.report));
});

test('import: written dates read; an ambiguous numeric one is read day first and said so; rubbish is reported', () => {
  const {r, m} = run(table(['Item', 'Quarter', 'Fixed date'], [
    ['A', 'Q4 2027', '30 Nov 2027'], ['B', 'Q4 2027', '03/04/2027'], ['C', 'Q4 2027', '31/05/2027'], ['D', 'Q4 2027', 'when ready']]));
  assert.deepEqual(m.items.map(i => i.fixed && i.fixed.iso), ['2027-11-30', '2027-04-03', '2027-05-31', null]);
  assert.ok(r.report.some(e => /03\/04\/2027/.test(e.text) && /day first/.test(e.text)));
  assert.ok(r.report.some(e => /when ready/.test(e.text) && /not a date/.test(e.text)));
});

/* ---------- comparison, inspector, Paths ---------- */

test('comparison reports a changed fixed date, alone, with needs, and inside a move', () => {
  const before = parse('NOW\nSync\nNEXT\nOffline [fixed: 2027-03-31]\nBoth [fixed: 2027-03-31] [needs: Sync]\nSame [fixed: 2027-03-31]');
  const after = parse('NOW\nSync\nNEXT\nOffline [fixed: 2027-04-30]\nBoth [fixed: 2027-04-30] [needs: Offline]\nSame [fixed: 2027-03-31]');
  const diff = roadmapDiff(before, after, 'x');
  assert.deepEqual(diff.badge(after.items[1]), {kind: 'changed', label: 'Fixed date changed'});
  assert.deepEqual(diff.badge(after.items[2]), {kind: 'changed', label: 'Needs and fixed date changed'});
  assert.equal(diff.badge(after.items[3]), null);
  const moved = parse('NOW\nSync\nOffline [fixed: 2027-04-30]\nBoth\nSame');
  assert.deepEqual(roadmapDiff(before, moved, 'x').badge(moved.items[1]), {kind: 'moved', label: 'was Next · fixed date changed'});
});

test('the inspector shows the date only when there is one', () => {
  const m = parse('NOW\nA [fixed: 30 Nov 2027]\nB');
  const get = item => (inspectionFacts(m, {srcLine: item.srcLine}).facts.find(([l]) => l === 'Fixed date') || [])[1];
  assert.equal(get(m.items[0]), '30 Nov 2027');
  assert.equal(get(m.items[1]), undefined);
});

test('the Paths handoff refuses a roadmap with a fixed date rather than dropping it', () => {
  const base = 'title: Lantern\nhorizons: Now, Next, Later\nNow\nDiscovery: Price pilot [bet: Pricing]\nNext\nGrowth: Coach expansion [if Pricing]\nLater\nGrowth: Later polish';
  assert.ok(roadmapToPathsStarter(parse(base)));
  assert.equal(roadmapToPathsStarter(parse(base.replace('Later polish', 'Later polish [fixed: 2031-01-01]'))), null);
});
