/* Flow readout → SVG string. Pure: colours and text measure come from ctx.
   Layout: verdict block, cycle-time histogram, two small WIP-sweep charts
   (never dual-axis). This SVG is what exports — the canvas strip never does. */
import {esc, wrapText} from '../assets/svg.js';
import {SANS, SERIF, MONO_FONT, FIG, txt, useFace} from './face.js';
import {svgVerdict} from '../assets/verdict-svg.js';

const PAD = 32, wide = ctx => Math.max(860, ctx.width || 0);
const day = n => {
  const v = n < 10 ? Math.round(n * 10) / 10 : Math.round(n);
  return v + (v === 1 ? ' day' : ' days');
};
const f1 = n => (Math.round(n * 10) / 10).toString();

const sheet = (W, H, label, s, C) => '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H +
  '" font-family="' + SANS + '"' + FIG + ' role="img" aria-label="' + esc(label) + '"><rect width="' + W + '" height="' + H + '" fill="' + C.card + '"/>' + s.join('') + '</svg>';

/* The answer at the top of every Flow drawing: one sentence in the reading serif with its one figure, then a quieter line.
   Returns the y beneath them. */
function heading(s, y, {line, fig, sub, alert, narrow, width, pad, copyTap}, ctx){
  const C = ctx.colors, measure = ctx.measure || ((t, f) => t.length * parseFloat(f.match(/([\d.]+)px/)[1]) * 0.47);
  const V = svgVerdict({x: pad, y, width: width - pad * 2, line, fig, copyTap, ...(narrow ? {size: 26} : {size: width < 960 ? 28.8 : 32, scale: 1.25}),
    ink: C.ink, muted: C.muted, brandText: C.brandText || C.accent, font: String(SERIF), measure});
  s.push(V.svg); y += V.height + (narrow ? 0 : 2);
  if(sub) for(const ln of wrapText(sub, (alert ? '600 ' : '400 ') + '14px ' + SANS, width - pad * 2, measure)){ s.push(txt(pad, y + 6, ln, 14, alert ? C.err : C.muted, {weight: alert ? 600 : 400})); y += 20; }
  return y;
}

/* readoutVerdict() opens with this exact line, so the drawn headline, the markdown and the aria-label never drift. */
/* Each figure is rounded alone, so "12 days: 4 working and 7.5 waiting" could reach the page. When the rounded parts miss
   the rounded total, show all three to one decimal and let waiting take what is left. */
function leadParts(result){
  const total = result.lead.mean, plain = [total, result.workDays, result.waitDays].map(day);
  const [t, w, q] = plain.map(parseFloat);
  if(Math.abs(t - w - q) < 0.05) return plain;
  const tenths = n => Math.round(n * 10), unit = n => n / 10 + (n === 10 ? ' day' : ' days');
  return [unit(tenths(total)), unit(tenths(result.workDays)), unit(tenths(total) - tenths(result.workDays))];
}

export function readoutVerdictParts(result){
  const [fig, work, wait] = leadParts(result);
  return {fig, line: 'The average item takes ' + fig + ': ' + work + ' working and ' + wait + ' waiting.'};
}

export function readoutVerdict(result){
  // means, not the median: working + waiting = total is EXACT only for means
  // (median of a sum ≠ sum of medians), so lead.p50 here contradicted the parts.
  const bits = [readoutVerdictParts(result).line];
  if(!result.stable){
    bits.push('The backlog grows by about ' + f1(result.backlogSlopePerWeek) +
      '/week. Demand exceeds capacity. Reduce intake or add capacity.');
  }
  return bits.join('  ');
}

/* What the marked limit is (engine.js kneeWip): shortest lead time, or throughput when no limit can keep up. */
const kneeLine = (knee, sweep) => sweep[knee - 1].stable
  ? 'WIP ' + knee + ' keeps P85 lead time within 5% of the shortest. A higher limit adds cycle time and saves little waiting.'
  : 'WIP ' + knee + ' keeps at least 95% of maximum throughput. A higher WIP limit adds cycle time, not throughput.';

