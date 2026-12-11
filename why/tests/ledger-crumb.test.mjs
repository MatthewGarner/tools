/* Delivery Lens rows: the breadcrumb above a row's title keeps a clear gap to it. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {project} from '../project.js';
import {renderDeliveryLens} from '../render-delivery-lens.js';

const colors = {card:'#fff', border:'#ddd', ink:'#222', muted:'#667', accent:'#08c', bg:'#f7f8f6', err:'#b33', status:{done:'#1D7A3E', doing:'#0C7FAE', risk:'#9A6A00', blocked:'#B3403A'}};
const DOC = ['title: Q3 retention', 'outcome: Improve 90-day retention', '  Readers lose their place between sessions', '    Reading reminders [testing]', '      ? users want to be interrupted', '    Resume where you left off [delivering]', '  Choosing the next book is work'].join('\n');
const attr = (s, k) => +s.match(new RegExp(k + '="([\\d.]+)"'))[1];

for(const width of [undefined, 390, 360]) test(`Delivery Lens ${width || 'wide'}: a row's title baseline sits at least title size + 4 under its breadcrumb baseline`, () => {
  const m = parse(DOC);
  const svg = renderDeliveryLens(m, project(m), {colors, measure: t => t.length * 7, ...(width ? {width} : {})});
  const rows = [...svg.matchAll(/<g data-readiness-node[^>]*>([\s\S]*?)<\/g>/g)].map(r => [...r[1].matchAll(/<text[^>]*>/g)].map(t => ({y: attr(t[0], ' y'), size: attr(t[0], 'font-size')})));
  let checked = 0;
  for(const texts of rows){
    const crumbs = texts.filter(t => t.size === 10 && t === texts[0]), title = texts.find(t => t.size === 15);
    if(!crumbs.length || !title) continue;
    const lastCrumb = texts.filter(t => t.size === 10 && t.y < title.y).pop();
    assert.ok(title.y - lastCrumb.y >= 19, `gap ${title.y - lastCrumb.y} under 19`);
    checked++;
  }
  assert.ok(checked > 0, 'fixture has rows with breadcrumbs');
});
