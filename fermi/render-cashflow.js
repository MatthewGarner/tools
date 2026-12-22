/* Cashflow readout (#13): cumulative-cash fan chart + verdict. Pure — SVG string
   out, colours/measure from ctx. The fan is undiscounted cumulative cash; NPV
   and IRR are the discounted numbers in the verdict. */
import {esc, tint, wrapText} from '../assets/svg.js';
import {SANS, MONO_FONT, SERIF, FIG, txt, useFace} from './face.js';
import {fmt} from './engine.js';
import {pctProb, pctOne, cashflowMethod, linkWords, moneyTrio} from './words.js';
import {mdEscape} from './md.js';

const GUTTER = 62;   // the right gutter holds the axis end values, clear of the band and the line
const f1 = n => (Math.round(n * 100) / 100).toString();
const pctS = p => pctProb(p, 'whole');   // counted from the runs: whole percent
/* deterministic money (axis labels, typed ranges): fmt's own figures. Sampled money prints to a shared
   step, as one trio: P10/P50/P90 of the same quantity (words.moneyTrio). */
const money = v => (v < 0 ? '−' : v > 0 ? '+' : '') + fmt(Math.abs(v));
const trioOf = q => moneyTrio([q.p10, q.p50, q.p90]);

function periodWord(grain, t){ return grain === 'month' ? 'month ' + t : 'year ' + t; }

const pct1 = pctOne;
const dscrF = n => n.toFixed(2);

/* the financing verdict: what gearing does to the EQUITY returns. Levered vs
   unlevered IRR is the headline (Matt's day-job metric); the sub-line carries
   the honest downside (leverage cuts both ways) + the per-operating-year cover
   shortfall. All IRR quantiles null-guarded (high gearing ⇒ undefined). */
export function financeVerdict(d, link = null){
  const un = d.unlevIrr.p50, lv = d.levIrr.p50, lp10 = d.levIrr.p10;
  const caseWord = d.sizingCase === 'downside' ? 'downside' : 'central';
  const verb = (lv != null && un != null) ? (lv > un ? 'lifts' : 'trims') : 'changes';
  const dv = dscrF(d.dscrTarget), cover = Math.round(d.coverShortfall * 100);
  const head = lv == null
    ? 'Gearing to ' + fmt(d.D) + ' at ' + dv + '× DSCR. Equity IRR is undefined at this gearing.'
    : 'Gearing to ' + fmt(d.D) + ' (' + dv + '× DSCR, ' + caseWord + ' case) ' + verb +
      ' equity IRR from ' + pct1(un) + ' to ' + pct1(lv) + ' (P50).';
  // data-driven downside: only claim "cuts both ways" when the levered downside
  // actually dips below the unlevered P50 (with independent years it often doesn't).
  const crosses = lp10 != null && un != null && lp10 < un;
  const bits = [lp10 == null
    ? 'levered IRR undefined in ' + Math.round(d.levIrr.undefinedShare * 100) + '% of runs'
    : crosses
      ? 'levered IRR P10 ' + pct1(lp10) + ' is below unlevered ' + pct1(un)
      : 'levered IRR P10 ' + pct1(lp10) + ' is above unlevered ' + pct1(un),
    'equity NPV P50 ' + trioOf(d.eqNpv)[1],
    'about ' + cover + '% of operating-years under ' + dv + '× cover'];
  let sub = bits.join('; ') + '.';
  if(!crosses && cover >= 25) sub += ' The risk is in the cover, not in the IRR spread' + (link ? '' : ' (the years are independent)') + '.';
  if(d.capped) sub += ' Debt at completion, including interest during construction, is capped at the peak funding need.';
  if(d.tenorClamped) sub += ' The tenor is capped at the operating life.';
  if(d.sizingCase === 'central' && cover >= 25) sub += ' Size the debt on the downside case for a bankable structure.';
  return {head, sub};
}