export function renderReadout(result, sweep, knee, params, ctx){
  useFace(ctx);
  const W = Math.max(320, ctx.width || 860), narrow = W < 640, PAD = narrow ? 16 : 32;
  const C = ctx.colors, lead = result.lead, s = [];
  let y = PAD;
  /* on a phone the page says the sentence above its sliders, so the live drawing starts at the figures */
  if(!ctx.saidAbove){
    if(!ctx.copyTap){   // away from its sliders, a drawing states the conditions it answers for
      const set = f1(params.demandPerWeek) + ' items a week, ' + params.itemDays + (params.itemDays === 1 ? ' day' : ' days') + ' each, ' +
        params.team + (params.team === 1 ? ' person' : ' people') + ', ' + (params.wipLimit >= 40 ? 'no WIP limit' : 'WIP limit ' + params.wipLimit);
      s.push(txt(PAD, y + 8, set, narrow ? 17 : 19, C.muted, {family: SERIF})); y += narrow ? 24 : 26;
    }
    y = heading(s, y + 4, {...readoutVerdictParts(result), narrow, width: W, pad: PAD, copyTap: !!ctx.copyTap}, ctx);
  }
  const prose = (text, size, color, weight = 400) => {
    for(const ln of wrapText(text, weight + ' ' + size + 'px ' + SANS, W - PAD * 2, ctx.measure || (t => t.length * 6.8))){ s.push(txt(PAD, y + 6, ln, size, color, {weight})); y += 20; }
  };
  if(!result.stable) prose('⚠ The backlog grows by about ' + f1(result.backlogSlopePerWeek) +
    '/week. Demand exceeds capacity. Reduce intake or add capacity.', 14, C.err, 600);
  y += result.stable ? 6 : 16;

  /* ---- four figures ---- */
  const stats = [['85 in 100 done within', day(lead.p85)], ['95 in 100 done within', day(lead.p95)],
    ['Finished, demand ' + f1(params.demandPerWeek) + '/week', f1(result.throughputPerWeek) + '/week'],
    ['Team busy', Math.round(result.utilisation * 100) + '%']];
  const cols = narrow ? 2 : 4, cell = (W - PAD * 2) / cols;
  stats.forEach(([label, value], i) => {
    const x = PAD + (i % cols) * cell, sy = y + Math.floor(i / cols) * 50;
    s.push(txt(x, sy + 10, label, 12, C.muted), txt(x, sy + 32, value, 19, C.ink, {weight: 600, family: MONO_FONT}));
  });
  y += Math.ceil(stats.length / cols) * 50 + 16;

  /* ---- lead-time histogram: the 85 in 100 stand out from the slow tail ---- */
  const plotH = 124, histW = W - PAD * 2, samples = result.leadSamples || [];
  const maxDay = Math.max(1, Math.ceil(lead.p95 * 1.3)), bins = 30, counts = new Array(bins).fill(0);
  s.push('<line x1="' + PAD + '" y1="' + (y - 14) + '" x2="' + (W - PAD) + '" y2="' + (y - 14) + '" stroke="' + C.border + '"/>');
  s.push(txt(PAD, y + 8, 'Lead time, from request to done', 13, C.ink, {weight: 600}));
  y += 40;
  for(const v of samples) counts[Math.min(bins - 1, Math.floor(v / maxDay * bins))]++;
  const maxC = Math.max(1, ...counts), bw = histW / bins, base = y + plotH;
  for(let b = 0; b < bins; b++){
    const h = counts[b] / maxC * (plotH - 10);
    if(h <= 0) continue;
    s.push('<rect x="' + f1(PAD + b * bw + 1) + '" y="' + f1(base - h) + '" width="' + f1(bw - 2) + '" height="' + f1(h) +
      '" fill="' + C.accent + '" fill-opacity="' + ((b + .5) / bins * maxDay > lead.p85 ? .38 : .85) + '"/>');
  }
  s.push('<line x1="' + PAD + '" y1="' + base + '" x2="' + (W - PAD) + '" y2="' + base + '" stroke="' + C.border + '"/>');
  const measured = (t, w) => ctx.measure ? ctx.measure(t, w + ' 12px ' + SANS) : t.length * 6.3;
  const marks = [[lead.p50, 'P50 ' + day(lead.p50)], [lead.p85, 'P85 ' + day(lead.p85)]].map(([q, label]) => ({x: PAD + Math.min(1, q / maxDay) * histW, label, w: measured(label, 600)}));
  marks[0].at = marks[0].x + marks[0].w + 12 < marks[1].x ? marks[0].x + 5 : Math.max(PAD, marks[0].x - 5 - marks[0].w);   // the two labels never meet
  marks[1].at = Math.min(marks[1].x + 5, W - PAD - marks[1].w);
  for(const m of marks) s.push('<line x1="' + f1(m.x) + '" y1="' + (y - 14) + '" x2="' + f1(m.x) + '" y2="' + base + '" stroke="' + C.ink + '" stroke-width="1" stroke-dasharray="3 3"/>',
    txt(m.at, y - 5, m.label, 12, C.ink, {weight: 600}));
  s.push(txt(PAD, base + 17, '0', 12, C.muted), txt(PAD + histW, base + 17, day(maxDay) + ' or more', 12, C.muted, {anchor: 'end'}));
  y = base + 50;

  /* ---- WIP sweep: what a different limit would do, two small charts on one scale of limits ---- */
  s.push('<line x1="' + PAD + '" y1="' + (y - 14) + '" x2="' + (W - PAD) + '" y2="' + (y - 14) + '" stroke="' + C.border + '"/>');
  if(ctx.settling) s.push('<g opacity=".3">');   // the comparison of limits takes longer than the figures above: last time's stays, faded, until it is ready
  y += 2; prose(kneeLine(knee, sweep), 14, C.ink); y += 14;
  const gap = 40, chW = narrow ? W - PAD * 2 : (W - PAD * 2 - gap) / 2, chH = 96, maxWip = sweep[sweep.length - 1].wip;
  const sx = i => (i - 1) / (maxWip - 1) * (chW - 8) + 4;
  const chart = (x0, title, vals, colour) => {
    s.push(txt(x0, y + 4, title, 12, C.muted));
    const top = y + 14, floor = top + chH, maxV = Math.max(...vals) * 1.22 || 1, at = v => top + chH * (1 - v / maxV);
    s.push('<line data-plot="' + [x0, top, chW, chH].map(f1).join(' ') + '" x1="' + x0 + '" y1="' + floor + '" x2="' + f1(x0 + chW) + '" y2="' + floor + '" stroke="' + C.border + '"/>');
    s.push('<polyline points="' + vals.map((v, i) => f1(x0 + sx(i + 1)) + ',' + f1(at(v))).join(' ') + '" fill="none" stroke="' + colour + '" stroke-width="2"/>');
    const kx = x0 + sx(knee), ky = at(vals[knee - 1]), label = 'WIP ' + knee, lw = measured(label, 600);
    s.push('<circle cx="' + f1(kx) + '" cy="' + f1(ky) + '" r="4.5" fill="' + colour + '" stroke="' + C.card + '" stroke-width="1.5"/>');
    /* below the line on the plateau side, where no part of a rising curve can be */
    const under = floor - ky > 30, lx = Math.min(kx + 8, x0 + chW - lw);
    s.push(txt(under ? lx : Math.max(x0, kx - lw / 2), under ? ky + 21 : ky - 12, label, 12, C.ink, {weight: 600}));
    s.push(txt(x0, floor + 17, 'WIP limit 1', 12, C.muted), txt(x0 + chW, floor + 17, String(maxWip), 12, C.muted, {anchor: 'end'}));
  };
  chart(PAD, 'Finished each week', sweep.map(p => p.throughputPerWeek), C.accent);
  if(narrow) y += chH + 58;
  chart(narrow ? PAD : PAD + chW + gap, 'Days from start to done, P85', sweep.map(p => p.cycleP85), C.muted);
  if(ctx.settling) s.push('</g>');
  const H = Math.ceil(y + chH + 14 + 17 + PAD - 6);
  /* pure display — no data-edit targets here, so a role="img" summary is
     safe (it never hides interactive descendants) */
  return sheet(W, H, readoutVerdict(result), s, C);
}

