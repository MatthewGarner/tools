/* Pure renderer: model + simulate() → SVG string. XML discipline throughout —
   txt()/esc() only for content; hand-built tags use single-quoted attributes
   (numbers and escaped strings only inside them). */
import {esc, tint, wrapText, editTarget, btnAttrs} from '../../assets/svg.js';
import {SANS, MONO_FONT, FIG, txt, useFace} from './face.js';
import {niceTicks, PALETTES, scheme} from '../../assets/series.js';
import {fmtUnit, verdict, tradeFigure, bindChip, LEAVES_OUT, RANGE_KEY} from './engine.js';
import {resolveVerdict} from '../../assets/verdict-core.js';
import {plainNum} from '../../assets/energy-number-form.js';
import {fitTitle} from '../../assets/energy-title-fit.js';

const num = v => v === Infinity ? '∞' : plainNum(Math.round(v * 100) / 100, 12);
/* axis labels: a true minus sign (num() also feeds the editable raw values, which must stay parseable) */
const axisNum = v => v < 0 ? '−' + num(-v) : num(v);

/* nice axis ticks: ≤6 steps of 1/2/5×10^k */

/* which row is "focused" — the one the verdict band discusses. Shared with
   the HTML verdict mirror in app.js so both agree on the same row. */
export function focusedIndex(rows, focus){
  return focus === null ? Math.min(1, rows.length - 1) : Math.max(0, Math.min(focus, rows.length - 1));
}

/* plain-text mirror of the SVG's verdict band — the HTML readout app.js
   shows next to the diagram. Pure; same inputs render() itself uses. */
/* the resolved verdict text for ONE row — shared by the SVG band and the parts
   mirror so the artefact and the page can never disagree about `verdict:`. */
function riskVerdictLine(row, model){
  const auto = verdict(row, model.unit);
  return resolveVerdict(model && model.verdict, {line: auto || '', fig: ''}).line;
}

export function riskVerdictParts(sim, model, focus = null){
  /* `verdict:` (2026-07-31) resolves on every branch, including the ones where the
     tool has nothing to say — the author's line is about their own model. */
  const none = {line: '', fig: ''};
  const auth = a => resolveVerdict(model && model.verdict, a);
  if(!sim) return auth(none);
  const rows = sim.rows;
  const fi = focusedIndex(rows, focus);
  const v = verdict(rows[fi], model.unit);
  if(!v) return auth(none);
  return auth({line: rows[fi].label + ': ' + v, fig: tradeFigure(rows[fi], model.unit)});
}

/* the plain line — the markdown export wants only this */
export function riskVerdict(sim, model, focus = null){
  return riskVerdictParts(sim, model, focus).line;
}

