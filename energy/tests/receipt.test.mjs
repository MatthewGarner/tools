import test from 'node:test';
import assert from 'node:assert/strict';
import {modelLink, withReceipt} from '../../assets/energy-receipt.js';
import {withHeader} from '../../assets/energy-header.js';
import {decodeHash} from '../../assets/series.js';
import {assumptionLines, toMarkdown} from '../frequency/render.js';
import {paramsFromControls, PRESETS} from '../frequency/state.js';
import {simulate} from '../frequency/engine.js';

test('exact Energy model link round-trips current unicode source, independent of browser URL debounce', async () => {
  const state={t:'title: Fictional café\nmerchant: 75..200',e:0};
  const link=modelLink('risk',state);
  assert.deepEqual(await decodeHash(link.split('#')[1]),state);
});
test('Frequency battery receipt distinguishes synchronous, requested and effective inertia and reproduces controls', async () => {
  const v=PRESETS.stack, p=paramsFromControls(v), result=simulate(p);
  const link=modelLink('frequency',{i:v.inertia,tr:v.trip,dr:v.dr,dm:v.dm,dc:v.dc,g:v.gfm});
  const markdown=toMarkdown(result,p,link);
  assert.match(markdown,/80 GVA·s synchronous \+ 20 GVA·s effective grid-forming = 100 GVA·s effective inertia/);
  assert.match(markdown,/DR 0.5, DM 0.5, DC 1.5 GW/);
  assert.equal((await decodeHash(markdown.match(/\[Open this model\]\([^#]+#([^)]*)\)/)[1])).g,20);
  const capped=assumptionLines({...p,eGfm:100});
  assert.match(capped[0],/50 GVA·s effective grid-forming = 130 GVA·s effective inertia \(100 requested\)/);
});
test('receipt extends outer artboard, escapes text, and preserves nested charts', () => {
  const svg='<svg width="1200" height="600" viewBox="0 0 1200 600"><svg width="100" height="100"><text>chart</text></svg></svg>';
  const result=withReceipt(svg,{lines:['Fictional <asset>'],limitation:'Illustrative only',link:'https://example.test/#abc',colors:{bg:'#fff',ink:'#111',muted:'#666',accent:'#700'},measure:s=>s.length*7});
  assert.match(result,/height="730" viewBox="0 0 1200 730"/);
  assert.match(result,/<\/svg><g data-receipt="true">/);
  assert.match(result,/Fictional &lt;asset&gt;/);
  assert.match(result,/href="https:\/\/example.test\/#abc"/);
});

test('a header puts the kicker, title, sub-line and date first, moves the chart down and keeps the receipt at the foot', () => {
  const colors = {bg: '#fff', ink: '#111', muted: '#666', accent: '#700'};
  const svg = '<svg width="1200" height="600" viewBox="0 0 1200 600"><rect width="1200" height="600" fill="#fff"/><text x="1" y="2">chart</text></svg>';
  const head = withHeader(svg, {kicker: 'E9 · FICTION', title: 'A title & more', sub: 'One line.', date: '1 Jan 2030', colors});
  assert.deepEqual([...head.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map(m => m[1]), ['E9 · FICTION', 'A title &amp; more', 'One line.', 'Exported 1 Jan 2030', 'chart']);
  assert.match(head, /height="712" viewBox="0 0 1200 712"/);
  assert.match(head, /<g transform="translate\(0 112\)"[^>]*><rect width="1200" height="600"/);
  const full = withReceipt(head, {lines: ['a'], limitation: 'b', link: 'https://example.test/#x', colors, measure: s => s.length * 7});
  assert.match(full, /data-receipt="true"><rect x="0" y="712"/);
  assert.equal(withHeader('', {}), '');
});
