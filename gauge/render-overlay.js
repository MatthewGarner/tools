/* model + per-question stats → overlay SVG string. Pure; colours from ctx only. */
import {esc, tint, wrapText} from '../assets/svg.js';
import {SANS, SERIF, MONO_FONT, FIG, useFace} from './face.js';
import {clipLines} from '../assets/clip-lines.js';
import {fmt} from '../assets/series.js';
import {chartColors} from '../assets/accent.js';

import {verdictOf, delphiVerdictOf, ordinal} from './engine.js';
import {svgVerdict} from '../assets/verdict-svg.js';
import {resolveVerdict} from '../assets/verdict-core.js';
import {displayTitle} from './parse.js';

const WIDE_W = 960, NARROW = 520, MIN_W = 300;   // 300 floor matches bets' narrow clamp
const ROW_H = 24, DOT_STEP = 13, DOT_R = 5.5;

/* On screen the text should land near its real size: a phone or a middling pane is drawn at the width it has, a wide stage
   on a wider sheet. Exports pass nothing and get WIDE_W. */
export const overlayWidth = el => {
  const w = el.clientWidth;
  return !w || w >= WIDE_W && w < 1180 ? undefined : w >= 1180 ? 1240 : Math.max(w, 200);
};

/* keep a centred label inside the chart plane (narrow-only guard) */
const clampX = (x, halfW, cw) => Math.max(halfW, Math.min(cw - halfW, x));

function niceTicks(lo, hi, target = 4){
  const span = (hi - lo) || Math.abs(hi) || 1;
  const raw = span / target;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm >= 7.5 ? 10 : norm >= 3.5 ? 5 : norm >= 1.5 ? 2 : 1) * mag;
  const out = [];
  for(let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(v);
  return out;
}

/* Each panel builder returns {h, body} with body in panel-local coords.
   `narrow` (and `wrapW` for messages) is the phone relayout: guarded branches
   only — the wide output stays byte-identical. */
function messagePanel(msg, c, wrapW, measure){
  const lines = wrapW ? wrapText(msg, '15px ' + SANS, wrapW, measure) : [msg];
  return {h: 26 + (lines.length - 1) * 20, body: lines.map((t, i) =>
    '<text x="0" y="' + (17 + i * 20) + '" font-size="15" fill="' + c.muted + '">' + esc(t) + '</text>').join('')};
}

