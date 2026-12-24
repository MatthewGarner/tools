/* Flow readout → SVG string. Pure: colours and text measure come from ctx.
   Layout: verdict block, cycle-time histogram, two small WIP-sweep charts
   (never dual-axis). This SVG is what exports — the canvas strip never does. */
import {esc} from '../assets/svg.js';
import {SANS, SERIF, MONO_FONT, FIG, txt, useFace} from './face.js';
import {svgVerdict} from '../assets/verdict-svg.js';

const W = 860, PAD = 26;
const day = n => {
  const v = n < 10 ? Math.round(n * 10) / 10 : Math.round(n);
  return v + (v === 1 ? ' day' : ' days');
};
const f1 = n => (Math.round(n * 10) / 10).toString();

/* plain-text mirror of the SVG readout's headline — the HTML text app.js
   shows next to the diagram. Pure; same inputs renderReadout itself uses. */
/* the DISPLAY verdict (Swiss 6b): the headline sentence and the ONE load-bearing
   figure inside it — the average item's calendar time. Pure; readoutVerdict()
   below opens with this exact line, so the plain mirror (markdown, copy-for-doc,
   the SVG's aria-label) and the drawn block can never drift. */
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
  const W = Math.max(320, ctx.width || 860), narrow = W < 640, PAD = narrow ? 16 : 26;
  const C = ctx.colors;
  const s = [];
  let y = PAD + 6;
  s.push(txt(PAD, y + 4, 'FLOW', 12, C.muted, {weight: 600, tracking: 1}));   // the model's title, as the other Flow exports carry theirs
  y += 24;

  /* ---- verdict (Swiss 6b anatomy: VERDICT kicker + one display line whose
     single brand-coloured figure is the average item's calendar time). The
     block's height is content-driven, so a wrapped headline pushes the
     histogram down rather than overlapping it. ---- */
  const overloaded = !result.stable;
  const lead = result.lead;
  const {line, fig} = readoutVerdictParts(result);
  const V = svgVerdict({x: PAD, y: y + 14, width: W - PAD * 2, line, fig, copyTap: !!ctx.copyTap,
    ink: C.ink, muted: C.muted, brandText: C.brandText || C.ink, font: String(SERIF), numberFont: MONO_FONT, measure: ctx.measure});
  s.push(V.svg);
  y = y + 14 + V.height + 4;
  const prose = (text, color = C.muted, weight = 400) => {
    const words = text.split(' '); let line = '';
    for(const word of words){
      const next = line ? line + ' ' + word : word;
      if(line && (ctx.measure ? ctx.measure(next, weight + ' 12.5px ' + SANS) : next.length * 6.5) > W - PAD * 2){
        s.push(txt(PAD, y, line, 12.5, color, {weight})); y += 18; line = word;
      } else line = next;
    }
    s.push(txt(PAD, y, line, 12.5, color, {weight})); y += 20;
  };
  prose('P85 ' + day(lead.p85) + ' · P95 ' + day(lead.p95) +
    ' · throughput ' + f1(result.throughputPerWeek) + '/week vs demand ' + f1(params.demandPerWeek) + '/week' +
    ' · team busy ' + Math.round(result.utilisation * 100) + '%');
  if(overloaded){
    prose('⚠ The backlog grows by about ' + f1(result.backlogSlopePerWeek) +
      '/week. Demand exceeds capacity. Reduce intake or add capacity.', C.err, 600);
  }
  prose(kneeLine(knee, sweep));
  y += 10;

  /* ---- cycle-time histogram ---- */
  const histH = 120, histW = W - PAD * 2;
  s.push(txt(PAD, y + 4, 'LEAD TIME, REQUEST TO DONE', 12, C.muted, {weight: 600, tracking: 1}));
  y += 14;
  const samples = result.leadSamples || [];
  const maxDay = Math.max(1, Math.ceil(lead.p95 * 1.3));
  const bins = 30;
  const counts = new Array(bins).fill(0);
  for(const v of samples){
    const b = Math.min(bins - 1, Math.floor(v / maxDay * bins));
    counts[b]++;
  }
  const maxC = Math.max(1, ...counts);
  const bw = histW / bins;
  for(let b = 0; b < bins; b++){
    const h = counts[b] / maxC * (histH - 18);
    if(h <= 0) continue;
    s.push('<rect x="' + f1(PAD + b * bw + 1) + '" y="' + f1(y + histH - 14 - h) +
      '" width="' + f1(bw - 2) + '" height="' + f1(h) + '" rx="2" fill="' + C.accent + '"/>');
  }
  for(const [q, label] of [[lead.p50, 'P50'], [lead.p85, 'P85']]){
    const x = PAD + Math.min(1, q / maxDay) * histW;
    s.push('<line x1="' + f1(x) + '" y1="' + y + '" x2="' + f1(x) + '" y2="' + (y + histH - 14) +
      '" stroke="' + C.ink + '" stroke-width="1" stroke-dasharray="3 3"/>');
    s.push(txt(x + 4, y + 10, label + ' ' + day(q), 12, C.ink, {weight: 600}));
  }
  s.push(txt(PAD, y + histH, '0', 12, C.muted));
  s.push(txt(PAD + histW, y + histH, day(maxDay), 12, C.muted, {anchor: 'end'}));
  y += histH + 24;

  /* ---- WIP sweep: two small charts, shared x ---- */
  const chW = narrow ? W - PAD * 2 : (W - PAD * 3) / 2, chH = 110;
  const maxWip = sweep[sweep.length - 1].wip;
  const sx = i => (i - 1) / (maxWip - 1) * (chW - 8) + 4;
  const chart = (x0, title, vals, colour, marker) => {
    s.push(txt(x0, y + 4, title, 12, C.muted, {weight: 600, tracking: 1}));
    const top = y + 14, maxV = Math.max(...vals) * 1.08 || 1;
    s.push('<rect x="' + x0 + '" y="' + top + '" width="' + chW + '" height="' + (chH - 30) +
      '" fill="none" stroke="' + C.border + '"/>');
    const pts = vals.map((v, i) => f1(x0 + sx(i + 1)) + ',' + f1(top + (chH - 30) * (1 - v / maxV)));
    s.push('<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + colour + '" stroke-width="2"/>');
    const kv = vals[knee - 1];
    const kx = x0 + sx(knee), ky = top + (chH - 30) * (1 - kv / maxV);
    s.push('<circle cx="' + f1(kx) + '" cy="' + f1(ky) + '" r="4" fill="' + colour +
      '" stroke="' + C.card + '" stroke-width="1.5"/>');
    if(marker) s.push(txt(kx + 6, ky < top + 19 ? ky + 17 : ky - 5, 'WIP ' + knee, 12, C.ink, {weight: 600}));   /* below the plateau when above it meets the frame */
    s.push(txt(x0, y + chH, 'WIP 1', 12, C.muted));
    s.push(txt(x0 + chW, y + chH, String(maxWip), 12, C.muted, {anchor: 'end'}));
  };
  chart(PAD, 'THROUGHPUT / WEEK vs WIP LIMIT', sweep.map(p => p.throughputPerWeek), C.accent, true);
  if(narrow) y += chH + 24;
  chart(narrow ? PAD : PAD * 2 + chW, 'CYCLE TIME P85 (DAYS) vs WIP LIMIT', sweep.map(p => p.cycleP85), C.err, false);
  y += chH + 16;

  const H = y + 4;
  /* pure display — no data-edit targets here, so a role="img" summary is
     safe (it never hides interactive descendants) */
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H +
    '" viewBox="0 0 ' + W + ' ' + H + '" font-family="' + SANS + '"' + FIG +
    ' role="img" aria-label="' + esc(readoutVerdict(result)) + '">' +
    '<rect width="' + W + '" height="' + H + '" fill="' + C.card + '"/>' + s.join('') + '</svg>';
}

