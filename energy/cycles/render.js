/* Pure renderer: model + simulate() → SVG string. Two axis systems:
   bands 1–2 share one £/MWh axis with the τ line through both; band 3 is a
   years axis with the revenue fan + a slim state strip (SoH, budget) below.
   Ribbon = days (day-to-day variation); whisker on τ = beliefs. Both named
   on-canvas — a deck screenshot must not depend on a legend.
   XML discipline: txt()/esc() for content; hand-built tags use single-quoted
   attributes (numbers and escaped strings only inside them). */
import {esc, tint, wrapText, editTarget} from '../../assets/svg.js';
import {SANS, MONO_FONT, FIG, txt, useFace} from './face.js';
import {niceTicks, PALETTES, scheme} from '../../assets/series.js';
import {fmtUnit, fmtPrice, fmtRough, verdict, LEAVES_OUT, makeBase, above, N_BASE, DAYS, RUN, baseSeed, bindTenths, bindPercents} from './engine.js';
import {resolveVerdict} from '../../assets/verdict-core.js';
import {placeLabels} from './labels.js';
import {plainNum} from '../../assets/energy-number-form.js';
import {fitTitle} from '../../assets/energy-title-fit.js';

const bindPill = share => { const [w, e] = bindTenths(share); return 'binds in yr 1: warranty ' + w + '/10 · wear ' + e + '/10'; };
const numStr = v => plainNum(v);
/* the same grouping the receipt and the warnings use ("10,950"); display only, the edit targets keep the bare number */
const grp = s => String(s).replace(/^(-?\d+)/, d => d.replace(/\B(?=(\d{3})+(?!\d))/g, ','));
const group = v => grp(numStr(v));
const budgetLabel = cy => 'budget ' + group(cy.budget) + (cy.perDay != null ? ' (' + numStr(cy.perDay) + '/day)' : '');
/* the charge pill prints the line as written: £/MWh numbers, or "45% of spread" */
function chargeParts(model){
  const f = model.chargeForm;
  if(f) return {lo: numStr(f.lo), hi: numStr(f.hi), suffix: '% of spread'};
  return {lo: numStr(model.charge.lo), hi: numStr(model.charge.hi), suffix: ''};
}
/* the fade pill prints the line as written: per-cycle numbers, or "N% over M cycles" / "N% at M cycles" */
function fadeParts(model){
  const f = model.fadeForm;
  if(f) return {lo: numStr(f.lo), hi: numStr(f.hi), suffix: '% ' + f.kind + ' ' + numStr(f.cycles) + ' cycles'};
  return {lo: numStr(model.fade.lo * 100), hi: numStr(model.fade.hi * 100), suffix: '%'};
}

/* nice axis ticks: ≤6 steps of 1/2/5×10^k */

/* ribbon bins for a sorted base sample over [min,max] */
function bins(S, min, max, n = 64){
  const out = new Array(n).fill(0);
  for(const v of S.v) out[Math.max(0, Math.min(n - 1, Math.floor((v - min) / (max - min || 1) * n)))]++;
  const peak = Math.max(...out) || 1;
  return out.map(b => b / peak);
}