export function render(model, sim, ctx, {edit = false, focus = null} = {}){
  useFace(ctx);
  if(!sim) return '';
  /* palette: names the chart's colours and accent: its accent role; with neither, the chart keeps the page's own */
  const pal = PALETTES[model.palette];
  const C = pal ? {...ctx.colors, ...scheme(pal[ctx.dark ? 'dark' : 'light'], !!ctx.dark)} : ctx.colors;
  const accent = model.accent || C.accent;
  const NARROW = 520;
  const isNarrow = !!(ctx.width && ctx.width < NARROW);
  const W = ctx.width ?? (ctx.slide ? 1280 : 1200);
  const LBL = 250, x0 = isNarrow ? 48 : LBL + 20, x1 = W - 48;
  const showTitle = !!model.title;
  const titleLines = showTitle ? (isNarrow ? fitTitle(model.title, '700 18px ' + SANS, W - 72, ctx.measure) : fitTitle(model.title, '700 26px ' + SANS, W - 96, ctx.measure)) : [];
  const TOP = showTitle ? (isNarrow ? 30 + titleLines.length * 24 : 92 + (titleLines.length - 1) * 32) : 56;
  const rows = sim.rows;
  const fi = focusedIndex(rows, focus);
  const vX = v => Math.max(x0, Math.min(x1,
    x0 + (v - sim.min) / (sim.max - sim.min || 1) * (x1 - x0)));
  const parts = [];

  /* narrow: pills flow-wrap and each row is as tall as its content (label on top,
     full-width diagram, wrapped pills); wide keeps the fixed 132px row. */
  const MONO = '600 12px ' + MONO_FONT;
  const flow = {on: false, x: 44, y: 0, rows: 1};
  const place = w => { if(!flow.on) return null; if(flow.x + w > W - 24 && flow.x > 44){ flow.x = 44; flow.y += 28; flow.rows++; } const at = [flow.x, flow.y]; flow.x += w + 8; return at; };
  const startFlow = y => { flow.on = true; flow.x = 44; flow.y = y; flow.rows = 1; };
  const pillW = label => ctx.measure(label, MONO) + 20;
  const flowRows = ws => { let x = 44, r = 1; for(const w of ws){ if(x + w > W - 24 && x > 44){ x = 44; r++; } x += w + 8; } return r; };
  const pillsFor = r => {
    const P = r.params, list = [];
    if(r.kind === 'merchant'){ list.push(['P5 ' + num(model.merchant.lo), {field: 'merchantLo', raw: num(model.merchant.lo)}]); list.push(['P95 ' + num(model.merchant.hi), {field: 'merchantHi', raw: num(model.merchant.hi)}]); }
    if(r.kind === 'floor'){ list.push(['floor ' + num(P.level), {field: 'level', raw: num(P.level)}]); list.push(['share ' + Math.round(P.share * 100) + '%', {field: 'share', raw: String(Math.round(P.share * 100))}]); list.push(['fee ' + num(P.fee), {field: 'fee', raw: num(P.fee)}]); }
    if(r.kind === 'toll') list.push(['fixed ' + num(P.fixed), {field: 'fixed', raw: num(P.fixed)}]);
    if(r.kind === 'insure'){ list.push(['premium ' + num(P.premium), {field: 'premium', raw: num(P.premium)}]); list.push(['attach ' + num(P.attach), {field: 'attach', raw: num(P.attach)}]); if(P.limit !== Infinity) list.push(['limit ' + num(P.limit), {field: 'limit', raw: num(P.limit)}]); }
    if(r.trade){ list.push(['upside sold ' + fmtUnit(r.trade.upsideSold, model.unit), {col: C.muted}]); list.push(['protection ' + fmtUnit(r.trade.downsideBought, model.unit), {col: C.muted}]); if(r.bind) list.push([bindChip(r), {col: C.muted}]); }
    return list;
  };
  /* per-row heights + cumulative tops */
  const rowH = r => isNarrow ? (108 + flowRows(pillsFor(r).map(p => pillW(p[0]))) * 28 + 12) : 132;
  const rowTop = []; { let acc = TOP; for(const r of rows){ rowTop.push(acc); acc += rowH(r); } }
  const rowsTotal = rows.reduce((s, r) => s + rowH(r), 0);

  /* verdict block height computed up front so the svg height is exact */
  /* `verdict:` (2026-07-31): the SVG band reads the RESOLVED line, not the engine
     directly, or the artefact would keep printing a verdict the author turned off
     while the HTML mirror obeyed. */
  /* AUTHORED means the author supplied their own LINE — `off` is not authored text,
     it is suppression. The whole band is gated on vLines below either way, but the
     name has to mean what it says or the next refactor inherits a lie. */
  const vRaw = model.verdict == null ? '' : String(model.verdict).trim();
  const vAuthored = vRaw !== '' && vRaw.toLowerCase() !== 'off';
  const vText = riskVerdictLine(rows[fi], model);
  const vLines = !vText ? [] : wrapText(vText, '16px ' + SANS, isNarrow ? W - 66 - 30 : W - 96 - 60, ctx.measure);
  /* the range key: phone wraps it under the axis, desktop sets it on a second line under the median key */
  const keyLines = isNarrow ? wrapText(RANGE_KEY, '12px ' + SANS, W - 96, ctx.measure) : [RANGE_KEY];
  const AXIS = (isNarrow ? 34 : 52) + keyLines.length * 18 + 4;
  /* phone-only ＋ Add structure capsule sits between the rows and the axis
     (edit && narrow — desktop/export goldens never reach this) */
  const ADDLEG = (edit && isNarrow) ? 52 : 0;
  const H = TOP + rowsTotal + ADDLEG + AXIS + (vLines.length ? 40 + vLines.length * 24 + 24 : 24);

  parts.push('<svg xmlns=\'http://www.w3.org/2000/svg\' width=\'' + W + '\' height=\'' + H +
    '\' viewBox=\'0 0 ' + W + ' ' + H + '\'' + (ctx.readerFloor ? ' data-min-readable-scale=\'' + ctx.readerFloor + '\'' : '') +
    ' font-family=\'' + SANS + '\'' + FIG + '>');
  parts.push('<rect width=\'' + W + '\' height=\'' + H + '\' fill=\'' + C.bg + '\'/>');
  if(showTitle){
    parts.push('<rect x=\'48\' y=\'' + (isNarrow ? 14 : 34) + '\' width=\'34\' height=\'4\' fill=\'' + accent + '\'/>');
    if(isNarrow) titleLines.forEach((l, i) => parts.push(txt(48, 38 + i * 24, l, 18, C.ink, {weight: 700})));
    else titleLines.forEach((l, i) => parts.push(txt(48, 66 + i * 32, l, 26, C.ink, {weight: 700})));
  }

  rows.forEach((r, i) => {
    const y = rowTop[i], RH = rowH(r);
    const isM = r.kind === 'merchant';
    const col = isM ? C.muted : accent;
    parts.push('<rect x=\'24\' y=\'' + y + '\' width=\'' + (W - 48) + '\' height=\'' + (RH - 10) +
      '\' rx=\'0\' fill=\'' + (i === fi && !isM ? tint(accent) : C.card) + '\' stroke=\'' +
      (i === fi && !isM ? accent : C.border) + '\'' +
      (edit ? ' data-focus=\'' + i + '\' style=\'cursor:pointer\' tabindex=\'0\' role=\'button\'' +
        ' aria-label=\'Focus the trade verdict on ' + esc(r.label) + '\'' : '') + '/>');
    /* PHONE STRUCTURE EDITS (edit && narrow only — goldens untouched): the title
       is a Rename target, and a top-right ⋯ opens this structure's card menu
       (rename / insure limit add-remove / remove). Merchant is the baseline — no
       menu, no rename. */
    if(edit && isNarrow && !isM){
      parts.push('<g data-edit=\'label\' data-line=\'' + r.srcLine + '\' data-raw=\'' + esc(r.label) + '\'' +
        btnAttrs('Rename ' + r.label) + '>' + txt(44, y + 30, r.label, 17, C.ink, {weight: 700}) + '</g>');
      const cx = W - 46, ccy = y + 24;
      parts.push(editTarget(
        '<circle cx=\'' + cx + '\' cy=\'' + ccy + '\' r=\'13\' fill=\'' + tint(accent) + '\'/>' +
        txt(cx, ccy + 5, '⋯', 17, accent, {anchor: 'middle', weight: 700}),
        {x: W - 68, y: y + 2, w: 44, h: 44, bg: C.bg},
        {kind: 'cardmenu', line: r.srcLine, extra: 'data-menu="" data-kind="' + r.kind + '"', label: 'Edit ' + r.label, hit: true}));
    } else {
      parts.push(txt(44, y + 30, r.label, 17, C.ink, {weight: 700}));
    }

    const ry = y + (isNarrow ? 52 : 40), rh = 30;
    const wy = ry + rh;

    /* bind threshold: shaded binding region + dashed line (under the ribbon) */
    const bindAt = r.kind === 'floor' && r.params.share > 0 ? r.params.level : r.kind === 'insure' && r.params.limit > 0 ? r.params.attach : null;
    if(bindAt !== null && bindAt > sim.min){
      parts.push('<rect x=\'' + x0 + '\' y=\'' + ry + '\' width=\'' + Math.max(0, vX(Math.min(bindAt, sim.max)) - x0).toFixed(1) +
        '\' height=\'' + rh + '\' fill=\'' + tint(C.err) + '\'/>');
      parts.push('<line x1=\'' + vX(bindAt).toFixed(1) + '\' y1=\'' + (ry - 4) + '\' x2=\'' + vX(bindAt).toFixed(1) +
        '\' y2=\'' + (wy + 6) + '\' stroke=\'' + C.err + '\' stroke-width=\'1.5\' stroke-dasharray=\'4 3\'/>');
    }

    /* ribbon (a toll is a spike; the whisker carries it) */
    if(r.p10 !== r.p90){
      let d = 'M' + vX(sim.min).toFixed(1) + ' ' + wy;
      r.ribbon.forEach((b, k) => {
        const bx = sim.min + (k + 0.5) / 64 * (sim.max - sim.min);
        d += ' L' + vX(bx).toFixed(1) + ' ' + (wy - b * rh).toFixed(1);
      });
      d += ' L' + vX(sim.max).toFixed(1) + ' ' + wy + ' Z';
      parts.push('<path d=\'' + d + '\' fill=\'' + tint(col === C.muted ? C.ink : col) + '\' stroke=\'none\'/>');
    }

    /* P10–P90 as a range band under the day-ribbon (a bar reads the spread better than a
       hairline); ends capped so P10/P90 stay legible; solid P50 diamond on top */
    parts.push('<rect x=\'' + vX(r.p10).toFixed(1) + '\' y=\'' + (wy - 5.5) + '\' width=\'' +
      (vX(r.p90) - vX(r.p10)).toFixed(1) + '\' height=\'11\' rx=\'0\' fill=\'' + tint(col) + '\'/>');
    for(const p of [r.p10, r.p90])
      parts.push('<line x1=\'' + vX(p).toFixed(1) + '\' y1=\'' + (wy - 6) + '\' x2=\'' + vX(p).toFixed(1) +
        '\' y2=\'' + (wy + 6) + '\' stroke=\'' + col + '\' stroke-width=\'2\'/>');
    parts.push('<path d=\'M' + vX(r.p50).toFixed(1) + ' ' + (wy - 8) + ' l7 8 l-7 8 l-7 -8 Z\' fill=\'' + col + '\'/>');
    parts.push(txt(vX(r.p50), wy + 20, fmtUnit(r.p50, model.unit), 12.5, C.ink, {anchor: 'middle', weight: 600}));

    /* pills: parameters (editable) then readouts */
    let px = 44;
    if(isNarrow) startFlow(y + 108);
    const pill = (label, opts = {}) => {
      const w = ctx.measure(label, MONO) + 20;
      const at = place(w);
      const bx = at ? at[0] : px, by = at ? at[1] : (y + RH - 36);
      const fill = tint(opts.col || col);
      const ink = opts.col || (isM ? C.muted : C.ink);
      let attrs = '';
      if(edit && opts.field) attrs = ' data-edit=\'num\' data-line=\'' + r.srcLine +
        '\' data-raw=\'' + esc(opts.raw) + '\' data-field=\'' + opts.field + '\' style=\'cursor:text\'' +
        ' tabindex=\'0\' role=\'button\' aria-label=\'Edit ' + esc(label) + '\'';
      parts.push('<g' + attrs + '><rect x=\'' + bx.toFixed(1) + '\' y=\'' + by + '\' width=\'' + w.toFixed(1) +
        '\' height=\'22\' rx=\'0\' fill=\'' + fill + '\'/>' +
        txt(bx + 10, by + 15, label, 12, ink, {weight: 600}) + '</g>');
      px += w + 8;
    };
    const P = r.params;
    if(r.kind === 'merchant'){
      pill('P5 ' + num(model.merchant.lo), {field: 'merchantLo', raw: num(model.merchant.lo)});
      pill('P95 ' + num(model.merchant.hi), {field: 'merchantHi', raw: num(model.merchant.hi)});
    }
    if(r.kind === 'floor'){
      pill('floor ' + num(P.level), {field: 'level', raw: num(P.level)});
      pill('share ' + Math.round(P.share * 100) + '%', {field: 'share', raw: String(Math.round(P.share * 100))});
      pill('fee ' + num(P.fee), {field: 'fee', raw: num(P.fee)});
    }
    if(r.kind === 'toll') pill('fixed ' + num(P.fixed), {field: 'fixed', raw: num(P.fixed)});
    if(r.kind === 'insure'){
      pill('premium ' + num(P.premium), {field: 'premium', raw: num(P.premium)});
      pill('attach ' + num(P.attach), {field: 'attach', raw: num(P.attach)});
      if(P.limit !== Infinity) pill('limit ' + num(P.limit), {field: 'limit', raw: num(P.limit)});
    }
    if(r.trade){
      pill('upside sold ' + fmtUnit(r.trade.upsideSold, model.unit), {col: C.muted});
      pill('protection ' + fmtUnit(r.trade.downsideBought, model.unit), {col: C.muted});
      if(r.bind) pill(bindChip(r), {col: C.muted});
    }
  });

  /* phone: ＋ Add structure — a full-width dashed capsule whose tap opens a
     Floor / Toll / Insure picker (the kind choice IS the commit step, so a bare
     tap never adds silently). Sits just below the last row. */
  if(edit && isNarrow){
    const cx = 48, cw = W - 96, top = TOP + rowsTotal, cap = 36;
    parts.push(editTarget(
      '<rect x=\'' + cx + '\' y=\'' + (top + 6) + '\' width=\'' + cw + '\' height=\'' + cap +
        '\' rx=\'0\' fill=\'none\' stroke=\'' + C.border + '\' stroke-dasharray=\'3 4\'/>' +
      txt(cx + cw / 2, top + 6 + cap / 2 + 4, '＋ Add structure', 13, C.muted, {anchor: 'middle', weight: 600}),
      {x: cx, y: top + 2, w: cw, h: 44, bg: C.bg},
      {kind: 'addleg', line: -1, raw: '', label: 'Add a route structure'}));
  }

  /* shared axis */
  const ay = TOP + rowsTotal + ADDLEG + 4;
  parts.push('<line x1=\'' + x0 + '\' y1=\'' + ay + '\' x2=\'' + x1 + '\' y2=\'' + ay +
    '\' stroke=\'' + C.border + '\' stroke-width=\'1.5\'/>');
  for(const t of niceTicks(sim.min, sim.max))
    parts.push(txt(vX(t), ay + 20, axisNum(t), 12, C.muted, {anchor: 'middle'}));
  if(!isNarrow){
    parts.push(txt(x1, ay + 40, model.unit, 12, C.muted, {anchor: 'end', weight: 600}));
    /* the key lives on the canvas so a deck screenshot does not depend on the page's own hint */
    parts.push(txt(x0, ay + 40, 'diamond = median (P50) · bar = P10–P90', 12, C.muted));
  }
  keyLines.forEach((l, k) => parts.push(txt(isNarrow ? 48 : x0, ay + (isNarrow ? 40 : 60) + k * 18, l, 12, C.muted)));

  /* verdict band */
  if(vLines.length){
    const vy = ay + AXIS + 8;
    parts.push('<rect x=\'48\' y=\'' + (vy + 12) + '\' width=\'4\' height=\'' + (vLines.length * 24 + 8) +
      '\' fill=\'' + accent + '\'/>');
    parts.push(txt(66, vy + 4, vAuthored ? 'TRADE' : 'TRADE: ' + rows[fi].label.toUpperCase(),
      11.5, C.muted, {weight: 700, tracking: '.08em'}));
    vLines.forEach((l, k) => parts.push(txt(66, vy + 32 + k * 24, l, 16, C.ink)));
  }
  parts.push('</svg>');
  return parts.join('');
}