const gbp = n => '£' + Math.round(n).toLocaleString('en-GB');
const wk = days => {                       // 5 working days per week, as in the engine
  const w = days / 5;
  const v = w < 10 ? Math.round(w * 10) / 10 : Math.round(w);
  return v + (v === 1 ? ' week' : ' weeks');
};

/* ---- expedite lane: a service-class trade, not a capacity claim ---- */
export function renderExpedite(reading, ctx){
  useFace(ctx);
  const C = ctx.colors, s = [], dayRate = n => n == null ? 'not enough completed items' : day(n.mean);
  const standard = reading.standard;
  const exp = reading.expedite;
  const tax = standard && exp ? standard.mean - exp.mean : 0;
  let y = PAD + 20;
  const off = reading.effectivePerWeek < .05;
  const head = off ? 'No priority lane: standard work is the one queue.' :
    'Expedited work averages <tspan font-family="' + MONO_FONT + '" font-weight="700">' + esc(dayRate(exp)) + '</tspan>; standard work averages <tspan font-family="' + MONO_FONT + '" font-weight="700">' + esc(dayRate(standard)) + '</tspan>.';
  const plain = off ? 'No priority lane: standard work is the one queue.' :
    'Expedited work averages ' + dayRate(exp) + '; standard work averages ' + dayRate(standard) + '.';
  s.push(txt(PAD, y, 'EXPEDITE LANE', 12, C.muted, {weight: 600, tracking: 1})); y += 30;
  s.push('<text x="' + PAD + '" y="' + y + '" font-size="22" font-family="' + SERIF + '" fill="' + C.ink + '">' + head + '</text>'); y += 24;
  const sub = off ? 'Set a priority arrival rate to see the trade.' :
    'The lane uses the same people and WIP. The ' + (tax > 0 ? day(tax) + ' gap is waiting shifted onto standard work.' : 'difference is random variation in the runs, not extra capacity.');
  s.push(txt(PAD, y, sub, 12.5, tax > 0 ? C.err : C.muted, tax > 0 ? {weight: 600} : {})); y += 30;
  const rows = [
    ['EXPEDITED', exp, C.accent],
    ['STANDARD', standard, C.err],
  ];
  const max = Math.max(1, ...rows.map(([, r]) => r?.p85 || 0));
  rows.forEach(([label, r, colour], i) => {
    const ry = y + i * 48, value = r ? r.mean : 0, p85 = r ? r.p85 : 0;
    s.push(txt(PAD, ry + 12, label, 12, C.muted, {weight: 600, tracking: 1}));
    s.push('<rect x="' + (PAD + 150) + '" y="' + ry + '" width="' + (W - PAD * 2 - 260) + '" height="18" fill="' + C.track + '"/>');
    s.push('<rect x="' + (PAD + 150) + '" y="' + ry + '" width="' + f1(Math.max(2, value / max * (W - PAD * 2 - 260))) + '" height="18" fill="' + colour + '"/>');
    s.push('<line x1="' + f1(PAD + 150 + p85 / max * (W - PAD * 2 - 260)) + '" y1="' + (ry - 3) + '" x2="' + f1(PAD + 150 + p85 / max * (W - PAD * 2 - 260)) + '" y2="' + (ry + 21) + '" stroke="' + C.ink + '" stroke-width="1"/>');
    s.push(txt(W - PAD, ry - 8, r ? day(r.mean) + ' mean · P85 ' + day(r.p85) : 'no completed items', 12, C.ink, {anchor: 'end', weight: 600, family: r ? MONO_FONT : SANS}));
  });
  y += 112;
  s.push(txt(PAD, y, 'Priority arrival rate ' + f1(reading.effectivePerWeek) + '/week · total throughput ' + f1(reading.throughputPerWeek) + '/week', 12, C.muted));
  const H = y + 26;
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" font-family="' + SANS + '"' + FIG + ' role="img" aria-label="' + esc(plain + ' ' + sub) + '"><rect width="' + W + '" height="' + H + '" fill="' + C.card + '"/>' + s.join('') + '</svg>';
}