export function render(model, out, ctx, {edit = false} = {}){
  useFace(ctx);
  if(!out) return '';
  /* palette: names the chart's colours and accent: its accent role; with neither, the chart keeps the page's own */
  const pal = PALETTES[model.palette];
  const C = pal ? {...ctx.colors, ...scheme(pal[ctx.dark ? 'dark' : 'light'], !!ctx.dark)} : ctx.colors;
  const accent = model.accent || C.accent;
  const NARROW = 520;
  const isNarrow = !!(ctx.width && ctx.width < NARROW);
  const W = ctx.width ?? (ctx.slide ? 1280 : 1200);
  const x0 = isNarrow ? 48 : 300, x1 = W - 48;
  /* poster-embed: the frame owns the title and the threshold band's headline
     verdict (reused as its hero) — the second/augment bands' own verdicts stay,
     they're distinct content the frame doesn't repeat. */
  const showTitle = !!model.title;
  const titleLines = showTitle ? (isNarrow ? fitTitle(model.title, '700 18px ' + SANS, W - 72, ctx.measure) : fitTitle(model.title, '700 26px ' + SANS, W - 96, ctx.measure)) : [];
  const TOP = showTitle ? (isNarrow ? 34 + titleLines.length * 24 : 92 + (titleLines.length - 1) * 32) : 56, GAP = 18;
  const parts = [];
  const P = [];   // deferred: parts helper functions below push here then join

  /* base samples for the ribbons (illustrative day shapes; numbers come from out) */
  const base = makeBase(model, baseSeed(RUN.seed));
  const kMid = (1 / ((model.rte.lo + model.rte.hi) / 2) - 1) * ((model.charge.lo + model.charge.hi) / 2);
  /* shared £/MWh NET axis domain for bands 1–2 */
  const netMax = base.S1.v[base.S1.n - 1] - kMid;
  /* no threshold to draw (zero warranty budget, or no spread to earn): the axis follows the days alone */
  const noBar = !!(out.threshold.noBudget || out.threshold.noSpread);
  const axMin = 0, axMax = noBar ? netMax * 1.04 : Math.max(netMax * 1.04, out.threshold.p90 * 1.2);
  const vX = v => Math.max(x0, Math.min(x1, x0 + (v - axMin) / (axMax - axMin || 1) * (x1 - x0)));

  /* narrow mode: pills flow-wrap. `flow` (when on) overrides the passed x/y with a
     wrapping cursor so the existing call sites work unchanged in both modes. */
  const flow = {on: false, x: 44, y: 0, rows: 1};
  const MONO = '600 12px ' + MONO_FONT;
  const place = w => {   // returns [x,y] for a pill of width w, advancing the cursor
    if(!flow.on) return null;
    if(flow.x + w > W - 24 && flow.x > 44){ flow.x = 44; flow.y += 28; flow.rows++; }
    const at = [flow.x, flow.y]; flow.x += w + 8; return at;
  };
  const startFlow = y => { flow.on = true; flow.x = 44; flow.y = y; flow.rows = 1; };
  /* width-only calc (no draw), for pre-measuring wrapped row counts before heights */
  const pillW = label => ctx.measure(label, MONO) + 20;
  const KEY_GAP = 5;   // label to value: a fixed gap, never a measured trailing space (that measures near zero on some renders)
  const rangePW = (key, loS, hiS, suffix = '') => {
    const single = loS === hiS && suffix !== '!';
    return 20 + ctx.measure(key, MONO) + KEY_GAP + ctx.measure(loS + (single ? suffix : ''), MONO) + (single ? 0 : ctx.measure('..', MONO) + ctx.measure(hiS + suffix, MONO));
  };
  const flowRows = ws => { let x = 44, rows = 1; for(const w of ws){ if(x + w > W - 24 && x > 44){ x = 44; rows++; } x += w + 8; } return rows; };

  const pill = (x, y, label, opts = {}) => {
    const w = ctx.measure(label, MONO) + 20;
    const at = place(w); if(at){ x = at[0]; y = at[1]; }
    let attrs = '';
    if(edit && opts.field) attrs = ' data-edit=\'num\' data-line=\'' + opts.line +
      '\' data-raw=\'' + esc(opts.raw) + '\' data-field=\'' + opts.field + '\' style=\'cursor:text\'' +
      ' tabindex=\'0\' role=\'button\' aria-label=\'Edit ' + esc(label) + '\'';
    parts.push('<g' + attrs + '><rect x=\'' + x.toFixed(1) + '\' y=\'' + y + '\' width=\'' + w.toFixed(1) +
      '\' height=\'22\' rx=\'0\' fill=\'' + tint(opts.col || accent) + '\'/>' +
      txt(x + 10, y + 15, label, 12, opts.col || C.ink, {weight: 600}) + '</g>');
    return w + 8;
  };

  /* one capsule, two editable numbers: "key lo..hi" with lo/hi as separate targets */
  const rangePill = (x, y, key, loS, hiS, fieldBase, line, suffix = '') => {
    const rawLo = loS, rawHi = hiS; loS = grp(loS); hiS = grp(hiS);   // shown grouped; the edit targets keep the bare numbers
    const mono = '600 12px ' + MONO_FONT;
    const wKey = ctx.measure(key, mono) + KEY_GAP, wLo = ctx.measure(loS, mono),
      wDots = ctx.measure('..', mono), wHi = ctx.measure(hiS + suffix, mono);
    const single = loS === hiS && suffix !== '!';
    const w = 20 + wKey + (single ? ctx.measure(loS + suffix, mono) : wLo + wDots + wHi);   // a lone value carries its suffix
    const at = place(w); if(at){ x = at[0]; y = at[1]; }
    parts.push('<rect x=\'' + x.toFixed(1) + '\' y=\'' + y + '\' width=\'' + w.toFixed(1) +
      '\' height=\'22\' rx=\'0\' fill=\'' + tint(accent) + '\'/>');
    parts.push(txt(x + 10, y + 15, key, 12, C.muted, {weight: 600}));
    const gAttr = f => edit ? ' data-edit=\'num\' data-line=\'' + line + '\' data-raw=\'' + esc(f.raw) +
      '\' data-field=\'' + f.field + '\' style=\'cursor:text\' tabindex=\'0\' role=\'button\'' +
      ' aria-label=\'Edit ' + esc(key) + ' ' + (f.field.endsWith('Lo') ? 'low' : 'high') + ' value\'' : '';
    parts.push('<g' + gAttr({raw: rawLo, field: fieldBase + 'Lo'}) + '>' +
      txt(x + 10 + wKey, y + 15, loS + (single ? suffix : ''), 12, C.ink, {weight: 600}) + '</g>');
    if(!single){
      parts.push(txt(x + 10 + wKey + wLo, y + 15, '..', 12, C.muted, {weight: 600}));
      parts.push('<g' + gAttr({raw: rawHi, field: fieldBase + 'Hi'}) + '>' +
        txt(x + 10 + wKey + wLo + wDots, y + 15, hiS + suffix, 12, C.ink, {weight: 600}) + '</g>');
    }
    return w + 8;
  };
  const caption = (y, label) => parts.push(txt(44, y, label, 11.5, C.muted, {weight: 700, tracking: '.08em'}));
  /* PHONE STRUCTURE EDITS (edit && narrow only — desktop/export goldens untouched):
     a top-right ⋯ per band opens that band's add/remove-key menu; an absent
     optional band shows a dashed ＋ capsule instead of the plain prompt. Both are
     ≥44px tap targets; the ⋯ sits in the corner well clear of the bottom-anchored
     pill rows. */
  const cornerMenu = (y, band, line, label) => {
    if(!(edit && isNarrow)) return;
    const cx = W - 46, cy = y + 24;
    parts.push(editTarget(
      '<circle cx=\'' + cx + '\' cy=\'' + cy + '\' r=\'13\' fill=\'' + tint(accent) + '\'/>' +
      txt(cx, cy + 5, '⋯', 17, accent, {anchor: 'middle', weight: 700}),
      {x: W - 68, y: y + 2, w: 44, h: 44, bg: C.bg},
      {kind: 'cardmenu', line, extra: 'data-menu="" data-band="' + band + '"', label: 'Edit ' + label, hit: true}));
  };
  const addCapsule = (y, key, label) => {
    const cx = 48, cw = W - 96, cap = 36;
    parts.push(editTarget(
      '<rect x=\'' + cx + '\' y=\'' + (y + 44) + '\' width=\'' + cw + '\' height=\'' + cap +
        '\' rx=\'0\' fill=\'none\' stroke=\'' + C.border + '\' stroke-dasharray=\'3 4\'/>' +
      txt(cx + cw / 2, y + 44 + cap / 2 + 4, '＋ Add ' + label, 13, C.muted, {anchor: 'middle', weight: 600}),
      {x: cx, y: y + 40, w: cw, h: 44, bg: C.bg},
      {kind: 'addkey', line: -1, raw: '', extra: 'data-key="' + key + '"', label: 'Add ' + label}));
  };
  const card = (y, h, ghost = false) => parts.push('<rect x=\'24\' y=\'' + y + '\' width=\'' + (W - 48) +
    '\' height=\'' + h + '\' rx=\'0\' fill=\'' + (ghost ? 'none' : C.card) + '\' stroke=\'' + C.border +
    '\'' + (ghost ? ' stroke-dasharray=\'6 4\'' : '') + '/>');
  const verdictLines = (y, text, width) =>
    wrapText(text, '15px ' + SANS, width, ctx.measure).map((l, i) => {
      parts.push(txt(66, y + i * 22, l, 15, C.ink));
      return l;
    }).length;

  /* ---- measure heights first (verdicts wrap) ---- */
  const vw = W - 96 - 40;
  /* `verdict:` (2026-07-31) governs the THRESHOLD line — cycles' one display
     verdict, the claim the page exists to make. The second-cycle and augment
     band lines below are descriptive analysis of their own bands, not claims
     about the asset, so they stay. */
  const vT = resolveVerdict(model.verdict, {line: verdict('threshold', out), fig: ''}).line;
  const vS = verdict('second', out);
  const vA = verdict('augment', out);
  const wrapN = t => t ? wrapText(t, '15px ' + SANS, vw, ctx.measure).length : 0;
  /* narrow: pre-measure how many rows the pills wrap to, so band heights fit */
  const b = model.battery, cy = model.cycles;
  const b1w = [
    pillW(group(b.mw) + 'MW'), pillW(group(b.mwh) + 'MWh'),
    rangePW('spread', numStr(model.spread.lo), numStr(model.spread.hi)),
    rangePW('fade', fadeParts(model).lo, fadeParts(model).hi, fadeParts(model).suffix),
    pillW(budgetLabel(cy)), pillW('over ' + cy.years + 'yr'),
    ...(!model.chargeDefaulted ? [rangePW('charge', chargeParts(model).lo, chargeParts(model).hi, chargeParts(model).suffix)] : []),
    rangePW('rte', numStr(model.rte.lo * 100), numStr(model.rte.hi * 100), '%'),
    rangePW('calendar', numStr(model.calendar.lo * 100), numStr(model.calendar.hi * 100), '%'),
    ...(noBar ? [] : [pillW(bindPill(out.threshold.bindingShare))])];   // exact drawn string (matches the pill below)
  const b2w = (model.second && out.second) ? [
    pillW('second ' + Math.round(model.second.lo * 100) + '..' + Math.round(model.second.hi * 100) + '%'),
    pillW('+' + fmtRough(out.second.dRev, '£/yr') + ' gross'), pillW('−' + fmtRough(out.second.dWear, '£/yr') + ' wear'),
    pillW(fmtRough(out.second.dNet, '£/yr') + ' net')] : [];
  const b3w = (model.augment && out.augment) ? [
    pillW('augment ' + numStr(model.augment.lo / 1000) + '..' + numStr(model.augment.hi / 1000) + ' £/kWh'),
    ...(model.drift ? [pillW('drift ' + numStr(model.drift.lo * 100) + '..' + numStr(model.drift.hi * 100) + '%/yr')] : []),
    ...(edit && isNarrow && model.srcLines.discount != null
      ? [rangePW('discount', numStr(model.discount.lo * 100), numStr(model.discount.hi * 100), '%')] : []),
    ...(out.augment.pNever > 0.15 ? [pillW('never pays 0/10')] : [])] : [];
  const b1Rows = isNarrow ? flowRows(b1w) : 2;
  const b2Rows = isNarrow ? flowRows(b2w) : 1;
  const b3Rows = isNarrow ? flowRows(b3w) : 1;
  const B1H = isNarrow ? 124 + b1Rows * 28 + wrapN(vT) * 22 : 178 + wrapN(vT) * 22;
  /* the shared price axis (bands 1-2) lives in band 2's card, between the ribbon and the pills, so it is wholly inside the band
     it scales; a band 2 that is only a prompt keeps the axis in its own bottom row */
  const B2H = model.second ? (isNarrow ? 110 + b2Rows * 28 + wrapN(vS) * 22 : 142 + wrapN(vS) * 22) : (isNarrow ? 112 : 96);
  const b3h = model.augment ? (isNarrow ? 356 + b3Rows * 28 + wrapN(vA) * 22 : 250 + 48 + 50 + 16 + wrapN(vA) * 22) : 84;
  const H = TOP + B1H + GAP + B2H + GAP + b3h + 40;

  parts.push('<svg xmlns=\'http://www.w3.org/2000/svg\' width=\'' + W + '\' height=\'' + H +
    '\' viewBox=\'0 0 ' + W + ' ' + H + '\' font-family=\'' + SANS + '\'' + FIG + '>');
  parts.push('<rect width=\'' + W + '\' height=\'' + H + '\' fill=\'' + C.bg + '\'/>');
  if(showTitle){
    parts.push('<rect x=\'48\' y=\'' + (isNarrow ? 18 : 34) + '\' width=\'34\' height=\'4\' fill=\'' + accent + '\'/>');
    if(isNarrow) titleLines.forEach((l, i) => parts.push(txt(48, 42 + i * 24, l, 18, C.ink, {weight: 700})));
    else titleLines.forEach((l, i) => parts.push(txt(48, 66 + i * 32, l, 26, C.ink, {weight: 700})));
  }

  const tauX = vX(out.threshold.p50);
  const ln = key => model.srcLines[key] ?? 0;

  /* ================= band 1: dispatch threshold ================= */
  let y = TOP;
  card(y, B1H);
  caption(y + 26, isNarrow ? 'CYCLE PRICE' : 'CYCLE PRICE: DISPATCH THRESHOLD');
  {
    const ry = y + 40, rh = 34, wy = ry + rh;
    /* don't-cycle shading left of τ */
    if(!noBar){
      parts.push('<rect x=\'' + x0 + '\' y=\'' + ry + '\' width=\'' + Math.max(0, tauX - x0).toFixed(1) +
        '\' height=\'' + rh + '\' fill=\'' + tint(C.err) + '\'/>');
      /* centred in the shading when the whole word fits with room either side; when the cycle price is low the
         shading is narrower than the word, and a centred label would be struck through by the price line,
         so it sits just right of the line instead, above the "days a year clear" note */
      const dcW = ctx.measure('don’t cycle', '11px ' + SANS);
      if(tauX - x0 >= dcW + 12) parts.push(txt((x0 + tauX) / 2, ry + 14, 'don’t cycle', 11, C.err, {anchor: 'middle'}));
      else parts.push(txt(tauX + 14, ry + 12, 'don’t cycle', 11, C.err));
    }
    /* day ribbon (net £/MWh) */
    let d = 'M' + x0 + ' ' + wy;
    bins({v: base.S1.v.map(v => Math.max(axMin, v - kMid)), n: base.S1.n}, axMin, axMax)
      .forEach((b, i) => { d += ' L' + vX(axMin + (i + 0.5) / 64 * (axMax - axMin)).toFixed(1) + ' ' + (wy - b * rh).toFixed(1); });
    d += ' L' + x1 + ' ' + wy + ' Z';
    parts.push('<path d=\'' + d + '\' fill=\'' + tint(C.ink) + '\' stroke=\'none\'/>');
    parts.push(txt(x1 - 4, ry + 12, 'ribbon = days', 11, C.muted, {anchor: 'end'}));
    /* τ line + belief whisker */
    if(!noBar){
    parts.push('<line x1=\'' + tauX.toFixed(1) + '\' y1=\'' + (ry - 6) + '\' x2=\'' + tauX.toFixed(1) +
      '\' y2=\'' + (wy + 10) + '\' stroke=\'' + accent + '\' stroke-width=\'2.5\'/>');
    parts.push('<rect x=\'' + vX(out.threshold.p10).toFixed(1) + '\' y=\'' + (wy + 10 - 4) + '\' width=\'' +
      (vX(out.threshold.p90) - vX(out.threshold.p10)).toFixed(1) + '\' height=\'8\' rx=\'0\' fill=\'' + tint(accent) + '\'/>');
    for(const p of [out.threshold.p10, out.threshold.p90])
      parts.push('<line x1=\'' + vX(p).toFixed(1) + '\' y1=\'' + (wy + 5) + '\' x2=\'' + vX(p).toFixed(1) +
        '\' y2=\'' + (wy + 15) + '\' stroke=\'' + accent + '\' stroke-width=\'2.5\'/>');
    parts.push(txt(isNarrow ? 48 : tauX, wy + 28, fmtPrice(out.threshold.p50) + (isNarrow ? ' · whisker = P10–P90' : ': whisker = P10–P90'),
      11.5, C.muted, {anchor: isNarrow ? 'start' : 'middle'}));
    parts.push(txt(Math.min(x1 - 4, tauX + 14), ry + 26,
      '~' + Math.round(out.threshold.clearingDays) + ' days a year clear', 11.5, C.ink));
    }
    /* pills: two rows of editable params, then the binding readout */
    const row1 = y + B1H - wrapN(vT) * 22 - 66, row2 = row1 + 28;
    if(isNarrow) startFlow(y + B1H - wrapN(vT) * 22 - b1Rows * 28 - 10);
    let px = 44;
    px += pill(px, row1, group(b.mw) + 'MW', {field: 'mw', raw: numStr(b.mw), line: ln('battery')});
    px += pill(px, row1, group(b.mwh) + 'MWh', {field: 'mwh', raw: numStr(b.mwh), line: ln('battery')});
    px += rangePill(px, row1, 'spread', numStr(model.spread.lo), numStr(model.spread.hi), 'spread', ln('spread'));
    const fp = fadeParts(model);
    px += rangePill(px, row1, 'fade', fp.lo, fp.hi, 'fade', ln('fade'), fp.suffix);
    /* a rate + warranty pair has no total on any line: editing the pill states the total on the cycles line (edit-targets pairBudgetEdit) */
    px += pill(px, row1, budgetLabel(cy), {field: 'budget', raw: numStr(cy.budget), line: ln('cycles')});
    pill(px, row1, 'over ' + cy.years + 'yr', cy.fromWarranty
      ? {field: 'warrantyYears', raw: numStr(cy.years), line: ln('warranty')}   // the term lives on the warranty line
      : {field: 'years', raw: numStr(cy.years), line: ln('cycles')});
    px = 44;
    if(!model.chargeDefaulted)
      px += rangePill(px, row2, 'charge', chargeParts(model).lo, chargeParts(model).hi, 'charge', ln('charge'), chargeParts(model).suffix);
    px += rangePill(px, row2, 'rte', numStr(model.rte.lo * 100), numStr(model.rte.hi * 100), 'rte', ln('rte'), '%');
    px += rangePill(px, row2, 'calendar', numStr(model.calendar.lo * 100), numStr(model.calendar.hi * 100), 'cal', ln('calendar'), '%');
    if(!noBar) pill(px, row2,
      bindPill(out.threshold.bindingShare), {col: C.muted});
    if(vT){
      parts.push('<rect x=\'48\' y=\'' + (y + B1H - wrapN(vT) * 22 - 6) + '\' width=\'4\' height=\'' + (wrapN(vT) * 22) + '\' fill=\'' + accent + '\'/>');
      verdictLines(y + B1H - wrapN(vT) * 22 + 10, vT, vw);
    }
    cornerMenu(y, 'price', model.srcLines.charge ?? ln('spread'), 'the cycle price');
  }

  /* ================= band 2: the second cycle ================= */
  y += B1H + GAP;
  if(model.second && out.second){
    card(y, B2H);
    caption(y + 26, 'SECOND CYCLE');
    const ry = y + 40, rh = 30, wy = ry + rh;
    let d = 'M' + x0 + ' ' + wy;
    bins({v: base.S2.v.map(v => Math.max(axMin, v - kMid)), n: base.S2.n}, axMin, axMax)
      .forEach((b, i) => { d += ' L' + vX(axMin + (i + 0.5) / 64 * (axMax - axMin)).toFixed(1) + ' ' + (wy - b * rh).toFixed(1); });
    d += ' L' + x1 + ' ' + wy + ' Z';
    if(!noBar) parts.push('<rect x=\'' + x0 + '\' y=\'' + ry + '\' width=\'' + Math.max(0, tauX - x0).toFixed(1) +
      '\' height=\'' + rh + '\' fill=\'' + tint(C.err) + '\'/>');
    parts.push('<path d=\'' + d + '\' fill=\'' + tint(C.ink) + '\' stroke=\'none\'/>');
    if(!noBar) parts.push('<line x1=\'' + tauX.toFixed(1) + '\' y1=\'' + (ry - 6) + '\' x2=\'' + tauX.toFixed(1) +
      '\' y2=\'' + (wy + 6) + '\' stroke=\'' + accent + '\' stroke-width=\'2.5\'/>');
    parts.push(txt(x1 - 4, ry + 12, isNarrow ? '2nd-cycle days' : 'second-cycle days (same threshold)', 11, C.muted, {anchor: 'end'}));
    if(isNarrow) startFlow(y + B2H - wrapN(vS) * 22 - b2Rows * 28 - 10);
    let px = 44;
    px += pill(px, y + B2H - wrapN(vS) * 22 - 36, 'second ' + Math.round(model.second.lo * 100) + '..' + Math.round(model.second.hi * 100) + '%',
      {field: 'secondHi', raw: String(Math.round(model.second.hi * 100)), line: ln('second')});
    px += pill(px, y + B2H - wrapN(vS) * 22 - 36, '+' + fmtRough(out.second.dRev, '£/yr') + ' gross', {col: C.muted});
    px += pill(px, y + B2H - wrapN(vS) * 22 - 36, '−' + fmtRough(out.second.dWear, '£/yr') + ' wear', {col: C.muted});
    pill(px, y + B2H - wrapN(vS) * 22 - 36, fmtRough(out.second.dNet, '£/yr') + ' net', {col: C.muted});
    parts.push('<rect x=\'48\' y=\'' + (y + B2H - wrapN(vS) * 22 - 6) + '\' width=\'4\' height=\'' + (wrapN(vS) * 22) + '\' fill=\'' + accent + '\'/>');
    verdictLines(y + B2H - wrapN(vS) * 22 + 10, vS, vw);
    cornerMenu(y, 'second', ln('second'), 'the second cycle');
  } else {
    card(y, B2H, true);
    caption(y + 26, 'SECOND CYCLE');
    if(edit && isNarrow) addCapsule(y, 'second', 'second cycle');
    else parts.push(txt(44, y + 56, 'Add second: 40..60% to price the second cycle.', 13.5, C.muted));
  }

  /* ================= shared axis for bands 1–2 (inside band 2's card) ================= */
  {
    const ay = model.second && out.second ? y + 40 + 30 + 14 : y + B2H - 14;
    for(const t of niceTicks(axMin, axMax))
      parts.push(txt(vX(t), ay, numStr(t), 11, C.muted, {anchor: 'middle'}));
    if(!isNarrow) parts.push(txt(x0 - 8, ay, '£/MWh net', 11, C.muted, {anchor: 'end', weight: 600}));
  }

  /* ================= band 3: the asset life ================= */
  y += B2H + GAP;
  if(model.augment && out.augment){
    card(y, b3h);
    caption(y + 26, 'ASSET LIFE');
    const fy = y + (isNarrow ? 78 : 58), fh = 190;   // headroom above the plot: the window label sits directly above its window
    /* the two end-of-line labels get their own gutter right of the plot, so each sits beside the line it names */
    const MS = t => ctx.measure(t, '10.5px ' + SANS);
    const sohT = 'SoH ' + Math.round(out.soh[out.H - 1].p50 * 100) + '%';
    const burnT = Math.round(out.burndown[out.H - 1]) + ' cycles left';
    const xe = x1 - Math.ceil(Math.max(MS(sohT), MS(burnT))) - 14;
    /* the plot starts just right of the first-year figure that sits at its left (the 300px gutter is for bands 1 and 2's axis title) */
    const startT = fmtUnit(out.fan[0].p50, '£/yr');
    const xa = isNarrow ? x0 : Math.ceil(48 + MS(startT) + 16);
    const yrX = i => xa + (i + 0.5) / out.H * (xe - xa);
    const maxRev = Math.max(...out.fan.map(f => f.p90)) || 1;
    const rY = v => fy + fh - v / maxRev * fh;
    const sy = fy + fh + 26, sh = 40;
    const b0 = out.burndown[0] || 1;
    const poly = pts => pts.slice(1).map((q, i) => [pts[i], q]);
    const fanP90 = out.fan.map((f, i) => [yrX(i), rY(f.p90)]), fanP10 = out.fan.map((f, i) => [yrX(i), rY(f.p10)]),
      fanP50 = out.fan.map((f, i) => [yrX(i), rY(f.p50)]);
    const sohPts = out.soh.map((s, i) => [yrX(i), sy + sh - s.p50 * sh]), budPts = out.burndown.map((bd, i) => [yrX(i), sy + sh - (bd / b0) * sh]);
    /* every second year from 11 years up, and wider steps when the labels would otherwise touch (a 30-year life on a phone) */
    const yw = ctx.measure('y' + out.H, '10.5px ' + SANS) + 8;
    let yStep = out.H > 10 ? 2 : 1; while(yStep < out.H && (xe - xa) / out.H * yStep < yw) yStep++;
    const years = []; for(let i = 0; i < out.H; i += yStep) years.push(i);
    const yearBoxes = years.map(i => { const t = 'y' + (i + 1), w = ctx.measure(t, '10.5px ' + SANS); return {x0: yrX(i) - w / 2, x1: yrX(i) + w / 2, y0: fy + fh + 16 - 8.4, y1: fy + fh + 16 + 2.1}; });
    const capW = ctx.measure('ASSET LIFE', '11.5px ' + SANS) * 1.25;
    const capBox = {x0: 44, x1: 44 + capW, y0: y + 26 - 9.2, y1: y + 26 + 2.3};
    const fanT = isNarrow ? 'fan P10–P90' : 'revenue fan P10–P90';
    const wMid = out.augment.window ? (yrX(out.augment.window[0] - 1) + yrX(out.augment.window[1] - 1)) / 2 : 0;
    const M = (t, size) => ctx.measure(t, size + 'px ' + SANS);
    /* upper plot: the window label, the first-year figure and the fan key; lower strip: the two end labels */
    const top = placeLabels({frame: {x0: 44, x1: W - 44, y0: y + 34, y1: fy + fh + 2}, measure: M,
      segs: [...poly(fanP90), ...poly(fanP10), ...poly(fanP50)], boxes: [capBox, ...yearBoxes],
      labels: [
        {id: 'start', text: startT, size: 11, anchor: isNarrow ? 'start' : 'end', x: isNarrow ? 48 : xa - 8, y: isNarrow ? fy - 24 : rY(out.fan[0].p50) + 4},
        {id: 'fan', text: fanT, size: 11, anchor: 'end', x: x1 - 4, y: fy + 12},
        ...(out.augment.window ? [{id: 'win', text: 'augment window', size: 11, anchor: 'middle', x: wMid, y: fy - 8}] : [])]});
    const low = placeLabels({frame: {x0: xa, x1: W - 30, y0: sy - 6, y1: sy + sh + 10}, measure: M,
      segs: [...poly(sohPts), ...poly(budPts), [[xa, sy + sh + 4], [xe, sy + sh + 4]]], boxes: [],
      labels: [
        {id: 'soh', text: sohT, size: 10.5, anchor: 'start', x: yrX(out.H - 1) + 8, y: sy + sh - out.soh[out.H - 1].p50 * sh + 4},
        {id: 'burn', text: burnT, size: 10.5, anchor: 'start', x: yrX(out.H - 1) + 8, y: sy + sh - (out.burndown[out.H - 1] / b0) * sh + 4}]});
    /* augment window shading */
    if(out.augment.window){
      const [w0, w1] = out.augment.window;
      parts.push('<rect x=\'' + (yrX(w0 - 1) - 8).toFixed(1) + '\' y=\'' + fy + '\' width=\'' +
        (yrX(w1 - 1) - yrX(w0 - 1) + 16).toFixed(1) + '\' height=\'' + fh + '\' fill=\'' + tint(accent) + '\'/>');
      parts.push(txt(top.win.x, top.win.y, 'augment window', 11, C.ink, {anchor: 'middle'}));
    }
    /* fan */
    let up = '', dn = '';
    out.fan.forEach((f, i) => {
      up += (i ? ' L' : 'M') + yrX(i).toFixed(1) + ' ' + rY(f.p90).toFixed(1);
      dn = ' L' + yrX(i).toFixed(1) + ' ' + rY(f.p10).toFixed(1) + dn;
    });
    parts.push('<path d=\'' + up + dn.replace(' L', ' L') + ' Z\' fill=\'' + tint(accent) + '\' stroke=\'none\'/>');
    let mid = '';
    out.fan.forEach((f, i) => { mid += (i ? ' L' : 'M') + yrX(i).toFixed(1) + ' ' + rY(f.p50).toFixed(1); });
    parts.push('<path d=\'' + mid + '\' fill=\'none\' stroke=\'' + accent + '\' stroke-width=\'2.5\'/>');
    parts.push(txt(top.start.x, top.start.y, startT, 11, C.muted, {anchor: isNarrow ? 'start' : 'end'}));
    parts.push(txt(top.fan.x, top.fan.y, fanT, 11, C.muted, {anchor: 'end'}));
    /* years axis */
    for(const i of years)
      parts.push(txt(yrX(i), fy + fh + 16, 'y' + (i + 1), 10.5, C.muted, {anchor: 'middle'}));
    /* state strip */
    parts.push('<line x1=\'' + xa + '\' y1=\'' + (sy + sh + 4) + '\' x2=\'' + xe + '\' y2=\'' + (sy + sh + 4) +
      '\' stroke=\'' + C.border + '\'/>');
    let sohD = '', budD = '';
    sohPts.forEach((q, i) => { sohD += (i ? ' L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1); });
    budPts.forEach((q, i) => { budD += (i ? ' L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1); });
    parts.push('<path d=\'' + sohD + '\' fill=\'none\' stroke=\'' + C.muted + '\' stroke-width=\'1.5\'/>');
    parts.push('<path d=\'' + budD + '\' fill=\'none\' stroke=\'' + accent + '\' stroke-width=\'1.5\' stroke-dasharray=\'4 3\'/>');
    parts.push(txt(low.soh.x, low.soh.y, sohT, 10.5, C.muted));
    parts.push(txt(low.burn.x, low.burn.y, burnT, 10.5, C.muted));
    /* pills + verdict */
    if(isNarrow) startFlow(y + b3h - wrapN(vA) * 22 - b3Rows * 28 - 10);
    let px = 44;
    px += pill(px, y + b3h - wrapN(vA) * 22 - 36, 'augment ' + numStr(model.augment.lo / 1000) + '..' + numStr(model.augment.hi / 1000) + ' £/kWh',
      {field: 'augHi', raw: numStr(model.augment.hi / 1000), line: ln('augment')});
    if(model.drift) px += pill(px, y + b3h - wrapN(vA) * 22 - 36,
      'drift ' + numStr(model.drift.lo * 100) + '..' + numStr(model.drift.hi * 100) + '%/yr',
      {field: 'driftHi', raw: numStr(model.drift.hi * 100), line: ln('drift')});
    if(edit && isNarrow && model.srcLines.discount != null)
      px += rangePill(px, y + b3h - wrapN(vA) * 22 - 36, 'discount',
        numStr(model.discount.lo * 100), numStr(model.discount.hi * 100), 'disc', ln('discount'), '%');
    if(out.augment.pNever > 0.15) pill(px, y + b3h - wrapN(vA) * 22 - 36,
      'never pays ' + Math.round(out.augment.pNever * 10) + '/10', {col: C.muted});
    parts.push('<rect x=\'48\' y=\'' + (y + b3h - wrapN(vA) * 22 - 6) + '\' width=\'4\' height=\'' + (wrapN(vA) * 22) + '\' fill=\'' + accent + '\'/>');
    verdictLines(y + b3h - wrapN(vA) * 22 + 10, vA, vw);
    cornerMenu(y, 'life', ln('augment'), 'the asset life');
  } else {
    card(y, b3h, true);
    caption(y + 26, 'ASSET LIFE');
    if(edit && isNarrow) addCapsule(y, 'augment', 'augmentation');
    else parts.push(txt(44, y + 56, 'Add augment: 120..180 £/kWh to price the augmentation window.', 13.5, C.muted));
  }

  parts.push('</svg>');
  return parts.join('');
}

/* the model's lines for the export receipt, plus a note when the tool read them as something other than they say */
export function receiptLines(model, text){
  const lines = String(text).split('\n').filter(line => line.trim());
  if(model && model.cycles && model.cycles.readAs) lines.push('Read as: ' + model.cycles.readAs);
  return lines;
}

export function toMarkdown(model, out){
  if(!out) return '';
  const t = out.threshold;
  const noBar = t.noBudget || t.noSpread;
  const lines = ['| Fact | Value |', '|---|---|'];
  if(!noBar) lines.push(
    '| Cycle price in year 1 (τ) | ' + fmtPrice(t.p10) + ' / ' + fmtPrice(t.p50) + ' / ' + fmtPrice(t.p90) + ' (P10/P50/P90) |',
    '| Spread a day must clear in year 1 | ' + fmtPrice(t.need.p10) + ' / ' + fmtPrice(t.need.p50) + ' / ' + fmtPrice(t.need.p90) + ' (P10/P50/P90) |',
    '| Days clearing in year 1 | ' + Math.round(t.clearingDays) + '/yr |',
    '| Binding in year 1 | warranty ' + bindPercents(t.bindingShare)[0] + '% · wear ' + bindPercents(t.bindingShare)[1] + '% |');
  if(out.second) lines.push('| Second cycle | +' + fmtRough(out.second.dRev, '£/yr') + ' gross, −' +
    fmtRough(out.second.dWear, '£/yr') + ' wear, ' + fmtRough(out.second.dNet, '£/yr') + ' net |');
  if(out.augment) lines.push('| Augment window | ' + (out.augment.window ? 'years ' + out.augment.window[0] + '–' + out.augment.window[1] : 'never') +
    ' (never in ' + Math.round(out.augment.pNever * 100) + '%) |');
  if(model.cycles && model.cycles.readAs) lines.push('| Cycle budget, as read | ' + model.cycles.readAs + ' |');
  lines.push('');
  /* `verdict:` governs the threshold line here exactly as it does in the artefact
     (render's vT above) — the two exports must not disagree. */
  for(const b of ['threshold', 'second', 'augment']){
    const v = b === 'threshold'
      ? resolveVerdict(model.verdict, {line: verdict(b, out), fig: ''}).line
      : verdict(b, out);
    if(v) lines.push('- ' + v);
  }
  lines.push('', '### Limits', '', ...LEAVES_OUT.map(x => '- ' + x));
  return (model.title ? '## ' + model.title + '\n\n' : '') + lines.join('\n');
}
