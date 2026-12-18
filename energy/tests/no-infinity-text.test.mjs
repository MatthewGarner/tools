// Over the audit's hostile number set, nothing Cycles or Risk shows (warnings, SVG text, verdict,
// markdown) prints Infinity, NaN or an exponent the author did not write; no SVG coordinate is NaN.
// Cycles and Risk read source text only from links the earlier tools wrote: those are the hostile inputs here.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fromSource} from '../cycles/state.js';
import {runLife} from '../cycles/life.js';
import {scene, restingView, toSVG, summary, markdown, palette} from '../cycles/instrument.js';
import {fromSource as rfrom} from '../risk/state.js';
import {runDeal} from '../risk/deal.js';
import * as RI from '../risk/instrument.js';

const ctx = {colors: {card: '#fff', border: '#ddd', ink: '#222', muted: '#667', accent: '#C05621', bg: '#f7f8f6', err: '#b33', track: '#edf0ee',
  status: {done: '#1D7A3E', doing: '#0C7FAE', risk: '#9A6A00', blocked: '#B3403A'}}, measure: t => t.length * 7};
const HOSTILE = ['1e999', '1e3', '9e1', '5,000', '£5k', '--5', '50%%', '99999999999999999999', '999999999999999', '900', '0.0000000001', '-1e999', '0', '-5'];
const BAD_TEXT = /Infinity|NaN|\d[eE][+-]?\d/;
const textOf = svg => svg.replace(/<[^>]*>/g, ' ');
const attrsOf = svg => [...svg.matchAll(/="([^"]*)"|='([^']*)'/g)].map(m => m[1] ?? m[2]).join(' ');

const CBASE = {battery: 'battery: 100MW / 200MWh', spread: 'spread: 30..80', charge: 'charge: 15..40', drift: 'drift: -4..0', rte: 'rte: 85..90',
  fade: 'fade: 0.006..0.012', calendar: 'calendar: 1.0..1.8', cycles: 'cycles: 6000 over 15yr'};
const CYC = [['battery', 'battery: {T}MW / 200MWh'], ['battery', 'battery: 100MW / {T}MWh'], ['spread', 'spread: {T}..80'], ['spread', 'spread: 30..{T}'], ['charge', 'charge: {T}'],
  ['drift', 'drift: {T}'], ['rte', 'rte: {T}'], ['fade', 'fade: {T}'], ['calendar', 'calendar: {T}'], ['cycles', 'cycles: {T} over 15yr'], ['cycles', 'cycles: 6000 over {T}yr'],
  [null, 'second: {T}'], [null, 'augment: {T}'], [null, 'discount: {T}']];
const RISK = ['merchant: {T}..200', 'merchant: 10..{T}', 'merchant: 60..180\nfloor: {T}', 'merchant: 60..180\nfloor: 70 share {T}', 'merchant: 60..180\nfloor: 70 fee {T}',
  'merchant: 60..180\ntoll: {T}', 'merchant: 60..180\ntoll: 90 fee {T}', 'merchant: 60..180\ninsure: premium {T} attach 50', 'merchant: 60..180\ninsure: premium 5 attach {T}',
  'merchant: 60..180\ninsure: premium 5 attach 50 limit {T}'];

function check(label, src, parts, bad){
  for(const [what, s] of Object.entries(parts)){
    if(typeof s !== 'string') continue;
    const authored = src.match(/\d+(?:\.\d+)?[eE][+-]?\d+/g) || [];   // an exponent the author typed may be quoted back
    const t = authored.reduce((acc, a) => acc.split(a).join(' '), what.startsWith('svg') ? textOf(s) : s);
    if(BAD_TEXT.test(t)) bad.push(label + ' [' + what + '] ' + (t.match(new RegExp('.{0,40}(?:' + BAD_TEXT.source + ').{0,30}'))?.[0] ?? ''));
    if(what.startsWith('svg') && /NaN|Infinity/.test(attrsOf(s))) bad.push(label + ' [svg attribute] ' + attrsOf(s).match(/.{0,40}(?:NaN|Infinity).{0,30}/)?.[0]);
  }
}
test('Cycles: no label, sentence or SVG text from an earlier link prints Infinity, NaN or an exponent over the hostile set', () => {
  const bad = [];
  for(const t of HOSTILE) for(const [key, tpl] of CYC){
    const lines = {...CBASE}; if(key) delete lines[key];
    const src = Object.values(lines).join('\n') + '\n' + tpl.replace('{T}', t);
    const o = fromSource(src), parts = {};
    if(o){
      const R = runLife(o.p), k = ctx.colors, C = {ink: k.ink, muted: k.muted, bg: k.bg, line: k.border, hair: k.track, accent: k.accent, accentInk: k.accent};
      parts.svg = toSVG(scene(R, restingView(R, 0), {width: 800, height: 460, C, P: palette(false), measure: ctx.measure})); parts.md = markdown(R, 0, 'x'); parts.verdict = summary(R, 0);
    }
    check('cycles ' + tpl.replace('\n', ' ') + ' ' + t, src, parts, bad);
  }
  assert.deepEqual(bad, []);
});
test('Risk: no label, sentence or SVG text from an earlier link prints Infinity, NaN or an exponent over the hostile set', () => {
  const bad = [];
  for(const t of HOSTILE) for(const tpl of RISK){
    const src = tpl.replace('{T}', t), o = rfrom(src), parts = {};
    if(o){
      const R = runDeal(o.p, o.pin), k = ctx.colors, C = {ink: k.ink, muted: k.muted, bg: k.bg, line: k.border, hair: k.track, accent: k.accent, accentInk: k.accent};
      for(const r of [.01, .1, .5, .99]){ parts['svg' + r] = RI.toSVG(RI.scene(R, RI.restingView(R, r), {width: r < .5 ? 800 : 360, height: 400, C, P: RI.palette(false), measure: ctx.measure})); parts['md' + r] = RI.markdown(R, r, 'x'); }
    }
    check('risk ' + tpl.replace('\n', ' ') + ' ' + t, src, parts, bad);
  }
  assert.deepEqual(bad, []);
});