function rangePanel(q, s, cw, c, dl, narrow, measure){
  const named = s.rows.some(r => r.name);
  const labelW = named ? Math.min(narrow ? 96 : 150, Math.max(...s.rows.map(r => (r.name || '').length)) * 7 + 14) : 0;
  const x0 = labelW, x1 = cw;
  let lo = s.pooled.lo, hi = s.pooled.hi;
  if(dl && dl.prev && dl.prev.pooled){          // scale must cover round 1 too
    lo = Math.min(lo, dl.prev.pooled.lo);
    hi = Math.max(hi, dl.prev.pooled.hi);
  }
  if(lo === hi){ lo -= 1; hi += 1; }
  const padSpan = (hi - lo) * 0.05;
  lo -= padSpan; hi += padSpan;
  const X = v => x0 + (v - lo) / (hi - lo) * (x1 - x0);
  const rowsTop = s.overlap ? 20 : 4;
  const extraRows = dl ? 2 : 0;
  const axisY = rowsTop + (s.rows.length + extraRows) * ROW_H + 8;
  const parts = [];
  if(s.overlap){
    parts.push('<rect x="' + X(s.overlap.lo) + '" y="' + rowsTop + '" width="' +
      Math.max(2, X(s.overlap.hi) - X(s.overlap.lo)) + '" height="' + (axisY - rowsTop) +
      '" fill="' + tint(c.status.done) + '"/>');
    const gLabel = 'Everyone includes ' + fmt(s.overlap.lo) + '–' + fmt(s.overlap.hi) + (q.unit ? ' ' + q.unit : '');
    const gx = clampX(X((s.overlap.lo + s.overlap.hi) / 2),
      measure(gLabel, '600 13px ' + SANS) / 2, cw);
    parts.push('<text x="' + gx + '" y="' + (rowsTop - 6) +
      '" text-anchor="middle" font-size="13" font-weight="600" fill="' + c.status.done + '">' + esc(gLabel) + '</text>');
  }
  s.rows.forEach((r, i) => {
    const y = rowsTop + i * ROW_H + ROW_H / 2;
    if(r.name) parts.push('<text x="' + (labelW - 10) + '" y="' + (y + 4) +
      '" text-anchor="end" font-size="13" fill="' + c.muted + '">' + esc(r.name) + '</text>');
    parts.push('<line x1="' + X(r.low) + '" y1="' + y + '" x2="' + X(r.high) + '" y2="' + y +
      '" stroke="' + c.accent + '" stroke-opacity=".4" stroke-width="5"/>');
    parts.push('<circle cx="' + X(r.mid) + '" cy="' + y + '" r="5" fill="' + c.accent + '"/>');
  });
  if(dl){
    const d = dl.d, prev = dl.prev;
    const py = rowsTop + s.rows.length * ROW_H + ROW_H / 2;
    if(d.pooledRange){
      parts.push('<line x1="' + X(d.pooledRange[0]) + '" y1="' + py + '" x2="' + X(d.pooledRange[1]) +
        '" y2="' + py + '" stroke="' + c.ink + '" stroke-width="5"/>');
      parts.push('<circle cx="' + X(d.pooledMid) + '" cy="' + py + '" r="5" fill="' + c.ink +
        '" stroke="' + c.bg + '" stroke-width="1.5"/>');
      parts.push('<text x="' + x1 + '" y="' + (py - 8) + '" text-anchor="end" font-size="13"' +
        ' font-weight="600" fill="' + c.ink + '">Pooled ' + fmt(d.pooledRange[0]) + '–' +
        fmt(d.pooledRange[1]) + (q.unit ? ' ' + esc(q.unit) : '') + '</text>');
    }
    if(prev && prev.pooled){
      const ry = py + ROW_H;
      parts.push('<line x1="' + X(prev.pooled.lo) + '" y1="' + ry + '" x2="' + X(prev.pooled.hi) +
        '" y2="' + ry + '" stroke="' + c.muted + '" stroke-width="1.5" stroke-dasharray="5 4"/>');
      parts.push('<text x="' + x1 + '" y="' + (ry - 8) + '" text-anchor="end" font-size="13" fill="' +
        c.muted + '">Round 1: ' + fmt(prev.pooled.lo) + '–' + fmt(prev.pooled.hi) + '</text>');
    }
  }
  parts.push('<line x1="' + x0 + '" y1="' + axisY + '" x2="' + x1 + '" y2="' + axisY +
    '" stroke="' + c.border + '"/>');
  /* the unit is said once, on the last tick; a label near an edge stays inside the drawing */
  const ticks = niceTicks(lo, hi, narrow ? 3 : 4);
  ticks.forEach((t, i) => {
    const label = fmt(t) + (q.unit && i === ticks.length - 1 ? ' ' + q.unit : '');
    parts.push('<text x="' + clampX(X(t), measure(label, '13px ' + SANS) / 2, cw).toFixed(1) + '" y="' + (axisY + 18) +
      '" text-anchor="middle" font-size="13" fill="' + c.muted + '">' + esc(label) + '</text>');
  });
  return {h: axisY + 24, body: parts.join('')};
}