export function verdictLines(r){
  const {npv, irr, period, grain, framing} = r;
  const when = t => t === null ? 'not within the horizon' : periodWord(grain, t);
  if(framing === 'runway'){
    const head = period.p50 === null
      ? 'Cash probably lasts the horizon. Cash runs out in only ' + pctS(1 - period.neverShare) + ' of runs.'
      : 'Cash lasts until ' + periodWord(grain, period.p50) + ' (P50). There is a 10% chance that cash runs out before ' +
        periodWord(grain, period.p10) + '.';
    const bits = [];
    if(period.neverShare < 1)
      bits.push('cash-out P10 ' + when(period.p10) + ' · P90 ' + when(period.p90));
    if(period.neverShare > 0)
      bits.push('cash lasts the whole horizon in ' + pctS(period.neverShare) + ' of runs');
    return {head, sub: bits.join(' · ')};
  }
  const [m10, m50, m90] = trioOf(npv);
  const head = 'NPV P50 ' + m50 + '. 80% range ' + m10 + ' to ' + m90 + '.';
  const bits = ['P(NPV > 0) ' + pctS(npv.pPos)];
  if(r.outlay === false){
    bits.push('no outlay, so no payback or IRR');
    return {head, sub: bits.join(' · ')};
  }
  if(irr.p50 !== null){
    bits.push('IRR P50 ' + pct1(irr.p50) +
      (irr.undefinedShare > 0 ? ' (undefined in ' + pctS(irr.undefinedShare) + ' of runs)' : ''));
  }
  bits.push(period.neverShare >= 1 ? 'never pays back'
    : 'payback P50 ' + when(period.p50) +
      (period.neverShare > 0 ? ' (never in ' + pctS(period.neverShare) + ')' : ''));
  return {head, sub: bits.join(' · ')};
}

