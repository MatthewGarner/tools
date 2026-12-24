/* What every Bets surface opens with: the title, the answer in one sentence, and the portfolio's two outcome ranges
   on one shared scale. The board, the quadrant and the slide draw this same block, so a figure sits in the same
   place and reads in the same words wherever it is seen. Pure: no DOM. */
import {resolveVerdict} from '../assets/verdict-core.js';
import {svgVerdict} from '../assets/verdict-svg.js';
import {esc} from '../assets/svg.js';
import {SANS, SERIF, MONO_FONT, txt} from './face.js';
import {railLabels} from './labels.js';
import {measuredLines} from './layout.js';
import {pv, amount, lossText, lossIsHigh, p50Text, meanv, tailv, averageText, headline, concentrationLine, togetherNote, signNote} from './format.js';

const r2 = n => Math.round(n * 100) / 100;
/* an element whose value comes from the simulation carries data-mc: the page dims exactly these while a run is pending */
export const mc = s => s.replace(/^<([a-z]+)/, '<$1 data-mc=""');
export const tone = (pf, c) => lossIsHigh(pf) ? c.err : c.ink;

/* Title, answer, supporting lines. `verdict:` in the source replaces the answer and the tool's own supporting
   lines; `verdict: off` leaves the title to lead. */
export function heading({model, conditions, concentration, facts, x, width, top, narrow, c, measure, titleSize, size, noteSize = 13, scale = 1}){
  const own = headline(conditions.baseline.result, conditions.stress.result);
  const said = resolveVerdict(model.verdict, own), answer = said.line ? said : null, auto = model.verdict == null;
  const lead = answer ? titleSize : Math.round(titleSize * 1.35), out = [];
  const aside = !narrow && facts ? measure(facts, noteSize + 'px ' + SANS) + 32 : 0;
  let y = top;
  for(const line of measuredLines(model.title || 'Bets board', '400 ' + lead + 'px ' + SERIF, width - aside, measure)){
    out.push('<text data-bets-title-line="" x="' + x + '" y="' + y + '" font-family="' + SERIF + '" font-size="' + lead +
      '" font-weight="400" fill="' + (answer ? c.muted : c.ink) + '">' + esc(line) + '</text>');
    y += Math.round(lead * 1.18);
  }
  if(aside) out.push(txt(x + width, top, facts, noteSize, c.muted, {anchor: 'end'}));
  if(answer){
    const fig = auto && lossIsHigh(conditions.baseline.result) ? c.err : c.brandText || c.accentInk;
    const block = svgVerdict({x, y: y + 2, width, line: answer.line, fig: answer.fig, ink: c.ink, muted: c.muted, brandText: fig,
      font: String(SERIF), measure, size: size / scale, scale});
    out.push('<g data-bets-answer=""' + (auto ? ' data-mc=""' : '') + '>' + block.svg + '</g>');
    y += 2 + block.height;
  }
  const notes = auto ? [[concentrationLine(concentration), c.status?.risk || c.err, 600],
    [[signNote(conditions.baseline.result), togetherNote(conditions.baseline.result, conditions.stress.result)].filter(Boolean).join(' '), c.muted, 400]] : [];
  if(narrow && facts) notes.unshift([facts, c.muted, 400]);
  for(const [line, fill, weight] of notes){
    if(!line) continue;
    for(const row of measuredLines(line, weight + ' ' + noteSize + 'px ' + SANS, Math.min(width, 820 * scale), measure)){
      out.push(mc(txt(x, y + 4, row, noteSize, fill, {weight}))); y += noteSize + 5;
    }
  }
  return {svg: out.join(''), y};
}

export const factsLine = ({totalStake, flagged = 0, bets, unit}) => ['Total stake ' + amount(totalStake),
  bets == null ? '' : bets + (bets === 1 ? ' bet' : ' bets'), flagged ? flagged + ' flagged' : ''].filter(Boolean).join(' · ') +
  (unit ? ' · All figures ' + unit : '');