/* ---- dependent dice: local averages do not sum to a predictable system ---- */
export function renderDice(game, ctx){
  useFace(ctx);
  const C = ctx.colors, s = [], n = game.stations;
  let y = PAD + 20;
  const average = game.delivered / game.days;
  const head = 'Every station averages about <tspan font-family="' + MONO_FONT + '" font-weight="700">' + game.averageRoll + '</tspan> units/day. The system delivered <tspan font-family="' + MONO_FONT + '" font-weight="700">' + f1(average) + '</tspan>.';
  const plain = 'Every station averages about ' + game.averageRoll + ' units/day. The system delivered ' + f1(average) + '.';
  s.push(txt(PAD, y, 'DEPENDENT DICE', 12, C.muted, {weight: 600, tracking: 1})); y += 30;
  s.push('<text x="' + PAD + '" y="' + y + '" font-size="22" font-family="' + SERIF + '" fill="' + C.ink + '">' + head + '</text>'); y += 24;
  const sub = game.finalWip ? game.finalWip + ' items wait between steps after ' + game.days + ' days.' : 'In this short run, every buffer cleared. Roll again to see the variation.';
  s.push(txt(PAD, y, sub, 12.5, game.finalWip ? C.err : C.muted, game.finalWip ? {weight: 600} : {})); y += 34;
  const gap = 16, cardW = (W - PAD * 2 - gap * (n - 1)) / n;
  for(let i = 0; i < n; i++){
    const x = PAD + i * (cardW + gap);
    s.push('<rect x="' + f1(x) + '" y="' + y + '" width="' + f1(cardW) + '" height="76" fill="' + C.bg + '" stroke="' + C.border + '"/>');
    s.push(txt(x + 10, y + 17, 'STEP ' + (i + 1), 12, C.muted, {weight: 600, tracking: 1}));
    s.push(txt(x + 10, y + 40, f1(game.realisedAverage[i]) + ' avg roll', 14, C.ink, {weight: 700, family: MONO_FONT}));
    s.push(txt(x + 10, y + 60, i < n - 1 ? game.buffers[i] + ' waiting after' : game.delivered + ' delivered', 12, i < n - 1 && game.buffers[i] ? C.err : C.muted, {family: MONO_FONT}));
    if(i < n - 1) s.push('<line x1="' + f1(x + cardW) + '" y1="' + (y + 38) + '" x2="' + f1(x + cardW + gap) + '" y2="' + (y + 38) + '" stroke="' + C.muted + '" stroke-dasharray="3 3"/>');
  }
  y += 102;
  const chH = 60, maxWip = Math.max(1, ...game.daily.map(d => d.wip));
  s.push(txt(PAD, y, 'WORK WAITING BETWEEN STEPS', 12, C.muted, {weight: 600, tracking: 1})); y += 10;
  const bw = (W - PAD * 2) / game.daily.length;
  game.daily.forEach((d, i) => { const h = d.wip / maxWip * chH; if(h) s.push('<rect x="' + f1(PAD + i * bw + 1) + '" y="' + f1(y + chH - h) + '" width="' + f1(Math.max(1, bw - 2)) + '" height="' + f1(h) + '" fill="' + C.err + '"/>'); });
  y += chH + 18;
  s.push(txt(PAD, y, 'One simulated run. Each step has the same distribution. Dependencies turn variation into waiting.', 12, C.muted));
  const H = y + 26;
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" font-family="' + SANS + '"' + FIG + ' role="img" aria-label="' + esc(plain + ' ' + sub) + '"><rect width="' + W + '" height="' + H + '" fill="' + C.card + '"/>' + s.join('') + '</svg>';
}

