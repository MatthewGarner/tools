/* /signal-vs-noise renderers — pure SVG strings. The play GRID shows only
   quarters ≤ turn and no truth markers (the game's integrity, tested by
   byte-invariance). The COLLAPSE is the verdict artefact: all six on one shared
   band, acts ringed, the real signal walking out of the band, true-mean ticks. */
import {esc} from '../assets/svg.js';
import {SANS, SERIF, FIG, txt, useFace} from './face.js';
import {svgVerdict} from '../assets/verdict-svg.js';
import {verdict} from './engine.js';

const f1 = n => (Math.round(n * 10) / 10).toString();

/* map a value to y within a plot of height h (domain 0..hiDomain) */
const yMap = (v, top, h, lo, hi) => top + (h) * (1 - (v - lo) / (hi - lo));

function bandRect(x, w, top, h, c, lo, hi, band){
  const yt = yMap(band.hi, top, h, lo, hi), yb = yMap(band.lo, top, h, lo, hi);
  return '<rect x="' + f1(x) + '" y="' + f1(yt) + '" width="' + f1(w) + '" height="' + f1(yb - yt) +
    '" fill="' + c.muted + '" fill-opacity="0.12"/>';
}

/* ---------- the play grid ---------- */
export function renderGrid(s, c, {turn = s.quarters - 1, calls = [], cols = 3, width} = {}){
  useFace();
  const gap = 40, rowGap = 28;
  // cardW: 230 for the width-less default; otherwise the columns fill `width`, clamped so they neither shrink below 230 nor
  // stretch past 440. One column (phone, any coarse pointer) takes the whole width up to 560, so the SVG is drawn at the size
  // it is shown and its 44px buttons and 14px labels are not scaled.
  const one = cols === 1;
  const cardW = width == null ? 230 : Math.round(Math.max(230, Math.min(one ? 560 : 440, (width - gap * (cols - 1)) / cols)));
  // The decision buttons follow the control kit: 45px, so the half-pixel inset leaves a full 44px target, 14px sentence case.
  const btnH = 45, top = 32, chH = 56, cardH = top + 14 + chH + 14 + btnH;
  const W = cols * cardW + gap * (cols - 1);
  const rows = Math.ceil(s.people / cols);
  const gridTop = 74;
  const HT = gridTop + rows * cardH + (rows - 1) * rowGap + 2;
  // y-domain from ONLY the visible quarters (never future) so the grid can't leak
  const visible = [];
  for(let p = 0; p < s.people; p++) for(let q = 0; q <= turn; q++) visible.push(s.shown[p][q]);
  const lo = Math.max(0, Math.min(s.band.lo, ...visible) - 2);
  const hi = Math.max(s.band.hi, ...visible) + 2;
  const acted = new Set(calls.map(x => x.person + ':' + x.quarter));
  const parts = [];
  parts.push(txt(0, 24, 'Quarter ' + (turn + 1) + ' of ' + s.quarters, 28, c.ink, {family: SERIF, weight: 400}));
  parts.push(txt(0, 48, 'Features shipped by each person', 14, c.muted));
  parts.push(txt(W, 24, calls.length + (calls.length === 1 ? ' investigation' : ' investigations'), 14, c.muted, {anchor: 'end'}));

  for(let p = 0; p < s.people; p++){
    const col = p % cols, row = Math.floor(p / cols);
    const cx = col * (cardW + gap), cy = gridTop + row * (cardH + rowGap);
    const now = s.shown[p][turn];
    parts.push('<path d="M' + f1(cx) + ' ' + f1(cy + 0.5) + 'h' + f1(cardW) + '" stroke="' + c.border + '"/>');
    parts.push(txt(cx, cy + top, s.names[p], 24, c.ink, {family: SERIF, weight: 400}));
    parts.push(txt(cx + cardW, cy + top, String(now), 20, c.ink, {weight: 600, anchor: 'end'}));
    // mini run-chart quarters 0..turn; the end points sit inside the band so their dots are whole
    const chTop = cy + top + 14, chL = cx + 10, chW = cardW - 20;
    parts.push(bandRect(cx, cardW, chTop, chH, c, lo, hi, s.band));
    const xq = q => chL + (turn < 1 ? chW / 2 : q / turn * chW);
    const pts = [];
    for(let q = 0; q <= turn; q++) pts.push(f1(xq(q)) + ',' + f1(yMap(s.shown[p][q], chTop, chH, lo, hi)));
    parts.push('<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + c.muted + '" stroke-width="1.5"/>');
    for(let q = 0; q <= turn; q++){
      const last = q === turn;
      parts.push('<circle cx="' + f1(xq(q)) + '" cy="' + f1(yMap(s.shown[p][q], chTop, chH, lo, hi)) +
        '" r="' + (last ? 4 : 2) + '" fill="' + (last ? c.accent : c.muted) + '"/>');
    }
    // act / hold targets for THIS quarter (app wires the clicks via data-*)
    const bt = cy + cardH - btnH, bw = (cardW - 8) / 2;
    const on = acted.has(p + ':' + turn);
    parts.push('<g role="radiogroup" aria-label="Decision for ' + esc(s.names[p]) + ', quarter ' + (turn + 1) + '">');
    parts.push(btn(cx, bt, bw, btnH, 'talk', p, turn, on, c));
    // radio state and visual emphasis are separate: leave is the checked option
    // whenever you haven't called, but only INVESTIGATE ever wears the fill:
    // it means "you acted on this one", never "you have done nothing yet".
    parts.push(btn(cx + bw + 8, bt, bw, btnH, 'leave', p, turn, false, c, !on));
    parts.push('</g>');
  }
  return interactiveSvg(W, HT, c, parts.join(''), 'Signal vs noise: quarter ' + (turn + 1));
}

function btn(x, y, w, h, act, person, quarter, on, c, checked = on){
  const label = act === 'talk' ? 'Investigate' : 'Leave as is';
  const fill = on ? c.accent : 'none', stroke = on ? c.accent : c.border, ink = on ? c.bg : c.ink;
  return '<g data-act="' + act + '" data-person="' + person + '" data-quarter="' + quarter + '" role="radio" aria-checked="' + checked + '" aria-label="' + label + '" tabindex="0">' +
    '<rect x="' + f1(x + 0.5) + '" y="' + f1(y + 0.5) + '" width="' + f1(w - 1) + '" height="' + (h - 1) + '" fill="' + fill +
    '" pointer-events="all" stroke="' + stroke + '"/>' + txt(x + w / 2, y + h / 2 + 5, label, 14, ink, {weight: 500, anchor: 'middle'}) + '</g>';
}

/* The play grid has real keyboard decisions inside it, so it must not carry
   role=img: that makes an accessibility-tree leaf and hides its radio children. */
function interactiveSvg(W, H, c, inner, label){
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + Math.round(H) +
    '" viewBox="0 0 ' + W + ' ' + Math.round(H) + '" font-family="' + SANS + '"' + FIG + ' role="group" aria-label="' + esc(label) + '">' +
    '<rect width="' + W + '" height="' + Math.round(H) + '" fill="' + c.bg + '"/>' + inner + '</svg>';
}

/* ---------- the collapse / verdict artefact ---------- */
// width-aware: narrow (<520) is the phone RELAYOUT (re-wrapped for 356px, not a
// shrink or a pan), wide (>=900) opens the chart to the full container so the six
// noise-walks separate, and everything in between (incl. no width) is the 760 layout.
// Exports always pass the wide artefact (app.js's getSvg pins {width: 1088}); the page passes pad 0, so the figure lines up with it.
export function renderCollapse(s, c, calls = [], {width, pad, copyTap, intent} = {}){
  useFace(intent);
  const w = width ?? 760;
  const narrow = w < 520;          // phone: pinned 356 layout, byte-identical to before
  const wide = w >= 900;           // desktop-wide: chart opens; prose stays capped
  const W = narrow ? 356 : Math.min(1376, Math.max(760, Math.round(w))), PAD = pad ?? (narrow ? 16 : 24);
  const vFont = narrow ? 26 : wide ? 36 : 28;
  // the headline and the body prose wrap by CHARACTERS, not by the chart's width, so both keep a reading measure
  const vWrap = narrow ? 32 : wide ? 72 : 62;
  const bodyWrap = narrow ? 46 : 95, body = narrow ? 14 : 15, lead = narrow ? 20 : 22;
  const v = verdict(s, calls);
  const parts = [];
  let y = PAD ? 34 : 20;
  /* Swiss 6b anatomy: VERDICT kicker + the display line with exactly one
     brand-coloured figure (the conversations you opened). This artefact wraps by
     CHARACTERS — its width comes from the container, never a text measurer, and
     the goldens must stay deterministic — so the shared block is given the same
     char-count metric the body prose below uses (measure = length, width =
     vWrap chars). Height is returned, so the chart follows the wrap. */
  const V = svgVerdict({x: PAD, y, width: vWrap, line: v.line, fig: v.fig, copyTap: !!copyTap,
    ink: c.ink, muted: c.muted, brandText: c.brandText || c.ink, font: SERIF, numberFont: SERIF,
    measure: t => t.length, size: vFont});
  parts.push(V.svg);
  y += V.height + (narrow ? 2 : 6);
  for(const line of wrap('Features shipped by each person. Each ring marks one of your investigations.', narrow ? 46 : 95)){
    parts.push(txt(PAD, y, line, 14, c.muted)); y += 20;
  }

  // the shared collapse chart
  const chTop = y, chH = narrow ? 190 : Math.max(200, Math.min(320, Math.round(W * 0.24)));
  // the names sit at the end of their lines, in a margin of their own; 8px each side keeps the rings whole
  const chL = PAD + 8, chW = W - PAD * 2 - 8 - (narrow ? 40 : 56);
  const lo = Math.max(0, Math.min(s.band.lo, ...s.shown.flat()) - 2);
  const hi = Math.max(s.band.hi, ...s.shown.flat()) + 2;
  parts.push(bandRect(PAD, chL + chW + 8 - PAD, chTop, chH, c, lo, hi, s.band));
  const xq = q => chL + q / (s.quarters - 1) * chW;
  const acted = new Set(calls.map(x => x.person + ':' + x.quarter));
  for(let p = 0; p < s.people; p++){
    const isSig = p === s.signalPerson;
    const col = isSig ? c.err : c.muted;
    const pts = s.shown[p].map((val, q) => f1(xq(q)) + ',' + f1(yMap(val, chTop, chH, lo, hi)));
    parts.push('<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + col + '" stroke-width="' +
      (isSig ? 2.2 : 1.1) + '" opacity="' + (isSig ? 0.95 : 0.5) + '"/>');
    for(let q = 0; q < s.quarters; q++){
      parts.push('<circle cx="' + f1(xq(q)) + '" cy="' + f1(yMap(s.shown[p][q], chTop, chH, lo, hi)) + '" r="' +
        (isSig ? 2.4 : 1.6) + '" fill="' + col + '"/>');
      if(acted.has(p + ':' + q))
        parts.push('<circle cx="' + f1(xq(q)) + '" cy="' + f1(yMap(s.shown[p][q], chTop, chH, lo, hi)) +
          '" r="5.5" fill="none" stroke="' + c.accent + '" stroke-width="1.6"/>');
    }
  }
  // names at the line ends, spread so that neighbours never touch
  const yOf = (p, q) => yMap(s.shown[p][q], chTop, chH, lo, hi), lastQ = s.quarters - 1, step = 15;
  const ends = s.names.map((name, p) => ({name, p, y: yOf(p, lastQ) + 4.5})).sort((a, b) => a.y - b.y);
  for(let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + step);
  let floor = chTop + chH + 4;
  for(let i = ends.length - 1; i >= 0; i--){ ends[i].y = Math.min(ends[i].y, floor); floor = ends[i].y - step; }
  for(const e of ends) parts.push(txt(f1(chL + chW + 14), f1(e.y), e.name, 13, e.p === s.signalPerson ? c.err : c.muted, {weight: e.p === s.signalPerson ? 600 : 400}));
  // two notes on the drawing, each with a halo of the page colour so a line may pass behind it
  const note = (x, ny, t, fill, opts) => txt(f1(x), f1(ny), t, 13, fill, opts).replace('<text ', '<text paint-order="stroke" stroke="' + c.bg + '" stroke-width="4" stroke-linejoin="round" ');
  parts.push(note(PAD, yMap(s.band.lo, chTop, chH, lo, hi) + 17, 'Shaded: routine variation', c.muted));
  if(s.signalPerson != null)
    parts.push(note(chL + chW, Math.max(...[2, 1, 0].map(b => yOf(s.signalPerson, lastQ - b))) + 20, 'The decline is a signal', c.err, {weight: 600, anchor: 'end'}));
  for(let q = 0; q < s.quarters; q++)
    parts.push(txt(f1(xq(q)), chTop + chH + 26, 'Q' + (q + 1), 13, c.muted, {anchor: q === 0 ? 'start' : 'middle'}));
  y = chTop + chH + 62;

  for(const line of wrap(v.coinFlip + ' investigations used a single point. ' + v.correctHolds +
    ' readings of random variation were left alone. If you move the target to each quarter’s number, the gap has about twice the variance (Deming’s funnel).', bodyWrap)){
    parts.push(txt(PAD, y, line, body, c.muted)); y += lead;
  }
  y += 8;
  for(const line of wrap('You can see this band only in a model. A real team has no band. Ask about each swing: is it a spike or a shift?', bodyWrap)){
    parts.push(txt(PAD, y, line, body, c.ink, {weight: 500})); y += lead;
  }
  return svg(W, y + PAD - 12, c, parts.join(''), esc(v.line));
}

function wrap(text, maxChars){
  const words = text.split(' '), out = []; let cur = '';
  for(const w of words){ if((cur + ' ' + w).trim().length > maxChars){ out.push(cur.trim()); cur = w; } else cur += ' ' + w; }
  if(cur.trim()) out.push(cur.trim());
  return out;
}

function svg(W, H, c, inner, label){
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + Math.round(H) +
    '" viewBox="0 0 ' + W + ' ' + Math.round(H) + '" font-family="' + SANS + '"' + FIG + ' role="img" aria-label="' + esc(label) + '">' +
    '<rect width="' + W + '" height="' + Math.round(H) + '" fill="' + c.bg + '"/>' + inner + '</svg>';
}