const gbp = n => '£' + Math.round(n).toLocaleString('en-GB');
const wk = days => {                       // 5 working days per week, as in the engine
  const w = days / 5;
  const v = w < 10 ? Math.round(w * 10) / 10 : Math.round(w);
  return v + (v === 1 ? ' week' : ' weeks');
};

/* ---- expedite lane: a service-class trade, not a capacity claim ---- */
export function renderExpedite(reading, ctx){
  const W = wide(ctx);
  useFace(ctx);
  const C = ctx.colors, s = [], dayRate = n => n == null ? 'not enough completed items' : day(n.mean);
  const standard = reading.standard;
  const exp = reading.expedite;
  const tax = standard && exp ? standard.mean - exp.mean : 0;
  const off = reading.effectivePerWeek < .05;
  const plain = off ? 'No priority lane: standard work is the one queue.' :
    'Expedited work averages ' + dayRate(exp) + '; standard work averages ' + dayRate(standard) + '.';
  const sub = off ? 'Set a priority arrival rate to see the trade.' :
    'The lane uses the same people and WIP. The ' + (tax > 0 ? day(tax) + ' gap is waiting shifted onto standard work.' : 'difference is random variation in the runs, not extra capacity.');
  let y = heading(s, PAD + 4, {line: plain, fig: off || !exp ? '' : dayRate(exp), sub, alert: tax > 0, width: W, pad: PAD}, ctx) + 34;
  const rows = [
    ['Expedited', exp, C.accent],
    ['Standard', standard, C.muted],
  ];
  const max = Math.max(1, ...rows.map(([, r]) => r?.p85 || 0));
  rows.forEach(([label, r, colour], i) => {
    const ry = y + i * 54, value = r ? r.mean : 0, p85 = r ? r.p85 : 0;
    s.push(txt(PAD, ry + 13, label, 14, C.ink, {weight: 600}));
    s.push('<rect x="' + (PAD + 110) + '" y="' + ry + '" width="' + (W - PAD * 2 - 110) + '" height="18" fill="' + C.track + '"/>');
    s.push('<rect x="' + (PAD + 110) + '" y="' + ry + '" width="' + f1(Math.max(2, value / max * (W - PAD * 2 - 110))) + '" height="18" fill="' + colour + '"/>');
    s.push('<line x1="' + f1(PAD + 110 + p85 / max * (W - PAD * 2 - 110)) + '" y1="' + (ry - 3) + '" x2="' + f1(PAD + 110 + p85 / max * (W - PAD * 2 - 110)) + '" y2="' + (ry + 21) + '" stroke="' + C.ink + '" stroke-width="1"/>');
    s.push(txt(W - PAD, ry - 8, r ? day(r.mean) + ' on average, P85 ' + day(r.p85) : 'no completed items', 12, C.ink, {anchor: 'end', weight: 600, family: r ? MONO_FONT : SANS}));
  });
  y += 118;
  s.push(txt(PAD, y, 'Priority arrival rate ' + f1(reading.effectivePerWeek) + '/week · total throughput ' + f1(reading.throughputPerWeek) + '/week', 12, C.muted));
  const H = y + 26;
  return sheet(W, H, plain + ' ' + sub, s, C);
}