/* ---- batch-size U-curve (#75): pure SVG, same visual grammar as the readout ---- */
export function renderBatch(econ, params, ctx){
  useFace(ctx);
  const C = ctx.colors;
  const s = [];
  let y = PAD + 6;
  s.push(txt(PAD, y + 14, 'BATCH ECONOMICS', 12, C.muted, {weight: 600, tracking: 1}));
  y += 38;
  const batchHead = 'Economic batch ≈ ' + econ.optimum + (econ.optimum === 1 ? ' item' : ' items') +
    ', or ' + wk(econ.optimumWeeks * 5) + ' of demand per release.';
  s.push('<text x="' + PAD + '" y="' + y + '" font-size="22" font-family="' + SERIF + '" fill="' + C.ink + '">' +
    'Economic batch ≈ <tspan font-family="' + MONO_FONT + '" font-weight="700">' + econ.optimum +
    (econ.optimum === 1 ? ' item' : ' items') + '</tspan>, or ' +
    esc(wk(econ.optimumWeeks * 5)) + ' of demand per release.' + '</text>');
  y += 24;
  const meaningfulPenalty = econ.penaltyPerItem >= 0.5;
  const batchSub = meaningfulPenalty
    ? 'Your batch of ' + econ.currentBatch + ' costs ' + gbp(econ.penaltyPerItem) +
      ' more per item, or about ' + gbp(econ.penaltyPerWeek) + '/week more.'
    : 'Your batch of ' + econ.currentBatch + ' is the economic batch. It has no extra cost.';
  s.push(txt(PAD, y, batchSub, 12.5, meaningfulPenalty ? C.err : C.muted, meaningfulPenalty ? {weight: 600} : {}));
  y += 26;

  const chW = W - PAD * 2, chH = 170, top = y;
  const maxB = econ.curve.length;
  const maxV = Math.max(...econ.curve.map(p => p.total)) * 1.08;
  const sx = b => PAD + (b - 1) / (maxB - 1) * chW;
  const sy = v => top + (chH - 30) * (1 - v / maxV);
  s.push('<rect x="' + PAD + '" y="' + top + '" width="' + chW + '" height="' + (chH - 30) +
    '" fill="none" stroke="' + C.border + '"/>');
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
  find: for(const dy of [-8, -18, -30, -44, 18, 30, 44]) for(const dx of [8, -8 - ow, -ow / 2, cx + 8 - ox, cx - 8 - ow - ox]) if(clear(ox + dx, oy + dy)){ lx = ox + dx; ly = oy + dy; break find; }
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
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H +
    '" viewBox="0 0 ' + W + ' ' + H + '" font-family="' + SANS + '"' + FIG +
    ' role="img" aria-label="' + esc(batchHead + ' ' + batchSub) + '">' +
    '<rect width="' + W + '" height="' + H + '" fill="' + C.card + '"/>' + s.join('') + '</svg>';
}

