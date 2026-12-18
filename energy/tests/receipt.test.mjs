import test from 'node:test';
import assert from 'node:assert/strict';
import {modelLink, withReceipt} from '../../assets/energy-receipt.js';
import {withHeader} from '../../assets/energy-header.js';
import {decodeHash} from '../../assets/series.js';
import {runGrid, sceneOf} from '../frequency/grid.js';
import {markdown, receipt} from '../frequency/instrument.js';
import {encodeState} from '../frequency/state.js';

test('exact Energy model link round-trips current unicode source, independent of browser URL debounce', async () => {
  const state={t:'title: Fictional café\nmerchant: 75..200',e:0};
  const link=modelLink('risk',state);
  assert.deepEqual(await decodeHash(link.split('#')[1]),state);
});
test('Frequency receipt names spinning and grid-forming inertia, caps grid-forming, and its link reproduces the controls', async () => {
  const st = sceneOf('stack'), R = runGrid(st.p), link = modelLink('frequency', encodeState({scene: st.key, p: st.p}));
  const md = markdown(R, R.nadir.t, st.label) + '\n\n[Open this model](' + link + ')';
  assert.match(md, /80 GVA·s of spinning inertia and 20 GVA·s grid-forming = 100 GVA·s effective inertia; 1\.80 GW lost/);
  assert.match(md, /Containment 1\.5 GW, Moderation 0\.5 GW, Regulation 0\.5 GW/);
  const back = await decodeHash(md.match(/\[Open this model\]\([^#]+#([^)]*)\)/)[1]);
  assert.deepEqual([back.i, back.g, back.dc, back.s], [80, 20, 1.5, 'stack']);
  /* grid-forming asked beyond what the services can carry is capped, and the receipt gives what is used */
  const capped = receipt(runGrid({...st.p, dc: 0, dm: 0, dr: 0, gfm: 40}), 'x').join(' ');
  assert.match(capped, /and 20 GVA·s grid-forming/);
  assert.match(capped, /1 GW minimum. Requested 40 GVA·s, capped at 20/);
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