/* the portfolio median: one notch, or two joined by a hairline when it falls in an empty stretch of outcomes */
function medianNotches(pf, xOf, y1, y2, stroke, width){
  const tick = v => '<line data-mc="" x1="' + r2(xOf(v)) + '" y1="' + r2(y1) + '" x2="' + r2(xOf(v)) + '" y2="' + r2(y2) + '" stroke="' + stroke + '" stroke-width="' + width + '"/>';
  if(!pf.split) return tick(pf.p50);
  const ym = r2((y1 + y2) / 2);
  return '<line data-median-split="" data-mc="" x1="' + r2(xOf(pf.split.lo)) + '" y1="' + ym + '" x2="' + r2(xOf(pf.split.hi)) + '" y2="' + ym +
    '" stroke="' + stroke + '" stroke-width="1"/>' + tick(pf.split.lo) + tick(pf.split.hi);
}

/* One row for each reading. Both share one scale, so the second range can be compared with the first by eye.
   `k` scales the type for the slide. */
export function outcomeSection({conditions, x0, x1, y, narrow, c, measure, previous = null, k = 1}){
  const out = [], small = Math.round(12 * k), label = Math.round(14 * k), big = Math.round((narrow ? 22 : 24) * k);
  const items = [conditions.baseline, conditions.stress], known = items.map(item => item.result).filter(Boolean);
  if(previous) known.push(previous);
  const lo = Math.min(0, ...known.map(pf => pf.p10)), hi = Math.max(1, ...known.map(pf => pf.p90));
  const labelW = narrow ? x1 - x0 : Math.round(Math.min(260 * k, (x1 - x0) * .25));
  const lossX = x0 + labelW + 20, rail0 = narrow ? x0 : lossX + Math.round(104 * k), sideW = known.some(averageText) ? Math.round(172 * k) : 0;
  const rail1 = narrow ? x1 : x1 - sideW - 8;
  const at = v => rail0 + (v - lo) / (hi - lo || 1) * (rail1 - rail0);
  const rule = (ry, strong) => out.push('<line x1="' + x0 + '" y1="' + r2(ry) + '" x2="' + x1 + '" y2="' + r2(ry) + '" stroke="' + (strong ? c.ink : c.border) + '"' + (strong ? ' stroke-opacity="0.8"' : '') + '/>');
  const rail = (pf, ry, fill, dashed) => {
    out.push('<line x1="' + r2(rail0) + '" y1="' + r2(ry) + '" x2="' + r2(rail1) + '" y2="' + r2(ry) + '" stroke="' + c.border + '"/>');
    if(lo < 0) out.push('<line x1="' + r2(at(0)) + '" y1="' + r2(ry - 9) + '" x2="' + r2(at(0)) + '" y2="' + r2(ry + 9) + '" stroke="' + c.muted + '" stroke-dasharray="2 2"/>');
    out.push('<rect data-mc="" x="' + r2(at(pf.p10)) + '" y="' + r2(ry - 4) + '" width="' + r2(Math.max(1, at(pf.p90) - at(pf.p10))) + '" height="8" fill="' + fill + '" fill-opacity="' + (dashed ? 0.12 : 0.55) + '"' +
      (dashed ? ' stroke="' + fill + '" stroke-dasharray="3 2"' : '') + '/>');
    out.push(medianNotches(pf, at, ry - 9, ry + 9, dashed ? fill : c.ink, 2));
    const labels = railLabels([{key: 'P10', valueText: pv(pf, pf.p10), x: at(pf.p10)},
      {key: 'P50', valueText: p50Text(pf), x: at(pf.split ? (pf.split.lo + pf.split.hi) / 2 : pf.p50)},
      {key: 'P90', valueText: pv(pf, pf.p90), x: at(pf.p90)}],
      {x0: rail0, x1: rail1, measure, font: small + 'px ' + MONO_FONT, zero: lo < 0 ? {x: at(0)} : null});
    for(const l of labels.labels) out.push(mc(txt(l.x, ry + 12 + small + l.row * (small + 2), l.text, small, /P50/.test(l.key) ? c.ink : c.muted,
      {anchor: l.anchor, mono: true, weight: /P50/.test(l.key) ? 700 : undefined})));
    return ry + 12 + small + (labels.rows - 1) * (small + 2);
  };
  if(!known.length || !conditions.baseline.result){
    rule(y, true);
    out.push(conditions.pending ? mc(txt(x0, y + 26, 'Portfolio outcome …', label, c.muted, {weight: 650}))
      : txt(x0, y + 26, 'Portfolio outcome not available', label, c.err, {weight: 650}));
    if(conditions.pending) return {svg: out.join(''), y: y + 44};
    y += 46;
    for(const line of measuredLines('No scoreable bets. Correct invalid or missing stake, odds and payoff terms.', small + 'px ' + SANS, x1 - x0, measure)){ out.push(txt(x0, y, line, small, c.muted)); y += small + 4; }
    return {svg: out.join(''), y: y + 8};
  }
  items.forEach((item, index) => {
    const pf = item.result;
    rule(y, !index);
    out.push('<g data-condition-receipt="" data-condition="' + item.key + '">');
    let left = y + Math.round(24 * k), bottom;
    out.push(txt(x0, left, item.label, label, c.ink, {weight: 650}));
    const share = pf ? lossText(pf) : 'Not available';
    if(narrow) out.push('<text data-mc="" x="' + x1 + '" y="' + left + '" text-anchor="end" font-size="' + small + '" fill="' + c.muted + '"><tspan font-size="' + big + '" font-weight="650" fill="' + (pf ? tone(pf, c) : c.muted) + '">' + esc(share) + '</tspan>' + (pf ? ' lose money' : '') + '</text>');
    else {
      out.push(mc(txt(lossX, y + Math.round(30 * k), share, pf ? big : label, pf ? tone(pf, c) : c.muted, {weight: 650})));
      if(pf) out.push(txt(lossX, y + Math.round(30 * k) + small + 6, 'lose money', small, c.muted));
    }
    for(const line of measuredLines(item.condition, small + 'px ' + SANS, labelW, measure)){ left += small + 5; out.push(txt(x0, left, line, small, c.muted)); }
    bottom = left;
    if(pf){
      const ry = narrow ? left + 24 : y + Math.round(24 * k);
      bottom = Math.max(bottom, rail(pf, ry, index ? c.muted : c.accent, !!index));
      if(averageText(pf)){
        const pairs = [['Average', meanv(pf)], ['Worst 5% average', tailv(pf)]];
        if(narrow){
          bottom += small + 7;
          for(const line of measuredLines(pairs.map(p => p.join(' ')).join(' · '), small + 'px ' + SANS, x1 - x0, measure)){ out.push(mc(txt(x0, bottom, line, small, c.muted))); bottom += small + 4; }
          bottom -= small + 4;
        } else pairs.forEach(([name, value], i) => out.push(txt(x1 - Math.round(52 * k), y + Math.round(24 * k) + 4 + i * (small + 7), name, small, c.muted, {anchor: 'end'}),
          mc(txt(x1, y + Math.round(24 * k) + 4 + i * (small + 7), value, small, c.ink, {anchor: 'end', mono: true, weight: 600}))));
      }
    }
    out.push('</g>');
    y = Math.max(bottom + Math.round(16 * k), narrow ? 0 : y + Math.round(62 * k));
  });
  /* the snapshot's own range, faint, on the same scale */
  if(previous){
    rule(y);
    out.push(txt(x0, y + 24, 'Snapshot P10–P90', label, c.muted, {weight: 600}));
    const ry = narrow ? y + 42 : y + 20;
    y = rail(previous, ry, c.muted, true) + 14;
  }
  return {svg: out.join(''), y};
}