/* The face is the shared one (face.js): the house face on the page and in every export, the system stack in an embed. */
export function renderCashflow(r, spec, ctx){
  useFace(ctx);
  const c = ctx.colors;
  const nw = ctx.width && ctx.width < 640;   // a phone: drawn at its width, never panned
  const W = nw ? Math.max(320, ctx.width) : 860, PAD = nw ? 16 : 36;   // 36: the distribution export's outer padding
  const measure = ctx.measure || (str => str.length * 6.2);   // the live page passes none on a wide stage
  const s = [];
  const TOP = ctx.title ? 32 : 0;   // room for the model's title above the kicker, as the other exports show it
  let y = PAD - 16 + TOP;
  if(ctx.title){
    let shown = ctx.title;
    while(shown.length > 1 && measure(shown, '400 22px ' + SERIF) > W - PAD * 2) shown = shown.slice(0, -2).trimEnd() + '…';
    s.push(txt(PAD, PAD + 8, shown, 22, c.ink, {weight: 400, family: SERIF}));
  }
  /* one line at the wide width; broken to the stage's width on a phone, `lh` a line and `tail` after the last */
  const para = (text, size, fill, lh, tail, o) => {
    for(const ln of nw || ctx.measure ? wrapText(text, (o?.weight || 400) + ' ' + size + 'px ' + (o?.family || SANS), W - PAD * 2, measure) : [text]){ s.push(txt(PAD, y, ln, size, fill, o)); y += lh; }
    y += tail;
  };
  s.push(txt(PAD, y + 14, (r.framing === 'runway' ? 'RUNWAY' : 'CASHFLOW') + (r.link ? ' · PERIODS ' + linkWords(r.link).toUpperCase() : ''),
    12, c.muted, {weight: 600, tracking: 1}));
  y += 38;
  const v = verdictLines(r);
  para(v.head, 22, c.ink, 26, 0, {weight: 400, family: SERIF});
  para(v.sub, 12.5, c.muted, nw ? 17 : 26, nw ? 9 : 0);

  /* fan chart: cumulative cash, undiscounted */
  if(nw) y += 16;   // room for the caption's second line
  const chW = W - PAD * 2 - GUTTER, chH = 190, top = y;
  const H = r.horizon;
  let lo = Math.min(0, ...r.band.map(b => b.p10));
  let hi = Math.max(0, ...r.band.map(b => b.p90));
  const padSpan = (hi - lo) * 0.06 || 1;
  lo -= padSpan; hi += padSpan;
  const X = t => PAD + t / H * chW;
  const Y = val => top + (chH - 30) * (1 - (val - lo) / (hi - lo));
  s.push('<rect x="' + PAD + '" y="' + top + '" width="' + chW + '" height="' + (chH - 30) +
    '" fill="none" stroke="' + c.border + '"/>');
  const up = r.band.map((b, t) => f1(X(t)) + ',' + f1(Y(b.p90)));
  const down = r.band.map((b, t) => f1(X(t)) + ',' + f1(Y(b.p10))).reverse();
  s.push('<polygon points="' + up.concat(down).join(' ') + '" fill="' + tint(c.accent) + '"/>');
  s.push('<polyline points="' + r.band.map((b, t) => f1(X(t)) + ',' + f1(Y(b.p50))).join(' ') +
    '" fill="none" stroke="' + c.accent + '" stroke-width="2.5"/>');
  s.push('<line data-zero="" x1="' + PAD + '" y1="' + f1(Y(0)) + '" x2="' + (PAD + chW) + '" y2="' + f1(Y(0)) +
    '" stroke="' + c.ink + '" stroke-width="1" stroke-dasharray="4 3"/>');
  if(r.period.p50 !== null && r.outlay !== false){
    const ex = X(r.period.p50);
    s.push('<line data-event="" x1="' + f1(ex) + '" y1="' + top + '" x2="' + f1(ex) + '" y2="' + (top + chH - 30) +
      '" stroke="' + c.err + '" stroke-width="1" stroke-dasharray="3 3"/>');
    /* its label sits below the plot on the period row, centred on the line and kept off the year labels */
    const evLabel = (r.period.kind === 'cashout' ? 'cash out' : 'payback') + ' P50';
    const evW = ctx.measure ? ctx.measure(evLabel, '600 12px ' + SANS) : evLabel.length * 6;
    s.push(txt(Math.min(Math.max(ex, PAD + 70 + evW / 2), PAD + chW - 70 - evW / 2), top + chH - 10, evLabel, 12, c.err, {weight: 600, anchor: 'middle'}));
  } else {
    s.push('<g data-event="" display="none"></g>');
  }
  s.push(txt(PAD, top + chH - 10, periodWord(r.grain, 0), 12, c.muted));
  s.push(txt(PAD + chW, top + chH - 10, periodWord(r.grain, H), 12, c.muted, {anchor: 'end'}));
  const cap = 'CUMULATIVE CASH (UNDISCOUNTED) · P10–P90 BAND, P50 LINE';
  (nw ? cap.split(' · ') : [cap]).reverse().forEach((t, i) => s.push(txt(PAD, top - 6 - i * 16, t, 12, c.muted, {weight: 600, tracking: .35})));
  /* the axis end values stand in the gutter to the right of the plot, level with the top and bottom of the axis */
  s.push(txt(W - PAD, Y(hi - padSpan) + 4, money(hi - padSpan), 12, c.muted, {anchor: 'end'}));
  s.push(txt(W - PAD, Y(lo + padSpan) + 4, money(lo + padSpan), 12, c.muted, {anchor: 'end'}));
  y = top + chH + 8;

  /* financing card — appended only when debt is sized, so existing renders
     (debt off / null) are byte-identical. */
  let ariaTail = '';
  if(r.debt && r.debt.ok){
    const d = r.debt, fv = financeVerdict(d, r.link);
    ariaTail = ' ' + fv.head;
    y += 12;
    s.push('<line x1="' + PAD + '" y1="' + f1(y) + '" x2="' + (W - PAD) + '" y2="' + f1(y) + '" stroke="' + c.border + '"/>');
    y += 24;
    s.push(txt(PAD, y, 'FINANCING', 12, c.muted, {weight: 600, tracking: 1}));
    y += 22;
    para(fv.head, 18, c.ink, 22, 0, {weight: 600});
    for(const ln of wrapText(fv.sub, '12.5px ' + SANS, W - PAD * 2, measure)){ s.push(txt(PAD, y, ln, 12.5, c.muted)); y += 17; }
    y += 16;

    // Keep the 12px paired-caption baselines 16px apart, including at the narrowest stage.
    const chW2 = W - PAD * 2, nn = x => x != null && isFinite(x);
    const pool = [0, d.costOfDebt];
    for(const qd of [d.unlevIrr, d.levIrr]) for(const k of ['p10', 'p90']) if(nn(qd[k])) pool.push(qd[k]);
    let axLo = Math.min(...pool), axHi = Math.max(...pool);
    const axSpan = (axHi - axLo) || 0.1; axLo -= axSpan * 0.06; axHi += axSpan * 0.06;
    const axX0 = PAD + 90;   // the axis starts right of the row names: no rule runs under a label
    const XI = irr => axX0 + (irr - axLo) / (axHi - axLo) * (W - PAD - axX0);
    for(const t of nw ? ['PROJECT vs EQUITY IRR', 'P10–P90 BAND, P50 MARK'] : ['PROJECT vs EQUITY IRR · P10–P90 BAND, P50 MARK']){ s.push(txt(PAD, y, t, 12, c.muted, {weight: 600, tracking: .35})); y += 16; }
    y -= 4;
    const grid = [[0, '0%'], [d.costOfDebt, 'debt ' + pct1(d.costOfDebt)]].filter(([gx]) => gx >= axLo && gx <= axHi).sort((p, q) => p[0] - q[0]);
    const gridAt = s.length, shut = [];   // the gridlines are drawn after the rows, in two or more pieces where a value label stands
    grid.forEach(([gx, lbl], i) => {
      const xx = XI(gx), lw = measure(lbl, '12px ' + MONO_FONT);
      const flip = xx + 3 + lw > W - PAD || i < grid.length - 1 && XI(grid[i + 1][0]) - xx < lw + 10;   // read leftward at the right end, or when the next line is close
      s.push(txt(flip ? xx - 3 : xx + 3, y + 9, lbl, 12, c.muted, {family: MONO_FONT, anchor: flip ? 'end' : undefined}));
    });
    let ry = y + 10;
    for(const [name, qd, col] of [['UNLEVERED', d.unlevIrr, c.muted], ['LEVERED', d.levIrr, c.accent]]){
      s.push(txt(PAD, ry + 14, name, 12, c.ink, {weight: 600, tracking: 0.5}));
      const bx = PAD + 82;
      if(nn(qd.p10) && nn(qd.p90)){
        const x0 = Math.max(bx, XI(qd.p10)), x1 = XI(qd.p90);
        s.push('<rect x="' + f1(x0) + '" y="' + f1(ry + 4) + '" width="' + f1(Math.max(2, x1 - x0)) + '" height="16" rx="0" fill="' + tint(col) + '" stroke="' + col + '"/>');
        if(nn(qd.p50)){
          const xm = XI(qd.p50);
          s.push('<line x1="' + f1(xm) + '" y1="' + f1(ry + 1) + '" x2="' + f1(xm) + '" y2="' + f1(ry + 23) + '" stroke="' + col + '" stroke-width="2.5"/>');
          const vx = Math.min(W - PAD - 20, Math.max(PAD + 20, xm)), vw = measure(pct1(qd.p50), '600 12px ' + MONO_FONT);
          s.push(txt(vx, ry + 36, pct1(qd.p50), 12, col, {weight: 600, anchor: 'middle'}));
          shut.push([vx - vw / 2, vx + vw / 2, ry + 26, ry + 40]);
        }
      } else {
        const un = 'undefined (' + Math.round((qd.undefinedShare || 0) * 100) + '% of runs)';
        s.push(txt(bx, ry + 15, un, 12, c.muted));
        shut.push([bx, bx + measure(un, '12px ' + SANS), ry + 5, ry + 18]);
      }
      ry += 40;
    }
    /* a gridline stops short of any value label in its way */
    s.splice(gridAt, 0, ...grid.map(([gx]) => {
      const xx = XI(gx);
      let runs = [[y, y + 74]];
      for(const [x0, x1, y0, y1] of shut) if(xx > x0 - 3 && xx < x1 + 3) runs = runs.flatMap(([a, b]) => [[a, Math.min(b, y0 - 2)], [Math.max(a, y1 + 2), b]].filter(([p, q]) => q > p));
      return runs.map(([a, b]) => '<line x1="' + f1(xx) + '" y1="' + f1(a) + '" x2="' + f1(xx) + '" y2="' + f1(b) + '" stroke="' + c.border + '" stroke-dasharray="3 3"/>').join('');
    }));
    y = ry + 4;

    // stat strip
    const stats = [['GEARING', Math.round(d.gearingPct * 100) + '%'],
      ['EQUITY NPV P50', trioOf(d.eqNpv)[1]],
      ['UNDER COVER', Math.round(d.coverShortfall * 100) + '%'],
      ['WORST-YEAR DSCR', d.minDscr.p10 != null ? dscrF(d.minDscr.p10) + '×' : '—']];
    if(d.levIrr.undefinedShare >= 0.01) stats.push(['LEV IRR UNDEF', Math.round(d.levIrr.undefinedShare * 100) + '%']);
    const minCell = Math.max(...stats.flatMap(([lbl,val]) => [
      measure(lbl, '600 12px ' + SANS) + lbl.length * 0.5, measure(val, '600 15px ' + MONO_FONT)
    ])) + 12;
    const columns = Math.max(1, Math.min(nw ? 2 : stats.length, Math.floor((W - PAD * 2) / minCell)));
    const cell = (W - PAD * 2) / columns;
    stats.forEach(([lbl, val], i) => {
      const sx = PAD + (i % columns) * cell, sy = y + Math.floor(i / columns) * 46;
      s.push(txt(sx, sy + 11, lbl, 12, c.muted, {weight: 600, tracking: 0.5}));
      s.push(txt(sx, sy + 30, val, 15, c.ink, {weight: 600, family: MONO_FONT}));
    });
    y += Math.ceil(stats.length / columns) * 46;
  } else if(r.debt && !r.debt.ok){
    y += 12;
    s.push('<line x1="' + PAD + '" y1="' + f1(y) + '" x2="' + (W - PAD) + '" y2="' + f1(y) + '" stroke="' + c.border + '"/>');
    y += 24;
    para('DEBT SIZING: ' + r.debt.reason, 12.5, c.muted, nw ? 17 : 12, 0, {weight: 600});
  } else if(spec.debtError){
    y += 12;
    s.push('<line x1="' + PAD + '" y1="' + f1(y) + '" x2="' + (W - PAD) + '" y2="' + f1(y) + '" stroke="' + c.border + '"/>');
    y += 24;
    para('DEBT SIZING PAUSED: ' + spec.debtError, 12.5, c.muted, nw ? 17 : 12, 0, {weight: 600});
  }

  const HT = y;
  /* pure display — no data-edit targets here, so a role="img" summary is
     safe (it never hides interactive descendants) */
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + HT +
    '" viewBox="0 0 ' + W + ' ' + HT + '" font-family="' + SANS + '"' + FIG + ' role="img" aria-label="' +
    esc(v.head + (v.sub ? ' ' + v.sub : '') + ariaTail) + '">' +
    '<rect width="' + W + '" height="' + HT + '" fill="' + c.card + '"/>' + s.join('') + '</svg>';
}