function probPanel(s, cw, c, dl, narrow, measure){
  const X = v => v / 100 * cw;
  /* deterministic beeswarm: sorted dots stack upward within x-bins */
  const bins = new Map();
  const dots = s.rows.map(r => {
    const bin = Math.round(X(r.value) / DOT_STEP);
    const k = bins.get(bin) || 0;
    bins.set(bin, k + 1);
    return {x: X(r.value), stack: k};
  });
  const maxStack = Math.max(...dots.map(d => d.stack));
  const top = 16;                                       // room for the median label
  const baseY = top + (maxStack + 1) * DOT_STEP + 4;
  const axisY = baseY + 8;
  const parts = [];
  const mx = X(s.median);
  parts.push('<line x1="' + mx + '" y1="' + top + '" x2="' + mx + '" y2="' + axisY +
    '" stroke="' + c.ink + '" stroke-width="1.5"/>');
  const mLabel = (dl ? 'Pooled median ' : 'Median ') + Math.round(s.median) + '%';
  const mlx = clampX(mx, measure(mLabel, '600 13px ' + SANS) / 2, cw);
  parts.push('<text x="' + mlx + '" y="' + (top - 4) + '" text-anchor="middle" font-size="13"' +
    ' font-weight="600" fill="' + c.ink + '">' + mLabel + '</text>');
  for(const d of dots) parts.push('<circle cx="' + d.x + '" cy="' + (baseY - DOT_R - d.stack * DOT_STEP) +
    '" r="' + DOT_R + '" fill="' + c.accent + '" stroke="' + c.bg + '"/>');
  parts.push('<line x1="0" y1="' + axisY + '" x2="' + cw + '" y2="' + axisY + '" stroke="' + c.border + '"/>');
  for(const t of [0, 25, 50, 75, 100]) parts.push('<text font-family="' + MONO_FONT + '" x="' + X(t) + '" y="' + (axisY + 18) +
    '" text-anchor="' + (t === 0 ? 'start' : t === 100 ? 'end' : 'middle') + '" font-size="13" fill="' + c.muted + '">' + t + '%</text>');
  let h = axisY + 24;
  if(dl && dl.prev && dl.prev.rows && dl.prev.rows.length > 1){
    /* compact round-1 strip; replaces the camps annotation in delphi view */
    const p = dl.prev;
    const pmin = p.rows[0].value, pmax = p.rows[p.rows.length - 1].value;
    const sy = axisY + 44;                 // clear of the axis tick labels
    parts.push('<line x1="' + X(pmin) + '" y1="' + sy + '" x2="' + X(pmax) + '" y2="' + sy +
      '" stroke="' + c.muted + '" stroke-width="1.5" stroke-dasharray="5 4"/>');
    parts.push('<line x1="' + X(p.median) + '" y1="' + (sy - 4) + '" x2="' + X(p.median) +
      '" y2="' + (sy + 4) + '" stroke="' + c.muted + '" stroke-width="1.5"/>');
    parts.push('<text x="' + cw + '" y="' + (sy - 6) + '" text-anchor="end" font-size="13" fill="' +
      c.muted + '">Round 1: ' + Math.round(pmin) + '–' + Math.round(pmax) + '%, median ' +
      Math.round(p.median) + '%</text>');
    h = sy + 14;
  } else if(s.camps && !dl){
    for(const camp of [s.camps.lo, s.camps.hi]) parts.push('<text font-family="' + MONO_FONT + '" x="' +
      clampX(X(camp.center), measure(camp.n + ' here', '600 13px ' + MONO_FONT) / 2, cw) + '" y="' +
      (axisY + 38) + '" text-anchor="middle" font-size="13" font-weight="600" fill="' +
      c.status.risk + '">' + camp.n + ' here</text>');
    h = axisY + 44;
  }
  return {h, body: parts.join('')};
}

/* Confidence auction reveal: a bar per option (chip share; the conviction winner in full accent), the first-choice
   count with the most of them named, and a dot strip under each bar (one dot per person's allocation to that option,
   on a 0–100 scale). measure (not dl: chips are delphi-excluded). */
// Two people often give exactly the same number of chips. Keep their dots
// on the true scale and stack names that would otherwise be printed together.
function allocationDots(parts, values, rows, X, right, dy, c, measure){
  const ends = [];
  values.forEach(v => {
    const cx = X(v);
    parts.push('<circle cx="' + cx.toFixed(1) + '" cy="' + dy + '" r="3.5" fill="' + c.accent + '" fill-opacity=".7"/>');
  });
  values.map((v,k)=>({x:X(v),name:rows[k]?.name})).sort((a,b)=>a.x-b.x).forEach(({x,name})=>{
    if(!name)return;
    const half = measure(name,'13px ' + SANS)/2;
    const center = Math.max(half,Math.min(x,right-half));
    let lane = ends.findIndex(end=>end+8<=center-half);
    if(lane<0)lane=ends.length;
    ends[lane]=center+half;
    parts.push('<text x="' + center.toFixed(1) + '" y="' + (dy+16+lane*16) + '" text-anchor="middle" font-size="13" fill="' + c.muted + '">' + esc(name) + '</text>');
  });
  return ends.length * 16;
}

const votesText = (o, most) => o.votes + ' first choice' + (o.votes === 1 ? '' : 's') + (most ? ', the most' : '');

