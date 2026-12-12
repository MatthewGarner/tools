/* Bets palettes (2026-12-12): palette:, paper:, ink: or accent: repaint the board, the quadrant and the presentation, in the
   page, exports and embeds alike; a board with none keeps the colours it is handed. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parse} from '../parse.js';
import {simulate} from '../engine.js';
import {renderBoard} from '../render.js';
import {renderQuadrant, laneRamp} from '../render-quadrant.js';
import {renderBetsPresentation} from '../render-presentation.js';
import {SCHEMES, contrast} from '../../assets/schemes.js';

const colors = {ink: '#141b21', muted: '#5b6670', accent: '#c05621', accentInk: '#8e4a1e', bg: '#f7f8f6', card: '#ffffff',
  border: '#e2e5e1', err: '#b3403a', track: '#e7e9e5', status: {}, statusInk: {}};
const measure = (s, font) => { const m = /(\d+(?:\.\d+)?)px/.exec(font || ''); return String(s).length * (m ? +m[1] : 12) * 0.55; };
const BODY = 'Growth\n  Referral: stake 80, odds 40-60%, payoff 300-500\nCore\n  Pricing: stake 50, odds 50-70%, payoff 100-200\n' +
  'Ops\n  Billing: stake 40, odds 60-80%, payoff 90-150\nLabs\n  Voice: stake 30, odds 10-30%, payoff 200-600\n';
const run = (head, dark = false) => { const m = parse(head + BODY); const s = simulate(m);
  const ctx = {colors, measure, dark};
  return {m, ctx, board: renderBoard(m, s, ctx), quad: renderQuadrant(m, s, ctx), deck: renderBetsPresentation(m, s, {colors, measure})}; };
const paper = svg => /<rect[^>]*width="[\d.]+"[^>]*height="[\d.]+"[^>]*fill="(#[0-9a-fA-F]{6})"/.exec(svg)?.[1]?.toUpperCase();

test('with no colour chosen the board, quadrant and slide keep the colours they are handed', () => {
  const {board, quad, deck} = run('title: Q3\n');
  for(const svg of [board, quad, deck]) assert.ok(svg.includes(colors.bg), 'the handed paper is drawn');
  for(const svg of [board, quad, deck]) assert.ok(!svg.includes(SCHEMES.sage[0][0]), 'no palette paper appears');
});

test('a palette repaints the board, quadrant and slide with its own paper, light and dark', () => {
  for(const dark of [false, true]){
    const {board, quad} = run('palette: sage\n', dark), want = SCHEMES.sage[+dark][0].toUpperCase();
    assert.equal(paper(board), want, 'board paper' + (dark ? ' dark' : ''));
    assert.equal(paper(quad), want, 'quadrant paper' + (dark ? ' dark' : ''));
  }
  assert.ok(run('palette: ember\n').deck.includes(SCHEMES.ember[0][0]), 'the slide takes the palette paper');
});

test('quadrant lanes start from the palette accent, stay distinct and read at 3:1 on its paper', () => {
  for(const name of ['house', 'sage', 'ember', 'ocean', 'plain'])for(const dark of [false, true]){
    const {m, ctx} = run('palette: ' + name + '\n', dark);
    const painted = {...ctx, colors: {...ctx.colors, bg: SCHEMES[name][+dark][0]}};
    const lanes = laneRamp(m, painted).map(l => l.light);
    assert.equal(new Set(lanes).size, 4, name + ': four different lane hues');
    for(const h of lanes.slice(1)) assert.ok(contrast(h, painted.colors.bg) >= 3, name + (dark ? ' dark' : '') + ': ' + h + ' on its paper');
  }
  const {m, ctx, quad} = run('palette: plum\n');
  const lanes = laneRamp(m, {...ctx, colors: {...colors, accent: '#9D3E78'}}).map(l => l.light);
  assert.equal(lanes[0], '#9D3E78', 'the first group takes the palette accent');
  assert.ok(quad.includes('fill="' + lanes[1]) || quad.toLowerCase().includes(lanes[1].toLowerCase()), 'the second group is drawn in the second lane hue');
});

test('the parser keeps paper and ink and warns on an unknown palette or a bad colour', () => {
  const m = parse('palette: Ocean\npaper: #0F1B2D\nink: #F3F0E8\n' + BODY);
  assert.deepEqual([m.palette, m.paper, m.ink, m.warnings.length], ['ocean', '#0F1B2D', '#F3F0E8', 0]);
  const bad = parse('palette: neon\nink: white\n' + BODY);
  assert.deepEqual([bad.palette, bad.ink], ['', '']);
  assert.equal(bad.warnings.length, 2);
});