/* ---- dependent dice: local averages do not sum to a predictable system ---- */
export function renderDice(game, ctx){
  const W = wide(ctx);
  useFace(ctx);
  const C = ctx.colors, s = [], n = game.stations;
  const average = game.delivered / game.days;
  const plain = 'Every station averages about ' + game.averageRoll + ' units/day. The system delivered ' + f1(average) + '.';
  const sub = game.finalWip ? game.finalWip + ' items wait between steps after ' + game.days + ' days.' : 'In this short run, every buffer cleared. Roll again to see the variation.';
  let y = heading(s, PAD + 4, {line: plain, fig: f1(average), sub, alert: !!game.finalWip, width: W, pad: PAD}, ctx) + 24;
  const gap = 16, cardW = (W - PAD * 2 - gap * (n - 1)) / n;
  for(let i = 0; i < n; i++){
    const x = PAD + i * (cardW + gap);
    s.push('<line x1="' + f1(x) + '" y1="' + y + '" x2="' + f1(x + cardW) + '" y2="' + y + '" stroke="' + C.ink + '"/>');
    s.push(txt(x, y + 21, 'Step ' + (i + 1), 13, C.muted));
    s.push(txt(x, y + 45, f1(game.realisedAverage[i]) + ' a day', 17, C.ink, {weight: 600, family: MONO_FONT}));
    s.push(txt(x, y + 65, i < n - 1 ? game.buffers[i] + ' waiting after' : game.delivered + ' delivered', 13, i < n - 1 && game.buffers[i] ? C.err : C.muted));
  }
  y += 102;
  const chH = 60, maxWip = Math.max(1, ...game.daily.map(d => d.wip));
  s.push(txt(PAD, y, 'Work waiting between steps, day by day', 13, C.ink, {weight: 600})); y += 14;
  const bw = (W - PAD * 2) / game.daily.length;
  game.daily.forEach((d, i) => { const h = d.wip / maxWip * chH; if(h) s.push('<rect x="' + f1(PAD + i * bw + 1) + '" y="' + f1(y + chH - h) + '" width="' + f1(Math.max(1, bw - 2)) + '" height="' + f1(h) + '" fill="' + C.err + '"/>'); });
  s.push('<line x1="' + PAD + '" y1="' + (y + chH) + '" x2="' + (W - PAD) + '" y2="' + (y + chH) + '" stroke="' + C.border + '"/>');
  y += chH + 24;
  s.push(txt(PAD, y, 'One simulated run. Each step has the same distribution. Dependencies turn variation into waiting.', 12, C.muted));
  const H = y + 26;
  return sheet(W, H, plain + ' ' + sub, s, C);
}