function chipsPanel(q, s, cw, c, measure, narrow){
  const named = s.rows.some(r => r.name);
  if(narrow){
    /* phone rows: label line (share + first-choice count right-anchored), then a
       full-width bar, then the allocation dot strip; SHOW OF HANDS on its own row */
    const X = v => Math.max(0, Math.min(100, v)) / 100 * cw;
    const parts = [];
    let yy = 0;
    s.perOption.forEach((o, j) => {
      const isConv = j === s.conviction, isStated = j === s.stated;
      const right = Math.round(o.share) + '% · ' + votesText(o, isStated);
      const rightW = measure(right, '600 13px ' + MONO_FONT);
      const labels = wrapText(o.option, '600 13px ' + SANS, Math.max(40, cw - rightW - 12), measure);
      labels.forEach((label, line) => parts.push('<text x="0" y="' + (yy + 11 + line * 15) + '" font-size="13" font-weight="600" fill="' + c.ink + '">' + esc(label) + '</text>'));
      parts.push('<text font-family="' + MONO_FONT + '" x="' + cw + '" y="' + (yy + 11) + '" text-anchor="end" font-size="13" font-weight="600" fill="' +
        (isConv ? c.accent : c.muted) + '">' + esc(right) + '</text>');
      const barY = yy + Math.max(18, labels.length * 15 + 3), barH = 14;
      const w = Math.max(2, o.share / 100 * cw);
      parts.push('<rect x="0" y="' + barY + '" width="' + w.toFixed(1) + '" height="' + barH + '" fill="' +
        (isConv ? c.accent : tint(c.accent)) + '"' + (isConv ? '' : ' stroke="' + c.accent + '"') + '/>');
      const dy = barY + barH + 11;
      const showNames = named && s.n <= 8;
      yy = dy + 8 + allocationDots(parts,o.allocs,showNames ? s.rows : [],X,cw,dy,c,measure);
      yy += 8;
    });
    let h = Math.max(26, yy - 6);
    if(s.abstentions){
      parts.push('<text x="0" y="' + (h + 4) + '" font-size="13" fill="' + c.muted + '">' +
        s.abstentions + ' gave equal chips to their top options</text>');
      h += 18;
    }
    return {h, body: parts.join('')};
  }
  const labelW = Math.min(260, Math.max(64, ...s.perOption.map(o => Math.min(260, measure(o.option, '600 13px ' + SANS) + 12))));
  const x0 = labelW, barW = cw - x0;
  const X = v => x0 + Math.max(0, Math.min(100, v)) / 100 * barW;
  const parts = [];
  let yy = 0;
  s.perOption.forEach((o, j) => {
    const labels = wrapText(o.option, '600 13px ' + SANS, labelW - 8, measure);
    const rowH = Math.max(46, labels.length * 15 + 31);
    const y = yy;
    const isConv = j === s.conviction, isStated = j === s.stated;
    const barY = y + 2, barH = 14;
    const w = Math.max(2, o.share / 100 * barW);
    labels.forEach((label, line) => parts.push('<text x="0" y="' + (barY + 11 + line * 15) + '" font-size="13" font-weight="600" fill="' + c.ink + '">' + esc(label) + '</text>'));
    parts.push('<rect x="' + x0 + '" y="' + barY + '" width="' + w.toFixed(1) + '" height="' + barH + '" fill="' +
      (isConv ? c.accent : tint(c.accent)) + '"' + (isConv ? '' : ' stroke="' + c.accent + '"') + '/>');
    parts.push('<text font-family="' + MONO_FONT + '" x="' + (x0 + w + 6).toFixed(1) + '" y="' + (barY + 11) + '" font-size="13" font-weight="600" fill="' + c.ink + '">' + Math.round(o.share) + '%</text>');
    const votesLabel = votesText(o, isStated);
    parts.push('<text font-family="' + MONO_FONT + '" x="' + cw + '" y="' + (barY + 11) + '" text-anchor="end" font-size="13"' + (isStated ? ' font-weight="600"' : '') + ' fill="' + (isStated ? c.ink : c.muted) + '">' + votesLabel + '</text>');
    const dy = barY + barH + 11;
    const namesH = allocationDots(parts,o.allocs,named && s.n <= 8 ? s.rows : [],X,cw,dy,c,measure);
    yy += Math.max(rowH, dy - y + namesH + 12);
  });
  let h = yy + 2;
  if(s.abstentions){
    parts.push('<text x="0" y="' + (h + 4) + '" font-size="13" fill="' + c.muted + '">' +
      s.abstentions + ' gave equal chips to their top options</text>');
    h += 18;
  }
  return {h, body: parts.join('')};
}


