import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderDistributions, renderBins, renderBox, renderArtefact} from '../render.js';

const ctx = {
  colors: {card: '#fff', border: '#ddd', ink: '#222', muted: '#667', accent: '#0C7FAE',
    accentInk: '#0A6C94', bg: '#f7f8f6', err: '#b33', track: '#e7e7e4'},
};

/* light well-formedness probe (the full XML scan is dev/svg-wellformed.test.mjs) */
function wellFormed(svg){
  assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'), 'svg envelope');
  assert.ok(!/\bundefined\b|\bNaN\b/.test(svg), 'no undefined/NaN');
  const open = (svg.match(/<svg/g) || []).length, close = (svg.match(/<\/svg>/g) || []).length;
  assert.equal(open, close, 'balanced svg tags');
  // every attribute value opens and closes with a double quote (even count)
  assert.equal((svg.match(/"/g) || []).length % 2, 0, 'balanced attribute quotes');
}

test('distribution SVG: two curves, threshold handle, decodable XML', () => {
  const svg = renderDistributions({baseRate: 0.1, dprime: 2, t: 1}, ctx.colors, {w: 900, h: 220});
  assert.ok(svg.includes('data-drag="threshold"'));
  assert.equal((svg.match(/<path/g) || []).length >= 2, true);
  assert.ok(!svg.includes('NaN'));
  wellFormed(svg);
});
test('the two group headings carry the totals and all four counts; the rates say what each is a share of', () => {
  const bins = renderBins({tp: 10, fp: 90, tn: 880, fn: 20}).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  assert.match(bins, /100 alarms 10 real, 90 false/);
  assert.match(bins, /900 quiet 880 correctly quiet, 20 missed/);
  assert.match(renderBins({tp: 1, fp: 0, tn: 980, fn: 19}), /<b>1<\/b> alarm</);
  const rates = renderBox({precision: .1, sensitivity: 1 / 3, specificity: .907}).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  assert.match(rates, /Precision 10% of alarms are real Sensitivity 33% of real issues .* Specificity 91% of benign/);
});
test('threshold handle carries a >=44px hit target', () => {
  const svg = renderDistributions({baseRate: 0.1, dprime: 2, t: 1}, ctx.colors, {w: 900, h: 220});
  assert.match(svg, /data-hit=""[^>]*width="44"/);
});
test('degenerate params never emit NaN', () => {
  for(const p of [{baseRate: 0.001, dprime: 0, t: -3}, {baseRate: 0.5, dprime: 4, t: 6}])
    assert.ok(!renderDistributions(p, ctx.colors, {w: 900, h: 220}).includes('NaN'));
});


test('complete export preserves the base-rate argument and all 1,000 cases', async () => {
  const {population, classify, verdicts} = await import('../engine.js');
  const p = {baseRate: .02, dprime: 2, t: 1.2}, {counts} = classify(population(), p);
  const svg = renderArtefact(p, counts, verdicts(p), ctx.colors, 'https://example.com/#model');
  assert.match(svg, /Base rate 2%/);
  for(const label of ['true alarms', 'false alarms', 'missed real cases', 'correctly quiet']) assert.ok(svg.includes(label));
  assert.equal((svg.match(/<circle [^>]*r="2"/g) || []).length, 1000);
  assert.ok(svg.includes('https://example.com/#model'));
  assert.match(svg, /Counts are the model(.|&#39;|&apos;)s average/);
  wellFormed(svg);
});

test('export layout: three small groups share row one, the quiet group is a full-width band under them and the drawing ends close to its lowest dot', async () => {
  const {population, classify, verdicts} = await import('../engine.js');
  const p = {baseRate: .02, dprime: 2, t: 1.2}, {counts} = classify(population(), p);
  const svg = renderArtefact(p, counts, verdicts(p), ctx.colors, 'https://example.com/#model');
  const H = +svg.match(/<svg[^>]* height="(\d+)"/)[1];
  const dots = [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="2"/g)].map(m => ({x: +m[1], y: +m[2]}));
  const label = t => +svg.match(new RegExp('<text x="[\\d.]+" y="([\\d.]+)"[^>]*>' + t + '</text>'))[1];
  const x = t => +svg.match(new RegExp('<text x="([\\d.]+)" y="[\\d.]+"[^>]*>' + t + '</text>'))[1];
  assert.equal(dots.length, 1000);
  assert.equal(label('true alarms'), label('false alarms'));
  assert.equal(label('false alarms'), label('missed real cases'));
  assert.ok(label('correctly quiet') > label('true alarms'), 'the quiet group sits under row one');
  assert.equal(x('correctly quiet'), x('true alarms'));
  const widest = Math.max(...dots.filter(d => d.y > label('correctly quiet')).map(d => d.x));
  assert.ok(widest > 900 - 32 - 40, 'the quiet band spans the content width, reaching x ' + widest);
  const lowest = Math.max(...dots.map(d => d.y));
  const footer = +svg.match(/<text x="32" y="([\d.]+)"[^>]*>Counts are/)[1];
  assert.ok(footer - lowest < 40, 'the footer starts ' + (footer - lowest) + 'px under the lowest dot');
  assert.ok(H < 850, 'export height ' + H);
});