/* ---- batch-size U-curve (#75): pure SVG, same visual grammar as the readout ---- */
export function renderBatch(econ, params, ctx){
  const W = wide(ctx);
  useFace(ctx);
  const C = ctx.colors;
  const s = [];
  const batchHead = 'Economic batch ≈ ' + econ.optimum + (econ.optimum === 1 ? ' item' : ' items') +
    ', or ' + wk(econ.optimumWeeks * 5) + ' of demand per release.';
  const meaningfulPenalty = econ.penaltyPerItem >= 0.5;
  const batchSub = meaningfulPenalty
    ? 'Your batch of ' + econ.currentBatch + ' costs ' + gbp(econ.penaltyPerItem) +
      ' more per item, or about ' + gbp(econ.penaltyPerWeek) + '/week more.'
    : 'Your batch of ' + econ.currentBatch + ' is the economic batch. It has no extra cost.';
  let y = heading(s, PAD + 4, {line: batchHead, fig: econ.optimum + (econ.optimum === 1 ? ' item' : ' items'), sub: batchSub, alert: meaningfulPenalty, width: W, pad: PAD}, ctx) + 32;

  const chW = W - PAD * 2, chH = 230, top = y;
  const maxB = econ.curve.length;
  const maxV = Math.max(...econ.curve.map(p => p.total)) * 1.08;
  const sx = b => PAD + (b - 1) / (maxB - 1) * chW;
  const sy = v => top + (chH - 30) * (1 - v / maxV);
  s.push('<line data-plot="' + [PAD, top, chW, chH - 30].join(' ') + '" x1="' + PAD + '" y1="' + (top + chH - 30) + '" x2="' + (PAD + chW) + '" y2="' + (top + chH - 30) + '" stroke="' + C.border + '"/>');
  const line = (key, colour, width, dash) =>
    s.push('<polyline points="' + econ.curve.map(p => f1(sx(p.batch)) + ',' + f1(sy(p[key]))).join(' ') +
      '" fill="none" stroke="' + colour + '" stroke-width="' + width + '"' +
      (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>');
  line('transaction', C.muted, 1.5, '2 5');
  line('holding', C.muted, 1.5, '7 3');
  line('total', C.accent, 2.5);
  const last = econ.curve[maxB - 1];
  const tw = (t, w) => ctx.measure ? ctx.measure(t, w + ' 12px ' + SANS) : t.length * 6.3;
  const ox = sx(econ.optimum), oy = sy(econ.optimumCost), cx = sx(Math.min(maxB, econ.currentBatch));
  const ol = 'economic batch: ' + econ.optimum, yl = 'yours: ' + econ.currentBatch, ow = tw(ol, 600), hx = PAD + chW - 6;
  const ends = [['transaction cost / item', 'transaction'], ['holding cost / item', 'holding']].map(([t, k]) => [hx - tw(t, 400), sy(last[k]) - 5, t]);
  const yoursX = cx + tw(yl,600) + 12 > PAD + chW ? cx - tw(yl,600) - 6 : cx + 6;
  const fixed = [...ends, [yoursX, top + 15, yl, 600]];
  const yAt = (k, u) => { const f = (u - PAD) / chW * (maxB - 1), i = Math.min(maxB - 2, f | 0), a = econ.curve[i][k]; return sy(a + (econ.curve[i + 1][k] - a) * (f - i)); };
  /* the first spot 4px clear of curves, marker, yours line, labels and frame */
  const clear = (lx, ly) => {
    const x0 = lx - 5, x1 = lx + ow + 5, y0 = ly - 15, y1 = ly + 8;
    if(x0 < PAD || x1 > PAD + chW || y0 < top || y1 > top + chH - 30 || cx > x0 && cx < x1 || ox + 5 > x0 && ox - 5 < x1 && oy + 5 > y0 && oy - 5 < y1) return false;
    if(fixed.some(([a, y, t, w]) => a < x1 && a + tw(t, w || 400) > x0 && y - 10 < y1 && y + 4 > y0)) return false;
    for(let u = x0; u < x1 + 3; u += 3) for(const k of ['total', 'holding', 'transaction']){ const v = yAt(k, Math.min(u, x1)); if(v > y0 && v < y1) return false; }
    return true;
  };
  let lx = ox + 7, ly = oy - 7;
  find: for(const dy of [-8, -18, -30, -44, 18, 30, 44, -60, -80, -100, 60, 80, 100, -125, -150]) for(const dx of [8, -8 - ow, -ow / 2, cx + 8 - ox, cx - 8 - ow - ox]) if(clear(ox + dx, oy + dy)){ lx = ox + dx; ly = oy + dy; break find; }
  for(const [, y, t] of ends) s.push(txt(hx, y, t, 12, C.muted, {anchor: 'end'}));
  s.push('<circle cx="' + f1(ox) + '" cy="' + f1(oy) + '" r="4.5" fill="' + C.accent +
    '" stroke="' + C.card + '" stroke-width="1.5"/>');
  s.push(txt(lx, ly, ol, 12, C.ink, {weight: 600}));
  s.push('<line x1="' + f1(cx) + '" y1="' + top + '" x2="' + f1(cx) + '" y2="' + (top + chH - 30) +
    '" stroke="' + (meaningfulPenalty ? C.err : C.muted) + '" stroke-width="1" stroke-dasharray="3 3"/>');
  s.push(txt(yoursX, top + 15, yl, 12, meaningfulPenalty ? C.err : C.muted, {weight: 600}));
  s.push(txt(PAD, top + chH - 8, '1 item per batch', 12, C.muted));
  s.push(txt(PAD + chW, top + chH - 8, maxB + ' items', 12, C.muted, {anchor: 'end'}));
  s.push(txt(PAD, top - 6, gbp(maxV) + ' / item', 12, C.muted));
  y = top + chH + 8;

  const H = y;
  /* pure display — no data-edit targets here, so a role="img" summary is
     safe (it never hides interactive descendants) */
  return sheet(W, H, batchHead + ' ' + batchSub, s, C);
}

/* ---- queue triage (#65): ranked levers, drain-or-lead framing ---- */
export function renderTriage(triage, params, initialBacklog, ctx){
  useFace(ctx);
  const C = ctx.colors;
  const nw = ctx.width && ctx.width < 640;   // a phone: drawn at its width, never panned
  const W = nw ? Math.max(320, ctx.width) : wide(ctx), PAD = nw ? 16 : 32;
  const s = [];
  const drainMode = triage.mode === 'drain';
  const top0 = triage.levers[0];
  const B = b => ({b});
  let parts;
  if(drainMode){
    if(top0.drainDays == null) parts = ['No single lever clears this backlog. Cut intake ', B('and'), ' add capacity.'];
    else if(triage.base.drainDays == null) parts = ['Today the backlog ', B('never clears'), '. ' + top0.label + ' clears it in ', B(wk(top0.drainDays)), '.'];
    else parts = ['Fastest lever: ', B(top0.label), '. The backlog clears in ', B(wk(top0.drainDays)), ' instead of ' + wk(triage.base.drainDays) + '.'];
  } else {
    parts = ['Best lever for lead time: ', B(top0.label), '. P85 goes from ' + day(triage.base.leadP85) + ' to ', B(day(top0.leadP85)), '.'];
  }
  const headPlain = parts.map(p => p.b ?? p).join('');
  const m = (t, wt, z) => ctx.measure ? ctx.measure(t, wt + ' ' + z + 'px ' + (/^\d/.test(t) ? MONO_FONT : SANS)) : t.length * z * 0.6;
  const sub = drainMode
    ? 'Ranked by time to clear the backlog of ' + initialBacklog + ' items. Steady-state P85 lead time breaks ties.'
    : 'The queue is healthy. Ranked by steady-state P85 lead time.';
  let y = heading(s, PAD + 4, {line: headPlain, fig: parts.findLast(p => p.b && /\d/.test(p.b))?.b || '', sub, narrow: nw, width: W, pad: PAD}, ctx) + 30;

  const val = l => drainMode ? l.drainDays : l.leadP85;
  const vtxt = l => val(l) == null ? 'never drains' : drainMode ? wk(val(l)) : day(val(l)) + ' P85';
  const rowH = nw ? 48 : 38, by = nw ? 20 : 4;
  const barX = nw ? PAD : PAD + 220;
  const barW = nw ? W - PAD * 2 - 10 - Math.max(...triage.levers.map(l => m(vtxt(l), 600, 12))) : W - PAD - barX - 130;
  const finite = triage.levers.map(val).filter(v => v != null);
  const baseVal = drainMode ? triage.base.drainDays : triage.base.leadP85;
  if(baseVal != null) finite.push(baseVal);
  const maxV = Math.max(...finite, 1) * 1.05;
  const vals = [];   /* labels follow the today line, haloed, so it reads behind them */
  triage.levers.forEach((l, i) => {
    const ry = y + i * rowH, rec = l.id === triage.recommended;
    vals.push(txt(PAD, ry + (nw ? 12 : 15), l.label, 14, rec ? C.ink : C.muted, {weight: rec && 600, halo: C.card}));
    const v = val(l);
    if(v == null){
      s.push('<rect data-bar="' + l.id + '" x="' + barX + '" y="' + (ry + by) + '" width="' + barW +
        '" height="16" fill="none" stroke="' + C.err + '" stroke-dasharray="4 3"/>');
      vals.push(txt(barX + barW + 8, ry + by + 12, 'never drains', 12, C.err, {weight: 600, halo: C.card}));
    } else {
      const bw = Math.max(3, v / maxV * barW);
      s.push('<rect data-bar="' + l.id + '" x="' + barX + '" y="' + (ry + by) + '" width="' + f1(bw) +
        '" height="16" fill="' + (rec ? C.accent : C.track) + '"' +
        (rec ? '' : ' stroke="' + C.border + '"') + '/>');
      vals.push(txt(barX + bw + 8, ry + by + 12, vtxt(l), 12, rec ? C.ink : C.muted, {family: MONO_FONT, weight: rec && 600, halo: C.card}));
    }
  });
  const rowsH = triage.levers.length * rowH;
  if(baseVal != null){
    const bx = barX + baseVal / maxV * barW;
    s.push('<line x1="' + f1(bx) + '" y1="' + (y - 2) + '" x2="' + f1(bx) + '" y2="' + (y + rowsH - 6) +
      '" stroke="' + C.ink + '" stroke-width="1" stroke-dasharray="3 3"/>');
    s.push(txt(bx + 5, y - 6, 'today', 12, C.muted));
  }
  s.push(...vals);
  y += rowsH + 10;

  const H = y;
  /* pure display — no data-edit targets here, so a role="img" summary is
     safe (it never hides interactive descendants) */
  return sheet(W, H, headPlain + ' ' + sub, s, C);
}

export function markdownSummary(result, sweep, knee, params, extras, href){
  const lines = [];
  lines.push('**Flow:** demand ' + params.demandPerWeek + '/week · item ~' + params.itemDays +
    ' days · team ' + params.team + ' · WIP limit ' + params.wipLimit);
  lines.push('');
  const [total, work, wait] = leadParts(result);
  lines.push('The average item takes **' + total + '**: ' + work + ' working and ' + wait + ' waiting. P85 ' +
    day(result.lead.p85) + ', P95 ' + day(result.lead.p95) + '.');
  lines.push('Throughput ' + f1(result.throughputPerWeek) + '/week · team busy ' +
    Math.round(result.utilisation * 100) + '%.');
  if(!result.stable){
    lines.push('**The backlog grows by about ' + f1(result.backlogSlopePerWeek) +
      '/week. Demand exceeds capacity. Reduce intake or add capacity.**');
  }
  lines.push(kneeLine(knee, sweep));
  if(extras && extras.econ){
    const e = extras.econ;
    lines.push('');
    lines.push('**Economic batch ≈ ' + e.optimum + (e.optimum === 1 ? ' item' : ' items') + '**' +
      (e.penaltyPerItem >= 0.5
        ? '. The current batch of ' + e.currentBatch + ' costs about ' + gbp(e.penaltyPerItem) +
          ' more per item (about ' + gbp(e.penaltyPerWeek) + '/week).'
        : '. The current batch of ' + e.currentBatch + ' is the economic batch.'));
  }
  if(extras && extras.triage){
    const t = extras.triage, top = t.levers[0];
    lines.push('');
    if(t.mode === 'drain'){
      lines.push('**Queue triage** (backlog of ' + (extras.initialBacklog ?? 0) + '): the fastest lever is ' +
        top.label.toLowerCase() + '. ' + (top.drainDays == null
          ? 'Even this lever never clears the backlog. Combine levers.'
          : 'The backlog clears in ' + wk(top.drainDays) +
            (t.base.drainDays == null ? ' (today it never clears).' : ' instead of ' + wk(t.base.drainDays) + ' today.')));
    } else {
      lines.push('**Queue triage:** the best lever is ' + top.label.toLowerCase() + '. P85 lead time goes from ' +
        day(t.base.leadP85) + ' to ' + day(top.leadP85) + '.');
    }
  }
  if(extras && extras.expedite){
    const e = extras.expedite;
    lines.push('');
    if(e.expedite && e.standard){
      lines.push('**Expedite lane:** expedited work averages ' + day(e.expedite.mean) +
        '; standard work averages ' + day(e.standard.mean) + '. This is a priority trade with the same people and WIP. It is not extra capacity.');
    } else {
      lines.push('**Expedite lane:** the model has no priority arrivals. Standard work is the one queue.');
    }
  }
  if(extras && extras.dice){
    const d = extras.dice;
    lines.push('');
    lines.push('**Dependent dice:** local steps averaged about ' + d.averageRoll + ' units/day. This simulated run delivered ' +
      f1(d.delivered / d.days) + '/day and left ' + d.finalWip + ' items waiting between steps. It shows dependency. It is not a forecast for a team.');
  }
  lines.push('');
  lines.push('_Fixed-seed queue model.' + (href ? ' [Open the live model](' + href + ')' : '') + '_');
  return lines.join('\n');
}
