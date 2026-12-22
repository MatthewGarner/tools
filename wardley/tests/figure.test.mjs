/* What leaves the page is Volvelle's figure, not a picture of the board. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {image, slide} from '../figure.js';
import {estimate, engine} from '../../volvelle/engine.js';
import adapter from '../../volvelle/figures/wardley.js';

const ctx = {dark:false, measure:estimate, today:'2026-12-22'};
const placed = `title: Tea
anchor: Customer
Storefront @ product
Payments @ 0.8349
Customer -> Storefront -> Payments`;
const computed = /direct dependant|not a delivery forecast/;

test('an exported map is the figure a note shows', () => {
  const note = engine('wardley', adapter).render({tool:'wardley', source:placed}, {...ctx, width:1200, article:true}).svg;
  assert.equal(image(placed, ctx), note);
  assert.match(note, /data-volvelle-layout="article"/);
  assert.match(note, /0\.8349/, 'an exact position is never rounded');
});

test('the computed line leaves the page only when the source asks', () => {
  const unplaced = placed + '\nStorefront -> Later';
  for(const draw of [image, slide]) for(const source of [placed, unplaced]){
    assert.doesNotMatch(draw(source, ctx), computed);
    assert.match(draw('verdict: auto\n' + source, ctx), /direct dependant/);
    assert.match(draw('verdict: Buy payments\n' + source, ctx), /Buy payments/);
  }
});

test('an unplaced component, a loop and a comparison keep the whole map', () => {
  const ghost = image(placed + '\nStorefront -> Later', ctx);
  assert.match(ghost, /Later/); assert.match(ghost, /UNPLACED/);
  assert.match(ghost, /data-wardley-strategic-field/, 'an export is never the phone list');
  assert.match(image(placed + '\nPayments -> Storefront', ctx), /DEPENDENCY LOOP/);
  const baseline = {source:placed.replace('@ product', '@ custom'), label:'March'};
  for(const draw of [image, slide])
    assert.match(draw(placed, {...ctx, baseline}), /WAS CUSTOM · 0\.38 → PRODUCT · 0\.63 · Storefront/);
});

test('a slide has every component or there is no slide', () => {
  const svg = slide(placed, ctx);
  assert.match(svg, /^<svg[^>]*width="1280" height="720"/);
  for(const name of ['Customer', 'Storefront', 'Payments']) assert.ok(svg.includes(name));
  const dense = 'title: Dense\nanchor: Need\n' + Array.from({length:30}, (_, i) =>
    'Capability with a deliberately long strategic name ' + (i + 1) + ' @ custom').join('\n');
  assert.equal(slide(dense, ctx), null);
  assert.ok(image(dense, ctx).includes('name 30') || /30</.test(image(dense, ctx)), 'the download still has all of it');
});