/* ---- queue triage (#65): ranked levers, drain-or-lead framing ---- */
export function renderTriage(triage, params, initialBacklog, ctx){
  useFace(ctx);
  const C = ctx.colors;
  const nw = ctx.width && ctx.width < 640;   // a phone: drawn at its width, never panned
  const W = nw ? Math.max(320, ctx.width) : 860, PAD = nw ? 16 : 26;
  const s = [];
  let y = PAD + 6;
  const drainMode = triage.mode === 'drain';
  const top0 = triage.levers[0];
  s.push(txt(PAD, y + 14, 'QUEUE TRIAGE', 12, C.muted, {weight: 600, tracking: 1}));
  y += 38;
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
  const familyFor = (t, z) => /^\d/.test(t) ? MONO_FONT : z === 19 ? SERIF : SANS;
  const m = (t, wt, z) => ctx.measure ? ctx.measure(t, wt + ' ' + z + 'px ' + familyFor(t, z)) : t.length * z * 0.6;
  /* wrap at spaces; a bold run keeps its tspan across the break */
  const para = (runs, z, fill, lh) => {
    const words = []; let cur = [];
    for(const r of runs) for(const t of (r.b ?? r).split(/(?<= )/)){ cur.push([t, r.b != null]); if(t.endsWith(' ')){ words.push(cur); cur = []; } }
    if(cur.length) words.push(cur);
    const lines = [[]]; let lw = 0;
    for(const w of words){
      const ww = w.reduce((a, [t, b]) => a + m(t, b ? 700 : 400, z), 0);
      if(lw && lw + ww > W - PAD * 2){ lines.push([]); lw = 0; }
      lines[lines.length - 1].push(...w); lw += ww;
    }
    for(const l of lines){
      s.push('<text x="' + PAD + '" y="' + y + '" font-size="' + z + '" font-family="' + (z === 19 ? SERIF : SANS) + '" fill="' + fill + '">' +
        l.map(([t, b]) => b || familyFor(t, z) === MONO_FONT ? '<tspan font-family="' + familyFor(t, z) + '" font-weight="' + (b ? 700 : 400) + '">' + esc(t) + '</tspan>' : esc(t)).join('') + '</text>');
      y += l === lines[lines.length - 1] ? lh : Math.max(lh, z * 1.3);
    }
  };
  para(parts, 19, C.ink, 22);
  const sub = drainMode
    ? 'Ranked by time to clear the backlog of ' + initialBacklog + ' items. Steady-state P85 lead time breaks ties.'
    : 'The queue is healthy. Ranked by steady-state P85 lead time.';
  para([sub], 12.5, C.muted, nw ? 18 : 22);
  if(nw) y += 12;

  const val = l => drainMode ? l.drainDays : l.leadP85;
  const vtxt = l => val(l) == null ? 'never drains' : drainMode ? wk(val(l)) : day(val(l)) + ' P85';
  const rowH = nw ? 46 : 34, by = nw ? 20 : 4;
  const barX = nw ? PAD : PAD + 250;
  const barW = nw ? W - PAD * 2 - 10 - Math.max(...triage.levers.map(l => m(vtxt(l), 600, 12))) : W - PAD - barX - 130;
  const finite = triage.levers.map(val).filter(v => v != null);
  const baseVal = drainMode ? triage.base.drainDays : triage.base.leadP85;
  if(baseVal != null) finite.push(baseVal);
  const maxV = Math.max(...finite, 1) * 1.05;
  const vals = [];   /* labels follow the today line, haloed, so it reads behind them */
  triage.levers.forEach((l, i) => {
    const ry = y + i * rowH, rec = l.id === triage.recommended;
    vals.push(txt(PAD, ry + (nw ? 12 : 15), l.label, 12.5, rec ? C.ink : C.muted, {weight: rec && 700, halo: C.card}));
    const v = val(l);
    if(v == null){
      s.push('<rect data-bar="' + l.id + '" x="' + barX + '" y="' + (ry + by) + '" width="' + barW +
        '" height="16" rx="3" fill="none" stroke="' + C.err + '" stroke-dasharray="4 3"/>');
      vals.push(txt(barX + barW + 8, ry + by + 12, 'never drains', 12, C.err, {weight: 600, halo: C.card}));
    } else {
      const bw = Math.max(3, v / maxV * barW);
      s.push('<rect data-bar="' + l.id + '" x="' + barX + '" y="' + (ry + by) + '" width="' + f1(bw) +
        '" height="16" rx="3" fill="' + (rec ? C.accent : C.track) + '"' +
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
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H +
    '" viewBox="0 0 ' + W + ' ' + H + '" font-family="' + SANS + '"' + FIG +
    ' role="img" aria-label="' + esc(headPlain + ' ' + sub) + '">' +
    '<rect width="' + W + '" height="' + H + '" fill="' + C.card + '"/>' + s.join('') + '</svg>';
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