export function cashflowMarkdown(r, spec, url, typed = null, links = ''){
  const v = verdictLines(r);
  const lines = ['**Cashflow: ' + v.head + '**', '', v.sub, '', ...(links ? [links, ''] : []), 'Assumptions (90% ranges per period):'];
  /* the ranges as the author typed them; money() only when no typed text is to hand */
  spec.periods.forEach((p, t) => {
    const tp = typed && typed.periods && typed.periods[t];
    lines.push('- t' + t + ': ' + (tp ? mdEscape(tp.lo) + ' to ' + mdEscape(tp.hi) : money(p.lo) + ' to ' + money(p.hi)));
  });
  if(r.horizon > spec.periods.length - 1)
    lines.push('- t' + spec.periods.length + '…t' + r.horizon + ': repeats the last range' + (r.link === 'full' ? '' : ', sampled again'));
  lines.push('- discount rate: ' + (typed && typed.rate ? mdEscape(typed.rate.lo) + '–' + mdEscape(typed.rate.hi) : spec.rate.lo + '–' + spec.rate.hi) + '%/yr · grain: ' + r.grain + (r.link ? ' · periods: ' + linkWords(r.link) : ''));
  if(r.debt && r.debt.ok){
    const d = r.debt, fv = financeVerdict(d, r.link);
    lines.push('');
    lines.push('**Financing: ' + fv.head + '**');
    lines.push('');
    lines.push(fv.sub);
    lines.push('');
    lines.push('- senior debt ' + fmt(d.D) + ' · gearing ' + Math.round(d.gearingPct * 100) + '% (debt at completion, including interest during construction, as a share of peak funding) · tenor ' + d.tenor + ' ' + r.grain + 's');
    lines.push('- sculpted to ' + dscrF(d.dscrTarget) + '× DSCR off the ' + d.sizingCase + ' case · cost of debt ' + (d.costOfDebt * 100).toFixed(2) + '%');
    lines.push('- Levered IRR P50 ' + pct1(d.levIrr.p50) + ' (P10 ' + pct1(d.levIrr.p10) + ' – P90 ' + pct1(d.levIrr.p90) + ')' +
      (d.levIrr.undefinedShare >= 0.01 ? ' (undefined in ' + Math.round(d.levIrr.undefinedShare * 100) + '% of runs)' : '') +
      ' vs unlevered P50 ' + pct1(d.unlevIrr.p50));
    lines.push('- _Cover shortfall counts operating-years below the covenant. ' + (r.link
      ? 'Linking the periods changes which runs they fall in, not how many there are._'
      : 'Periods are sampled independently, so the levered spread is tighter than the spread with correlated revenue._'));
  } else if(r.debt && !r.debt.ok){
    lines.push('- debt sizing: ' + r.debt.reason);
  } else if(spec.debtError){
    lines.push('- debt sizing paused: ' + spec.debtError);
  }
  lines.push('');
  lines.push('_' + cashflowMethod(spec, r.horizon, r.n, r.bandN) + ' [Open this model](' + url + ')_');
  return lines.join('\n');
}