export function toMarkdown(model, sim){
  if(!sim) return '';
  const u = v => fmtUnit(v, model.unit);
  const lines = ['| Structure | P10 | P50 | P90 | Upside sold | Protection | Fees |',
                 '|---|---|---|---|---|---|---|'];
  for(const r of sim.rows)
    lines.push('| ' + r.label + ' | ' + u(r.p10) + ' | ' + u(r.p50) + ' | ' + u(r.p90) + ' | ' +
      (r.trade ? u(r.trade.upsideSold) + ' | ' + u(r.trade.downsideBought) + ' | ' + u(r.trade.fees) : '— | — | —') + ' |');
  lines.push('');
  /* `verdict:` reaches the markdown export too — a copy-for-doc that still carried
     the tool's line after the author turned it off would be the same bug the
     artefact had, one export further out. An AUTHORED line is not about any
     computed row (the SVG band drops the row name for the same reason), so it
     appears once, unattributed — not once per structure. */
  const vRaw = model.verdict == null ? '' : String(model.verdict).trim();
  if(vRaw !== '' && vRaw.toLowerCase() !== 'off'){
    lines.push('- **' + vRaw + '**');
  } else {
    for(const r of sim.rows){ const v = riskVerdictLine(r, model); if(v) lines.push('- **' + r.label + ':** ' + v); }
  }
  lines.push('', RANGE_KEY);
  lines.push('', '### Limits', '', ...LEAVES_OUT.map(x => '- ' + x));
  return (model.title ? '## ' + model.title + '\n\n' : '') + lines.join('\n');
}