/* Ranking reveal: one row per option in POOLED order — place number, label, then a strip
   of k cells (place 1 at the left) whose fill strength is the share of the room that put
   the option at that place (Rank's result-row language: track cells, accent at stepped
   opacities, the count printed in the cell so no number rests on colour alone), then
   `mean 1.6 · 5 of 8 first`. An adjacent pair that under two thirds of the room agree on
   gets a risk-coloured bracket and `split 5–3` in the gap between its two rows. */
const RANK_STEPS = [[0.75, 1], [0.5, 0.7], [0.25, 0.45], [0, 0.22]];   // share above → fill opacity
const rankOpacity = share => (RANK_STEPS.find(([above]) => share > above) || [0, 0])[1];
const meanText = o => o.mean.toFixed(1);

function rankPanel(q, s, cw, c, measure, narrow){
  const k = q.options.length, n = s.n, parts = [];
  const track = c.track || c.border;
  const FONT = '600 13px ' + SANS;
  const numW = narrow ? 22 : 28;
  const gapRow = j => s.brackets.some(p => p.at === j) ? 20 : 8;
  let x0, cellW, labelW, rightX;
  if(narrow){
    x0 = numW;
    cellW = Math.floor((cw - x0 - 2 * (k - 1)) / k);
  } else {
    labelW = Math.min(230, Math.max(80, ...q.options.map(o => measure(o, FONT) + 12)));
    const rightW = Math.max(...s.perOption.map(o => measure('mean ' + meanText(o) + ' · ' + o.first + ' of ' + n + ' first', '13px ' + SANS))) + 4;
    x0 = numW + labelW + 12;
    cellW = Math.min(48, Math.floor((cw - x0 - rightW - 16 - 2 * (k - 1)) / k));
    rightX = x0 + k * cellW + 2 * (k - 1) + 16;
  }
  const stripW = k * cellW + 2 * (k - 1);
  let y = 0;
  /* place captions over the strip: 1st … kth */
  for(let p = 0; p < k; p++) parts.push('<text font-family="' + MONO_FONT + '" x="' + (x0 + p * (cellW + 2) + cellW / 2) + '" y="' + (y + 10) +
    '" text-anchor="middle" font-size="13" fill="' + c.muted + '">' + ordinal(p + 1) + '</text>');
  y += 16;
  const tops = [];
  s.order.forEach((j, pos) => {
    const o = s.perOption[j];
    const share = o.counts.map(v => v / n);
    const lines = wrapText(o.option, FONT, narrow ? cw - numW : labelW - 8, measure);
    const right = 'mean ' + meanText(o) + ' · ' + o.first + ' of ' + n + ' first';
    const top = y;
    tops.push(top);
    parts.push('<text font-family="' + MONO_FONT + '" x="0" y="' + (top + 13) + '" font-size="13" font-weight="700" fill="' + c.ink + '">' + (pos + 1) + '</text>');
    lines.forEach((t, i) => parts.push('<text x="' + numW + '" y="' + (top + 13 + i * 15) +
      '" font-size="13" font-weight="600" fill="' + c.ink + '">' + esc(t) + '</text>'));
    let stripY, rowH;
    if(narrow){
      const ry = top + 13 + lines.length * 15;
      parts.push('<text x="' + numW + '" y="' + (ry - 1) + '" font-size="13" fill="' + c.muted + '">' + esc(right) + '</text>');
      stripY = ry + 5;
      rowH = stripY - top + 18;
    } else {
      stripY = top + Math.max(0, (lines.length * 15 - 18) / 2);
      parts.push('<text x="' + rightX + '" y="' + (stripY + 13) + '" font-size="13" fill="' + c.muted + '">' + esc(right) + '</text>');
      rowH = Math.max(lines.length * 15 + 2, 18);
    }
    share.forEach((f, p) => {
      const cx = x0 + p * (cellW + 2);
      if(o.counts[p] === 0){
        parts.push('<rect x="' + cx + '" y="' + stripY + '" width="' + cellW + '" height="18" fill="' + track + '"/>');
        return;
      }
      const op = rankOpacity(f);
      parts.push('<rect x="' + cx + '" y="' + stripY + '" width="' + cellW + '" height="18" fill="' + c.accent +
        '" fill-opacity="' + op + '"/>');
      parts.push('<text font-family="' + MONO_FONT + '" x="' + (cx + cellW / 2) + '" y="' + (stripY + 13) + '" text-anchor="middle" font-size="13" font-weight="600" fill="' +
        (op >= 0.7 ? c.bg : c.ink) + '">' + o.counts[p] + '</text>');
    });
    y = top + rowH + gapRow(pos);
  });
  /* contested brackets in the gaps */
  s.brackets.forEach(pair => {
    const a = tops[pair.at], b = tops[pair.at + 1];
    const x = 8;
    parts.push('<path d="M' + (x + 3) + ' ' + (a + 19) + 'H' + x + 'V' + (b - 5) + 'H' + (x + 3) + '" fill="none" stroke="' + c.status.risk + '" stroke-width="1.5"/>');
    parts.push('<text x="' + numW + '" y="' + (b - 6) + '" font-size="13" font-weight="600" fill="' + c.status.risk + '">split ' +
      pair.agree + '–' + pair.against + '</text>');
  });
  y -= gapRow(k - 1) - 6;
  /* two camps: one line each, the camp's own pooled order, inside the panel */
  s.camps.forEach(camp => {
    const text = camp.size + ' people: ' + camp.order.map(j => q.options[j]).join(', ');
    const lines = wrapText(text, '13px ' + SANS, cw, measure);
    y += 6;
    lines.forEach((t, i) => parts.push('<text x="0" y="' + (y + 11 + i * 15) + '" font-size="13" fill="' + c.ink + '">' + esc(t) + '</text>'));
    y += lines.length * 15;
  });
  if(s.W != null){
    const small = 'agreement W ' + s.W.toFixed(2) + ' (0 = none, 1 = identical orders)';
    const lines = narrow ? wrapText(small, '13px ' + SANS, cw, measure) : [small];
    lines.forEach((t, i) => parts.push('<text x="0" y="' + (y + 11 + i * 14) + '" font-size="13" fill="' + c.muted + '">' + esc(t) + '</text>'));
    y += 6 + lines.length * 14;
  }
  return {h: y + 2, body: parts.join('')};
}

export function renderOverlay(model, stats, ctx, opts = {}){
  ctx = useFace(ctx, model);
  const c = chartColors(model, ctx), measure = ctx.measure;
  const delphi = opts.delphi || null, round1 = opts.round1 || null, sample = opts.sample === true;
  /* width-aware: exports and desktop never pass opts.width (960, byte-stable);
     the phone preview passes its container width and re-lays-out below 520 */
  const W = opts.width ? Math.max(MIN_W, Math.round(opts.width)) : WIDE_W;
  const narrow = W < NARROW;
  const PAD = narrow ? 16 : 28;
  /* with room, each question is read on the left and drawn on the right */
  const panelW = W - PAD * 2, side = W >= 760, leftW = side ? Math.min(380, Math.round(panelW * .3)) : panelW, cw = side ? panelW - leftW - 48 : panelW;
  const count = Math.max(0, ...stats.map(s => s.n));

  /* header */
  const head = [];
  const vv = resolveVerdict(model.verdict, delphi ? delphiVerdictOf(delphi) : verdictOf(stats));   // the author's `verdict:` wins
  const titleSize = vv.line ? (narrow ? 18 : 20) : 26, titleFont = '400 ' + titleSize + 'px ' + SERIF;
  let y = PAD + 12;
  /* title, then the answer. A long title wraps; past four lines it is cut at a word and ends in an ellipsis. */
  clipLines(wrapText(displayTitle(model, 'Group estimates'), titleFont, panelW, measure), 4, titleFont, panelW, measure).lines.forEach(t => {
    head.push('<text data-title-line="" x="' + PAD + '" y="' + y + '" font-family="' + SERIF +
      '" font-size="' + titleSize + '" font-weight="400" fill="' + (vv.line ? c.muted : c.ink) + '">' + esc(t) + '</text>');
    y += Math.round(titleSize * 1.2);
  });
  /* The finding is drawn into the artefact, so an export carries it wherever it is pasted: ink, with one coloured key figure. */
  if(vv.line){
    const size = narrow ? 28 : 36;
    const block = svgVerdict({x: PAD, y: y + 4, width: panelW, line: vv.line, fig: vv.fig,
      ink: c.ink, muted: c.muted, brandText: c.brandText || c.ink,
      font: SERIF, numberFont: SERIF, measure, size,
      edit: opts.edit ? {raw: model.verdict ?? ''} : undefined});
    head.push(block.svg);
    y += block.height + 4;   // height already clears the last baseline by one advance
  }
  /* what the answers are: the disclosure must stay readable on a phone and in an export */
  const note = (sample ? 'Sample data, not participant data. ' : delphi ? 'Delphi round 2. ' : '') +
    count + ' response' + (count === 1 ? '' : 's') + ' to ' + stats.length + ' question' + (stats.length === 1 ? '' : 's') + '.' +
    (delphi ? ' Round 1 answers stand where they were not revised.' : '');
  for(const t of wrapText(note, '14px ' + SANS, panelW, measure)){
    head.push('<text x="' + PAD + '" y="' + y + '" font-size="14" fill="' + (sample ? c.accent : c.muted) + '">' + esc(t) + '</text>');
    y += 19;
  }
  y += 5;

  /* panels */
  const parts = [];
  stats.forEach((s, i) => {
    const q = s.question;
    const qFont = '400 24px ' + SERIF, qLines = wrapText((i + 1) + '. ' + q.text, qFont, leftW, measure);
    const dl = delphi && s.kind !== 'empty' && s.kind !== 'single'
      ? {d: delphi[i], prev: round1 ? round1[i] : null} : null;
    const isMsg = s.kind === 'empty' || s.kind === 'single';
    const status = isMsg ? null
      : s.discuss ? ['Discuss', c.status.risk]
      : ['Aligned', c.status.done];
    const hLines = isMsg ? [] : wrapText(dl ? delphi[i].headline : s.headline, '15px ' + SANS, leftW, measure);
    const headH = (isMsg ? 0 : 26) + qLines.length * 28 + 2 + hLines.length * 20;
    const inner = isMsg ? messagePanel(s.headline, c, cw, measure)
      : q.type === 'chips' ? (dl ? messagePanel(delphi[i].headline, c, cw, measure)
        : chipsPanel(q, s, cw, c, measure, narrow))
      : q.type === 'rank' ? rankPanel(q, s, cw, c, measure, narrow)
      : q.type === 'range' ? rangePanel(q, s, cw, c, dl, narrow, measure)
      : probPanel(s, cw, c, dl, narrow, measure);
    const top = 14, gap = isMsg ? 6 : 22, chartX = side ? PAD + leftW + 48 : PAD, chartY = y + (side ? top + 6 : headH + gap);
    const panelH = Math.ceil(side ? Math.max(headH, inner.h + 6) + top + 18 : headH + gap + inner.h + 22);
    parts.push('<rect data-gauge-question-index="' + i + '" x="' + PAD + '" y="' + y + '" width="' + panelW + '" height="' + panelH +
      '" fill="none"/><path d="M' + PAD + ' ' + (y + .5) + 'h' + panelW + '" stroke="' + c.border + '"/>');
    let ty = y + top + 20;
    for(const lnText of qLines){
      parts.push('<text x="' + PAD + '" y="' + ty + '" font-family="' + SERIF + '" font-size="24" font-weight="400" fill="' +
        c.ink + '">' + esc(lnText) + '</text>');
      ty += 28;
    }
    if(status) parts.push('<text x="' + PAD + '" y="' + (ty - 3) + '" font-size="15" font-weight="600" fill="' + status[1] + '">' + status[0] + '</text>');
    hLines.forEach((t, k) => parts.push('<text x="' + PAD + '" y="' + (ty + 18 + k * 20) + '" font-size="15" fill="' + c.muted + '">' + esc(t) + '</text>'));
    parts.push('<g transform="translate(' + chartX + ',' + chartY + ')">' + inner.body + '</g>');
    y += panelH;
  });

  const H = Math.round(y + (narrow ? 0 : 8));
  /* pure display — no data-edit targets here, so a role="img" summary is
     safe (it never hides interactive descendants); the same headline is
     also mirrored as HTML next to this overlay (session.js/app.js) */
  const svgLabel = (sample ? 'Sample data, not participant data. ' : '') +
    displayTitle(model, 'Group estimates') + (vv.line ? ': ' + vv.line : '');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H +
    '" viewBox="0 0 ' + W + ' ' + H + '" font-family="' + SANS + '"' + FIG + ' role="img" aria-label="' +
    esc(svgLabel) + '">' +
    '<rect width="' + W + '" height="' + H + '" fill="' + c.bg + '"/>' +
    head.join('') + parts.join('') + '</svg>';
}
